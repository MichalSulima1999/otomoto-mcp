/**
 * Structured logger. Writes only to stderr so stdout stays reserved for the MCP
 * STDIO protocol.
 */

import type { LogLevelName } from "../config/config.js";

const LEVEL_WEIGHT: Record<LogLevelName, number> = {
  ERROR: 0,
  WARN: 1,
  INFO: 2,
  DEBUG: 3,
};

export interface LogFields {
  [key: string]: unknown;
}

export type LogSink = (line: string) => void;

const defaultSink: LogSink = (line) => {
  process.stderr.write(`${line}\n`);
};

export class Logger {
  private readonly level: LogLevelName;
  private readonly sink: LogSink;

  constructor(level: LogLevelName = "INFO", sink: LogSink = defaultSink) {
    this.level = level;
    this.sink = sink;
  }

  child(scope: string): ScopedLogger {
    return new ScopedLogger(this, scope);
  }

  log(level: LogLevelName, message: string, fields: LogFields = {}): void {
    if (LEVEL_WEIGHT[level] > LEVEL_WEIGHT[this.level]) return;
    this.write(level, "", message, fields);
  }

  write(
    level: LogLevelName,
    scope: string,
    message: string,
    fields: LogFields = {},
  ): void {
    if (LEVEL_WEIGHT[level] > LEVEL_WEIGHT[this.level]) return;
    const time = new Date().toISOString();
    const scopePart = scope ? `[${scope}]` : "";
    const fieldsPart =
      Object.keys(fields).length > 0 ? ` ${safeJson(fields)}` : "";
    this.sink(
      `${time} ${level.padEnd(5)} ${scopePart} ${message}${fieldsPart}`,
    );
  }

  error(message: string, fields?: LogFields): void {
    this.log("ERROR", message, fields);
  }
  warn(message: string, fields?: LogFields): void {
    this.log("WARN", message, fields);
  }
  info(message: string, fields?: LogFields): void {
    this.log("INFO", message, fields);
  }
  debug(message: string, fields?: LogFields): void {
    this.log("DEBUG", message, fields);
  }
}

export class ScopedLogger {
  constructor(
    private readonly parent: Logger,
    private readonly scope: string,
  ) {}

  child(scope: string): ScopedLogger {
    return new ScopedLogger(this.parent, `${this.scope}:${scope}`);
  }

  error(message: string, fields?: LogFields): void {
    this.parent.write("ERROR", this.scope, message, fields);
  }
  warn(message: string, fields?: LogFields): void {
    this.parent.write("WARN", this.scope, message, fields);
  }
  info(message: string, fields?: LogFields): void {
    this.parent.write("INFO", this.scope, message, fields);
  }
  debug(message: string, fields?: LogFields): void {
    this.parent.write("DEBUG", this.scope, message, fields);
  }
}

/**
 * Serialises log fields safely: never dumps full HTML, headers, cookies or secrets.
 * Truncates long strings so a single log line cannot explode.
 */
function safeJson(fields: LogFields): string {
  const redacted: LogFields = {};
  for (const [key, value] of Object.entries(fields)) {
    redacted[key] = redact(key, value);
  }
  try {
    return JSON.stringify(redacted);
  } catch {
    return '"<unserialisable>"';
  }
}

const SECRET_KEYS =
  /cookie|authorization|token|secret|password|api[-_]?key|session/i;

function redact(key: string, value: unknown): unknown {
  if (SECRET_KEYS.test(key)) return "[redacted]";
  if (typeof value === "string")
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  if (value instanceof Error)
    return { name: value.name, message: value.message };
  if (Array.isArray(value))
    return value.slice(0, 20).map((v) => (typeof v === "string" ? v : "[…]"));
  if (value && typeof value === "object") return "[object]";
  return value;
}

let sharedLogger: Logger | undefined;

export function getLogger(): Logger {
  sharedLogger ??= new Logger();
  return sharedLogger;
}

export function setLogger(logger: Logger): void {
  sharedLogger = logger;
}
