// Shared Wikimedia Commons pure logic: used by the browser data layer and
// the curation script so the two pipelines cannot drift apart.

export const CATEGORY_QUERIES = {
  nature: "mountain lake landscape photography",
  water: "ocean sunset waves photography",
  city: "city skyline night photography",
  night: "aurora borealis northern lights photograph",
  desert: "sand dunes desert landscape",
};

const BAD_TOKENS = new Set([
  "painting",
  "paintings",
  "drawing",
  "diagram",
  "diagrams",
  "map",
  "chart",
  "poster",
  "scan",
  "scans",
  "logo",
  "icon",
  "icons",
  "illustration",
  "aquarell",
  "watercol",
  "watercolor",
  "labels",
  "annotated",
  "satellite",
]);

/** Whole-token match: "Maple" and "Scandinavia" must not trip `map`/`scan`. */
export function isBadTitle(title = "") {
  const tokens = title
    .replace(/^File:/i, "")
    .toLowerCase()
    .split(/[^a-z]+/i);
  return tokens.some((t) => BAD_TOKENS.has(t));
}

export const stripHtml = (s = "") =>
  String(s)
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

export function cleanTitle(t = "") {
  return String(t)
    .replace(/^File:/i, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/_/g, " ")
    .replace(/-/g, " ")
    .replace(/\s*copy$/i, "")
    .replace(/\s*\([^)]*\d[^)]*\)\s*$/, "")
    .replace(/\s+\d{4}[\s\d-]*$/, "")
    .replace(/\s+0\d\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Author strings often embed a homepage URL in parentheses; drop it. */
export function cleanAuthor(s = "") {
  return stripHtml(s)
    .replace(/\s*\((?:https?:\/\/|www\.)[^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lower is better: penalise file-code titles over human titles. */
export function scoreTitle(title = "") {
  let s = 0;
  if (title.length > 62) s += 3;
  if (/\(.*\d.*\)/.test(title)) s += 2;
  if (/\b[A-Z]{2,}-\d/.test(title)) s += 3;
  if (/\d{6,}/.test(title)) s += 3;
  return s;
}

// Only licences whose terms the site can honestly summarise for users.
const FREE_LICENCE = /^(CC0|CC BY(-SA)?\s?[\d.]+|Public domain)$/i;

export function isFreeLicence(license = "") {
  return FREE_LICENCE.test(stripHtml(license));
}

/** Plain-language summary of what a licence demands. */
export function licenceNote(license = "") {
  const l = stripHtml(license);
  if (/^CC0$/i.test(l) || /public domain/i.test(l)) {
    return "Free to use. Credit is not required, but naming the photographer is appreciated.";
  }
  if (/BY-SA/i.test(l)) {
    return "Free to use. You must name the photographer and link this licence, and edits must use the same licence.";
  }
  if (/^CC BY/i.test(l)) {
    return "Free to use. You must name the photographer and link this licence.";
  }
  return "See the licence page for terms.";
}

export const LIVE_LIMITS = { minWidth: 2000, minHeight: 1100, minRatio: 1.15, maxRatio: 2.8 };
export const CURATE_LIMITS = { minWidth: 2400, minHeight: 1300, minRatio: 1.25, maxRatio: 2.6 };

const THUMB_RE = /\/\d+px-/;

/**
 * Validate one Commons API page into a wallpaper record, or null.
 * Strict on purpose: a bad record must never reach rendering.
 */
export function normalizePage(page, category, limits = LIVE_LIMITS) {
  const ii = page?.imageinfo?.[0];
  if (!ii) return null;
  if (!/^image\/(jpeg|png|webp)$/.test(ii.mime || "")) return null;
  if (!Number.isFinite(ii.width) || !Number.isFinite(ii.height)) return null;
  if (!page.pageid || !ii.thumburl || !ii.descriptionurl) return null;
  if (!THUMB_RE.test(ii.thumburl)) return null;
  const ratio = ii.width / ii.height;
  if (
    ii.width < limits.minWidth ||
    ii.height < limits.minHeight ||
    ratio < limits.minRatio ||
    ratio > limits.maxRatio
  ) {
    return null;
  }
  if (isBadTitle(page.title)) return null;
  const em = ii.extmetadata ?? {};
  const license = stripHtml(em.LicenseShortName?.value || "");
  if (!isFreeLicence(license)) return null;
  const author = cleanAuthor(em.Artist?.value || em.Credit?.value || "").slice(0, 80);
  return {
    id: `commons-${page.pageid}`,
    title: cleanTitle(page.title) || "Untitled photo",
    author: author || "Creator unknown",
    license,
    licenseUrl: em.LicenseUrl?.value || ii.descriptionurl,
    pageUrl: ii.descriptionurl,
    file: ii.thumburl,
    width: ii.width,
    height: ii.height,
    category,
  };
}
