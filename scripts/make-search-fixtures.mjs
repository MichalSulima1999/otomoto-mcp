import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, "search");

// Minimal synthetic search page: Next.js payload with two offers plus one duplicate URL.
const synthetic = `<!DOCTYPE html><html lang="pl"><head>
<script id="listing-json-ld" type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Webpage",
  mainEntity: {
    "@type": "OfferCatalog",
    itemListElement: [
      {
        "@type": "Offer",
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: "40000",
          priceCurrency: "PLN",
        },
        itemOffered: {
          "@type": "Car",
          name: "Toyota Corolla 1.8 Hybrid",
          brand: "Toyota",
          fuelType: "Hybrid",
          mileageFromOdometer: {
            "@type": "QuantitativeValue",
            unitCode: "KMT",
            value: "120000",
          },
        },
      },
    ],
  },
})}<\/script>
<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
  props: {
    pageProps: {
      urqlState: {
        1: {
          hasNext: true,
          data: JSON.stringify({
            advertSearch: {
              url: "https://www.otomoto.pl/osobowe/toyota/corolla",
              sortedBy: "relevance_web",
              totalCount: 1234,
              pageInfo: { pageSize: 32, currentOffset: 0 },
              appliedFilters: [
                {
                  name: "filter_enum_make",
                  value: "toyota",
                  labels: ["Toyota"],
                },
                {
                  name: "filter_enum_model",
                  value: "corolla",
                  labels: ["Corolla"],
                },
                { name: "filter_float_price:to", value: "60000" },
              ],
              edges: [
                {
                  node: {
                    id: "111",
                    title: "Toyota Corolla 1.8 Hybrid Comfort",
                    createdAt: "2026-10-01T10:00:00Z",
                    url: "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDAAA111.html",
                    location: {
                      city: { name: "Kraków" },
                      region: { name: "Małopolskie" },
                    },
                    thumbnail: {
                      x1: "https://img.example/1.jpg",
                      x2: "https://img.example/1@2x.jpg",
                    },
                    price: {
                      amount: { value: "78000", currencyCode: "PLN" },
                      labels: [],
                    },
                    parameters: [
                      { key: "make", displayValue: "Toyota", value: "toyota" },
                      {
                        key: "model",
                        displayValue: "Corolla",
                        value: "corolla",
                      },
                      {
                        key: "fuel_type",
                        displayValue: "Hybryda",
                        value: "hybrid",
                      },
                      {
                        key: "gearbox",
                        displayValue: "Automatyczna",
                        value: "automatic",
                      },
                      {
                        key: "mileage",
                        displayValue: "45 000 km",
                        value: "45000",
                      },
                      {
                        key: "engine_capacity",
                        displayValue: "1 798 cm3",
                        value: "1798",
                      },
                      {
                        key: "engine_power",
                        displayValue: "122 KM",
                        value: "122",
                      },
                      { key: "year", displayValue: "2021", value: "2021" },
                      {
                        key: "body_type",
                        displayValue: "Kombi",
                        value: "kombi",
                      },
                    ],
                    seller: {
                      __typename: "PrivateSeller",
                      name: "Jan Kowalski",
                    },
                    sellerLink: null,
                  },
                },
                {
                  node: {
                    id: "222",
                    title: "Toyota Corolla 1.8 Hybrid Premium",
                    url: "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDBBB222.html",
                    location: {
                      city: { name: "Warszawa" },
                      region: { name: "Mazowieckie" },
                    },
                    price: {
                      amount: { value: "92000", currencyCode: "PLN" },
                      labels: ["negotiable"],
                    },
                    parameters: [
                      {
                        key: "fuel_type",
                        displayValue: "Hybryda",
                        value: "hybrid",
                      },
                      {
                        key: "mileage",
                        displayValue: "12 000 km",
                        value: "12000",
                      },
                      { key: "year", displayValue: "2023", value: "2023" },
                    ],
                    seller: {
                      __typename: "ProfessionalSeller",
                      name: "Toyota Salon",
                    },
                    sellerLink: null,
                  },
                },
                {
                  node: {
                    id: "111",
                    title: "Toyota Corolla 1.8 Hybrid Comfort (duplicate)",
                    url: "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDAAA111.html",
                    price: {
                      amount: { value: "78000", currencyCode: "PLN" },
                      labels: [],
                    },
                    parameters: [],
                    seller: null,
                  },
                },
              ],
            },
          }),
        },
      },
    },
  },
})}<\/script>
</head><body>
  <div data-testid="search-results">
    <article>
      <section>
        <h2><a href="https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDAAA111.html" aria-label="Toyota Corolla 1.8 Hybrid Comfort">Toyota Corolla 1.8 Hybrid Comfort</a></h2>
      </section>
    </article>
  </div>
</body></html>`;

await mkdir(fixtureDir, { recursive: true });
await writeFile(join(fixtureDir, "search-valid.html"), synthetic);

// Malformed JSON payload -> falls back to JSON-LD then to HTML.
const malformed = synthetic
  .replace(
    /<script id="__NEXT_DATA__"[\s\S]*?<\/script>/,
    '<script id="__NEXT_DATA__" type="application/json">{"props": BROKEN JSON <\/script>',
  )
  .replace(
    /<script id="listing-json-ld"[\s\S]*?<\/script>/,
    '<script id="listing-json-ld" type="application/ld+json">{ not json <\/script>',
  );
await writeFile(join(fixtureDir, "search-malformed-json.html"), malformed);

// No listings at all (zero results page).
await writeFile(
  join(fixtureDir, "search-empty.html"),
  `<!DOCTYPE html><html lang="pl"><head><script id="listing-json-ld" type="application/ld+json">${JSON.stringify(
    {
      "@context": "https://schema.org",
      "@type": "Webpage",
      mainEntity: { "@type": "OfferCatalog", itemListElement: [] },
    },
  )}<\/script><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(
    {
      props: {
        pageProps: {
          urqlState: {
            a: {
              data: JSON.stringify({
                advertSearch: {
                  url: "https://www.otomoto.pl/osobowe/toyota/corolla",
                  totalCount: 0,
                  edges: [],
                  pageInfo: { pageSize: 32, currentOffset: 0 },
                  appliedFilters: [],
                },
              }),
            },
          },
        },
      },
    },
  )}<\/script></head><body><h1>Brak wyników</h1><p>Nie znaleźliśmy ofert spełniających kryteria.</p></body></html>`,
);

// Changed structure: no Next data, no JSON-LD, no articles.
await writeFile(
  join(fixtureDir, "search-changed-structure.html"),
  `<!DOCTYPE html><html lang="pl"><body><h1>Samochody Osobowe</h1><div class="totally-new-layout"><p>Nothing parseable here</p></div></body></html>`,
);

// Card-only page (HTML fallback path) with invalid price and missing images.
await writeFile(
  join(fixtureDir, "search-cards-only.html"),
  `<!DOCTYPE html><html lang="pl"><body><div data-testid="search-results">
  <article><section><div>
    <img src="https://img.example/a.jpg" alt="">
    <h2><a href="https://www.otomoto.pl/osobowe/oferta/opel-astra-IDCCC333.html" aria-label="Opel Astra 1.6">Opel Astra 1.6</a></h2>
    <div data-testid="ad-price">Cena do negocjacji</div>
    <dl>
      <dd data-parameter="mileage">180 000 km</dd>
      <dd data-parameter="fuel_type">Benzyna</dd>
      <dd data-parameter="gearbox">Manualna</dd>
      <dd data-parameter="year">2008</dd>
    </dl>
    <ul><li><p>Radom (Małopolskie)</p></li><li><p>Prywatny sprzedawca</p></li></ul>
  </div></section></article>
  </div></body></html>`,
);

console.log("fixtures written to", fixtureDir);
