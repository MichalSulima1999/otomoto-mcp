/**
 * STDIO entry point.
 *
 * stdout is reserved exclusively for MCP protocol messages; every log line goes to
 * stderr via the structured logger.
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config/config.js";
import { Logger, setLogger } from "./utils/logger.js";
import {
  buildServer,
  createContext,
  TOOL_NAMES,
} from "./mcp/register-tools.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = new Logger(config.logLevel);
  setLogger(logger);
  const log = logger.child("server");

  log.info("starting otomoto-mcp", {
    node: process.version,
    logLevel: config.logLevel,
    cacheTtlSearchMs: config.cacheTtlSearchMs,
    minRequestIntervalMs: config.minRequestIntervalMs,
  });

  const ctx = createContext(config, log);
  log.info("database ready", { path: ctx.db.path });

  const server = buildServer(ctx);
  const transport = new StdioServerTransport();

  process.on("SIGINT", () => shutdown(ctx, 130));
  process.on("SIGTERM", () => shutdown(ctx, 143));
  process.on("uncaughtException", (error) => {
    log.error("uncaught exception", {
      message: error instanceof Error ? error.message : String(error),
    });
    shutdown(ctx, 1);
  });
  process.on("unhandledRejection", (reason) => {
    log.error("unhandled rejection", {
      message: reason instanceof Error ? reason.message : String(reason),
    });
  });

  await server.connect(transport);
  log.info("MCP server connected on STDIO", { tools: TOOL_NAMES.length });

  const originalStdoutWrite = process.stdout.write.bind(process.stdout);
  // Safety net: never allow accidental stdout writes from dependencies.
  process.stdout.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => {
    const text =
      typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
    if (isProtocolFrame(text)) {
      return originalStdoutWrite(chunk as string, ...(rest as []));
    }
    process.stderr.write(
      `[otomoto-mcp] suppressed stdout write: ${text.slice(0, 200)}\n`,
    );
    return true;
  }) as typeof process.stdout.write;
}

/**
 * A JSON-RPC frame is a single JSON object carrying a `jsonrpc` member.
 * Only that shape is allowed through to stdout; anything else is a bug.
 */
function isProtocolFrame(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return false;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    return typeof parsed === "object" && parsed !== null && "jsonrpc" in parsed;
  } catch {
    return false;
  }
}

let shuttingDown = false;
function shutdown(ctx: { db: { close(): void } }, code: number): void {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    ctx.db.close();
  } catch {
    // ignore
  }
  process.exit(code);
}

main().catch((error) => {
  const message =
    error instanceof Error
      ? `${error.message}\n${error.stack ?? ""}`
      : String(error);
  process.stderr.write(`[otomoto-mcp] fatal: ${message}\n`);
  process.exit(1);
});
