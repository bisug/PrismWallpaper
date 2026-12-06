// Build-time curation: query the Wikimedia Commons API once and freeze the
// best landscape photos per category into src/lib/curated.json. The site
// ships this metadata as its instant first paint and refreshes live.
import { renameSync, writeFileSync } from "node:fs";
import { CATEGORY_QUERIES, CURATE_LIMITS, normalizePage, scoreTitle } from "../src/lib/commons.js";

const PER_CATEGORY = 3;

async function pool(query, limit = 30) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: String(limit),
    prop: "imageinfo",
    iiprop: "url|size|extmetadata|mime",
    iiurlwidth: "1280",
    origin: "*",
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
    headers: { "User-Agent": "PrismCurator/1.0 (wallpaper site build script)" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Commons API ${res.status}`);
  const data = await res.json();
  if (data?.error) throw new Error(`Commons API: ${data.error.info || "error"}`);
  const pages = Object.values(data?.query?.pages ?? {}).toSorted(
    (a, b) => (a.index ?? 0) - (b.index ?? 0),
  );
  return pages.map((p) => normalizePage(p, undefined, CURATE_LIMITS)).filter(Boolean);
}

const settled = await Promise.allSettled(
  Object.entries(CATEGORY_QUERIES).map(async ([category, q]) => {
    const found = await pool(q);
    const picked = found
      .toSorted((a, b) => scoreTitle(a.title) - scoreTitle(b.title))
      .slice(0, PER_CATEGORY)
      .map((w) => Object.assign(w, { category }));
    console.log(
      category,
      picked.map((w) => `${w.title} (${w.license}, ${w.width}x${w.height})`),
    );
    return picked;
  }),
);

const failures = settled.filter((r) => r.status === "rejected");
if (failures.length) {
  for (const f of failures) console.error("category failed:", f.reason?.message || f.reason);
  process.exit(1);
}

const out = settled.flatMap((r) => r.value);
const ids = new Set(out.map((w) => w.id));
const counts = Object.groupBy(out, (w) => w.category);
const short = Object.entries(CATEGORY_QUERIES).filter(
  ([cat]) => (counts[cat]?.length || 0) < PER_CATEGORY,
);
if (ids.size !== out.length) {
  console.error("duplicate wallpaper ids in curated set; refusing to write");
  process.exit(1);
}
if (short.length) {
  console.error(
    `categories below ${PER_CATEGORY} photos: ${short.map(([c]) => c).join(", ")}; refusing to write`,
  );
  process.exit(1);
}

const dest = new URL("../src/lib/curated.json", import.meta.url);
const tmp = new URL("../src/lib/curated.json.tmp", import.meta.url);
writeFileSync(tmp, JSON.stringify(out, null, 2) + "\n");
renameSync(tmp, dest);
console.log(`wrote ${out.length} wallpapers to src/lib/curated.json`);
