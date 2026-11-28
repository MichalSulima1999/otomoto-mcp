/**
 * Live smoke test against Otomoto using the built server.
 * Opt-in only (never runs in CI); performs a single request per tool.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const serverPath = join(here, "..", "dist", "index.js");
const child = spawn(process.execPath, [serverPath], {
  stdio: ["pipe", "pipe", "pipe"],
  env: {
    ...process.env,
    OTOMOTO_MCP_DB_PATH: join(here, "..", ".tmp-live", "live.db"),
    OTOMOTO_MCP_LOG_LEVEL: "ERROR",
  },
});

let buffer = "";
const pending = new Map();
let stderr = "";
child.stderr.on("data", (c) => (stderr += c.toString()));
child.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  let i;
  while ((i = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, i).trim();
    buffer = buffer.slice(i + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    } catch {
      /* ignore */
    }
  }
});

let nextId = 1;
function send(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, resolve);
    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
    );
    setTimeout(() => reject(new Error(`timeout: ${method}`)), 90000).unref();
  });
}
function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

try {
  await send("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "live-smoke", version: "1.0.0" },
  });
  notify("notifications/initialized", {});

  const search = await send("tools/call", {
    name: "search_offers",
    arguments: {
      make: "BMW",
      model: "Seria 3",
      priceMax: 90000,
      fuelType: "diesel",
      pageSize: 5,
      sortBy: "price",
      sortOrder: "asc",
    },
  });
  const sc = search.result?.structuredContent;
  console.log("search isError:", search.result?.isError);
  console.log("url:", sc?.url);
  console.log(
    "returned:",
    sc?.listings?.length,
    "| sourceTotal:",
    sc?.sourceTotalCount,
    "| cached:",
    sc?.cached,
  );
  console.log(
    "first listing:",
    JSON.stringify(
      {
        title: sc?.listings?.[0]?.title,
        price: sc?.listings?.[0]?.price,
        year: sc?.listings?.[0]?.year,
        mileage: sc?.listings?.[0]?.mileage,
        fuelType: sc?.listings?.[0]?.fuelType,
        gearbox: sc?.listings?.[0]?.gearbox,
      },
      null,
      1,
    ),
  );

  const detailUrl = sc?.listings?.[0]?.url;
  if (detailUrl) {
    const details = await send("tools/call", {
      name: "get_offer_details",
      arguments: { url: detailUrl, forceRefresh: true },
    });
    const dc = details.result?.structuredContent;
    console.log("details isError:", details.result?.isError);
    console.log(
      "details:",
      JSON.stringify(
        {
          title: dc?.listing?.title,
          price: dc?.listing?.price,
          generation: dc?.listing?.generation,
          gearbox: dc?.listing?.gearbox,
          country: dc?.listing?.country,
          sellerCountry: dc?.listing?.sellerCountry,
          vin: dc?.listing?.vin,
          hasVin: dc?.listing?.hasVin,
          noAccident: dc?.listing?.noAccident,
          damaged: dc?.listing?.damaged,
          originalOwner: dc?.listing?.originalOwner,
          serviceHistory: dc?.listing?.serviceHistory,
          imported: dc?.listing?.imported,
          co2Emissions: dc?.listing?.co2Emissions,
          images: dc?.listing?.images?.length,
          equipmentGroups: dc?.listing?.equipment?.length,
          sellerType: dc?.listing?.sellerType,
        },
        null,
        1,
      ),
    );
  }
  if (stderr.trim())
    console.log("stderr:", stderr.trim().split("\n").slice(0, 3).join(" | "));
} finally {
  child.kill();
}
