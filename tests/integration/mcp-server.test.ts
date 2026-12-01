import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { buildServer, createContext } from "../../src/mcp/register-tools.js";
import { DEFAULT_CONFIG, type AppConfig } from "../../src/config/config.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { searchFixture } from "../mocks/fake-http-client.js";

function makeContext(): ReturnType<typeof createContext> & { dir: string } {
  const dir = mkdtempSync(join(tmpdir(), "otomoto-mcp-mcp-"));
  const config: AppConfig = {
    ...DEFAULT_CONFIG,
    dbPath: join(dir, "mcp.db"),
    logLevel: "ERROR",
    minRequestIntervalMs: 0,
  };
  return { ...createContext(config), dir };
}

describe("MCP server", () => {
  it("exposes exactly the expected tools", async () => {
    const ctx = makeContext();
    try {
      const server = buildServer(ctx);
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "test", version: "1.0.0" });
      await Promise.all([
        client.connect(clientTransport),
        server.connect(serverTransport),
      ]);

      const { tools } = await client.listTools();
      const names = tools.map((t) => t.name).sort();
      expect(names).toEqual([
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
      ]);

      for (const tool of tools) {
        expect(tool.description, `${tool.name} has a description`).toBeTruthy();
        expect(
          tool.inputSchema,
          `${tool.name} has an input schema`,
        ).toBeTruthy();
        expect(tool.inputSchema.type).toBe("object");
        expect(
          tool.annotations?.readOnlyHint,
          `${tool.name} is annotated read-only`,
        ).toBe(true);
      }

      await client.close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("exposes the health resource", async () => {
    const ctx = makeContext();
    try {
      const server = buildServer(ctx);
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "test", version: "1.0.0" });
      await Promise.all([
        client.connect(clientTransport),
        server.connect(serverTransport),
      ]);

      const { resources } = await client.listResources();
      expect(resources.map((resource) => resource.uri)).toContain(
        "otomoto://health",
      );

      const health = await client.readResource({ uri: "otomoto://health" });
      const payload = JSON.parse(
        (health.contents[0] as { text: string }).text,
      ) as {
        status: string;
        server: { version: string };
        knowledge: { records: number; loadErrors: number };
        limits: { timeoutMs: number };
      };
      expect(payload.status).toBe("ok");
      expect(payload.server.version).toBe("1.0.0");
      expect(payload.knowledge.records).toBeGreaterThan(0);
      expect(payload.knowledge.loadErrors).toBe(0);
      expect(payload.limits.timeoutMs).toBeGreaterThan(0);

      await client.close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("get_search_url returns a valid URL without any network access", async () => {
    const ctx = makeContext();
    try {
      const server = buildServer(ctx);
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "test", version: "1.0.0" });
      await Promise.all([
        client.connect(clientTransport),
        server.connect(serverTransport),
      ]);

      const result = await client.callTool({
        name: "get_search_url",
        arguments: { make: "BMW", model: "Seria 3", priceMax: 100000 },
      });

      expect(result.isError).toBeFalsy();
      const structured = result.structuredContent as {
        url: string;
        appliedFilters: unknown[];
      };
      expect(structured.url).toBe(
        "https://www.otomoto.pl/osobowe/bmw/seria-3?search%5Bfilter_float_price%3Ato%5D=100000",
      );
      expect(result.content[0]).toMatchObject({ type: "text" });

      await client.close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("propagates forceRefresh for search_offers while preserving normal cache hits", async () => {
    const originalFetch = globalThis.fetch;
    const requests: string[] = [];
    let ctx: ReturnType<typeof makeContext> | undefined;
    let client: Client | undefined;

    try {
      globalThis.fetch = (async (input: string | URL | Request) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        requests.push(url);
        return new Response(searchFixture(), {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }) as typeof fetch;

      ctx = makeContext();
      const server = buildServer(ctx);
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      client = new Client({ name: "test", version: "1.0.0" });
      await Promise.all([
        client.connect(clientTransport),
        server.connect(serverTransport),
      ]);

      const arguments_ = { make: "Toyota", pageSize: 1 };
      const first = await client.callTool({
        name: "search_offers",
        arguments: arguments_,
      });
      const refreshed = await client.callTool({
        name: "search_offers",
        arguments: { ...arguments_, forceRefresh: true },
      });
      const cached = await client.callTool({
        name: "search_offers",
        arguments: arguments_,
      });

      expect(first.isError).toBeFalsy();
      expect((first.structuredContent as { cached: boolean }).cached).toBe(
        false,
      );
      expect(refreshed.isError).toBeFalsy();
      expect((refreshed.structuredContent as { cached: boolean }).cached).toBe(
        false,
      );
      expect(cached.isError).toBeFalsy();
      expect((cached.structuredContent as { cached: boolean }).cached).toBe(
        true,
      );
      expect(requests).toHaveLength(2);
    } finally {
      globalThis.fetch = originalFetch;
      try {
        await client?.close();
      } finally {
        if (ctx) {
          ctx.db.close();
          rmSync(ctx.dir, { recursive: true, force: true });
        }
      }
    }
  });

  it("builds a Lublin radius URL through the MCP schema", async () => {
    const ctx = makeContext();
    try {
      const server = buildServer(ctx);
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "test", version: "1.0.0" });
      await Promise.all([
        client.connect(clientTransport),
        server.connect(serverTransport),
      ]);

      const result = await client.callTool({
        name: "get_search_url",
        arguments: {
          make: "Mazda",
          model: "MX-5",
          priceMax: 30000,
          city: "Lublin",
          radiusKm: 100,
        },
      });

      expect(result.isError).toBeFalsy();
      const structured = result.structuredContent as {
        url: string;
        urls: string[];
      };
      expect(new URL(structured.url).pathname).toBe(
        "/osobowe/mazda/mx-5/miasto_lublin",
      );
      expect(new URL(structured.url).searchParams.get("search[dist]")).toBe(
        "100",
      );
      expect(structured.urls).toHaveLength(1);

      await client.close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("rejects invalid arguments through the schema", async () => {
    const ctx = makeContext();
    try {
      const server = buildServer(ctx);
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "test", version: "1.0.0" });
      await Promise.all([
        client.connect(clientTransport),
        server.connect(serverTransport),
      ]);

      const result = await client.callTool({
        name: "search_offers",
        arguments: { pageSize: 500 },
      });

      // The SDK converts Zod validation failures into an MCP error result.
      expect(result.isError).toBe(true);
      expect((result.content[0] as { text: string }).text).toContain(
        "pageSize",
      );

      await client.close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });

  it("returns a structured error for an invalid listing URL instead of crashing", async () => {
    const ctx = makeContext();
    try {
      const server = buildServer(ctx);
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "test", version: "1.0.0" });
      await Promise.all([
        client.connect(clientTransport),
        server.connect(serverTransport),
      ]);

      const result = await client.callTool({
        name: "get_offer_details",
        arguments: { url: "https://example.com/not-otomoto" },
      });

      expect(result.isError).toBe(true);
      const structured = result.structuredContent as {
        ok: boolean;
        code: string;
        retryable: boolean;
      };
      expect(structured.ok).toBe(false);
      expect(structured.retryable).toBe(false);
      expect(typeof structured.code).toBe("string");

      await client.close();
    } finally {
      ctx.db.close();
      rmSync(ctx.dir, { recursive: true, force: true });
    }
  });
});
