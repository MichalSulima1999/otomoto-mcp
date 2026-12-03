/**
 * Application error hierarchy.
 *
 * Every error carries a `code`, an MCP-friendly `message`, and optional structured
 * `details` so tool handlers can return useful, non-fabricated diagnostics.
 */

export type ErrorCode =
  | "INVALID_ARGUMENT"
  | "INVALID_URL"
  | "UNSUPPORTED_URL"
  | "SOURCE_BLOCKED"
  | "SOURCE_UNAVAILABLE"
  | "SOURCE_TIMEOUT"
  | "PARSE_FAILURE"
  | "LISTING_NOT_FOUND"
  | "NO_LISTINGS"
  | "RESPONSE_TOO_LARGE"
  | "CACHE_FAILURE"
  | "DATABASE_FAILURE"
  | "INTERNAL";

export interface ErrorDetails {
  source?: string;
  operation?: string;
  httpStatus?: number;
  url?: string;
  reason?: string;
  retryable?: boolean;
  [key: string]: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: ErrorDetails;

  constructor(code: ErrorCode, message: string, details: ErrorDetails = {}) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
  }

  toStructuredError(): StructuredError {
    return {
      code: this.code,
      message: this.message,
      source: this.details.source ?? "Otomoto",
      retryable: this.details.retryable ?? false,
      ...this.details,
    };
  }
}

export interface StructuredError {
  code: ErrorCode;
  message: string;
  source: string;
  retryable: boolean;
  [key: string]: unknown;
}

export class InvalidArgumentError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("INVALID_ARGUMENT", message, { retryable: false, ...details });
  }
}

export class InvalidListingUrlError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("UNSUPPORTED_URL", message, { retryable: false, ...details });
  }
}

/** HTTP 403 / 429 / CAPTCHA / challenge pages. */
export class SourceBlockedError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("SOURCE_BLOCKED", message, { retryable: false, ...details });
  }
}

export class SourceUnavailableError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("SOURCE_UNAVAILABLE", message, { retryable: true, ...details });
  }
}

export class SourceTimeoutError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("SOURCE_TIMEOUT", message, { retryable: true, ...details });
  }
}

export class ParseError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("PARSE_FAILURE", message, { retryable: false, ...details });
  }
}

export class ListingNotFoundError extends AppError {
  constructor(url: string, details: ErrorDetails = {}) {
    super("LISTING_NOT_FOUND", "The listing could not be found on Otomoto.", {
      url,
      retryable: false,
      ...details,
    });
  }
}

/** The structured response exceeded the configured server-side size limit. */
export class ResponseTooLargeError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("RESPONSE_TOO_LARGE", message, { retryable: false, ...details });
  }
}

export class CacheError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("CACHE_FAILURE", message, { retryable: false, ...details });
  }
}

export class DatabaseError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("DATABASE_FAILURE", message, { retryable: false, ...details });
  }
}

export class InternalError extends AppError {
  constructor(message: string, details: ErrorDetails = {}) {
    super("INTERNAL", message, { retryable: false, ...details });
  }
}
