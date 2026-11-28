/**
 * Test doubles for the Otomoto HTTP client.
 *
 * Tests never touch the network: `FakeHttpClient` implements just the `get()`
 * surface the services depend on, and the rate limiter is configured with zero
 * spacing so suites stay fast and deterministic.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import type { HttpResponse } from "../../src/otomoto/client.js";
import {
  SourceBlockedError,
  SourceTimeoutError,
  SourceUnavailableError,
} from "../../src/errors/application-errors.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (path: string): string =>
  readFileSync(join(here, "..", "fixtures", path), "utf8");

export interface FakeRoute {
  /** Substring matched against the requested URL. */
  match: string;
  body?: string;
  status?: number;
  headers?: Record<string, string>;
  error?: Error;
}

export class FakeHttpClient {
  readonly requests: string[] = [];
  private readonly routes: FakeRoute[];

  constructor(routes: FakeRoute[]) {
    this.routes = routes;
  }

  async get(url: string): Promise<HttpResponse> {
    this.requests.push(url);
    for (const route of this.routes) {
      if (!url.includes(route.match)) continue;
      if (route.error) throw route.error;
      const status = route.status ?? 200;
      return {
        status,
        ok: status >= 200 && status < 300,
        url,
        body: route.body ?? "",
        headers: new Headers(route.headers ?? {}),
      };
    }
    throw new Error(`No fake route registered for ${url}`);
  }
}

export function searchFixture(): string {
  return fixture("search/search-valid.html");
}

export function realSearchFixture(): string {
  return fixture("search-results-bmw-seria-3.html");
}

/** Deterministic 32-row Otomoto-shaped source page for pagination tests. */
export function sourcePageFixture(
  page: number,
  total = 64,
  count = 32,
): string {
  const edges = Array.from({ length: count }, (_, index) => ({
    node: {
      id: `${page}-${index}`,
      title: `Listing ${page}-${index}`,
      url: `https://www.otomoto.pl/osobowe/oferta/test-${page}-${index}-ID${page}${index}.html`,
      location: {
        city: { name: "Test City" },
        region: { name: "Test Region" },
      },
      price: {
        amount: { value: String(10000 + index), currencyCode: "PLN" },
        labels: [],
      },
      parameters: [
        { key: "make", displayValue: "Toyota", value: "toyota" },
        { key: "model", displayValue: "Corolla", value: "corolla" },
        { key: "year", displayValue: "2020", value: "2020" },
        { key: "mileage", displayValue: "100 000 km", value: "100000" },
      ],
      seller: { __typename: "PrivateSeller" },
    },
  }));
  const advertSearch = {
    url: "https://www.otomoto.pl/osobowe/toyota/corolla",
    totalCount: total,
    pageInfo: { pageSize: 32, currentOffset: (page - 1) * 32 },
    appliedFilters: [],
    edges,
  };
  const payload = {
    props: {
      pageProps: {
        urqlState: { "1": { data: JSON.stringify({ advertSearch }) } },
      },
    },
  };
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(payload)}</script>`;
}

export function detailFixture(): string {
  return fixture("detail/detail-valid.html");
}

export function realDetailFixture(): string {
  return fixture("detail-bmw-seria-3.html");
}

export const fixtures = {
  searchFixture,
  realSearchFixture,
  detailFixture,
  realDetailFixture,
};

export const errors = {
  SourceBlockedError,
  SourceTimeoutError,
  SourceUnavailableError,
};
