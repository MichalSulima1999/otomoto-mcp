/**
 * Environment-driven configuration with validation and safe defaults.
 *
 * All values are read once at startup. Invalid values fall back to the default and
 * produce a warning through the logger rather than crashing the server.
 */

export interface AppConfig {
  timeoutMs: number;
  minRequestIntervalMs: number;
  requestJitterMs: number;
  maxConcurrentRequests: number;
  maxRetries: number;
  cacheTtlSearchMs: number;
  cacheTtlDetailsMs: number;
  cacheTtlStatsMs: number;
  dbPath: string;
  userAgent: string;
  logLevel: LogLevelName;
  maxListingsPerRequest: number;
  /** Hard cap on the size of one structured MCP response, in bytes. */
  maxResponseBytes: number;
  sourceBaseUrl: string;
}

export type LogLevelName = "ERROR" | "WARN" | "INFO" | "DEBUG";

const DEFAULTS: AppConfig = {
  timeoutMs: 30_000,
  minRequestIntervalMs: 2_000,
  requestJitterMs: 750,
  maxConcurrentRequests: 1,
  maxRetries: 2,
  cacheTtlSearchMs: 5 * 60 * 1000,
  cacheTtlDetailsMs: 15 * 60 * 1000,
  cacheTtlStatsMs: 10 * 60 * 1000,
  dbPath: "data/otomoto.db",
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  logLevel: "INFO",
  maxListingsPerRequest: 200,
  maxResponseBytes: 2_000_000,
  sourceBaseUrl: "https://www.otomoto.pl",
};

const LOG_LEVELS: readonly LogLevelName[] = ["ERROR", "WARN", "INFO", "DEBUG"];

function readNumber(
  name: string,
  fallback: number,
  min: number,
  max: number,
  env: NodeJS.ProcessEnv,
): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    warnInvalid(name, raw, String(fallback));
    return fallback;
  }
  if (parsed < min || parsed > max) {
    warnInvalid(name, raw, `${fallback} (allowed ${min}..${max})`);
    return fallback;
  }
  return Math.trunc(parsed);
}

function readString(
  name: string,
  fallback: string,
  env: NodeJS.ProcessEnv,
): string {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  return raw.trim();
}

let warned = false;
function warnInvalid(name: string, value: string, fallback: string): void {
  if (warned) return;
  warned = true;
  process.stderr.write(
    `[otomoto-mcp] config warning: ${name}=${JSON.stringify(value)} is invalid; using ${fallback}\n`,
  );
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const logLevelRaw = readString(
    "OTOMOTO_MCP_LOG_LEVEL",
    DEFAULTS.logLevel,
    env,
  ).toUpperCase();
  const logLevel = (LOG_LEVELS as readonly string[]).includes(logLevelRaw)
    ? (logLevelRaw as LogLevelName)
    : DEFAULTS.logLevel;

  return {
    timeoutMs: readNumber(
      "OTOMOTO_MCP_TIMEOUT_MS",
      DEFAULTS.timeoutMs,
      1_000,
      300_000,
      env,
    ),
    minRequestIntervalMs: readNumber(
      "OTOMOTO_MCP_MIN_REQUEST_INTERVAL_MS",
      DEFAULTS.minRequestIntervalMs,
      0,
      120_000,
      env,
    ),
    requestJitterMs: readNumber(
      "OTOMOTO_MCP_REQUEST_JITTER_MS",
      DEFAULTS.requestJitterMs,
      0,
      30_000,
      env,
    ),
    maxConcurrentRequests: readNumber(
      "OTOMOTO_MCP_MAX_CONCURRENT_REQUESTS",
      DEFAULTS.maxConcurrentRequests,
      1,
      8,
      env,
    ),
    maxRetries: readNumber(
      "OTOMOTO_MCP_MAX_RETRIES",
      DEFAULTS.maxRetries,
      0,
      5,
      env,
    ),
    cacheTtlSearchMs: readNumber(
      "OTOMOTO_MCP_CACHE_TTL_SEARCH_MS",
      DEFAULTS.cacheTtlSearchMs,
      0,
      24 * 60 * 60 * 1000,
      env,
    ),
    cacheTtlDetailsMs: readNumber(
      "OTOMOTO_MCP_CACHE_TTL_DETAILS_MS",
      DEFAULTS.cacheTtlDetailsMs,
      0,
      24 * 60 * 60 * 1000,
      env,
    ),
    cacheTtlStatsMs: readNumber(
      "OTOMOTO_MCP_CACHE_TTL_STATS_MS",
      DEFAULTS.cacheTtlStatsMs,
      0,
      24 * 60 * 60 * 1000,
      env,
    ),
    dbPath: readString("OTOMOTO_MCP_DB_PATH", DEFAULTS.dbPath, env),
    userAgent: readString("OTOMOTO_MCP_USER_AGENT", DEFAULTS.userAgent, env),
    logLevel,
    maxListingsPerRequest: readNumber(
      "OTOMOTO_MCP_MAX_LISTINGS",
      DEFAULTS.maxListingsPerRequest,
      1,
      1_000,
      env,
    ),
    maxResponseBytes: readNumber(
      "OTOMOTO_MCP_MAX_RESPONSE_BYTES",
      DEFAULTS.maxResponseBytes,
      1_024,
      100_000_000,
      env,
    ),
    sourceBaseUrl: DEFAULTS.sourceBaseUrl,
  };
}

export { DEFAULTS as DEFAULT_CONFIG };
