import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/config.js";
import { DEFAULT_CONFIG } from "../../src/config/config.js";

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe("loadConfig", () => {
  it("uses safe defaults when no environment variables are set", () => {
    const env: NodeJS.ProcessEnv = {};
    const config = loadConfig(env);
    expect(config.timeoutMs).toBe(DEFAULT_CONFIG.timeoutMs);
    expect(config.minRequestIntervalMs).toBe(
      DEFAULT_CONFIG.minRequestIntervalMs,
    );
    expect(config.maxRetries).toBe(DEFAULT_CONFIG.maxRetries);
    expect(config.cacheTtlSearchMs).toBe(DEFAULT_CONFIG.cacheTtlSearchMs);
    expect(config.dbPath).toBe(DEFAULT_CONFIG.dbPath);
    expect(config.logLevel).toBe("INFO");
  });

  it("reads numeric environment variables", () => {
    const config = loadConfig({
      OTOMOTO_MCP_TIMEOUT_MS: "5000",
      OTOMOTO_MCP_MIN_REQUEST_INTERVAL_MS: "500",
      OTOMOTO_MCP_CACHE_TTL_SEARCH_MS: "1000",
      OTOMOTO_MCP_DB_PATH: "custom/path.db",
    });
    expect(config.timeoutMs).toBe(5000);
    expect(config.minRequestIntervalMs).toBe(500);
    expect(config.cacheTtlSearchMs).toBe(1000);
    expect(config.dbPath).toBe("custom/path.db");
  });

  it("falls back to defaults for invalid numbers", () => {
    const config = loadConfig({ OTOMOTO_MCP_TIMEOUT_MS: "not-a-number" });
    expect(config.timeoutMs).toBe(DEFAULT_CONFIG.timeoutMs);
  });

  it("falls back to defaults for out-of-range values", () => {
    const config = loadConfig({ OTOMOTO_MCP_MAX_RETRIES: "999" });
    expect(config.maxRetries).toBe(DEFAULT_CONFIG.maxRetries);
  });

  it("accepts a valid user agent", () => {
    const config = loadConfig({ OTOMOTO_MCP_USER_AGENT: "MyAgent/1.0" });
    expect(config.userAgent).toBe("MyAgent/1.0");
  });

  it("normalises the log level", () => {
    expect(loadConfig({ OTOMOTO_MCP_LOG_LEVEL: "debug" }).logLevel).toBe(
      "DEBUG",
    );
    expect(loadConfig({ OTOMOTO_MCP_LOG_LEVEL: "nonsense" }).logLevel).toBe(
      "INFO",
    );
  });
});
