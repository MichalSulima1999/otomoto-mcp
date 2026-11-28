import { mkdir, writeFile } from "node:fs/promises";

const dir = new URL("../tests/fixtures/", import.meta.url);
await mkdir(dir, { recursive: true });

const searchUrl =
  "https://www.otomoto.pl/osobowe/bmw/seria-3?search%5Bfilter_float_price:to%5D=120000";
const detailUrl =
  "https://www.otomoto.pl/osobowe/oferta/bmw-seria-3-ID6Ik9jY.html";

const headers = {
  "user-agent": "Mozilla/5.0",
  "accept-language": "pl-PL,pl;q=0.9",
};

const searchRes = await fetch(searchUrl, { headers });
const searchHtml = await searchRes.text();
await writeFile(new URL("search-results-bmw-seria-3.html", dir), searchHtml);
console.log("search", searchRes.status, searchHtml.length);

const detailRes = await fetch(detailUrl, { headers });
const detailHtml = await detailRes.text();
await writeFile(new URL("detail-bmw-seria-3.html", dir), detailHtml);
console.log("detail", detailRes.status, detailHtml.length);
