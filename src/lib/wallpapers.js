// Wikimedia Commons data layer.
// Live mode: the Commons API (CORS `*`, no key) for category/search changes.
// First paint uses the curated set frozen by scripts/fetch-curated.mjs;
// its records are metadata only, photos still stream from Commons.
import curated from "./curated.json";
import { CATEGORY_QUERIES, LIVE_LIMITS, normalizePage, scoreTitle } from "./commons.js";

export { cleanAuthor, cleanTitle, licenceNote } from "./commons.js";
export const CURATED = curated;

export const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "nature", label: "Nature" },
  { id: "water", label: "Water" },
  { id: "city", label: "City" },
  { id: "night", label: "Aurora" },
  { id: "desert", label: "Desert" },
];

const API = "https://commons.wikimedia.org/w/api.php";
const TIMEOUT_MS = 10000;

function withTimeout(signal) {
  const t = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, t]) : t;
}

async function fetchPoolPage(params, signal, attempt = 0) {
  const url = `${API}?${params}`;
  try {
    const res = await fetch(url, { signal: withTimeout(signal) });
    if (!res.ok) throw new Error(`Commons API ${res.status}`);
    const data = await res.json();
    if (data?.error) throw new Error(`Commons API: ${data.error.info || "error"}`);
    return data;
  } catch (err) {
    if (err?.name === "AbortError" && signal?.aborted) throw err;
    if (attempt >= 1) throw err;
    await new Promise((r) => setTimeout(r, 600));
    return fetchPoolPage(params, signal, attempt + 1);
  }
}

async function pool(queryText, category, limit, signal) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: `${queryText} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: String(limit),
    prop: "imageinfo",
    iiprop: "url|size|extmetadata|mime",
    iiurlwidth: "1280",
    origin: "*",
  });
  const data = await fetchPoolPage(params, signal);
  const pages = Object.values(data?.query?.pages ?? {}).toSorted(
    (a, b) => (a.index ?? 0) - (b.index ?? 0),
  );
  return pages.map((p) => normalizePage(p, category, LIVE_LIMITS)).filter(Boolean);
}

/**
 * Fetch wallpapers for a category, or for a free-text search when `query`
 * is given. Throws on network/API failure so callers can fall back.
 * The `all` + no-query case never fetches: callers serve the curated set.
 */
const categoryCache = new Map();

export async function fetchWallpapers({ category = "all", query = "", signal } = {}) {
  const q = query.trim();
  if (q) {
    const items = await pool(q, "search", 24, signal);
    return items.slice(0, 24);
  }
  const text = CATEGORY_QUERIES[category];
  if (!text) throw new Error(`Unknown category: ${category}`);
  if (categoryCache.has(category)) return categoryCache.get(category);
  const items = await pool(text, category, 30, signal);
  return items.toSorted((a, b) => scoreTitle(a.title) - scoreTitle(b.title)).slice(0, 18);
}

/**
 * Hover/focus intent: start loading a category pool before the click so
 * selecting it feels instant. Results are cached per category for the
 * session; failures are evicted so a later click retries for real.
 */
export function prefetchCategory(category) {
  if (!CATEGORY_QUERIES[category] || categoryCache.has(category)) return;
  const pending = fetchWallpapers({ category });
  categoryCache.set(category, pending);
  pending.catch(() => categoryCache.delete(category));
}

const ALLOWED_WIDTHS = [250, 500, 1280, 1920, 3840];

/** Wikimedia thumbor only serves pregenerated widths; snap up to one. */
export function snapWidth(width) {
  if (!Number.isFinite(width) || width <= 0) {
    throw new RangeError(`Invalid width: ${width}`);
  }
  return ALLOWED_WIDTHS.find((a) => a >= width) ?? 3840;
}

/** Change the width baked into a Wikimedia thumbnail URL. */
export function thumbForWidth(url, width) {
  const snapped = snapWidth(width);
  if (typeof url !== "string" || !/\/\d+px-/.test(url)) {
    throw new Error(`Not a Wikimedia thumb URL: ${url}`);
  }
  return url.replace(/\/\d+px-/, `/${snapped}px-`);
}

const slugify = (s) =>
  String(s)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "wallpaper";

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const EXT_BY_TYPE = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Download a wallpaper at a target width. Throws when the source cannot
 * be read (no CORS) or the response is empty; caller falls back to the URL.
 */
export async function downloadWallpaper(w, width = 1920) {
  const res = await fetch(thumbForWidth(w.file, width), {
    mode: "cors",
    signal: AbortSignal.timeout(TIMEOUT_MS + 20000),
  });
  if (!res.ok) throw new Error(`Download ${res.status}`);
  const blob = await res.blob();
  if (!blob.size) throw new Error("Download produced an empty file");
  const ext = EXT_BY_TYPE[blob.type] || "jpg";
  saveBlob(blob, `${slugify(w.title)}-${snapWidth(width)}px.${ext}`);
}
