# Design direction

Reading this as: a wallpaper finder for people choosing a phone background,
in Apple's Liquid Glass language, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

- **Product.** Prism finds free-licensed photos on Wikimedia Commons and
  downloads them as wallpapers.
- **Character.** Exact, tactile, a little nocturnal.
- **World.** Ridge lines after sunset: graphite neutrals, one blue accent,
  colour lives in the photographs, not the chrome.
- **Moments.** The background slideshow filling the hero, one photo per
  category rotating behind the search, with previous/next buttons on the
  hero sides.
- **Signature.** The author's name and licence travel with every photo,
  from card caption to sheet facts.

## Decisions, with reasons

- Real Commons photographs: a curated frozen set for instant first paint,
  live API on category/search changes. Only free licences (CC0, CC BY,
  CC BY-SA, public domain) are admitted. The gallery never depends on one
  network call succeeding, but photo pixels always need the internet.
- Masonry grid at natural ratios: photos keep their own shapes.
- System type stack, no webfont download: Glisse recreates iOS controls, so
  the platform font is the identity and costs zero network. Headings at
  weight 600 to 700, hierarchy by size.
- One accent blue, reserved for the filled primary button, links and focus.
- Motion dial 1: no entrance choreography; Glisse springs settle under
  reduced motion itself.
- Nothing on the page that does not help someone find and download a
  wallpaper. No playground, no remixes, no favourites. The one setting is
  the header theme button: system by default, clicks cycle dark, light,
  back to system.

## Responsive range

- Portrait phones to triple-monitor ultrawide: content column caps at
  1180px, widening monotonically to 1440px (1600px wide), 1760px (2200px
  wide), and 2000px (32:9 aspect). Masonry column count is derived from
  available width (1 column on phones, up to 5 on a triple display).
- Short landscape screens get a compact hero and bottom-corner nav buttons.
- Cards are containers: under 340px wide they drop the author name but
  keep the licence visible.
- Dual-pane foldables keep content in the first viewport segment, clear of
  the hinge, via `horizontal-viewport-segments` and `env()` segment sizes.
