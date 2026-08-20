# Nanoroutes

Single-page site for **Nanoroutes**, introducing the Neuro Information System —
an instrument for reading the nervous system as structured information rather
than inference.

Black on white, bold type, hand-drawn thin-line SVG throughout. Scroll-linked
motion (GSAP + ScrollTrigger + Lenis), with a mobile layer that is arranged
differently rather than being the desktop layout stacked.

Static. No build step, no framework, no bundler, no package.json.

```
.
├── index.html                 all markup + every illustration (inline SVG)
├── assets/
│   ├── css/style.css          one stylesheet, tokens at the top
│   ├── js/main.js             one motion layer
│   └── img/favicon.svg
├── STORY.md                   the narrative the page is built on
└── README.md
```

## Run it

Any static server (needed so the font and CDN requests behave — opening
`index.html` over `file://` will not work):

```bash
python3 -m http.server 8899
# → http://localhost:8899/
```

## Deploy

Nothing to build, so any static host serves the repo root as-is:

```bash
npx vercel --prod          # or: drag the folder onto vercel.com/new
```

Cloudflare Pages, Netlify and GitHub Pages all work the same way — no build
command, no output directory. See **Before launch** below for the placeholders
that must be replaced first.

## Dependencies

Three CDN scripts, all `defer`, all optional:

| Library | Use |
|---|---|
| GSAP 3.12.5 | tweening |
| ScrollTrigger | scroll-linked scrubbing and pinning |
| Lenis 1.1.14 | smooth scroll, driven by the GSAP ticker |

If any of them fail to load, `main.js` detects it, adds `.no-motion`, forces
every hidden element visible, and the page reads normally. Same path is taken
for `prefers-reduced-motion: reduce`.

To go fully offline, download the three files into `assets/js/vendor/` and
change the four `<script>` src values.

## The rules the design follows

- **Two values on the page, plus red in the menu only.** The page itself is
  `#000` on `#fff`; every grey is black at reduced alpha (`--ink-70`,
  `--ink-40`, …), never a hue. The brief specifies a red navigation, so
  `--red: #F5290D` is used **exclusively inside `.menu`** — black thin-line
  drawings of the three fields on red, items as black blocks. Nothing else on
  the page may use it. The top nav still inverts via `mix-blend-mode:
  difference` rather than a colour, and is hidden while the menu is open
  (difference over red renders cyan).
- **No people, no photography, no stock.** Every illustration is hand-authored
  inline SVG in `index.html`.
- **One line language.** All strokes inherit from the `.ill` block: `1.25`
  width, round caps, `vector-effect: non-scaling-stroke` so lines stay hairline
  at any size.
- **Bold typography.** Archivo 800/900 for display, tight negative tracking.
- **No dividers between sections.** The page reads as one continuous scroll;
  separation comes from whitespace (`--sec-y`) alone, not from rules. Hairlines
  survive only *inside* a component (list rows), never between sections.
- **Research Areas sits on the 12-column grid at four different spans and
  offsets** (1/5, 8/5, 2/5, 8/5 with staggered top margins), not in equal cells.
  An even grid of four reads as a stock feature strip however the cells are
  styled. Each item carries prose plus a small uppercase spec line of the actual
  methods — scoped as `.card .card__meta`, because `.card p` is (0,1,1) and
  outranks a single class, which otherwise capped the spec line at 42ch and,
  on mobile, dropped it into the same grid row as the description.
- **No section numbering.** Sections are named, not numbered. The only ordinals
  left are the four stages in *Inside the System*, where the order is the point.

## Motion vocabulary

Everything is driven by data attributes, so new sections need no new JS.

| Attribute | Effect |
|---|---|
| `data-draw` | path is measured and drawn by `stroke-dashoffset` instead of fading in |
| `data-parallax="-120"` | element travels 120px against the scroll across its section |
| `data-tilt-depth="14"` | hero only — layer follows the pointer at this strength |
| `data-reveal` | rises and fades in once, on entry |
| `data-scene-trigger="2"` | activates `[data-scene="2"]` in the sticky illustration |
| `data-pin` | marks a section that pins (wired explicitly in `main.js`) |

Two deliberate implementation choices worth not "tidying up" later:

- **The active stage in *Inside the System* is a CSS class, never a GSAP tween.**
  A tween writes an inline `opacity`; if a tick is dropped mid-transition
  (fast scroll, background tab, restored scroll position) the stale inline value
  overrides the CSS and two stages render on top of each other. A class cannot
  be stranded.
- **Which stage is active is measured, not triggered.** `pick()` compares each
  step against a reference line on every scroll update. Enter/exit callbacks are
  order-dependent and get skipped on a jump, which desynced the illustration
  from the highlighted step.
- **`.how__steps` carries a large `padding-block` lead-in/lead-out — do not
  remove it as "empty space".** The stage is pinned only while the grid is
  taller than the viewport. Without that padding the first and last steps cross
  the centre line *before* the stage pins and *after* it releases, so stages 1
  and 4 were never read beside a centred illustration — only 2 and 3 were.
  Measured before: step 1 crossed at illustration-offset +192px and step 4 at
  −138px; after: all four cross at 0.

Depth layers are nested — the outer `<g>` takes the tilt, the inner `<g>` takes
the parallax — so the two transforms never overwrite each other.

## The routing (page-length traces)

`initThread()` generates several continuous traces that run the height of the
document and draw themselves as you scroll. Three things about it are load-bearing:

- **Built in JS at 1:1 pixel scale, never as a stretched viewBox.** A normalised
  viewBox plus `vector-effect:non-scaling-stroke` makes the browser evaluate
  `stroke-dasharray` in *screen* space while `getTotalLength()` returns *viewBox*
  units. Over a ~15,000px page those differ by ~15x, and the draw-on-scroll
  renders as a repeating dash pattern — a broken line instead of one being drawn.
- **Corridors come from the live text column.** `textEdges()` reads `.wrap`'s box
  and padding, so routes are confined to the real margins and can't end up under
  a paragraph. On a phone the gutter is ~20px and each band collapses to a rail
  at the screen edge, which is correct — there is no room to wander there.
- **The RNG is seeded.** Routes must be identical across rebuilds, otherwise a
  resize reshuffles the whole pattern under the reader.

Geometry is orthogonal runs joined by 45-degree chamfers — the hero's line
language, so it reads as routing rather than decoration. Each trace is a single
unbroken subpath. Rebuilt (debounced) on resize, and once more on `load` so the
document height includes ScrollTrigger's pin spacers.

## Lower-half motion

Everything below *Inside the System* used to have only a one-shot fade-up, which
made the back half of the page feel inert next to the pinned scenes.
`initSectionMotion()` gives those sections scroll-**linked** (scrub) motion:

| Section | What moves |
|---|---|
| Research Areas | six planes at distinct rates — see below |
| Recognition | the award mark counter-drifts and rotates against its card |
| Internships / Contact | each row resolves individually (opacity 0.45 → 1, slight x) as it crosses the lower third |
| Collaboration | the two-cluster drawing counter-drifts against its section |
| Contact | a closing trace draws in and terminates in a node — the page's visual full stop |

### Research Areas depth stack

Six planes, travel in px across the section's scroll, back to front:

| Plane | Travel |
|---|---|
| `.research__bg-far` (concentric arcs) | 60 |
| `.research__bg-mid` (the trunk splitting into four) | 120 |
| `.research__bg-near` (nodes) | 190 |
| item text block (`h3, p`) | 84 |
| heading block (`.research__head`) | 92 |
| item illustration (`.card__ill`, + scale 1.06→0.97) | **260** |

Three rules this encodes, all learned the hard way here:

- **Every background plane stays below the foreground illustration's 260px.**
  At first `bg-near` travelled 340px and the backdrop visibly raced past the
  thing in front of it — the depth cue inverted.
- **Title and prose share one rate.** Moving them separately made adjacent
  lines drift together and apart, which reads as a spacing bug, not depth. The
  separation has to be between the illustration and the text block, never
  inside it.
- **The background planes are driven explicitly, not via `[data-parallax]`.**
  The generic helper's range left them finishing their travel around the middle
  of the section, so the backdrop sat still for the whole second half.

The heading is parallaxed via a `.research__head` **wrapper** — its children
carry `data-reveal`, and moving the same element with both would be two owners
on one property.

**One owner per property.** Elements driven here are excluded from
`initReveals()` via the `SCRUBBED` filter, and only elements *without*
`data-reveal` go in the drift list. Two tweens writing the same `opacity` is
exactly what caused the earlier stranded-state bug.

## The menu

A **half-width panel** (`min(58vw, 920px)`, full width below 1040px) over a
click-to-close scrim, opening from the right behind a **curved leading edge**.

The curve is an SVG `clipPath` in `objectBoundingBox` units applied to the panel
(`#menuClip`), animated by `initMenu` through one variable, `bite`:

    d = `M{b},0 Q0,0.5 {b},1 L1,1 L1,0 Z`     b: 1 → 0

The curve's **tip is pinned at x=0** — the panel's final left edge — for the
whole animation and never moves. Only the top and bottom corners travel, from
x=1 (the right edge) in to x=0, and the edge flattens at the moment they
arrive. So the outermost point of the curve lands first and stays; it does not
bulge out and shrink back. Close runs it in reverse, corners first.

It is a clip rather than a shape drawn outside the panel because the first
version put a bulge strip at `right:100%` — outside `.menu`, whose
`overflow:hidden` (needed for the drawings) clipped it away entirely, so the
panel arrived with a straight edge. The drawings are now clipped by
`.menu__art` instead and `.menu` does not clip at all.

Three things that must not be "simplified" back:

- **`.is-open` is the single source of truth, and there is no `busy` flag.**
  An earlier version gated open/close on a flag cleared in `onComplete`; when a
  timeline didn't complete the flag stuck at `true` and the menu stopped
  responding — and because `open()` then returned early, the `menu-open` class
  was never re-added and the blend-mode nav rendered cyan over the red. Any
  in-flight timeline is now killed on state change instead, with a `setTimeout`
  backstop so the panel always ends up hidden.
- **The `requestAnimationFrame` in `open()` is only for the no-GSAP fallback.**
  The CSS transition needs a frame between `display:flex` and `.is-open`;
  GSAP does not. Making the animated path wait on rAF meant it could simply
  never start.
- **The open timeline ends with `clearProps` on the items.** GSAP leaves an
  inline `transform`, and an inline transform outranks the `:hover` rule — with
  it left in place the menu links had no hover effect at all once the open
  animation had run. Handing the items back to CSS restores it.

The top bar carries no words — logo glyph and menu icon only. The toggle's
state lives in `aria-label`, not in visible text.

## Responsive behaviour

Mobile is **not** the desktop layout stacked. It is arranged differently on
purpose, because the desktop devices don't survive the translation:

| Width | Layout |
|---|---|
| > 1040px | two-column splits, one shared sticky stage for *Inside the System*, both scenes pinned |
| 721–1040px | everything stacks; the shared stage is dropped and each step carries its own glyph |
| ≤ 720px | as above, plus: **no pinning, no parallax, no counter-drift**; illustrations run full-bleed; Research becomes glyph-beside-text rows |

What changes below 1040px, and why:

- **The shared sticky stage is dropped entirely.** A sticky band covers each
  step's heading as it scrolls underneath, and the whole point of the stage —
  one illustration swapping in place — needs a tall viewport to read. Each step
  gets its own inline glyph instead (`.how__inline`), so there is no stage to
  desync from and no heading to cover.
- **The Route section is HELD during its transition, via CSS
  `position:sticky` — not a ScrollTrigger pin.** `.nis` supplies 210svh of
  scroll room and `.nis__pin` sticks for 100svh of it, so the section stays
  visually still while the tangle morphs into the route, exactly as the pinned
  desktop version does. A JS pin was tried first and rejected: it inserts a
  spacer and re-measures the document, which is both the classic source of
  mobile URL-bar jank and what made this section's geometry unstable between
  loads (its position read non-monotonically as the page was scrolled). Sticky
  needs no spacer and no re-measure. The morph's range is
  `top top → bottom bottom`, which maps it exactly onto the sticky travel.
- **The Guesswork writes itself in.** Like The Route, the section is held by
  CSS sticky; across that travel each of the three points is revealed with a
  left-to-right `clip-path` wipe, one after another, followed by the closing
  line — so the argument assembles while the page stays still instead of the
  whole section sliding in as one finished block (`initProblem`). The drawing
  sits *behind* the text at low opacity rather than below it: the copy
  describes a broken signal, so that is where the broken signal belongs, and
  it keeps the held box down to a single viewport.
  Note the selector is `.problem.sec--tall`, not `.problem` —
  `.sec--tall{min-height:0}` appears later in the same block at equal
  specificity and would otherwise win, leaving no scroll room to stick across.
- **Inside the System is a carousel on mobile.** The whole grid is held
  (`position:sticky`) so the section heading and the drawing both stay put,
  while the four step texts slide through it: the outgoing one exits left and
  the next arrives from the right, rather than queueing up from below. The
  steps are stacked in one absolutely-positioned box so they occupy the same
  place. The section heading was moved *inside* `.how__grid` (as `.how__head`,
  spanning both columns on desktop) so it can be held together with the
  drawing.
  Position and active stage both come from one scroll progress —
  `pick()` cannot be used here because the stacked steps all share the same
  document position. `pick()` is therefore scoped to `min-width: 1041px`.
  **`.how__grid` must set `align-items:stretch` on mobile:** the base rule sets
  `align-items:start`, which in a *column* flex makes every child shrink-to-fit
  rather than stretch — and `.how__steps` has only absolutely-positioned
  children, so it collapsed to width 0 and every step rendered one word per
  line on top of the others.
- **Entry ranges run `top 86%` → `top 26%` (`ENTER`).** They previously
  finished by `top 42%`, so every animation had already played out while its
  content was still near the bottom of the screen; this band keeps them
  mid-flight as the content crosses the middle.
- **The section exit fade starts at `bottom 40%`, not `bottom 78%`.** The range
  is measured from the section bottom, so for any section shorter than the
  viewport a generous start fires while it is still fully on screen — NIS is
  648px tall in an 844px viewport and began fading the moment it was centred.
- **Sections arrive from alternating directions and recede as they leave**
  (`initMobileFlow`). Every section entering the same way (up from below) and
  leaving the same way is what made the phone read as one endless column.
  `DIR` assigns each section −1 (from the left), +1 (from the right) or 0
  (vertical, used where the section already owns a motion of its own — NIS's
  morph, the four-stage sequence, the closing statement). On the way out a
  section fades to 0.06 and scales to 0.955, starting only once its tail is on
  screen (`bottom 78%`) so nothing dims while it is still being read.
- **`[data-reveal]` is opacity-only on mobile** (`transform:none`), because the
  movement and its direction now come from the section wrapper. Otherwise every
  element rises 24px on top of the section's own entrance.
- **`body`/`main` use `overflow-x: clip`, not `hidden`.** The sideways entries
  push wrappers past the viewport edge; `hidden` on the root reports page
  overflow (a pannable page on a phone) and turns the element into a scroll
  container, which breaks `position:sticky` and Lenis. `clip` contains it
  without either — desktop scrollytelling verified still pinning afterwards.
- **Mobile has its own motion rig, not a scaled-down desktop one.** Phones get:
  inner SVG depth layers at 55% of the desktop rate (the illustrations are
  full-bleed there, so the layers have room to travel); the whole drawing block
  travelling ~44–68px with a slight scale; and the strokes **drawing themselves
  on scrub** rather than on entry — with parallax necessarily gentler on a small
  screen, tying the drawing itself to the scroll is what makes the page feel
  responsive to the finger. Body text is deliberately left still: moving copy on
  a phone costs more legibility than it returns in depth.
- **Mobile scrubs use `scrub: true`, not a number.** A numeric scrub eases
  toward the scroll position via the ticker, which on touch reads as lag behind
  the finger. Direct scrub tracks 1:1.
- **No pinning.** A pinned section fighting a collapsing mobile URL bar is the
  single biggest source of scroll jank. The Route and Triad scenes still scrub,
  across their own section height instead of a held viewport.
- **Illustrations run full-bleed**, breaking the 20px gutter. Confined inside
  it they read as cramped thumbnails.
- **Text always sits above its illustration** (`order` on `.problem__text` /
  `.nis__copy` / `.collab__copy`). The art used to be hoisted above the copy,
  which buried each section's point below a drawing that only makes sense once
  you have read it.
- **The NIS morph gets its scroll distance from a `'+='` ScrollTrigger range,
  not from padding the section out.** An earlier fix gave `.nis__pin`
  `min-height:130svh` to buy the scrub room; that worked but cost ~500px of
  dead space with the copy stranded low in the box. The range is now
  independent of section height.
- **`.sec--tall`'s min-height floor is switched off on mobile.** It exists so
  two sections can't share a desktop viewport; phones never do that, so all it
  added was empty space — and because the box is centred, short sections sat
  low rather than in the middle. Removing it and tightening `--sec-y` took
  1025px out of the document.
- **The Research backdrop is given the viewBox's own aspect ratio**
  (`aspect-ratio: 1400/1000`). `preserveAspectRatio="slice"` on a tall, narrow
  box zooms the drawing enormously and every line runs off both edges — it read
  as stray lines leaving the screen rather than as a diagram.
- **Research becomes glyph-beside-text rows** rather than four stacked cards,
  which made that section an unreasonably long column.

Pinning is disabled on phones on purpose: a pinned section fighting a collapsing
mobile URL bar is the single biggest source of scroll jank. `gsap.matchMedia`
swaps the two behaviours and rebuilds them on orientation change, and
`ScrollTrigger.config({ignoreMobileResize:true})` stops the URL bar triggering
a refresh mid-scroll.

## Before launch

Placeholders that must be replaced:

| Item | Where |
|---|---|
| `https://nanoroutes.com/` | canonical + all `og:`/`twitter:` URLs |
| `assets/img/og-cover.png` | 1200×630 share image — not created yet |
| `hello@` / `internships@` / `partnerships@nanoroutes.com` | contact section, footer, menu |
| `Bengaluru, India` | footer |
| `investors@nanoroutes.com` | Investors section |

Content notes:

- The **Barkha Khurana introduction has been removed** for this demo, per the
  client. Act 2 of the brief is now *The Guesswork* (the problem) instead of a
  personal introduction. If a bio returns later, it slots between `#problem`
  and `#nis` without disturbing anything else.
- The **hero is the headline and nothing else** — no standfirst, no buttons.
  "Goodbye Guesswork. Hello Nanotech." is stated once on the page and never
  repeated. The scroll-velocity marquee band that used to sit between *Inside
  the System* and *Research Areas* has been removed at the client's request;
  the two sections now run straight on.
- The IISc **Grade A+ / AI for Digital Health & Imaging** entry is the only
  factual credential on the page; it comes from the brief.
- The publications list holds one designed empty state. There is a commented
  `TEMPLATE` block inside `#recognition` — duplicate it per verified entry.
- No metric, figure, partner or date is stated anywhere, because none were
  supplied. Forward-looking copy is written as intent ("intends to",
  "is designed to"), never as achievement.
