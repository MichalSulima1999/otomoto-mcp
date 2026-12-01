/**
 * Live end-to-end workflow against Otomoto using the built server.
 *
 * Unlike `live-smoke.mjs` (one request per tool) this script drives a full
 * buyer workflow over the real MCP protocol:
 *
 *   search -> details -> market position -> model insights -> recommendations
 *          -> batch enrichment -> comparison -> price history
 *
 * It spawns a fresh `dist/index.js`, so it always exercises the current build
 * (a long-lived MCP client keeps serving the code it started with).
 *
 * Opt-in only; never runs in CI. It honours the server's own rate limiter and
 * retry policy, so it stays within the access policy in `docs/DATA_SOURCE.md`.
 *
 * Usage:
 *   node scripts/live-workflow.mjs [--city Lublin] [--radius 100]
 *        [--max-price 30000] [--fuel petrol] [--limit 5] [--db .tmp-live/workflow.db]
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const serverPath = join(here, "..", "dist", "index.js");

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[index + 1];
    if (next === undefined || next.startsWith("--")) {
      args[key] = "true";
    } else {
      args[key] = next;
      index += 1;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const options = {
  city: args.city ?? "Lublin",
  radiusKm: Number(args.radius ?? 100),
  maxPrice: Number(args["max-price"] ?? 30000),
  fuelType: args.fuel ?? "petrol",
  limit: Number(args.limit ?? 5),
  dbPath: args.db ?? join(here, "..", ".tmp-live", "workflow.db"),
};

const child = spawn(process.execPath, [serverPath], {
  stdio: ["pipe", "pipe", "pipe"],
  env: {
    ...process.env,
    OTOMOTO_MCP_DB_PATH: options.dbPath,
    OTOMOTO_MCP_LOG_LEVEL: "ERROR",
  },
});

let buffer = "";
const pending = new Map();
let stderr = "";
child.stderr.on("data", (chunk) => (stderr += chunk.toString()));
child.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  let index;
  while ((index = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    try {
      const message = JSON.parse(line);
      if (message.id !== undefined && pending.has(message.id)) {
        pending.get(message.id)(message);
        pending.delete(message.id);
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
    setTimeout(() => reject(new Error(`timeout: ${method}`)), 180000).unref();
  });
}
function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}
async function callTool(name, args) {
  const response = await send("tools/call", { name, arguments: args });
  const structured = response.result?.structuredContent;
  if (response.result?.isError) {
    throw new Error(
      `${name} failed: ${JSON.stringify(structured ?? response.result)}`,
    );
  }
  return structured ?? {};
}
function log(message) {
  process.stderr.write(`${message}\n`);
}

try {
  await send("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "live-workflow", version: "1.0.0" },
  });
  notify("notifications/initialized", {});

  const filters = {
    city: options.city,
    radiusKm: options.radiusKm,
    priceMax: options.maxPrice,
    fuelType: options.fuelType,
    condition: "used",
  };
  log(`search: ${JSON.stringify(filters)}`);
  const search = await callTool("search_offers", {
    ...filters,
    pageSize: 20,
    sortBy: "price",
    sortOrder: "asc",
  });
  log(
    `  total=${search.sourceTotalCount} returned=${search.listings?.length} partial=${search.partial}`,
  );

  const candidate = search.listings?.[0];
  if (!candidate) throw new Error("the search returned no listing");

  log(`details: ${candidate.url}`);
  const details = await callTool("get_offer_details", {
    url: candidate.url,
    forceRefresh: true,
  });
  const listing = details.listing ?? {};
  log(
    `  ${listing.title} | ${listing.price} PLN | ${listing.year} | ${listing.mileage} km | ${listing.location} | ${listing.sellerType} | damaged=${listing.damaged} noAccident=${listing.noAccident}`,
  );
  for (const warning of details.warnings ?? []) log(`  warning: ${warning}`);

  log(`market position: ${candidate.url}`);
  const market = await callTool("get_market_position", { url: candidate.url });
  log(
    `  cohort=${market.cohort?.sampleSize} priced=${market.cohort?.pricedSampleSize} percentile=${market.price?.percentile} rating=${market.price?.rating} confidence=${market.confidence}`,
  );

  if (listing.make && listing.model) {
    log(`model insights: ${listing.make} ${listing.model}`);
    const insights = await callTool("get_model_insights", {
      make: listing.make,
      model: listing.model,
    });
    log(`  matched=${insights.matched}`);
    for (const insight of insights.insights ?? []) {
      log(`  [${insight.category}] ${insight.publisher} ${insight.accessedAt}`);
    }
  }

  log("recommendations:");
  const recommendations = await callTool("recommend_cars", {
    filters,
    preferences: {
      maxPrice: options.maxPrice,
      limit: options.limit,
      enrich: true,
    },
  });
  for (const item of recommendations.recommendations ?? []) {
    log(
      `  #${item.rank} ${item.listing?.title} | ${item.listing?.price} PLN | ${item.listing?.year} | ${item.listing?.mileage} km | ${item.listing?.location} | score=${item.score?.total} | risks=${item.risks?.length ?? 0}`,
    );
  }
  log(
    `  cohort=${recommendations.cohort?.sampleSize} median=${recommendations.cohort?.medianPrice} budget=${JSON.stringify(recommendations.budget)}`,
  );

  const shortlist = (recommendations.recommendations ?? [])
    .slice(0, 10)
    .map((item) => item.listing?.url)
    .filter(Boolean);
  if (shortlist.length >= 2) {
    log(`enrich_offers: ${shortlist.length} urls`);
    const enriched = await callTool("enrich_offers", { urls: shortlist });
    log(
      `  succeeded=${enriched.succeeded} failed=${enriched.failed} budget=${JSON.stringify(enriched.budget)}`,
    );

    log(`compare_offers: ${shortlist.length} urls`);
    const comparison = await callTool("compare_offers", { urls: shortlist });
    log(
      `  listings=${comparison.listings?.length ?? "?"} fields=${comparison.fields?.length ?? "?"} missingData=${comparison.missingData?.length ?? "?"}`,
    );
  }

  log(`price history: ${candidate.url}`);
  const history = await callTool("get_price_history", { url: candidate.url });
  log(
    `  known=${history.known} status=${history.status} priceChanges=${history.priceChanges} events=${history.events?.length}`,
  );

  process.stdout.write(
    `${JSON.stringify(
      {
        ok: true,
        filters,
        retrievedAt: search.retrievedAt,
        subject: {
          url: candidate.url,
          title: listing.title,
          price: listing.price,
          damaged: listing.damaged ?? null,
          noAccident: listing.noAccident ?? null,
        },
        market: {
          sampleSize: market.cohort?.sampleSize,
          percentile: market.price?.percentile,
          rating: market.price?.rating,
          confidence: market.confidence,
        },
        recommendations: (recommendations.recommendations ?? []).map(
          (item) => ({
            rank: item.rank,
            title: item.listing?.title,
            price: item.listing?.price,
            url: item.listing?.url,
            total: item.score?.total,
            risks: item.risks?.length ?? 0,
          }),
        ),
        history: {
          known: history.known,
          status: history.status,
          events: history.events?.length ?? 0,
        },
      },
      null,
      2,
    )}\n`,
  );
} catch (error) {
  log(
    `live workflow failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
} finally {
  if (stderr.trim()) {
    log(`server stderr: ${stderr.trim().split("\n").slice(0, 5).join(" | ")}`);
  }
  child.kill();
}
