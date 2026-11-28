import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "detail");
await mkdir(dir, { recursive: true });

function page(advert) {
  return `<!DOCTYPE html><html lang="pl"><head>
<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
    props: { pageProps: { advert } },
  })}<\/script>
</head><body>
<h1>Test listing</h1>
<div data-testid="ad-price">40 000 PLN</div>
<div data-testid="make"><p>Marka pojazdu</p><p>Toyota</p></div>
</body></html>`;
}

const validAdvert = {
  id: "999",
  status: "ACTIVE",
  title: "Toyota Corolla 1.8 Hybrid Comfort",
  url: "https://www.otomoto.pl/osobowe/oferta/toyota-corolla-IDZZZ999.html",
  price: {
    value: "78000",
    currency: "PLN",
    labels: ["ad-page-negotiable-tag"],
  },
  images: {
    photos: [
      { url: "https://img.example/p1.jpg" },
      { url: "https://img.example/p2.jpg" },
      { url: "https://img.example/p3.jpg" },
    ],
  },
  description: "<p>Auto zadbane.</p><p>Bezwypadkowe.</p>",
  createdAt: "2026-09-01T10:00:00Z",
  updatedAt: "2026-09-02T11:00:00Z",
  isUsedCar: true,
  equipment: [
    {
      key: "audio_and_computing",
      label: "Audio i multimedia",
      values: [{ key: "apple_carplay", label: "Apple CarPlay" }],
    },
    {
      key: "security",
      label: "Bezpieczeństwo",
      values: [{ key: "esp", label: "ESP" }],
    },
  ],
  details: [
    { key: "make", value: "Toyota" },
    { key: "model", value: "Corolla" },
    { key: "version", value: "1.8 Hybrid Comfort" },
    { key: "generation", value: "E210 (2019-)" },
    { key: "year", value: "2021" },
    { key: "vin", value: "" },
    { key: "fuel_type", value: "Hybryda" },
    { key: "engine_capacity", value: "1 798 cm3" },
    { key: "engine_power", value: "122 KM" },
    { key: "body_type", value: "Kombi" },
    { key: "gearbox", value: "Automatyczna" },
    { key: "transmission", value: "Na przednie koła" },
    { key: "color", value: "Biały" },
    { key: "door_count", value: "5" },
    { key: "nr_seats", value: "5" },
    { key: "mileage", value: "45 000 km" },
    { key: "new_used", value: "Używany" },
    { key: "no_accident", value: "Tak" },
    { key: "damaged", value: "Nie" },
    { key: "has_registration", value: "Tak" },
  ],
  seller: {
    type: "PRIVATE",
    name: "Jan Kowalski",
    location: { city: "Kraków", region: "Małopolskie", country: "Polska" },
  },
};

await writeFile(join(dir, "detail-valid.html"), page(validAdvert));

// Missing fields / empty VIN / no price labels / no equipment.
const sparseAdvert = {
  id: "1000",
  title: "Skoda Octavia",
  url: "https://www.otomoto.pl/osobowe/oferta/skoda-octavia-IDYYY1000.html",
  price: { value: "", currency: "", labels: [] },
  images: { photos: [] },
  description: "",
  details: [
    { key: "make", value: "Skoda" },
    { key: "vin", value: "" },
    { key: "year", value: "" },
  ],
  equipment: [],
  seller: { type: "PROFESSIONAL", name: "Komis", location: {} },
};
await writeFile(join(dir, "detail-sparse.html"), page(sparseAdvert));

// Malformed JSON -> falls back to HTML selectors.
const malformed = `<!DOCTYPE html><html lang="pl"><body>
<script id="__NEXT_DATA__" type="application/json">{"props": OOPS <\/script>
<h1>Opel Astra</h1>
<div data-testid="ad-price">32 000 PLN</div>
<div data-testid="make"><p>Marka pojazdu</p><p>Opel</p></div>
<div data-testid="model"><p>Model pojazdu</p><p>Astra</p></div>
<div data-testid="year"><p>Rok produkcji</p><p>2015</p></div>
<div data-testid="mileage"><p>Przebieg</p><p>160 000 km</p></div>
<div data-testid="fuel_type"><p>Rodzaj paliwa</p><p>Benzyna</p></div>
<div data-testid="engine_capacity"><p>Pojemność skokowa</p><p>1 364 cm3</p></div>
<div data-testid="engine_power"><p>Moc</p><p>140 KM</p></div>
<div data-testid="transmission"><p>Napęd</p><p>Na przednie koła</p></div>
<div data-testid="body_type"><p>Typ nadwozia</p><p>Kombi</p></div>
<div data-testid="color"><p>Kolor</p><p>Czerwony</p></div>
<div data-testid="door_count"><p>Liczba drzwi</p><p>5</p></div>
<div data-testid="seller-header"><p>Komis Testowy</p><ul><li>Firma</li></ul></div>
<div data-testid="content-description-section"><p>Opis w HTML.</p></div>
<div data-testid="content-seller-area-section"><a href="https://www.google.com/maps/@?api=1"><p>Gdańsk, pomorskie</p></a></div>
<div data-testid="content-equipments-section"><button><span><p>Audio i multimedia</p></span></button><div class="n-accordionitem-content"><div class="inner"><p>Radio</p><p>Bluetooth</p></div></div></div>
</body></html>`;
await writeFile(join(dir, "detail-html-fallback.html"), malformed);

// Changed structure -> nothing parseable.
await writeFile(
  join(dir, "detail-changed.html"),
  "<!DOCTYPE html><html><body><h1></h1><div>completely different</div></body></html>",
);

console.log("detail fixtures written to", dir);
