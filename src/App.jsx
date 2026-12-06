import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  SearchField,
  SegmentedControl,
  Sheet,
  Spinner,
  Toolbar,
  ToolbarTitle,
} from "glisse";
import {
  CATEGORIES,
  CURATED,
  cleanAuthor,
  cleanTitle,
  downloadWallpaper,
  fetchWallpapers,
  licenceNote,
  prefetchCategory,
  thumbForWidth,
} from "./lib/wallpapers.js";

/* Inline icons: stroke="currentColor" so Glisse colours and sizes them. */
function Icon({ children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}
const DownloadIcon = (
  <Icon>
    <path d="M12 4v11m0 0 4-4m-4 4-4-4" />
    <path d="M4 19h16" />
  </Icon>
);
const CheckIcon = (
  <Icon>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);
const SunIcon = (
  <Icon>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Icon>
);
const MoonIcon = (
  <Icon>
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </Icon>
);
const ChevronLeftIcon = (
  <Icon>
    <path d="M14 5l-7 7 7 7" />
  </Icon>
);
const ChevronRightIcon = (
  <Icon>
    <path d="M10 5l7 7-7 7" />
  </Icon>
);

const PauseIcon = (
  <Icon>
    <path d="M9 5v14M15 5v14" />
  </Icon>
);
const PlayIcon = (
  <Icon>
    <path d="M8 5v14l11-7z" />
  </Icon>
);

const GithubIcon = (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
  </svg>
);

const ArrowUpIcon = (
  <Icon>
    <path d="M12 20V6m0 0-6 6m6-6 6 6" />
  </Icon>
);

const CURATED_DISPLAY = CURATED.map((w) =>
  Object.assign({}, w, {
    title: cleanTitle(w.title),
    author: cleanAuthor(w.author),
  }),
);

/* One hot pick per category, in category order. */
const HOT_PICKS = CATEGORIES.slice(1)
  .map((c) => CURATED_DISPLAY.find((w) => w.category === c.id))
  .filter(Boolean);

/* Hover/focus intent helpers: warm caches before the click lands. */
function preloadImage(url) {
  const img = new Image();
  img.src = url;
}

const CATEGORY_BY_LABEL = new Map(CATEGORIES.map((c) => [c.label, c.id]));

function prefetchHoveredCategory(e) {
  const btn = e.target instanceof Element ? e.target.closest("button") : null;
  const id = btn && CATEGORY_BY_LABEL.get(btn.textContent.trim());
  if (id) prefetchCategory(id);
}

function scrollToId(id) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
}

/* Returns "saved" | "opened" (fallback tab) | "failed". */
async function download(w, width = 1920) {
  try {
    await downloadWallpaper(w, width);
    return "saved";
  } catch {
    try {
      const handle = window.open(thumbForWidth(w.file, width), "_blank", "noopener");
      return handle ? "opened" : "failed";
    } catch {
      return "failed";
    }
  }
}

/** Safe thumb URL for render paths: validated records always match. */
function safeThumb(file, width) {
  try {
    return thumbForWidth(file, width);
  } catch {
    return file;
  }
}

/* Memoised so slideshow ticks and theme flips never re-render the grid. */
const WallpaperCard = memo(function WallpaperCard({
  w,
  imgError,
  retryNonce,
  busy,
  fadeIndex = 0,
  onView,
  onDownload,
  onPrefetch,
  onPrefetchLarge,
  onRetry,
  onImgError,
}) {
  return (
    <li
      className="m-card"
      style={{ "--d": `${Math.min(fadeIndex, 10) * 35}ms` }}
      onMouseEnter={() => onPrefetch(w)}
      onFocusCapture={() => onPrefetch(w)}
    >
      {imgError ? (
        <div className="img-error">
          <p>
            <strong>{w.title}</strong> could not load.
          </p>
          <Button size="sm" aria-label={`Try again: ${w.title}`} onClick={() => onRetry(w.id)}>
            Try again
          </Button>
        </div>
      ) : (
        <img
          key={retryNonce}
          className="card-img"
          crossOrigin="anonymous"
          src={safeThumb(w.file, 500)}
          alt={`${w.title} photograph`}
          width={w.width}
          height={w.height}
          loading="lazy"
          decoding="async"
          title="Open photo details"
          onClick={() => onView(w)}
          onError={() => onImgError(w.id)}
        />
      )}
      {!imgError && (
        <div className="card-bar">
          <div className="card-caption">
            <span>
              <strong>{w.title}</strong>
              <small>
                <span className="card-author">{w.author} · </span>
                {w.license}
              </small>
            </span>
          </div>
          <div
            className="card-bar-actions"
            onMouseEnter={() => onPrefetchLarge(w)}
            onFocusCapture={() => onPrefetchLarge(w)}
          >
            <Button
              size="sm"
              icon={DownloadIcon}
              aria-label={`Download ${w.title}`}
              loading={busy}
              onClick={() => onDownload(w)}
              onMouseEnter={() => onPrefetchLarge(w)}
              onFocus={() => onPrefetchLarge(w)}
            />
            <Button size="sm" aria-label={`See details for ${w.title}`} onClick={() => onView(w)}>
              View
            </Button>
          </div>
        </div>
      )}
    </li>
  );
});

export default function App() {
  /* Photo pool: curated set first, live Commons API on demand. */
  const [items, setItems] = useState([]);
  const [source, setSource] = useState("curated");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [themeMode, setThemeMode] = useState("system"); // system | dark | light
  // False on the server and on first client paint (hydration-safe);
  // the effect below syncs the real system preference after mount.
  const [systemDark, setSystemDark] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [focusPaused, setFocusPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false); // synced in effect (SSR-safe)
  const [heroFailed, setHeroFailed] = useState({});
  const [prevHero, setPrevHero] = useState(null);
  const prevHeroIdRef = useRef(null);
  const [announce, setAnnounce] = useState("");
  const [selected, setSelected] = useState(null);
  const [dlBusy, setDlBusy] = useState(false);
  const [dlStatus, setDlStatus] = useState("idle"); // idle | saving | saved | opened | failed
  const [cardBusyId, setCardBusyId] = useState(null);
  const [cardNotice, setCardNotice] = useState("");
  const [sheetImgError, setSheetImgError] = useState(false);
  const [sheetRetry, setSheetRetry] = useState(0);
  const [creditCopied, setCreditCopied] = useState(false);
  const busyRef = useRef(false);
  const sheetBusyRef = useRef(false);
  const openerRef = useRef(null);
  const sheetRef = useRef(null);
  const [imgErrors, setImgErrors] = useState({});
  const [retry, setRetry] = useState({});

  const searching = query.trim().length >= 3;
  const dark = themeMode === "system" ? systemDark : themeMode === "dark";
  // Cycle so the first click always flips the visible theme: from Auto go
  // to the opposite of the system theme, then the matching forced theme,
  // then back to Auto (label text still changes on that last step).
  const oppositeTheme = systemDark ? "light" : "dark";
  const matchingTheme = systemDark ? "dark" : "light";
  const nextTheme =
    themeMode === "system" ? oppositeTheme : themeMode === oppositeTheme ? matchingTheme : "system";
  const themeLabel = themeMode === "system" ? "Auto" : themeMode === "dark" ? "Dark" : "Light";
  const pool = source === "live" ? items : CURATED_DISPLAY;
  const heroPicks = HOT_PICKS.filter((w) => !heroFailed[w.id]);
  const hero = heroPicks.length ? heroPicks[heroIndex % heroPicks.length] : undefined;

  /* One coherent filter: search (3+ chars) applies everywhere, including
     the curated fallback, and ignores category. Short queries filter the
     current pool locally. Category applies only outside search. */
  const displayed = pool.filter((w) => {
    const q = query.trim().toLowerCase();
    if (q && !`${w.title} ${w.author}`.toLowerCase().includes(q)) return false;
    if (searching) return true;
    return category === "all" || w.category === category;
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(mq.matches);
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  }, [dark]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  /* Live fetch only when the user asks: a category or a search. The
     default view is the bundled curated set, so first paint never waits
     on the API and images never download twice. */
  useEffect(() => {
    if (!searching && category === "all") {
      setSource("curated");
      setLoadFailed(false);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    const t = window.setTimeout(
      async () => {
        setLoading(true);
        try {
          const data = await fetchWallpapers({
            category,
            query: searching ? query.trim() : "",
            signal: ctrl.signal,
          });
          if (ctrl.signal.aborted) return;
          setItems(data);
          setSource("live");
          setLoadFailed(false);
        } catch (e) {
          if (e.name !== "AbortError") {
            setSource("curated");
            setLoadFailed(true);
          }
        } finally {
          if (!ctrl.signal.aborted) setLoading(false);
        }
      },
      searching ? 500 : 0,
    );
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [category, query, searching]);

  /* Crossfade: keep the outgoing slide mounted briefly while the new
     one fades in over it (see .hero-leaving in styles.css). */
  useEffect(() => {
    const prevId = prevHeroIdRef.current;
    if (hero && prevId && prevId !== hero.id) {
      const prev = HOT_PICKS.find((w) => w.id === prevId && !heroFailed[w.id]);
      setPrevHero(prev ?? null);
      prevHeroIdRef.current = hero.id;
      const t = window.setTimeout(() => setPrevHero(null), 850);
      return () => window.clearTimeout(t);
    }
    if (hero) prevHeroIdRef.current = hero.id;
  }, [hero, heroFailed]);

  /* Preload the next slide during the current one's display time. */
  useEffect(() => {
    if (heroPicks.length < 2 || navigator.connection?.saveData) return;
    const next = heroPicks[(heroIndex + 1) % heroPicks.length];
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = safeThumb(next.file, 1280);
  }, [heroIndex, heroPicks.length]);

  /* Background rotation: manual pause button, focus within the hero,
     hidden tab, or reduced motion. Timer resets on every slide change,
     so manual navigation is never followed 0.1s later by auto-advance. */
  useEffect(() => {
    if (paused || focusPaused || reducedMotion || heroPicks.length < 2) return;
    const t = window.setInterval(() => {
      if (!document.hidden) {
        setHeroIndex((i) => i + 1);
        setAnnounce("");
      }
    }, 5000);
    return () => window.clearInterval(t);
  }, [paused, focusPaused, reducedMotion, heroIndex, heroPicks.length]);

  function preloadSlide(i) {
    if (!heroPicks.length) return;
    const n = heroPicks.length;
    preloadImage(safeThumb(heroPicks[((i % n) + n) % n].file, 1280));
  }

  const prefetchCard = useCallback((w) => preloadImage(safeThumb(w.file, 1280)), []);
  const prefetchCardLarge = useCallback((w) => preloadImage(safeThumb(w.file, 1920)), []);

  function goToSlide(i, announceIt = false) {
    if (!heroPicks.length) return;
    const next = ((i % heroPicks.length) + heroPicks.length) % heroPicks.length;
    setHeroIndex(next);
    setAnnounce(
      announceIt ? `${heroPicks[next].title}, photo ${next + 1} of ${heroPicks.length}` : "",
    );
  }

  function pickCategory(id) {
    setCategory(id);
    setQuery("");
  }

  const downloadFromCard = useCallback(async (w) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setCardBusyId(w.id);
    setCardNotice("");
    try {
      const status = await download(w, 1920);
      setCardNotice(
        status === "saved"
          ? `Saved “${w.title}” (1920 pixels wide). Open it, then choose Set as wallpaper.`
          : status === "opened"
            ? `Automatic download did not work for “${w.title}”. The large photo opened in a new tab — save it from your browser menu.`
            : `Download failed for “${w.title}”. Check your connection and try again.`,
      );
    } finally {
      busyRef.current = false;
      setCardBusyId(null);
    }
  }, []);

  const openSheet = useCallback((w) => {
    if (document.activeElement instanceof HTMLElement) {
      openerRef.current = document.activeElement;
    }
    sheetBusyRef.current = false;
    setDlBusy(false);
    setDlStatus("idle");
    setSheetImgError(false);
    setCreditCopied(false);
    setSelected(w);
  }, []);

  function closeSheet() {
    setSelected(null);
  }

  /* Native dialog close restores focus itself (often to <body> under
     Glisse); re-focus the opener after that restoration has happened. */
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const onClose = () => openerRef.current?.focus({ preventScroll: true });
    el.addEventListener("close", onClose);
    return () => el.removeEventListener("close", onClose);
  }, []);

  async function downloadFromSheet() {
    if (!selected || sheetBusyRef.current) return;
    const target = selected;
    sheetBusyRef.current = true;
    setDlBusy(true);
    setDlStatus("saving");
    try {
      const status = await download(target, 1920);
      setDlStatus(status);
    } catch {
      setDlStatus("failed");
    } finally {
      sheetBusyRef.current = false;
      setDlBusy(false);
    }
  }

  async function copyCredit() {
    if (!selected) return;
    const text = `${selected.title} by ${selected.author}, ${selected.license} — Wikimedia Commons: ${selected.pageUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      setCreditCopied(true);
    } catch {
      setCreditCopied(false);
    }
  }

  const retryImage = useCallback((id) => {
    setImgErrors((p) => ({ ...p, [id]: false }));
    setRetry((p) => ({ ...p, [id]: (p[id] || 0) + 1 }));
  }, []);

  const markError = useCallback((id) => {
    setImgErrors((p) => ({ ...p, [id]: true }));
  }, []);

  return (
    <div className="app" data-theme={dark ? "dark" : "light"}>
      <a className="skip-link" href="#content">
        Skip to content
      </a>

      {/* ---------- Hero: search over the featured photo ---------- */}
      <section
        className="hero"
        id="home"
        onFocusCapture={(e) => {
          if (e.target instanceof Element && e.target.matches(":focus-visible")) {
            setFocusPaused(true);
          }
        }}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocusPaused(false);
        }}
      >
        {prevHero && hero && prevHero.id !== hero.id && (
          <img
            key={prevHero.id}
            className="hero-img hero-leaving"
            aria-hidden="true"
            alt=""
            width={prevHero.width}
            height={prevHero.height}
            src={safeThumb(prevHero.file, 1280)}
            srcSet={`${safeThumb(prevHero.file, 500)} 500w, ${safeThumb(prevHero.file, 1280)} 1280w, ${safeThumb(prevHero.file, 1920)} 1920w`}
            sizes="100vw"
          />
        )}
        {hero && (
          <img
            key={hero.id}
            className="hero-img hero-slide"
            data-glisse-backdrop=""
            crossOrigin="anonymous"
            src={safeThumb(hero.file, 1280)}
            srcSet={`${safeThumb(hero.file, 500)} 500w, ${safeThumb(hero.file, 1280)} 1280w, ${safeThumb(hero.file, 1920)} 1920w`}
            sizes="100vw"
            alt=""
            width={hero.width}
            height={hero.height}
            fetchPriority="high"
            decoding="async"
            onError={() => setHeroFailed((p) => ({ ...p, [hero.id]: true }))}
          />
        )}
        <div className="hero-shade" aria-hidden="true" />
        <span className="visually-hidden" role="status" aria-live="polite">
          {announce}
        </span>
        <div
          className="hero-side-btn hero-side-left"
          onMouseEnter={() => preloadSlide(heroIndex - 1)}
          onFocusCapture={() => preloadSlide(heroIndex - 1)}
        >
          <Button
            size="lg"
            icon={ChevronLeftIcon}
            aria-label="Previous photo"
            onClick={() => goToSlide(heroIndex - 1, true)}
          />
        </div>
        <div
          className="hero-side-btn hero-side-right"
          onMouseEnter={() => preloadSlide(heroIndex + 1)}
          onFocusCapture={() => preloadSlide(heroIndex + 1)}
        >
          <Button
            size="lg"
            icon={ChevronRightIcon}
            aria-label="Next photo"
            onClick={() => goToSlide(heroIndex + 1, true)}
          />
        </div>
        {heroPicks.length > 1 && (
          <div className="hero-controls">
            <Button
              size="sm"
              icon={paused ? PlayIcon : PauseIcon}
              aria-label={paused ? "Play background slideshow" : "Pause background slideshow"}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? "Play" : "Pause"}
            </Button>
            <span className="hero-count" aria-hidden="true">
              Photo {(heroIndex % heroPicks.length) + 1} of {heroPicks.length}
            </span>
            <span className="hero-dots" aria-hidden="true">
              {heroPicks.map((w, i) => (
                <span
                  key={w.id}
                  className={`hero-dot${i === heroIndex % heroPicks.length ? " is-active" : ""}`}
                />
              ))}
            </span>
          </div>
        )}
        <div className="hero-inner">
          <header>
            <Toolbar
              aria-label="Prism site"
              items={[
                <div
                  key="title"
                  className="hero-title"
                  style={{
                    "--lg-foreground": "#fff",
                    color: "#fff",
                    textShadow: "0 1px 10px rgb(0 0 0 / 0.4)",
                  }}
                >
                  <ToolbarTitle title="Prism" subtitle="Free photo wallpapers" />
                </div>,
                "spacer",
                <Button
                  key="theme"
                  size="md"
                  icon={dark ? MoonIcon : SunIcon}
                  aria-label={`Theme: ${themeLabel}. Switch to ${nextTheme} mode`}
                  title={`Theme: ${themeLabel} — switch to ${nextTheme}`}
                  onClick={() => setThemeMode(nextTheme)}
                >
                  {themeLabel}
                </Button>,
              ]}
            />
          </header>

          <div className="hero-copy">
            <h1>
              A background worth
              <br />
              looking at.
            </h1>
            <p className="hero-sub">
              Free photo backgrounds from Wikimedia Commons, a free photo library website. Each
              photo shows its photographer and licence. Photos load from the internet.
            </p>
            <div className="hero-search">
              <label className="visually-hidden" htmlFor="hero-search">
                Search wallpapers
              </label>
              <SearchField
                id="hero-search"
                aria-label="Search wallpapers"
                aria-describedby="search-hint"
                placeholder="Search mountains, Tokyo, aurora…"
                size="lg"
                value={query}
                onValueChange={setQuery}
                onKeyDown={(e) => {
                  if (e.key === "Enter") scrollToId("browse");
                }}
                clearable
              />
              <p className="search-hint" id="search-hint">
                Type at least 3 letters to search all of Commons, then press Enter to see results.
                Searching ignores the category filter.
              </p>
            </div>
            <div className="row">
              <Button variant="filled" onClick={() => scrollToId("browse")}>
                Browse wallpapers
              </Button>
            </div>
            {hero && (
              <>
                <p className="hero-credit">
                  Background photo:{" "}
                  <a href={hero.pageUrl} target="_blank" rel="noreferrer">
                    {hero.title}
                  </a>{" "}
                  by {hero.author}, {hero.license}
                </p>
                <div className="hero-credit-action">
                  <Button
                    size="sm"
                    aria-label={`View this photo: ${hero.title}`}
                    onClick={() => openSheet(hero)}
                    onMouseEnter={() => prefetchCard(hero)}
                    onFocus={() => prefetchCard(hero)}
                  >
                    View this photo
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <main id="content" tabIndex={-1}>
        {/* ---------- Browse ---------- */}
        <section className="section" id="browse">
          <div className="section-head">
            <div>
              <h2>Wallpapers from Wikimedia Commons</h2>
              <p className="muted">
                Every photo shows its photographer and licence. Open one to see the full credit and
                download a laptop-size copy (1920 pixels wide).
              </p>
            </div>
          </div>

          <div className="browse-tools">
            <div className="field">
              <span className="control-title" id="category-label">
                Category
              </span>
              <div
                className="segmented-scroll"
                onMouseOver={prefetchHoveredCategory}
                onFocusCapture={prefetchHoveredCategory}
              >
                <SegmentedControl
                  aria-labelledby="category-label"
                  items={CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
                  value={searching ? "" : category}
                  onValueChange={pickCategory}
                />
              </div>
            </div>
          </div>

          <p className="status" role="status">
            {loading ? (
              <>
                <Spinner size="sm" aria-label="Loading wallpapers" /> Loading photos from Wikimedia
                Commons…
              </>
            ) : loadFailed ? (
              searching ? (
                "New photos could not load. Showing saved photos that match your search."
              ) : (
                "New photos could not load. Showing saved photos in this category."
              )
            ) : source === "live" ? (
              searching ? (
                `Search results for “${query.trim()}” from Wikimedia Commons. The category filter is not being used.`
              ) : (
                "Showing photos loaded now from Wikimedia Commons."
              )
            ) : searching ? (
              "Showing saved photos that match. Type at least 3 letters to search all of Commons."
            ) : (
              "Showing hand-picked photos saved in Prism, from Wikimedia Commons."
            )}
          </p>
          {cardNotice && (
            <p className="hint" role="status" aria-live="polite">
              {cardNotice}
            </p>
          )}

          {displayed.length > 0 ? (
            <ul className={`masonry${loading ? " is-loading" : ""}`} aria-busy={loading}>
              {displayed.map((w, i) => (
                <WallpaperCard
                  key={w.id}
                  w={w}
                  fadeIndex={i}
                  imgError={!!imgErrors[w.id]}
                  retryNonce={retry[w.id] || 0}
                  busy={cardBusyId === w.id}
                  onView={openSheet}
                  onDownload={downloadFromCard}
                  onPrefetch={prefetchCard}
                  onPrefetchLarge={prefetchCardLarge}
                  onRetry={retryImage}
                  onImgError={markError}
                />
              ))}
            </ul>
          ) : loading ? null : (
            <div className="empty">
              {query.trim() ? (
                <>
                  <p>
                    No photos matched &ldquo;{query.trim()}&rdquo;. Try different words, or browse
                    all photos.
                  </p>
                  <Button
                    onClick={() => {
                      setQuery("");
                      setCategory("all");
                    }}
                  >
                    Browse all photos
                  </Button>
                </>
              ) : (
                <>
                  <p>No photos in this category.</p>
                  <Button onClick={() => setCategory("all")}>Browse all photos</Button>
                </>
              )}
            </div>
          )}
        </section>
      </main>

      <footer className="footer">
        <div className="footer-grid">
          <div className="footer-brand">
            <p className="footer-word">Prism</p>
            <p className="muted">
              Free photo wallpapers from Wikimedia Commons, a free photo library. Every photo shows
              its photographer and licence, and downloads are laptop-size copies (1920 pixels wide).
            </p>
            <p className="credit">
              Made by{" "}
              <a
                className="credit-link"
                href="https://github.com/bisug"
                target="_blank"
                rel="noreferrer"
                aria-label="Bisu Ghalan on GitHub (opens in new tab)"
              >
                {GithubIcon} Bisu Ghalan
              </a>
            </p>
          </div>
          <nav aria-label="Footer categories" className="footer-col">
            <h3 className="footer-title">Explore</h3>
            <ul>
              {CATEGORIES.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="footer-link"
                    onMouseEnter={() => prefetchCategory(c.id)}
                    onFocus={() => prefetchCategory(c.id)}
                    onClick={() => {
                      pickCategory(c.id);
                      scrollToId("browse");
                    }}
                  >
                    {c.label} wallpapers
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="footer-col">
            <h3 className="footer-title">Source</h3>
            <ul>
              <li>
                <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">
                  Wikimedia Commons&nbsp;↗
                </a>
              </li>
              <li>
                <a
                  href="https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia"
                  target="_blank"
                  rel="noreferrer"
                >
                  Licence guide&nbsp;↗
                </a>
              </li>
              <li>
                <a href="https://glisse.kelvinzhang.com/" target="_blank" rel="noreferrer">
                  Built with Glisse (developer tool)&nbsp;↗
                </a>
              </li>
            </ul>
          </div>
        </div>
        <section className="licence-info" aria-labelledby="licence-info-title">
          <h3 className="footer-title licence-info-title" id="licence-info-title">
            Licence &amp; credits
          </h3>
          <p className="licence-info-intro">
            Every photo comes from Wikimedia Commons under a free licence. What you must do depends
            on that photo&rsquo;s licence, shown on each photo:
          </p>
          <div className="licence-info-item">
            <strong>CC BY / CC BY-SA — credit required</strong>
            <p>
              Name the photographer, link the licence, and say if you changed the photo. For
              share-alike (SA) photos, edits must use the same licence.
            </p>
          </div>
          <div className="licence-info-item">
            <strong>CC0 / Public domain — no credit required</strong>
            <p>Free to use as-is. Naming the photographer is appreciated, not mandatory.</p>
          </div>
          <div className="licence-info-item">
            <strong>How to credit</strong>
            <p>
              Open a photo and use <em>Copy credit</em> — it gives you the title, photographer,
              licence, and source link ready to paste.{" "}
              <a
                href="https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia"
                target="_blank"
                rel="noreferrer"
              >
                Wikimedia Commons reuse guide&nbsp;↗
              </a>
            </p>
          </div>
        </section>
        <div className="footer-bottom">
          <p>
            © {new Date().getFullYear()} Prism. Photos belong to their authors under the licences
            shown on each photo.
          </p>
          <button
            type="button"
            className="footer-link footer-top"
            onClick={() => scrollToId("home")}
          >
            Back to top {ArrowUpIcon}
          </button>
        </div>
      </footer>

      {/* ---------- Photo details ---------- */}
      <Sheet
        ref={sheetRef}
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) closeSheet();
        }}
        closeButton
        role="dialog"
        aria-modal="true"
        aria-label="Wallpaper details"
        style={{ "--lg-blur": "24px" }}
      >
        {selected && (
          <div className="sheet-layout">
            <div className="sheet-media">
              {sheetImgError ? (
                <div className="sheet-img-error">
                  <p>This photo could not load.</p>
                  <Button
                    size="sm"
                    onClick={() => {
                      setSheetImgError(false);
                      setSheetRetry((n) => n + 1);
                    }}
                  >
                    Try again
                  </Button>
                </div>
              ) : (
                <a
                  className="sheet-img-link"
                  href={safeThumb(selected.file, 1920)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open a larger copy of this wallpaper in a new tab"
                  onMouseEnter={() => prefetchCardLarge(selected)}
                  onFocus={() => prefetchCardLarge(selected)}
                >
                  <img
                    key={sheetRetry}
                    className="sheet-img"
                    src={safeThumb(selected.file, 1280)}
                    alt={`${selected.title} photograph`}
                    width={selected.width}
                    height={selected.height}
                    onError={() => setSheetImgError(true)}
                  />
                  <span className="sheet-img-chip" aria-hidden="true">
                    Open large copy ↗
                  </span>
                </a>
              )}
            </div>
            <div className="sheet-side">
              <div>
                <h2>{selected.title}</h2>
                <p className="sheet-byline">
                  Photo by {selected.author}, {selected.license} via Wikimedia Commons.
                </p>
              </div>
              <div
                className="sheet-download"
                onMouseEnter={() => prefetchCardLarge(selected)}
                onFocusCapture={() => prefetchCardLarge(selected)}
              >
                <Button
                  variant="filled"
                  icon={dlStatus === "saved" ? CheckIcon : DownloadIcon}
                  loading={dlBusy}
                  onClick={downloadFromSheet}
                  onMouseEnter={() => prefetchCardLarge(selected)}
                  onFocus={() => prefetchCardLarge(selected)}
                >
                  {dlStatus === "saved" ? "Download again" : "Download wallpaper (1920px)"}
                </Button>
                <p className="hint" role="status" aria-live="polite">
                  {dlStatus === "saved"
                    ? "Saved at 1920 pixels wide. Open the photo, then choose “Set as wallpaper” on a phone or “Use as background” on a computer."
                    : dlStatus === "opened"
                      ? "Automatic download did not work. The large photo opened in a new tab — save it from your browser menu."
                      : dlStatus === "failed"
                        ? "Download failed. Check your connection and try again."
                        : ""}
                </p>
              </div>
              <dl className="facts">
                <div>
                  <dt>Photographer</dt>
                  <dd>{selected.author}</dd>
                </div>
                <div>
                  <dt>Licence</dt>
                  <dd>
                    <a href={selected.licenseUrl} target="_blank" rel="noreferrer">
                      {selected.license} ↗
                    </a>
                    <span className="licence-note">{licenceNote(selected.license)}</span>
                  </dd>
                </div>
                <div>
                  <dt>Source</dt>
                  <dd>
                    <a href={selected.pageUrl} target="_blank" rel="noreferrer">
                      See this photo on Wikimedia Commons ↗
                    </a>
                  </dd>
                </div>
                <div>
                  <dt>Original size</dt>
                  <dd>
                    {selected.width} by {selected.height} pixels
                  </dd>
                </div>
              </dl>
              <div className="sheet-credit">
                <Button size="sm" onClick={copyCredit}>
                  {creditCopied ? "Credit copied" : "Copy credit"}
                </Button>
                <p className="hint" role="status" aria-live="polite">
                  {creditCopied ? "Credit copied. Paste it wherever you use this photo." : ""}
                </p>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
