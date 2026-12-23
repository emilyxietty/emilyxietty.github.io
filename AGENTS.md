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
- `js/ease.js` — keeps the pond and the music page light on slow computers.
  It times the frames, and when they come too slowly the water is drawn on a
  smaller canvas and stretched (`Ease.water`); with no graphics card at all it
  goes straight to the lightest (`Ease.rest`), where the pond also draws each
  koi from one painted sheet (`whole`). Load it before `pond.js` or
  `piano-art.js`. A koi's pen work is about 440 characters: it is written once
  on a flat sheet (`inked`) and laid along the bent back in slices (`lay`), so
  do not go back to setting them one by one each frame.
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
- Going to or from the photo booth, whose page is black, the page darkens
  first: `js/header.js` lays a `.site-veil` over the inner pages, and the
  pond washes out to `NIGHT` in place of its usual pale (`js/pond.js`).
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
    left, whose palm is major and back minor (the right hand's back is a flat);
    a quick dip sounds it again, a shake wavers it, hands far apart echo; leaning a
    hand outward opens the voice or adds voices to the chord, thumb
    to finger plants the note or holds the chord, a fist rests, two fists
    clear, and a hand's height is its octave (low, middle, high). Tilting the
    head makes the next chord sharp (right) or flat (left): `watchHead` reads
    it, and `latch` gives it to a chord as it begins, so the head can come up or
    sway without changing what is held. What sings is the default hum, a piano
    or strings (`TONES`, the words after "with"; `&with=strings` in the
    address). Each new note in a tune starts after a tiny gap (`part`). The camera picture in the middle shows how all this is read. Hands
    and face
    are found by MediaPipe, loaded from a CDN (about 10 MB, kept in the
    browser's cache storage) as soon as hands is the sound, and run on the device. Without a camera, press and hold the water.
    The water it is played in is `static/piano-art/drops.js` (WebGL 2: a wave
    equation, and pigment carried on currents): `hit` is a drop landing, `hum`
    a held note ringing, `press` a wake; colour is gone in a few seconds and new
    colour pushes old aside, or it all mixes to brown; the hands are painted
    under its surface (`drawUnder`). The right hand's notes are a brush, letting
    their colour in from the fingertips (`brush`, `ink`). The left hand's chords are the drops.
    `music.html?sound=keys` (or `ocarina`, `hands`) opens on that sound.
    The camera waits for a first tap that is not on another sound, a link
    or the "?" (`begin`). That tap is heard as a drop (`plip`), and the
    camera picture stays faint until hands can play (`is-ready`). A phone may
    put the sound to sleep as the camera comes on: `listen` watches its clock
    and wakes it.
  - `photobooth.html` (`static/photobooth/`): a photo booth with two
    rooms, chosen by the words under the window. The page opens as
    the front of a twin-lens camera, straight on and edge to edge
    (`camera.webp`, a render, no brand on it), with "touch to start" on its
    screen. That screen is the
    window itself drawn small (`stand` in `photobooth.js`, `.is-front` in
    the css: both hold where the screen is in the picture), so the room is already moving in it, and touching it grows it into the
    window. The camera stays round it, black, all the way: `camera-near.webp`
    is the same render closer up (without the red button, which would sit
    under the menu), and the finished strip lies on `leather.webp`.
    The rooms can be changed there too. In "tank" the camera's picture is
    only made a little darker (`light.js`, WebGL; Emily wants her real room, with
    no background removed) and one fish swims in it, at a depth of its own,
    in front of the person or behind and round their face (`goldfish.js`,
    WebGL 2: a fish on a spine, lit in the round, then written out in small
    characters like ASCII art, `TYPE`; its eye is a dark gap with one bright
    character in it). In "smiski"
    (`smiski.js`) the lights are low and small glowing figures, in the round
    (`smiski.js` has the joints, `solid` puts a body on them, and `figure.js`,
    a WebGL shader, lights it; Emily wants them like the real
    ones: a round head two fifths of the height, a slim smooth body with no
    joint sticking out, so each limb is one curve, `bend`, small eyes far
    apart, hardly a nose), sit on the person's head,
    stand behind them, walk along their shoulders and do things (`ACTS`:
    walk, hoop, cheer, stack, sweater, think, teach, sit, nap);
    adding one means adding a pose to `ACTS` and to `TURNS`. A finger heart
    (thumb crossed over the first finger: `crossed`, `adore`) sends pixel hearts up
    in either room (`PIXELS`). Pinching
    and opening the fingers makes a fish or a smiski (a mouse presses and
    drags); one already there can be picked up, pulled out of the
    picture or clicked away, and "clear" empties the booth; a peace sign, the red mark or space takes the photos: 1, 2 or 4, chosen
    beside "clear" (`SHAPES`: four are a 2 x 6 in strip, two a 4 x 6 in card,
    one a 4 x 3 in card). `look.js` finds
    hands, faces and the person's outline with MediaPipe, loaded from a
    CDN only after "touch to start", on a thread of its own (it starts itself
    again as a worker; without one it works on the page); no picture leaves the
    page. It has to run on phones and old laptops: the window is drawn at the
    size the screen shows it and less finely if the computer cannot keep up
    (`LEVELS`, `pace`, `fit`), each smiski keeps its last picture and only a few
    are lit anew each time (`shine`, `turns`), and a photo is still taken at
    full size (`snap`). Tall narrow pages get the middle half of the camera
    pictures (`camera-tall.webp`, `camera-near-tall.webp`): cut them again if
    the camera changes. `paint.js`
    holds the paintings (the koi copied from the music page, now only a
    sticker, a lily and a bubble that are resting) and the ragged edge every picture has.
    Once the strip is out it can be decorated (`decorate.js`): six
    colours of paper (`PAPERS`) and painted stickers (`kinds`), tapped
    or dragged on, sized by the dot at the corner, and pulled off to
    remove; `finish` in `photobooth.js` makes the picture that is saved
    and printed a moment after each change. Pulling the strip down
    by its paper (`keep`, `pull`) takes it out of the slot, and only then are
    there save, share, print and again; pushed back up it can be decorated again. Everything prints on one 4 x 6 in sheet: the strip twice, two photos once,
    one photo twice.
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
