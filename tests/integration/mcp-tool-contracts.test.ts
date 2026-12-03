import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it } from "vitest";
import { buildServer, createContext } from "../../src/mcp/register-tools.js";
import { DEFAULT_CONFIG, type AppConfig } from "../../src/config/config.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  detailFixture,
  searchFixture,
  sourcePageFixture,
} from "../mocks/fake-http-client.js";

const listingUrl =
  "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDZZZ999.html";

function makeContext(): ReturnType<typeof createContext> & { dir: string } {
  const dir = mkdtempSync(join(tmpdir(), "otomoto-mcp-contract-"));
  const config: AppConfig = {
    ...DEFAULT_CONFIG,
    dbPath: join(dir, "mcp.db"),
    logLevel: "ERROR",
    minRequestIntervalMs: 0,
    requestJitterMs: 0,
  };
  return { ...createContext(config), dir };
}

async function connect(
  ctx: ReturnType<typeof makeContext>,
): Promise<{ client: Client; close: () => Promise<void> }> {
  const server = buildServer(ctx);
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([
    client.connect(clientTransport),
    server.connect(serverTransport),
  ]);
  return { client, close: () => client.close() };
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("MCP tool contracts", () => {
  it("get_price_history returns the documented keys", async () => {
    const ctx = makeContext();
    try {
      const { client, close } = await connect(ctx);
      const result = await client.callTool({
        name: "get_price_history",
        arguments: { url: listingUrl },
      });

      expect(result.isError).toBeFalsy();
      const structured = result.structuredContent as Record<string, unknown>;
      expect(Object.keys(structured).sort()).toEqual([
        "currency",
        "currentPrice",
        "events",
        "firstSeenAt",
        "known",
        "lastSeenAt",
        "note",
        "ok",
        "priceChanges",
        "status",
        "url",
      ]);
      expect(structured.ok).toBe(true);
      expect(structured.status).toBe("unknown");
      await close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("get_market_position returns the documented keys", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const body = url.includes("/oferta/")
        ? detailFixture()
        : sourcePageFixture(1, 64, 32);
      return new Response(body, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }) as typeof fetch;

    const ctx = makeContext();
    try {
      const { client, close } = await connect(ctx);
      const result = await client.callTool({
        name: "get_market_position",
        arguments: { url: listingUrl },
      });

      expect(result.isError).toBeFalsy();
      const structured = result.structuredContent as Record<string, unknown>;
      expect(Object.keys(structured).sort()).toEqual([
        "cohort",
        "confidence",
        "listing",
        "ok",
        "price",
        "retrievedAt",
        "warnings",
      ]);
      const cohort = structured.cohort as Record<string, unknown>;
      expect(Object.keys(cohort).sort()).toEqual([
        "appliedFilters",
        "definition",
        "missingFields",
        "pricedSampleSize",
        "sampleSize",
        "sourceRequests",
        "sourceTotalCount",
      ]);
      await close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("enrich_offers returns one result per URL", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("IDGONE")) {
        return new Response("not found", { status: 404 });
      }
      return new Response(detailFixture(), {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }) as typeof fetch;

    const ctx = makeContext();
    try {
      const { client, close } = await connect(ctx);
      const result = await client.callTool({
        name: "enrich_offers",
        arguments: {
          urls: [
            listingUrl,
            "https://www.otomoto.pl/osobowe/oferta/missing-IDGONE.html",
          ],
        },
      });

      expect(result.isError).toBeFalsy();
      const structured = result.structuredContent as {
        ok: boolean;
        results: Array<{ ok: boolean; url: string }>;
        succeeded: number;
        failed: number;
        budget: { maxUrls: number; requested: number; detailRequests: number };
      };
      expect(structured.ok).toBe(true);
      expect(structured.results).toHaveLength(2);
      expect(structured.succeeded).toBe(1);
      expect(structured.failed).toBe(1);
      expect(structured.budget.requested).toBe(2);
      await close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("get_model_insights returns cited claims", async () => {
    const ctx = makeContext();
    try {
      const { client, close } = await connect(ctx);
      const result = await client.callTool({
        name: "get_model_insights",
        arguments: { make: "Toyota", model: "Yaris II" },
      });

      expect(result.isError).toBeFalsy();
      const structured = result.structuredContent as {
        ok: boolean;
        matched: number;
        insights: Array<{ sourceUrl: string; accessedAt: string }>;
        sources: unknown[];
        coverage: Record<string, number>;
        note: string;
        warnings: string[];
      };
      expect(structured.ok).toBe(true);
      expect(structured.matched).toBeGreaterThan(0);
      expect(structured.insights.length).toBe(structured.matched);
      for (const insight of structured.insights) {
        expect(insight.sourceUrl).toMatch(/^https:\/\//);
        expect(insight.accessedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
      expect(structured.sources.length).toBeGreaterThan(0);
      await close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("recommend_cars returns the documented keys", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/oferta/")) {
        return new Response(detailFixture(), {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      return new Response(searchFixture(), {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }) as typeof fetch;

    const ctx = makeContext();
    try {
      const { client, close } = await connect(ctx);
      const result = await client.callTool({
        name: "recommend_cars",
        arguments: {
          filters: { make: "Toyota", model: "Corolla" },
          preferences: { maxPrice: 100000, limit: 2 },
        },
      });

      expect(result.isError).toBeFalsy();
      const structured = result.structuredContent as Record<string, unknown>;
      expect(Object.keys(structured).sort()).toEqual([
        "budget",
        "cohort",
        "ok",
        "preferences",
        "recommendations",
        "retrievedAt",
        "skipped",
        "warnings",
        "weights",
      ]);
      const skipped = structured.skipped as Record<string, unknown>;
      expect(Object.keys(skipped).sort()).toEqual([
        "count",
        "droppedByCut",
        "reasons",
      ]);
      await close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("keeps an invalid weight override out of the call and reports it", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/oferta/")) {
        return new Response(detailFixture(), {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      return new Response(searchFixture(), {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }) as typeof fetch;

    const ctx = makeContext();
    try {
      const { client, close } = await connect(ctx);
      const result = await client.callTool({
        name: "recommend_cars",
        arguments: {
          filters: { make: "Toyota", model: "Corolla" },
          preferences: { limit: 1, weights: { price: -1 } },
        },
      });

      // The call itself succeeds: the invalid override is ignored and reported.
      expect(result.isError).toBeFalsy();
      const structured = result.structuredContent as {
        ok: boolean;
        weights: Record<string, number>;
        warnings: string[];
      };
      expect(structured.ok).toBe(true);
      expect(structured.weights.price).toBe(0.3);
      expect(structured.warnings.join(" ")).toContain("Ignored invalid");
      await close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("applies the response size limit to every tool", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/oferta/")) {
        return new Response(detailFixture(), {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      return new Response(sourcePageFixture(1, 64, 32), {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }) as typeof fetch;

    const dir = mkdtempSync(join(tmpdir(), "otomoto-mcp-contract-"));
    const config: AppConfig = {
      ...DEFAULT_CONFIG,
      dbPath: join(dir, "mcp.db"),
      logLevel: "ERROR",
      minRequestIntervalMs: 0,
      requestJitterMs: 0,
      maxResponseBytes: 1024,
    };
    const ctx = { ...createContext(config), dir };
    try {
      const { client, close } = await connect(ctx);
      for (const call of [
        {
          name: "search_offers",
          arguments: { make: "Toyota", model: "Corolla" },
        },
        {
          name: "recommend_cars",
          arguments: {
            filters: { make: "Toyota", model: "Corolla" },
            preferences: { limit: 2 },
          },
        },
      ]) {
        const result = await client.callTool(call);

        expect(result.isError, call.name).toBe(true);
        const structured = result.structuredContent as {
          ok: boolean;
          code: string;
          bytes?: number;
          limit?: number;
        };
        expect(structured.ok, call.name).toBe(false);
        expect(structured.code, call.name).toBe("RESPONSE_TOO_LARGE");
        expect(structured.limit, call.name).toBe(1024);
        expect(structured.bytes, call.name).toBeGreaterThan(1024);
      }
      await close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("rejects a response that exceeds the configured size limit", async () => {
    const dir = mkdtempSync(join(tmpdir(), "otomoto-mcp-contract-"));
    const config: AppConfig = {
      ...DEFAULT_CONFIG,
      dbPath: join(dir, "mcp.db"),
      logLevel: "ERROR",
      minRequestIntervalMs: 0,
      requestJitterMs: 0,
      maxResponseBytes: 1024,
    };
    const ctx = { ...createContext(config), dir };
    try {
      const { client, close } = await connect(ctx);
      const result = await client.callTool({
        name: "get_model_insights",
        arguments: { make: "Toyota", model: "Yaris II" },
      });

      expect(result.isError).toBe(true);
      const structured = result.structuredContent as {
        ok: boolean;
        code: string;
        bytes?: number;
        limit?: number;
      };
      expect(structured.ok).toBe(false);
      expect(structured.code).toBe("RESPONSE_TOO_LARGE");
      expect(structured.limit).toBe(1024);
      expect(structured.bytes).toBeGreaterThan(1024);
      await close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("rejects a batch that exceeds the URL budget at the schema boundary", async () => {
    const ctx = makeContext();
    try {
      const { client, close } = await connect(ctx);
      const urls = Array.from(
        { length: 11 },
        (_, index) =>
          `https://www.otomoto.pl/osobowe/oferta/offer-${index}-ID${index}.html`,
      );
      const result = await client.callTool({
        name: "enrich_offers",
        arguments: { urls },
      });

      // The advertised input schema rejects the batch before the handler runs,
      // so the SDK returns a text-only error result.
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toBeUndefined();
      expect((result.content[0] as { text: string }).text).toContain("urls");
      await close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });
});
