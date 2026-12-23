# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this repo is

A personal portfolio site for Emily Xie, deployed via **GitHub Pages** at
`emilyxietty.github.io`. It is a **static site** — plain HTML, CSS, and
vanilla JS. There is no build step, no package manager, no Jekyll config.

## Layout

- `index.html` — the home page: a koi pond seen from above. Just water,
  fish, a few lily pads, and her name written into the water in the
  middle (the `<h1>` in `.intro` is the source; it is hidden once the
  script runs). Each lily pad carries a
  page name and is a link to that sub-page (the `<a class="pad-link">`
  elements); the koi and the small fish are decoration.
- `js/pond.js` — everything the pond does: paints the watercolour wash
  and lays moving water over it (`#water`: a small WebGL shader, `SURFACE`,
  bends the wash and throws a net of light across it; without WebGL the
  wash is drawn still; `writeName` paints the name into the wash, so waves
  bend it too), builds each koi (`buildKoi`: flat washes for body, fins and
  markings, with the characters drawn over them as pen work), swims them
  around a slow lap of the pond (`ring`), paints and drifts the lily pads
  (`buildPad`, `Pad`; `paintLily` is the flower some carry, and a `Pad`
  with no link is a small pad that only holds a lily), draws ripples, answers the cursor (it drags real waves through the water: `WAVES` is a
  small wave-equation simulation run in WebGL, stepped by `stir`, which
  the koi's tails also ripple; a click on a koi strokes it and it says
  something, `CHAT`; a click on open water drops food, `feed`;
  koi come over and circle a cursor that rests or moves gently, and bolt
  from a fast sweep or a click), and plays the wash-out transition on
  click. `css/pond.css` only places the layers and sets the type.
- `pages/home.html` — a redirect to `index.html` (the old Netflix-style
  home lived here). There is no about page any more; it was removed.
- `js/topbar.js` — now only used by the unlinked `pages/play.html`: wraps `.navbar` in a top bar with the
  EMILYXIE wordmark and adds a Home tab, both linking back to the pond.
  Pages set `data-root` on `<html>` so it can build relative paths.
- `css/netflix.css` — the inner pages' top bar. The rest of the file
  (profile picker, Netflix-style home) is unused since the pond replaced
  both.
- `css/dark.css` — optional Netflix (dark) skin for the inner pages.
  Currently **not linked** anywhere: the inner pages are pastel, only the
  picker + home are dark. Add it after `netflix.css` to darken a page.
- `css/header.css` — the one top header shared by the inner pages (name on
  the left back to the pond, the pages on the right). Each inner page has
  the same `<header class="site-head">` markup; change it in all of them.
- `ghiblify/picks.html` — the Ghiblify demo as the site shows it: it loads
  `ghiblify/demo/` untouched and narrows its backgrounds to the list in
  `PICKS`. `pages/ghiblify.html` frames this file, not `demo/index.html`.
- `pages/` — the inner pages. Each one that is on the pond has a lily pad
  in `index.html`:
  - `resume.html` (`css/resume.css`, `js/river.js`): the resume as small
    type beside a river painted down the left of the page, with one koi
    in it that can be steered. The river also has reeds, a frog on
    lily pads and drifting petals (`settle` in `river.js`), and
    each workplace has its logo (`images/logos/`, from Wikimedia Commons).
    The koi speaks every few seconds in a watercolour speech bubble; an
    element with `data-says="..."` gives it a line to say as it swims in
    beside that part of the page.
  - `ghiblify.html`: the extension running in a window (`ghiblify/demo/`)
    on plain water, styled inline, with links to the Web Store and GitHub.
  - `music.html` (`static/piano-art/`): a piano that paints; every key
    is a note and a watercolour mark. Its links read "make music". The
    page opens on "hands", and the keys sound as a piano or an ocarina: z, x
    and c, or the words under the instrument, beside the octaves. With the ocarina the keyboard
    becomes a painted blue ocarina (`paintOcarina`), lily pads float on
    the water (`rafts`), and notes are fairies and frogs that make for
    them instead of koi and pads. "hands" (z) puts the keys away and is
    played in the air through the camera, all in `static/piano-art/hands.js`
    (it borrows the water, pen and sound through `window.Pond`): the
    shape of each hand is c to b (one to five fingers, thumb and little
    finger, thumb and first finger), a note on the right and a chord on the
    left, whose palm is major and back minor (the right hand's back is a duet);
    a quick dip sounds it again, a shake wavers it, hands far apart echo; leaning a
    hand outward opens the voice or adds voices to the chord, thumb
    to finger plants the note or holds the chord, a fist rests, two fists
    clear, and a hand's height is its octave (low, middle, high). The camera
    picture in the corner shows how the hands are read. Hands
    are found by MediaPipe, loaded from a CDN (about 10 MB, kept in the
    browser's cache storage) as soon as hands is the sound, and run on the device. Without a camera, press and hold the water.
    The water it is played in is `static/piano-art/drops.js` (WebGL 2: a wave
    equation, and pigment carried on currents): `hit` is a drop landing, `hum`
    a held note ringing, `press` a wake; the hands are painted
    under its surface (`drawUnder`), and so are the koi, one for each note of
    the right hand (`moveFish`). The left hand's chords are the drops.
    `music.html?sound=keys` (or `ocarina`, `hands`) opens on that sound.
    The camera waits for a first tap that is not on another sound, a link
    or the "?" (`begin`). That tap is heard as a drop (`plip`), and the
    camera picture stays faint until hands can play (`is-ready`). A phone may
    put the sound to sleep as the camera comes on: `listen` watches its clock
    and wakes it.
  - `photobooth.html` (`static/photobooth/`): a photo booth made to look
    like a real one: a walnut and cream enamel cabinet
    (`photobooth.css`; its materials are painted by `machine.js`) with a
    lit sign, a coral curtain, and a strip that hangs out of a slot
    until it is pulled (`Machine.deliver`). It has three rooms, chosen
    by the keys under the window; before "step in" the curtain is half
    open on the chosen one, and is drawn while it is changed (`change`,
    `move`). In "pond" the camera's whole picture, room included, is a
    softly lit reflection on moving water (`water.js`, WebGL: `kind` is
    the filter; Emily wants it light and cute, with no cut-out edges and
    her background kept), and koi swim under the surface through it, all
    one way round, keeping apart, bending as they turn, staying inside
    the picture and off faces. In "smiski" (`smiski.js`) the lights are
    low and small glowing figures, drawn from scratch each frame on a
    few joints, sit on the person's head, stand behind them, walk along
    their shoulders and do things (`ACTS`: walk, hoop, cheer, stack,
    thumb, sweater, think, teach, sit, nap); adding one means adding a
    pose to `ACTS` and to the `turns` of `SMISKIS`. In "christmas"
    (`winter.js`) it is a snowy evening with a string of lights, a small
    pine and caramel puppies with a robin, drawn like a printed card
    (thick ink line, flat colour, fat snow), all original characters
    (keep them so: no Peanuts or other borrowed ones on the public
    site); they live by the same rules as the smiskis (`Smiski.open`
    takes a cast) with `ACTS` and drawing of their own. Pinching and
    opening the fingers makes a koi, a smiski or a puppy (a mouse
    presses and drags); one already there can be picked up, pulled out
    of the picture or clicked away, and "clear" empties the booth; a
    peace sign, the red mark or space takes four photos. `photobooth.js`
    finds hands, faces and the person's outline with MediaPipe, loaded
    from a CDN only after "step in"; no picture leaves the page.
    `paint.js` holds the paintings (the koi copied from the music page,
    a lily and a bubble that are resting) and the ragged edge each
    picture has on the strip. The strip is 2 x 6 in at 600 dpi, and
    prints twice on a 4 x 6 in sheet.
  - also `swift.html`, `tempo.html`, `tempoapp.html`, `debateresume.html`,
    `newtab.html`, and `play.html` (kept on disk, unlinked).
- `css/style.css` — primary stylesheet for `index.html`. The bottom of the
  file contains a "Light Blue Theme" block that redefines the original
  palette variables to light/cute equivalents; the cascade carries the new
  colors through every selector (including `::before` surface overlays).
- `js/script.js` — landing-page interactivity (sidebar toggle, page nav,
  testimonials modal).
- `images/` — assets for `index.html` (currently just `avatar.jpeg`, the
  favicon `soot_48.png`, and `projects/` if re-added).
- `static/` — assets for the sub-pages in `pages/` (their own CSS, JS,
  plugins, and images).
- `swift-quotes/`, `tempo/` — self-contained mini-sites/projects linked
  from `pages/swift.html` and `pages/tempo.html`.
- `ghiblify/imgur/` — `.webp` mirror of Ghibli stills served from
  `https://emilyxietty.github.io/ghiblify/imgur/...`. Likely consumed by
  the **Ghiblify v1 Chrome extension** for backgrounds. v2 bundles its
  own images, so this is only kept alive for v1 users in the wild — do
  not delete without confirming v1 is sunset.
- `chromeprivacy.html`, `privacypolicy.html`, `termsconditions.html` —
  standalone legal pages for shipped apps.

## How to work in this repo

- **Preview locally**: `python3 -m http.server 8000` from the repo root,
  then visit `http://localhost:8000`. Use a real server (not `file://`)
  so relative paths and Google Fonts work.
- **Edits go to the source files** — no compile/bundle step. A change to
  `css/style.css` or `index.html` is what ships once pushed to `main`.
- **Deployment**: pushing to `main` auto-deploys via GitHub Pages.

## Conventions

- Keep the site framework-free. Don't introduce React, a bundler, or a
  package manager workflow unless explicitly asked — it would break the
  zero-build GitHub Pages deploy model.
- Relative paths (`./css/...`, `./images/...`, `../static/...`) — keep
  them relative so the site works from any base URL.
- New sub-pages live in `pages/` and should link back to `../index.html`.
- Images should be reasonably sized for web (don't commit multi-MB
  originals; prefer WebP/optimized JPEG/PNG).
- When editing `index.html`, watch for stale selectors in `js/script.js`:
  the script queries elements like `[data-select]` directly and will
  throw a TypeError if those elements are removed from the DOM, which
  halts all script execution below the failure point.

## Theme notes

- The light-blue theme works by **redefining variables at the bottom of
  `css/style.css`**, not by overriding individual rules. If you need to
  recolor something globally, edit those variable values rather than
  adding `!important` overrides.
- The original theme uses `::before` pseudo-elements with `inset: 1px`
  to paint card surfaces. Any rule that hardcodes an `hsl()`/`hsla()`
  color (instead of using a variable) will bypass the palette swap and
  needs its own targeted override — e.g. `.navbar` does this.
- Font is **Quicksand** (loaded via Google Fonts in `index.html`),
  falling back to Poppins.

## Things to be careful with

- Many of the commented-out HTML sections (testimonials, blog, contact,
  service grid, clients) reference assets that have been deleted.
  **Don't uncomment them blindly** — verify the assets exist first.
- The portfolio article (`<article class="portfolio">`) was removed
  from `index.html` along with its filter/select markup. The matching
  JS handlers in `js/script.js` were also removed; don't re-add one
  without the other.
- The pond is deliberately spare: water, fish and lily pads, no navbar,
  cards, or scenery. Adding a page means adding one `.pad-link` to
  `index.html`, not more UI.
- A page's name is set across its lily pad, which drifts slowly and holds
  still while hovered; without JavaScript the links fall back to a plain
  list.
- Inner pages stay pastel and get a `.topbar` (EMILYXIE wordmark + pill
  navbar) injected by `js/topbar.js`.
- `ghiblify/imgur/` exists for the extension, not the portfolio. No
  HTML in this repo links to it.
