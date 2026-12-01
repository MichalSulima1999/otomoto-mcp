/**
 * End-to-end STDIO smoke test: spawns the built server, performs the MCP handshake,
 * lists tools and calls get_search_url (no network).
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const serverPath = join(here, "..", "dist", "index.js");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const child = spawn(process.execPath, [serverPath], {
  stdio: ["pipe", "pipe", "pipe"],
  env: {
    ...process.env,
    OTOMOTO_MCP_DB_PATH: join(here, "..", ".tmp-e2e", "e2e.db"),
    OTOMOTO_MCP_LOG_LEVEL: "ERROR",
  },
});

let buffer = "";
const pending = new Map();
let stderr = "";

child.stderr.on("data", (chunk) => {
  stderr += chunk.toString();
});

child.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  let index;
  while ((index = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    } catch {
      /* ignore non-protocol noise */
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
    setTimeout(
      () => reject(new Error(`timeout waiting for ${method}`)),
      15000,
    ).unref();
  });
}
function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

try {
  const init = await send("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "e2e-smoke", version: "1.0.0" },
  });
  const serverInfo = init.result?.serverInfo;
  assert(serverInfo?.name === "otomoto-mcp", "unexpected MCP server name");
  assert(
    typeof serverInfo?.version === "string" && serverInfo.version.length > 0,
    "MCP server version is missing",
  );
  console.log("initialize ok:", serverInfo.name, serverInfo.version);

  notify("notifications/initialized", {});

  const tools = await send("tools/list", {});
  const names = tools.result.tools.map((t) => t.name).sort();
  const expectedNames = [
    "compare_offers",
    "enrich_offers",
    "get_listing_stats",
    "get_market_position",
    "get_model_insights",
    "get_offer_details",
    "get_price_history",
    "get_search_url",
    "recommend_cars",
    "search_offers",
  ];
  assert(
    JSON.stringify(names) === JSON.stringify(expectedNames),
    `unexpected tool catalog: ${names.join(", ")}`,
  );
  console.log("tools:", names.join(", "));

  const resources = await send("resources/list", {});
  const resourceUris = (resources.result.resources ?? []).map(
    (resource) => resource.uri,
  );
  assert(
    resourceUris.includes("otomoto://health"),
    `health resource is missing: ${resourceUris.join(", ")}`,
  );
  console.log("resources:", resourceUris.join(", "));

  const health = await send("resources/read", { uri: "otomoto://health" });
  const healthPayload = JSON.parse(health.result.contents[0].text);
  assert(healthPayload.status === "ok", "health resource is not ok");
  assert(
    healthPayload.knowledge.records > 0,
    "the curated knowledge base is empty",
  );
  console.log("health:", JSON.stringify(healthPayload.knowledge));

  const insights = await send("tools/call", {
    name: "get_model_insights",
    arguments: { make: "Toyota", model: "Yaris II" },
  });
  assert(
    insights.result?.isError !== true,
    "get_model_insights returned an error",
  );
  const insightStructured = insights.result?.structuredContent;
  assert(
    insightStructured?.ok === true,
    "get_model_insights did not return ok=true",
  );
  assert(
    insightStructured?.matched > 0,
    "get_model_insights returned no curated insight",
  );
  console.log("model insights matched:", insightStructured.matched);

  const history = await send("tools/call", {
    name: "get_price_history",
    arguments: {
      url: "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDSMOKE.html",
    },
  });
  assert(
    history.result?.isError !== true,
    "get_price_history returned an error",
  );
  const historyStructured = history.result?.structuredContent;
  assert(
    historyStructured?.ok === true && historyStructured?.known === false,
    "get_price_history did not report an unobserved listing",
  );
  console.log("price history status:", historyStructured.status);

  const urlResult = await send("tools/call", {
    name: "get_search_url",
    arguments: {
      make: "BMW",
      model: "Seria 3",
      priceMin: 40000,
      priceMax: 90000,
    },
  });
  const urlStructured = urlResult.result?.structuredContent;
  assert(urlResult.result?.isError !== true, "get_search_url returned an error");
  assert(urlStructured?.ok === true, "get_search_url did not return ok=true");
  assert(
    typeof urlStructured?.url === "string" &&
      urlStructured.url.startsWith("https://www.otomoto.pl/"),
    "get_search_url returned an invalid URL",
  );
  console.log("get_search_url:", JSON.stringify(urlStructured));

  const advanced = await send("tools/call", {
    name: "get_search_url",
    arguments: {
      make: "BMW",
      model: "Seria 3",
      country: "Niemcy",
      gearbox: "automatic",
      transmission: "four-wheel-drive",
    },
  });
  const advancedStructured = advanced.result?.structuredContent;
  assert(advanced.result?.isError !== true, "advanced URL call returned an error");
  assert(
    advancedStructured?.ok === true,
    "advanced get_search_url did not return ok=true",
  );
  console.log("advanced get_search_url:", JSON.stringify(advancedStructured));

  const bad = await send("tools/call", {
    name: "get_offer_details",
    arguments: { url: "https://example.com/nope" },
  });
  const badCode = bad.result?.structuredContent?.code;
  assert(bad.result?.isError === true, "invalid URL was not rejected");
  assert(badCode === "INVALID_ARGUMENT", `unexpected invalid URL code: ${badCode}`);
  console.log("invalid url isError:", bad.result?.isError, "| code:", badCode);

  // Node 24 may emit a `node:sqlite` ExperimentalWarning depending on the exact
  // patch release. It spans two lines: the warning and a `--trace-warnings`
  // hint. Both are expected infrastructure noise, not a server fault.
  const isKnownSqliteWarning = (line) =>
    /ExperimentalWarning/i.test(line) && /sqlite/i.test(line);
  const isTraceWarningsHint = (line) =>
    /^\(Use `node --trace-warnings/.test(line);
  const unexpectedStderr = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter(
      (line) => !isKnownSqliteWarning(line) && !isTraceWarningsHint(line),
    )
    .join("\n");
  assert(
    unexpectedStderr === "",
    `unexpected stderr output: ${unexpectedStderr}`,
  );
  console.log("stderr length:", stderr.length);
} finally {
  child.kill();
}
