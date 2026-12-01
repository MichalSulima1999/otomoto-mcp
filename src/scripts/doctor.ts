/**
 * Diagnostic command: prints environment, configuration and storage health.
 *
 * Run with: npm run doctor
 * Pass `--live` to also perform a single low-impact request to Otomoto.
 */

import { loadConfig } from "../config/config.js";
import { Logger } from "../utils/logger.js";
import { type Database } from "../storage/database.js";
import { OtomotoHttpClient } from "../otomoto/client.js";
import { UrlBuilder } from "../otomoto/url-builder.js";
import {
  buildServer,
  createContext,
  TOOL_NAMES,
} from "../mcp/register-tools.js";

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

async function main(): Promise<void> {
  const checks: Check[] = [];
  const config = loadConfig();

  const major = Number(process.versions.node.split(".")[0]);
  checks.push({
    name: "Node.js version",
    ok: major >= 24,
    detail: `${process.version} (requires >= 24)`,
  });

  checks.push({
    name: "Configuration",
    ok: config.timeoutMs > 0 && config.minRequestIntervalMs >= 0,
    detail: `timeout=${config.timeoutMs}ms, minInterval=${config.minRequestIntervalMs}ms, logLevel=${config.logLevel}, db=${config.dbPath}`,
  });

  const logger = new Logger(config.logLevel).child("doctor");
  let db: Database | undefined;
  try {
    const ctx = createContext(config, logger);
    db = ctx.db;
    ctx.db.prepare("SELECT 1").get();
    checks.push({
      name: "SQLite database",
      ok: true,
      detail: `${ctx.db.path} (${ctx.db.sizeBytes} bytes)`,
    });

    const server = buildServer(ctx);
    checks.push({
      name: "MCP server",
      ok: !!server,
      detail: `server constructed with ${TOOL_NAMES.length} tools registered (${TOOL_NAMES.join(", ")})`,
    });
  } catch (error) {
    checks.push({
      name: "SQLite database",
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    });
  } finally {
    db?.close();
  }

  if (process.argv.includes("--live")) {
    const http = new OtomotoHttpClient(config, logger.child("live"));
    const urlBuilder = new UrlBuilder({ baseUrl: config.sourceBaseUrl });
    const { url } = urlBuilder.build({
      make: "bmw",
      model: "seria-3",
      pageSize: 5,
    });
    try {
      const response = await http.get(url);
      checks.push({
        name: "Live Otomoto request",
        ok: response.ok,
        detail: `HTTP ${response.status}, ${response.body.length} bytes — ${url}`,
      });
    } catch (error) {
      checks.push({
        name: "Live Otomoto request",
        ok: false,
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const width = Math.max(...checks.map((c) => c.name.length));
  for (const check of checks) {
    process.stdout.write(
      `${check.ok ? "PASS" : "FAIL"}  ${check.name.padEnd(width)}  ${check.detail}\n`,
    );
  }

  const failed = checks.filter((c) => !c.ok).length;
  process.exitCode = failed > 0 ? 1 : 0;
}

main().catch((error) => {
  process.stderr.write(
    `doctor failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
