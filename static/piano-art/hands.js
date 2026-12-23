'use strict';

/*
 * hands: the make music page played in the air.
 *
 * The camera watches two hands, and they do the two things a harmonizer
 * needs: the right is the mouth and the left is the harmony. Both speak the
 * same few words.
 *
 *   the shape             which: c d e f g are one to five fingers, a is thumb
 *                         and little finger, b is thumb and first finger. the
 *                         note (right), the chord (left)
 *   height                which octave: low, middle or high
 *   leaning               how much: outward opens the voice from a hum to an
 *                         "ah", or calls in up to five more voices
 *   thumb and finger      keep it: the left holds its chord, the right plants
 *   touching              its note, which sings each time the loop comes round
 *   a fist                rest. both together, for a moment, clear the water
 *   turning it over       its back to the camera: the left hand's chord is
 *                         minor, and the right hand's note is flat
 *   a quick dip           sound it again, as if tapping the water
 *   a shake               it wavers
 *   hands far apart       echo
 *   the head              for chords only: tilted right the next one is sharp,
 *                         tilted left, flat. it is read as the chord begins, so
 *                         the head can come up again, and may sway: see `latch`
 *
 * What sings is the page's own voice, a piano or strings (`TONES`), chosen below the water.
 *
 * What is heard happens to the water (drops.js). A chord is a drop for each
 * voice, falling round the left hand: rings roll out from it, its colour
 * billows out, and while it is held the water goes on ringing there, closer
 * the higher the note, and where their rings cross is the pattern of the
 * chord. A note is a brush: the right hand's raised fingertips let its colour
 * into the water, wherever they go, in a wider stroke the more the voice opens,
 * and the current carries it off. A planted note stays as a little of its
 * colour, and blooms every time the loop comes round. The hands are under the
 * surface, bent by all this. A small picture in the middle shows what
 * the camera sees and how the hands in it are being read.
 *
 * Grow with one hand and bloom with the other is the idea of cupidbity's
 * "spiderlily" (github.com/cupidbity/spiderlily); the harmony is a bow to
 * Imogen Heap. The hands are found by MediaPipe, fetched the first time the
 * hands are chosen and run on this device: no picture or sound leaves it.
 *
 * Without a camera the mouse or a finger will do: see `wirePointers`.
 *
 * This file borrows the pond's water, pen and sound from piano-art.js through
 * `window.Pond`, which calls `frame` once a frame.
 */
(function () {
  var P = window.Pond;
  if (!P) return;
  var win = window, doc = document, TAU = Math.PI * 2;
  var clamp = P.clamp, rnd = P.rnd, smooth = P.smooth, rgba = P.rgba;

  var CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  var FACE = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  /* ─── what can be played ───────────────────────────────────────── */

  /* Seven shapes, the seven notes of C. For the left hand each is the root of
     a chord, major with the palm to the camera and minor with the back. */
  var LETTERS = 'cdefgab', STEPS = [0, 2, 4, 5, 7, 9, 11];
  var MINOR = [false, true, true, false, false, true, true];   // which are minor if nothing says otherwise
  /* which tips are up in each shape, 1 to 7 */
  var TIPS = [[], [8], [8, 12], [8, 12, 16], [8, 12, 16, 20], [8, 12, 16, 20, 4], [20, 4], [8, 4]];
  var PANS = [-0.15, 0.4, -0.45, 0, 0.6];
  var VOICES = 5;

  var BEAT = 60 / 76;                 // seconds
  var LOOP = BEAT * 8;                // how long before a planted note sings again
  var MOST = 8;                       // planted notes at once: one more and the oldest wilts

  /* ─── state ────────────────────────────────────────────────────── */

  var on = false;                     // is this the sound now
  var left = makeHand('left'), right = makeHand('right');
  var chord = { i: 0, oct: 1, minor: false, grow: 0, held: false, since: 0, settled: 0, bend: 0, settledBend: 0, left: -9, bentAt: -9, stale: false, hits: 0, rang: -9 };
  var voice = { i: 7, bloom: 0, y: 0, x: 0, since: 0, settled: 7, bend: 0, settledBend: 0, hits: 0, rang: -9 };
  var planted = [];                   // planted notes
  var rings = [];
  var pool = null, drops = [], falling = [], home = [0, 0];     // the live water, beads in the air, chord notes about to land
  var clearing = 0;
  var space = 0;                      // how far apart the hands are, as echo

  /* the head: how far it is tilted (in degrees, to its own right), and what that
     asks for: 1 a sharp, -1 a flat */
  var head = { tilt: 0, rest: 0, bend: 0, since: -9, used: -9, seen: -9, eyes: null, next: 0 };

  function makeHand(side) {
    return {
      side: side, here: 0, seen: -9, came: -9, from: null,
      x: 0, y: 0, much: 0,
      sign: null, raw: null, rawFor: 0,             // what it is showing: 0 to 7, or 'keep'
      up: [false, false, false, false], thumb: false, out: false, back: false, oct: 1, kept: false, doubt: 0,
      move: null, dips: 0, dipped: -9, turns: [], shake: 0,        // what it is doing: see `moves`
      pts: null, fx: euro(), fy: euro(), fm: euro()
    };
  }

  /* The One Euro filter: steady while a hand is still, quick when it moves.
     (Casiez, Roussel and Vogel, 2012) */
  function euro() {
    var x = null, dx = 0;
    function mix(cut, dt) { var r = TAU * cut * dt; return r / (r + 1); }
    var f = function (v, dt, slow, quick) {
      if (x === null) { x = v; dx = 0; return v; }
      dx += ((v - x) / dt - dx) * mix(1, dt);
      x += (v - x) * mix(slow + quick * Math.abs(dx), dt);
      return x;
    };
    f.reset = function () { x = null; };
    return f;
  }

  /* ─── the words ────────────────────────────────────────────────── */

  var say = doc.createElement('p'), saying = '', sayTimer = 0;
  say.className = 'hands-say';
  say.setAttribute('role', 'status');
  doc.body.appendChild(say);

  function tell(text) {
    if (text === saying) return;
    /* a line that only counts up is changed where it stands */
    if (text && saying.split(' · ')[0] === text.split(' · ')[0] && say.textContent === saying) { say.textContent = saying = text; return; }
    if (text && saying.split(' · ')[0] === text.split(' · ')[0] && sayTimer) { saying = text; return; }
    saying = text;
    win.clearTimeout(sayTimer); sayTimer = 0;
    say.classList.remove('is-on');
    if (text) sayTimer = win.setTimeout(function () { sayTimer = 0; say.textContent = saying; say.classList.add('is-on'); }, say.textContent ? 450 : 30);
  }

  /* One thing to try at a time; each line waits until it has been done. */
  var LESSON = [
    ['hold up your right hand. one to five fingers sing c d e f g', function () { return done.notes > 2; }],
    ['thumb and little finger is a. thumb and first finger is b', function () { return done.thumbs > 1; }],
    ['lean it outward to open the voice, and in to hush it', function () { return done.most - done.least > 0.3; }],
    ['raise or lower it for another octave', function () { return done.octaves > 1; }],
    ['now the left hand, for chords. the shapes are the same, and leaning out adds more drops', function () { return done.chords > 2; }],
    ['turn the left hand over, its back to the camera, for minor', function () { return done.minor; }],
    ['turn the right hand over, its back to the camera, for a flat', function () { return done.flat || done.wait > 14; }],
    ['tilt your head right as you play a chord and it is sharp. left is flat', function () { return done.bent || !camera.face || done.wait > 14; }],
    ['dip either hand quickly, as if tapping the water, to sound it again', function () { return done.dipped || done.wait > 14; }],
    ['touch thumb to finger, the others up, to keep the chord', function () { return done.held; }],
    ['do the same on the right to plant the note', function () { return done.planted; }],
    ['shake a hand and it wavers', function () { return done.shook || done.wait > 14; }],
    ['hold your hands far apart for an echo', function () { return done.apart || done.wait > 14; }],
    ['two fists for a moment clear the water', function () { return done.cleared || done.after > 9; }]
  ];
  var MOUSE_LESSON = [
    ['no camera, so press and hold the right of the water to sing', function () { return done.sung > 1.5; }],
    ['now hold the left for a chord. it stays when you let go; tap to stop it', function () { return done.grown > 1.5; }],
    ['a quick tap on the right plants a note', function () { return done.planted; }]
  ];
  var MINOR_STEP = 5, DIP_STEP = 8, SHAKE_STEP = 11, APART_STEP = 12;     // these count only when asked for
  var done, step = 0;
  function afresh() {
    step = 0;
    done = { sung: 0, grown: 0, notes: 0, chords: 0, least: 1, most: 0, octaves: 0, thumbs: 0, minor: false, flat: false, bent: false, dipped: false, shook: false, apart: false, wait: 0, held: false, planted: false, cleared: false, after: 0 };
  }
  afresh();

  function teach(dt) {
    if (camera.state === 'learning') tell('learning what hands look like · ' + (progress() < 1 ? Math.floor(progress() * 100) + '%' : 'nearly there'));
    var list = camera.state === 'on' ? LESSON : camera.state === 'none' ? MOUSE_LESSON : null;
    if (!list) return;
    if (deaf()) { tell('the sound has gone to sleep. tap the water to wake it'); return; }
    if (voice.bloom > 0.12) done.sung += dt;
    if (chord.grow > 0.12) done.grown += dt;
    if (step === list.length - 1) done.after += dt;
    if (left.now || right.now) done.wait += dt;       // the finer things are not insisted on
    while (step < list.length && list[step][1]()) { step++; done.wait = 0; }
    tell(step < list.length ? list[step][0] : '');
  }

  /* ─── the camera, and finding hands in it ──────────────────────── */

  var camera = { state: 'off', video: null, stream: null, finder: null, face: null, last: -1, next: 0, turn: 0 };

  function openCamera() {
    var turn = ++camera.turn, md = win.navigator.mediaDevices;
    if (!md || !md.getUserMedia) { camera.state = 'none'; return; }
    camera.state = 'asking';
    tell('may the pond see your hands? the picture stays on this device');
    md.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 }, facingMode: 'user' }, audio: false })
      .then(function (stream) {
        if (turn !== camera.turn) { stop(stream); return null; }
        var v = camera.video || (camera.video = doc.createElement('video'));
        camera.stream = stream;
        v.muted = true;
        v.playsInline = true;
        v.srcObject = stream;
        /* the picture goes up at once: something to look at, and a phone may not run a video that is not on the page */
        frameBox.insertBefore(v, map);
        frameBox.classList.add('is-on');
        camera.state = 'learning';
        return Promise.all([v.play(), finder()]).then(function () {
          if (turn !== camera.turn) return;
          camera.state = 'on';
          camera.last = -1;
        });
      })
      .catch(function (err) {
        if (turn !== camera.turn) return;
        if (win.console) console.warn('hands: no camera or no hand tracking', err);
        closeCamera();
        camera.state = 'none';
      });
  }

  function stop(stream) { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); }

  function closeCamera() {
    camera.turn++;
    stop(camera.stream);
    camera.stream = null;
    if (camera.video) camera.video.srcObject = null;
    frameBox.classList.remove('is-on', 'is-ready');
    camera.ready = false;
    head.bend = 0; head.eyes = null; head.seen = head.used = -9; head.next = 0; view = null;
    mg.clearRect(0, 0, map.width, map.height);
    camera.state = 'off';
  }

  /* What finds the hands is about ten megabytes, so it is sent for as soon as
     the hands are the sound (unless the device is saving data), not once the
     camera is on, and is kept in the browser for next time. */
  var fetching = null, got = {}, HEFT = { model: 7819105, wasm: 9423986 };      // sizes once unpacked
  function progress() { return clamp((got.model || 0) / HEFT.model * 0.75 + (got.wasm || 0) / HEFT.wasm * 0.25, 0, 1); }

  function fetchAll(url, name) {
    var shelf = win.caches ? win.caches.open('hands-0.10.14').catch(function () { return null; }) : Promise.resolve(null);
    return shelf.then(function (c) {
      return (c ? c.match(url).catch(function () {}) : Promise.resolve()).then(function (had) {
        if (had) return had.arrayBuffer().then(function (b) { got[name] = HEFT[name]; return b; });
        return win.fetch(url).then(function (r) {
          if (!r.ok) throw new Error(url + ' ' + r.status);
          if (!r.body || !r.body.getReader) return r.arrayBuffer();
          var from = r.body.getReader(), parts = [];
          got[name] = 0;
          return from.read().then(function next(q) {
            if (q.done) return new Blob(parts).arrayBuffer();
            parts.push(q.value); got[name] += q.value.length;
            return from.read().then(next);
          });
        }).then(function (b) {
          got[name] = HEFT[name];
          if (c) c.put(url, new Response(b.slice(0))).catch(function () { /* no room: it is fetched again next time */ });
          return b;
        });
      });
    });
  }

  function fetchFinder() {
    return fetching || (fetching = Promise.all([
      import(CDN + '/vision_bundle.mjs').then(function (m) {
        return m.FilesetResolver.forVisionTasks(CDN + '/wasm').then(function (files) {
          return fetchAll(files.wasmBinaryPath, 'wasm').then(function (b) {
            files.wasmBinaryPath = URL.createObjectURL(new Blob([b], { type: 'application/wasm' }));
            return [m, files];
          });
        });
      }),
      fetchAll(MODEL, 'model'),
      fetchAll(FACE, 'face').catch(function () { return null; })       // without it there are only no sharps
    ]).catch(function (err) { fetching = null; throw err; }));
  }
  function fetchEarly() {
    var line = win.navigator.connection;
    if (!(line && line.saveData)) fetchFinder().catch(function () { /* tried again when it is needed */ });
  }

  function finder() {
    if (camera.finder) return Promise.resolve(camera.finder);
    return fetchFinder().then(function (all) {
      var m = all[0][0], files = all[0][1];
      function make(on) {
        return m.HandLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetBuffer: new Uint8Array(all[1].slice(0)), delegate: on }, runningMode: 'VIDEO', numHands: 2,
          minHandDetectionConfidence: 0.7, minHandPresenceConfidence: 0.7, minTrackingConfidence: 0.6     // or it finds hands in curtains
        });
      }
      return make('GPU').catch(function () { return make('CPU'); })
        .then(function (f) {
          /* one after the other: two at once get in each other's way */
          if (!all[2]) return f;
          return m.FaceDetector.createFromOptions(files, {
            baseOptions: { modelAssetBuffer: new Uint8Array(all[2].slice(0)), delegate: 'CPU' }, runningMode: 'VIDEO', minDetectionConfidence: 0.5
          }).then(function (e) { camera.face = e; return f; }, function () { return f; });
        });
    }).then(function (f) { camera.finder = f; return f; });
  }

  function gap(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }

  function flat(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  /* What a hand is showing. `w` is the finder's guess at the hand in depth and
     `p` its place on the page; a raised finger's tip is further from the wrist
     than its middle joint in both, and a curled one's nearer. The first is
     poor for a hand seen from the side and the second for one pointing at the
     camera, so they are averaged: about 1.2 or more up, 0.85 or less down.

     The thumb is only asked about where it matters: it is what makes four
     into five, and one into seven. For that last it has to be held well out,
     since few people keep it tucked in as they point. Anything that is not
     one of the shapes, such as a hand halfway between two, says nothing (null)
     and changes nothing. */
  function signOf(h, w, p) {
    var size = gap(w[0], w[9]), n = 0, i, out = [8, 12, 16, 20].map(function (t) {
      return (gap(w[t], w[0]) / gap(w[t - 2], w[0]) + Math.min(1.6, flat(p[t], p[0]) / flat(p[t - 2], p[0]))) / 2;
    });
    /* it takes more to raise a finger than to keep it raised, so none flickers */
    for (i = 0; i < 4; i++) h.up[i] = out[i] > (h.up[i] ? 0.98 : 1.08);
    h.thumb = gap(w[4], w[17]) / gap(w[2], w[17]) > (h.thumb ? 0.88 : 0.96);
    h.out = gap(w[4], w[5]) / size > (h.out ? 0.52 : 0.63) && gap(w[4], w[17]) / gap(w[2], w[17]) > 1;
    /* palm or back: which way round the wrist and the first and last knuckles
       go. edge-on it could be either, so it stays what it was */
    i = ((p[5][0] - p[0][0]) * (p[17][1] - p[0][1]) - (p[5][1] - p[0][1]) * (p[17][0] - p[0][0])) / Math.pow(flat(p[0], p[9]), 2);
    if (h.side === 'left') i = -i;
    if (Math.abs(i) > 0.2) h.back = i < 0;
    if (Math.abs(i) < 0.1) return null;              // and its fingers hide one another
    /* thumb and first finger touching, with the first bent to do it and two others up */
    if (gap(w[4], w[8]) / size < (h.raw === 'keep' ? 0.5 : 0.36) && h.up[2] && (h.up[1] || h.up[3]) &&
        out[0] < (out[1] + out[2] + out[3]) / 3 - 0.08) return 'keep';
    if (h.up[3] && !h.up[0] && !h.up[1] && !h.up[2]) return 6;
    while (n < 4 && h.up[n]) n++;
    for (i = n; i < 4; i++) if (h.up[i]) return null;
    return n === 4 && h.thumb ? 5 : n === 1 && h.out ? 7 : n;
  }

  /* Is it held up to play? One in a lap, on its way down or round a phone points
     down or to the side, and says nothing. */
  function raised(p) { return p[0][1] - p[9][1] > 0.35 * flat(p[0], p[9]); }

  /* how far it leans outward, as how much: a little when it leans well in,
     most of it upright, all of it leaning out */
  function leanOf(h, p) {
    var a = Math.atan2(p[9][0] - p[0][0], p[0][1] - p[9][1]) * 180 / Math.PI;
    if (h.side === 'left') a = -a;
    return clamp(a < 0 ? 0.72 + a / 40 * 0.6 : 0.72 + a / 28 * 0.28, 0.12, 1);
  }

  /* What a hand is doing, whatever it shows, in lengths of its own palm, so that
     near the camera or far it is the same. A dip is a quick drop that stops
     short: a hand lowered to another octave, or put away, goes further. A shake
     is turning back, side to side, several times in a moment. */
  function moves(h, t, p) {
    var size = Math.max(8, flat(p[0], p[9])), x = p[9][0], y = p[9][1], m = h.move, dt, vy, far;
    if (!m || t - m.t > 0.25) { h.move = { t: t, x: x, y: y, vy: 0, quick: -9, top: y, armed: 0, dir: 0, turn: x, turned: t }; h.turns = []; return; }
    dt = Math.max(t - m.t, 1 / 120);
    vy = (y - m.y) / size / dt;
    m.vy += (vy - m.vy) * 0.7;
    if (Math.abs(m.vy) > 1.8) m.quick = t;
    if (m.vy <= 0.6 && !m.armed) m.top = y;
    if (m.vy > 3.2) m.armed = m.armed || t;
    if (m.armed && m.vy < 1.2) {
      far = (y - m.top) / size;
      if (far > 0.3 && far < 1.7 && t - m.armed < 0.35 && t - h.dipped > 0.16 && !h.shake) { h.dips++; h.dipped = t; }
      m.armed = 0; m.top = y;
    }
    /* `turn` is the furthest it has gone this way */
    far = (x - m.turn) / size;
    if (!m.dir || far * m.dir > 0) { if (Math.abs(far) > 0.04) { m.dir = far > 0 ? 1 : -1; m.turn = x; } }
    else if (Math.abs(far) > 0.12) {
      if (t - m.turned < 0.3) h.turns.push(t);
      m.dir = -m.dir; m.turn = x; m.turned = t;
    }
    h.turns = h.turns.filter(function (q) { return t - q < 0.7; });
    h.shake = clamp((h.turns.length - 2) / 2, 0, 1);
    m.t = t; m.x = x; m.y = y;
  }

  /* Low, middle or high: where on the page the two lines between them are, from
     the top. A line has to be crossed by a little (`was` is the side it was
     on), so a hand resting on one does not flicker. */
  var LINES = [0.36, 0.64];
  function octaveAt(y, was) {
    var u = y / P.size().H, slack = 0.03;
    if (was === 2 && u < LINES[0] + slack || was !== 2 && u < LINES[0] - (was < 0 ? 0 : slack)) return 2;
    if (was === 0 && u > LINES[1] - slack || was !== 0 && u > LINES[1] + (was < 0 ? 0 : slack)) return 0;
    return 1;
  }

  function fold(pc, low) { return low + ((pc - low) % 12 + 12) % 12; }        // the first `pc` at or above `low`

  /* the chord's own notes: root, third and fifth, as [step of the scale, pitch] */
  function triad() {
    var i = chord.i, r = STEPS[i] + chord.bend + 12;
    return [[i, r % 12], [(i + 2) % 7, (r + (chord.minor ? 3 : 4)) % 12], [(i + 4) % 7, (r + 7) % 12]];
  }

  /* The chord as voices: root, third and fifth close together, always, so it is
     plainly that chord; then its root again down low, and last an octave up.
     Everything but the low one moves with the octave. Each is [name, pitch]. */
  function harmony(v) {
    var t = triad(), up = 12 * (chord.oct - 1), root = fold(STEPS[chord.i], 53) + chord.bend;
    if (v === 3) return [spell(t[0][0], t[0][1]), fold(STEPS[chord.i], 40) + chord.bend];
    if (v === 4) return [spell(t[0][0], t[0][1]), root + 12 + up];
    return [spell(t[v][0], t[v][1]), root + [0, chord.minor ? 3 : 4, 7][v] + up];
  }
  var LOUD = [1.1, 0.95, 0.9, 1.2, 0.55];

  /* how many voices of it are singing */
  function voices() {
    var g = chord.grow;
    if (g < 0.05) return 0;
    return 3 * clamp((g - 0.05) / 0.07, 0, 1) + clamp((g - 0.3) / 0.25, 0, 1) + clamp((g - 0.78) / 0.17, 0, 1);
  }
  /* how far a pitch is from the plain note of that step, and its name. one that
     would be doubly sharp or flat goes by its plainer name */
  function off(step, pc) { return ((pc - STEPS[step] + 30) % 12) - 6; }
  function spell(step, pc) {
    var d = off(step, pc);
    if (Math.abs(d) > 1) { step = STEPS.indexOf((pc + 12) % 12); if (step < 0) return P.NAMES[(pc + 12) % 12].replace('#', '\u266f'); d = 0; }
    return LETTERS[step] + (d > 0 ? '\u266f' : d < 0 ? '\u266d' : '');
  }

  /* The note of a shape (0 to 6, and 7 more for each octave up), as [name,
     pitch]. It bends to the chord being held: over d major an f is an f sharp,
     and over c minor an e is an e flat. With the back
     of the hand showing (`bend` is -1) it is a half step lower, unless the chord
     has already made it flat. */
  function melody(i, bend) {
    var step = i % 7, d = 0;
    if (chord.grow > 0.06) triad().forEach(function (n) { if (n[0] === step) d = off(step, n[1]); });
    if (bend && d * bend <= 0) d += bend;
    return [spell(step, STEPS[step] + d), 48 + 12 * Math.floor(i / 7) + STEPS[step] + d];
  }

  /* How far the head is tilted, from the line between the eyes. The finder sees
     a small face poorly, and thinks it more upright than it is, so once found
     the face is looked at close up and turned the right way (`view`): what is
     left over is added to how far it was turned. What counts as upright follows
     how the camera, or the head, is usually held. A tilt has to be plain to
     count, and nearly undone to stop. */
  var TILT = 15, UPRIGHT = 9, CLOSE = 192;
  var close = doc.createElement('canvas'), cg = close.getContext('2d');
  close.width = close.height = CLOSE;
  var view = null;                    // the square of the picture looked at: its middle, side and turn

  function watchHead(t, v) {
    var r, best = null, a, b, x, k, cos, sin, now = win.performance.now(), was = head.bend, vw = v.videoWidth, vh = v.videoHeight;
    if (!camera.face || t < head.next) return;
    view = view || { x: vw / 2, y: vh / 2, side: Math.max(vw, vh), th: 0 };
    k = CLOSE / view.side; cos = Math.cos(view.th); sin = Math.sin(view.th);
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.fillStyle = 'rgb(128,128,128)';
    cg.fillRect(0, 0, CLOSE, CLOSE);
    cg.translate(CLOSE / 2, CLOSE / 2); cg.rotate(-view.th); cg.scale(k, k);
    cg.drawImage(v, -view.x, -view.y, vw, vh);
    try { r = camera.face.detectForVideo(close, now); } catch (e) { return; }
    head.next = t + clamp((win.performance.now() - now) / 1000 * 5, 0.03, 0.15);      // less often on a slow phone
    /* where a point of the close picture is in the whole one */
    function back(q) {
      var x = (q.x - 0.5) * CLOSE / k, y = (q.y - 0.5) * CLOSE / k;
      return [view.x + x * cos - y * sin, view.y + x * sin + y * cos];
    }
    r.detections.forEach(function (d) { if (d.keypoints && d.keypoints.length > 1 && (!best || d.boundingBox.width > best.boundingBox.width)) best = d; });
    if (best) {
      a = back(best.keypoints[0]); b = back(best.keypoints[1]);
      if (a[0] > b[0]) { x = a; a = b; b = x; }                   // `a` is on the left of the camera's plain picture: the person's right
      x = Math.atan2(a[1] - b[1], b[0] - a[0]);
      view = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 + best.boundingBox.width / k * 0.15, side: clamp(best.boundingBox.width / k * 2.6, 60, Math.max(vw, vh)), th: clamp(-x, -0.9, 0.9) };
      x *= 180 / Math.PI;
      if (t - head.seen > 0.6) head.tilt = x;
      else head.tilt += (x - head.tilt) * (1 - Math.exp(-(t - head.seen) / 0.045));
      if (Math.abs(head.tilt - head.rest) < 7) head.rest = clamp(head.rest + (head.tilt - head.rest) * (1 - Math.exp(-clamp(t - head.seen, 0, 0.2) / 6)), -12, 12);
      head.seen = t;
      head.eyes = [a, b];
      x = head.tilt - head.rest;
      head.bend = Math.abs(x) > (head.bend && x * head.bend > 0 ? UPRIGHT : TILT) ? (x > 0 ? 1 : -1) : 0;
    } else {
      view = null;                    // look everywhere
      if (t - head.seen > 0.5) { head.bend = 0; head.eyes = null; }                 // a hand passing in front of it is nothing
    }
    if (head.bend !== was) { head.since = t; head.used = -9; }
  }

  function look(t) {
    var v = camera.video, r, seen, z, k, ox, oy, began;
    if (camera.state !== 'on' || !v || v.readyState < 2 || v.currentTime === camera.last || t < camera.next) return;
    camera.last = v.currentTime;
    began = win.performance.now();
    watchHead(t, v);
    try { r = camera.finder.detectForVideo(v, win.performance.now()); } catch (e) { return; }
    /* a slow computer spends half its time looking, not all of it */
    began = (win.performance.now() - began) / 1000;
    camera.next = began > 0.01 ? t + Math.min(2 * began, 0.12) : 0;
    if (!camera.ready) { camera.ready = true; frameBox.classList.add('is-ready'); }               // the first look is a slow one: only now do hands play
    z = P.size();
    /* the picture covers the page, mirrored, and a little larger than it, so
       the edges can be reached without leaving the camera's view */
    k = Math.max(z.W / v.videoWidth, z.H / v.videoHeight) * 1.12;
    ox = (z.W - v.videoWidth * k) / 2;
    oy = (z.H - v.videoHeight * k) / 2;
    seen = r.landmarks.map(function (pts, i) {
      return {
        /* given the camera's plain picture (it is only mirrored when drawn), the finder names the real hand */
        hand: (r.handedness || r.handednesses)[i][0].categoryName === 'Left' ? left : right,
        raw: pts, w: r.worldLandmarks[i], sure: (r.handedness || r.handednesses)[i][0].score,
        pts: pts.map(function (p) { return [ox + (1 - p.x) * v.videoWidth * k, oy + p.y * v.videoHeight * k]; })
      };
    });
    /* A hand edge-on, as it is while it turns over, is easily taken for the
       other one. If a hand was just here and the other was not, it is still
       that hand, unless the finder goes on saying otherwise, and surely, for
       much longer than turning over takes. */
    seen.forEach(function (s) {
      var other = s.hand === left ? right : left;
      function near(h) { return h.pts && h.from === 'camera' && t - h.seen < 0.35 && t - h.came > 0.4 && flat(h.pts[0], s.pts[0]) < z.W * 0.14; }
      if (near(other) && !near(s.hand)) {
        if (s.sure > 0.9) other.doubt += clamp(t - other.seen, 0, 0.1);
        if (other.doubt < 3) s.hand = other; else other.doubt = 0;
      } else s.hand.doubt = 0;
    });
    /* two hands are never both the same one: go by where they are */
    if (seen.length === 2 && seen[0].hand === seen[1].hand) {
      seen.sort(function (a, b) { return a.pts[9][0] - b.pts[9][0]; });
      seen[0].hand = left;
      seen[1].hand = right;
    }
    seen.forEach(function (s) {
      var h = s.hand, p = s.pts, sign, x = p[9][0], y = p[9][1], n;
      if (t - h.seen > 0.4) h.up = [false, false, false, false];
      if (!raised(p)) { h.move = null; return; }
      sign = signOf(h, s.w, p);
      moves(h, t, p);
      /* the voice is at the raised fingertips; the harmony is round the palm */
      if (h === right && sign > 0) {
        n = TIPS[sign].filter(function (i) { return i !== 4; }); x = y = 0;
        n.forEach(function (i) { x += p[i][0] / n.length; y += p[i][1] / n.length; });
      }
      /* by the palm, not the fingertips, so that raising a finger is not raising the hand */
      if (t - h.seen > 0.4) h.oct = octaveAt(p[9][1], -1);
      else if (t - h.move.quick > 0.1) h.oct = octaveAt(p[9][1], h.oct);        // a dip across a line is still a dip
      found(h, t, x, y, leanOf(h, p), sign, p, 'camera');
    });
    drawPicture(seen);
  }

  /* a hand was seen: smooth where it is, and wait for what it shows to settle */
  function found(h, t, x, y, much, sign, pts, from) {
    var dt = clamp(t - h.seen, 1 / 120, 0.1), i, z = P.size();
    if (t - h.seen > 0.4 || h.from !== from) {
      h.fx.reset(); h.fy.reset(); h.fm.reset();
      h.pts = null; h.sign = h.raw = null; h.rawFor = 0; h.came = t;
    }
    h.from = from;
    h.seen = t;
    h.x = h.fx(x / z.W, dt, 1.6, 9) * z.W;
    h.y = h.fy(y / z.H, dt, 1.6, 9) * z.H;
    h.much = h.fm(much, dt, 1.4, 3);
    if (pts) {
      if (!h.pts) h.pts = pts;
      else for (i = 0; i < pts.length; i++) {
        h.pts[i][0] += (pts[i][0] - h.pts[i][0]) * 0.6;
        h.pts[i][1] += (pts[i][1] - h.pts[i][1]) * 0.6;
      }
    }
    if (sign === h.raw) h.rawFor += dt; else { h.raw = sign; h.rawFor = 0; }
    /* a hand has to be there for a moment before it plays, and
       fingers do not all arrive at once: two on the way to four is not a two */
    if (from === 'pointer' || (sign !== null && t - h.came > 0.2 && h.rawFor > (sign === 'keep' ? 0.2 : sign === 0 || tone === 'piano' ? 0.09 : h === right ? 0.08 : 0.065))) h.sign = sign;
  }

  /* ─── the mouse, or a finger, instead of a camera ──────────────── */

  /* Only once it is known that there is no camera: while one is on its way, or
     in use, a thumb resting on a phone would be playing chords.
     The right of the water is the right hand and the left the left. Pressing
     opens the hand and letting go closes it, except that a chord stays when
     it is let go, so that one pointer can sing over it. A quick tap on the right
     sounds a note and plants it; on the left it starts a chord, or stops it. */
  var touches = {};
  (function wirePointers() {
    var c = P.canvas;
    function at(e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    c.addEventListener('pointerdown', function (e) {
      if (!on || camera.state !== 'none' || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var p = at(e), side = p[0] < P.size().W / 2 ? 'left' : 'right';
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      e.preventDefault();
      touches[e.pointerId] = { side: side, x: p[0], y: p[1], at: P.now(), open: 0, over: side === 'left' && chord.grow > 0.06 };
      if (side === 'left') { chord.held = false; }
    });
    c.addEventListener('pointermove', function (e) {
      var f = touches[e.pointerId], p;
      if (!f) return;
      p = at(e); f.x = p[0]; f.y = p[1];
    });
    function up(e) {
      var f = touches[e.pointerId], tap;
      if (!f) return;
      delete touches[e.pointerId];
      tap = P.now() - f.at < 0.22;
      if (f.side === 'left') {
        if (tap && f.over) { chord.grow = 0; return; }
        if (tap) {
          chord.i = chord.settled = zone(f.y, 7, -1);
          chord.minor = chord.wasMinor = MINOR[chord.i]; chord.oct = 1; chord.bend = chord.settledBend = 0;
          chord.grow = 0.6; chord.since = P.now(); chord.hits++;
          left.x = f.x; left.y = f.y;
          chordDrops(1);
        }
        chord.held = done.held = true;
      } else if (tap) {
        plant(f.x, f.y, zone(f.y, 21, -1));
        if (choir) chime(planted[planted.length - 1], choir.ac.currentTime + 0.01);
      }
    }
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
  })();

  function feel(t, dt) {
    Object.keys(touches).forEach(function (id) {
      var f = touches[id], h = f.side === 'left' ? left : right;
      /* the first moment is kept closed, in case it is only a tap */
      if (t - f.at > 0.16) f.open = Math.max(0.45, f.open + (1 - f.open) * (1 - Math.exp(-dt / 0.45)));
      var i = zone(f.y, h === left ? 7 : 21, f.i == null ? -1 : f.i);
      f.i = i;
      h.oct = h === left ? 1 : Math.floor(i / 7);
      h.back = h === left && MINOR[i % 7];                       // it cannot be turned over, so: as the scale has it
      found(h, t, f.x, f.y, f.open, i % 7 + 1, null, 'pointer');
    });
  }

  /* a pointer has no fingers to count, so it goes by height */
  var TOP = 0.15, BOTTOM = 0.83;

  /* which of `n` steps a height falls on. `was` is the step it is on now: it
     has to be left by a little, so a hand between two does not flutter */
  function zone(y, n, was) {
    var u = (BOTTOM - y / P.size().H) / (BOTTOM - TOP) * n;
    if (was >= 0 && u > was - 0.22 && u < was + 1.22) return was;
    return clamp(Math.floor(u), 0, n - 1);
  }

  /* ─── what the hands mean ──────────────────────────────────────── */

  /* a hand passes through other shapes on its way to touching thumb and
     finger, so what is kept is the last thing it showed for a while */
  function change(what, i, t) {
    if (i === what.i) { if (t - what.since > 0.3) { what.settled = i; what.settledBend = what.bend; } return false; }
    if (what.i === what.settled) what.left = t;
    what.i = i;
    what.since = t;
    return true;
  }
  function meant(what, t) { return t - what.since > 0.45 ? what.i : what.settled; }
  function meantBend(what, t) { return t - what.since > 0.45 ? what.bend : what.settledBend; }

  /* Sharp, flat or neither is read from the head as a chord begins, and
     stays with it: the head may come up or sway. A shape left by mistake and
     come back to at once is as it was. */
  function latch(what, t) {
    what.bend = !head.bend && what.i === what.settled && t - what.left < 0.3 ? what.settledBend : head.bend;
    what.bentAt = t;
    what.stale = head.used > 0 && t - head.used > 0.3;            // this tilt has been played already
    if (head.bend && head.used < 0) head.used = t;
    if (head.bend) done.bent = true;
  }
  /* sounded again, by a dip or by turning over, it keeps what it had, unless the head says otherwise */
  function again(what, t) {
    if (head.bend) what.bend = head.bend;
    what.bentAt = t; what.stale = false;
    if (head.bend && head.used < 0) head.used = t;
  }
  /* Head and hand are never quite together. A tilt that comes just after the
     chord still counts, and so does one from the chord before that is only now
     being undone. */
  function follow(what, t) {
    var age = t - what.bentAt;
    if (head.bend === what.bend || !(head.bend ? age < 0.35 : what.stale && age < 0.22)) return false;
    what.bend = head.bend;
    if (head.bend) { if (head.used < 0) head.used = t; done.bent = true; }
    return true;
  }

  function gestures(t, dt) {
    var soft = 1 - Math.exp(-dt / 0.09), s, i, n, grow = 0, bloom = 0, fell = false, sang = false;
    [left, right].forEach(function (h) {
      h.now = t - h.seen < 0.28;
      if (!h.now) { h.sign = null; h.move = null; h.shake = 0; h.dips = 0; }
      h.wave = (h.wave || 0) + (h.shake - (h.wave || 0)) * (1 - Math.exp(-dt / 0.12));
      if (h.shake > 0.4 && step === SHAKE_STEP) done.shook = true;
      h.here = clamp(h.here + (h.now ? dt / 0.25 : -dt / 0.45), 0, 1);
    });

    /* the left hand: which chord, and how many voices of it */
    s = left.now ? left.sign : null;
    if (s === 0) chord.held = false;
    else if (s === 'keep') {
      if (!chord.held && chord.grow > 0.06) {
        s = meantBend(chord, t);
        chord.i = chord.settled = meant(chord, t);
        chord.bend = chord.settledBend = s; chord.bentAt = -9;
        chord.held = done.held = true;
        chordDrops(0.5);
      }
    } else if (s) {
      /* a kept chord is only let go for something meant: a hand opens as it is put down */
      if (chord.held && left.from === 'camera' && left.rawFor > 0.55) chord.held = false;
      if (!chord.held) {
        chord.oct = left.oct;
        chord.minor = left.back;
        if (step === MINOR_STEP && chord.minor) done.minor = true;
        if (change(chord, s - 1, t) || chord.grow < 0.03) { fell = true; latch(chord, t); chord.wasMinor = chord.minor; }
        else follow(chord, t);
        if (chord.since === t) done.chords++;
        grow = left.much;
      }
    } else if (left.now && !chord.held && chord.grow > 0.06) grow = left.much;
    if (grow > 0 && chord.grow < 0.03) fell = true;
    if (grow > 0 && chord.minor !== chord.wasMinor) { chord.wasMinor = chord.minor; fell = true; again(chord, t); }
    /* a dip: strike it again, unless it has only just been struck */
    if (left.dips && !fell && chord.grow > 0.06 && t - chord.since > 0.2) { fell = true; chord.struck = t; again(chord, t); if (step === DIP_STEP) done.dipped = true; }
    left.dips = 0;
    if (fell) { chord.hits++; chordDrops(1); }
    if (!chord.held) chord.grow += grow > 0 ? (grow - chord.grow) * soft : -Math.min(chord.grow, dt / 0.5);

    /* the right hand: which note, and how open the mouth is */
    s = right.now ? right.sign : null;
    if (s === 'keep') {
      if (!right.kept && voice.bloom > 0.04) {
        i = meant(voice, t);
        plant(voice.x, voice.y, i, meantBend(voice, t));
      }
      right.kept = true;
    } else if (s === 0) right.kept = false;
    else if (s) {
      right.kept = false;
      i = s - 1 + 7 * right.oct;
      if (step === 1 && s > 5 && i !== voice.i) done.thumbs++;
      if (step === 3 && Math.floor(i / 7) !== Math.floor(voice.i / 7)) done.octaves++;
      if (change(voice, i, t) || voice.bloom < 0.02) {
        if (voice.bloom > 0.04) voice.parted = t;             // one note from the next: see `sing`
        sang = true; done.notes++;
      }
      /* turned over while it sings, it is another note */
      n = right.from === 'camera' && right.back ? -1 : 0;
      if (n !== voice.bend && !sang) { sang = true; voice.parted = voice.since = t; }
      voice.bend = n;
      if (n) done.flat = true;
      bloom = right.much;
      voice.x = right.x; voice.y = right.y;
      if (step === 2) { done.least = Math.min(done.least, bloom); done.most = Math.max(done.most, bloom); }
    } else if (right.now && voice.bloom > 0.04) bloom = right.much;       // between two shapes: go on singing
    if (right.dips && !sang && voice.bloom > 0.04 && t - voice.since > 0.2) { sang = true; voice.struck = t; if (step === DIP_STEP) done.dipped = true; }
    right.dips = 0;
    i = left.now && right.now && left.from === 'camera' && right.from === 'camera' ? smooth((Math.abs(right.x - left.x) / P.size().W - 0.52) / 0.3) : 0;
    space += (i - space) * (1 - Math.exp(-dt / (i > space ? 0.25 : 0.9)));
    if (space > 0.5 && step === APART_STEP) done.apart = true;
    if (sang) { voice.hits++; splash(voice.x, voice.y, melody(voice.i, voice.bend), 0.5 + 0.35 * right.much, 3, 0.4); }
    voice.bloom += bloom > 0 ? (bloom - voice.bloom) * soft : -Math.min(voice.bloom, dt / 0.16);

    /* two fists, for a moment: everything goes back to being empty */
    clearing = left.now && right.now && left.sign === 0 && right.sign === 0 ? clearing + dt : 0;
    if (clearing > 0.9) {
      done.cleared = done.cleared || step === LESSON.length - 1;
      planted.forEach(function (f) { f.wilt = f.wilt || t; });
    }
  }

  /* leave a note on the water, to sing at this moment of every loop */
  function plant(x, y, i, bend) {
    var z = P.size(), living = planted.filter(function (f) { return !f.wilt; }), tries, near, a, t = P.now(), at = 0, note = melody(i, bend);
    for (tries = 0; tries < 8; tries++) {
      near = living.filter(function (f) { return Math.hypot(f.x - x, f.y - y) < 74 * z.S; })[0];
      if (!near) break;
      a = rnd(0, TAU);
      x = near.x + Math.cos(a) * 92 * z.S;
      y = near.y + Math.sin(a) * 92 * z.S;
    }
    if (living.length >= MOST) living[0].wilt = t;
    if (choir) {
      at = (choir.ac.currentTime - choir.from) / (BEAT / 2);
      at = Math.round(at) * BEAT / 2 + LOOP + choir.from;   // it was heard just now: it waits one turn
    }
    planted.push({
      x: clamp(x, z.W < 700 ? 50 : 110, z.W - (z.W < 700 ? 50 : 110)), y: clamp(y, 70, z.H - 90), midi: note[1], name: note[0], pig: note[1] % 12,
      next: at, heard: -9, born: t, wilt: 0, way: rnd(0, TAU)
    });
    splash(x, y, note, 1, 4, 0.3);
    done.planted = true;
  }

  /* A note lands. `note` is [name, pitch], `much` how much colour it carries; a few beads are thrown up round it,
     and land in their turn. Without the live water it is a ring in pen. */
  function splash(x, y, note, hard, beads, much) {
    var S = P.size().S, col = P.PIGMENTS[note[1] % 12], i, a, d;
    if (!pool) { rings.push({ x: x, y: y, r: 62 * S, born: P.now(), dots: P.dots(18) }); return; }
    pool.hit(x, y, (15 - (note[1] - 60) * 0.14) * S, 1.5 * hard * (1 + 0.5 * space), col, (much || 0.85) * hard);
    for (i = 0; i < beads; i++) {
      a = (i + rnd(-0.3, 0.3)) / beads * TAU;
      d = rnd(34, 78) * S * (0.6 + 0.4 * hard);
      drops.push({ x: x, y: y, tx: x + Math.cos(a) * d, ty: y + Math.sin(a) * d, r: rnd(2.2, 4.6) * S, born: P.now(), life: rnd(0.32, 0.5), col: col });
    }
  }

  /* The brush: the note's colour let in along the way the hand has come, so that
     a quick stroke has no gaps. It is wider the more the voice opens. */
  var wet = null;                     // where it last touched
  function brush(dt, col) {
    var z = P.size(), wide = clamp(z.W / 1000, 0.5, 1.15), r = (24 + 34 * voice.bloom) * wide, from = wet || [voice.x, voice.y];
    var far = Math.hypot(voice.x - from[0], voice.y - from[1]), n = clamp(Math.ceil(far / (r * 0.7)), 1, 6), i;
    for (i = 1; i <= n; i++) {
      pool.ink(from[0] + (voice.x - from[0]) * i / n, from[1] + (voice.y - from[1]) * i / n, r, (dt * 3.6 + far / r * 0.75) / n * (0.4 + 0.6 * voice.bloom) * ringing(voice), col);
    }
    wet = [voice.x, voice.y];
  }

  /* where each voice of the chord is: round the hand, turning slowly, with the low one at the middle */
  function place(v) {
    var z = P.size(), r = Math.min(165 * z.S, z.W * 0.19), a = [-0.5, 0.17, 0.83, 0, -0.17][v] * Math.PI + P.now() * 0.07;
    var m = z.W < 700 ? 24 : 110;
    return [clamp(home[0] + (v === 3 ? 0 : Math.cos(a) * r), m, z.W - m), clamp(home[1] + (v === 3 ? 0 : Math.sin(a) * r), 24, z.H - 24)];
  }
  function chordDrops(hard) {
    var v, n;
    home[0] = left.x; home[1] = left.y;
    for (v = 0; v < 4; v++) {
      n = Math.ceil(voices() - 0.4);
      if (v < 3 || v < n) falling.push({ v: v, at: P.now() + [0.03, 0.09, 0.15, 0][v], hard: hard });
    }
  }

  /* ─── what sings: the default, a piano or strings ──────────────────── */

  /* The default, a hum that opens to an "ah", and the strings are the same
     voices through another body: a mouth, or a bow and a box of wood. The piano is struck and rings away.
     music.html?sound=hands&with=strings opens on one of them. */
  var TONES = ['default', 'piano', 'strings'], tone = 'default', tones = null;
  (function () {
    var m = /[?&]with=([a-z]+)/i.exec(win.location.search);
    if (m && TONES.indexOf(m[1].toLowerCase()) >= 0) tone = m[1].toLowerCase();
  })();

  function setTone(name) {
    var u, i;
    tone = name;
    for (i = 0; tones && i < tones.children.length; i++) if (tones.children[i].value) tones.children[i].setAttribute('aria-pressed', tones.children[i].value === tone ? 'true' : 'false');
    try {
      u = new URL(win.location.href);
      if ((u.searchParams.get('with') || TONES[0]) === tone) return;
      if (tone === TONES[0]) u.searchParams.delete('with'); else u.searchParams.set('with', tone);
      win.history.replaceState(win.history.state, '', u.href);
    } catch (e) { /* the address stays as it was */ }
  }
  /* they sit where the octaves are for the keys */
  function openTones() {
    var bar = doc.querySelector('.keys-bar');
    if (tones || !bar) return;
    tones = doc.createElement('div');
    tones.className = 'keys-tones';
    tones.setAttribute('role', 'group');
    tones.setAttribute('aria-label', 'what your hands play');
    tones.appendChild(doc.createElement('span')).textContent = 'with';
    TONES.forEach(function (name) {
      var b = tones.appendChild(doc.createElement('button'));
      b.type = 'button'; b.value = b.textContent = name;
    });
    tones.addEventListener('click', function (e) { if (e.target && e.target.value) { setTone(e.target.value); e.target.blur(); } });
    bar.appendChild(tones);
    setTone(tone);
  }

  /* a piano's note is dying away from the moment it is struck, and so are its rings */
  function ringing(what) { return tone === 'piano' ? 0.2 + 0.8 * Math.exp(-(P.now() - what.rang) / 1.8) : 1; }

  /* The piano. `want` is the pitch this string should be sounding, or 0; it is
     struck when that changes, and when the hand strikes again (`hits`). */
  function key(name, what, want, loud, pan, late) {
    var c = choir, k = c.keys[name], now = c.ac.currentTime, hand = what === voice ? right : left, roll = hand.now && hand.wave > 0.4;
    if (!want) { if (k) { k.damp(0.18); delete c.keys[name]; } return; }
    if (k && k.midi === want && k.hits === what.hits && !(roll && now - k.at > 0.12)) return;
    if (k) k.damp(k.midi === want ? 0.05 : what === voice ? 0.4 : 0.16);                 // the tune is left to ring a little
    if (roll && k && k.midi === want && k.hits === what.hits) loud *= 0.55;
    else what.rang = P.now();
    k = P.play(want, pan, loud, c.out, now + late);
    if (!k) return;
    k.midi = want; k.hits = what.hits; k.at = now;
    c.keys[name] = k;
  }
  function pianist() {
    var n = tone === 'piano' ? voices() : 0, v, sung = tone === 'piano' && voice.bloom > 0.04;
    for (v = 0; v < VOICES; v++) key('v' + v, chord, n - v > (choir.keys['v' + v] ? 0.2 : 0.6) ? harmony(v)[1] : 0, 0.55 * LOUD[v], PANS[v], v === 3 ? 0 : 0.012 + v * 0.016);
    key('lead', voice, sung ? melody(voice.i, voice.bend)[1] : 0, 0.75 + 0.5 * right.much, 0, 0);
  }

  /* ─── the voices ────────────────────────────────────────────────── */

  /* Every voice is a pair of buzzing strings, a hair apart, with a waver of
     its own. They all go through one mouth, which opens from a hum to an "ah"
     with the right hand. Most of what is heard is the notes themselves through
     a door that opens (`chest`); the vowel is four resonances laid over that,
     and they are kept faint, because a strong one picks out overtones that are
     not in the chord. */
  var choir = null, LOUDNESS = 1.5, BOWED = 0.34;
  /* [where the resonance is, how loud], closed and open */
  var OO = [[330, 0.1], [820, 0.05], [2300, 0.02], [3300, 0.01]];
  var AH = [[760, 0.3], [1240, 0.22], [2650, 0.17], [3500, 0.1]];
  var SHARPNESS = [1.6, 2.6, 5, 6];
  var DOOR = [560, 1400];             // the chest, closed and open

  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  function gain(ac, v, to) { var g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  function filter(ac, type, f, q, to) {
    var b = ac.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.Q.value = q;
    if (to) b.connect(to);
    return b;
  }
  function panner(ac, v, to) {
    if (!ac.createStereoPanner) return gain(ac, 1, to);
    var p = ac.createStereoPanner(); p.pan.value = v; p.connect(to); return p;
  }

  function mouth(ac, to, shape) {
    var m = { input: gain(ac, 1), f: [] };
    shape.forEach(function (s, i) {
      var g = gain(ac, s[1], to), b = filter(ac, 'bandpass', s[0], SHARPNESS[i], g);
      m.input.connect(b);
      m.f.push([b, g]);
    });
    m.chest = filter(ac, 'lowpass', (DOOR[0] + DOOR[1]) / 2, 0.3, gain(ac, 0.6, to));
    m.input.connect(m.chest);
    return m;
  }

  function singer(ac, midi, pan, to) {
    var s = { out: gain(ac, 0, panner(ac, pan, to)), osc: [] };
    var waver = ac.createOscillator(), depth = gain(ac, 5);
    waver.frequency.value = 4.6 + Math.random() * 1.1;
    waver.connect(depth);
    [-4, 4].forEach(function (cents) {
      var o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(midi);
      o.detune.value = cents;
      depth.connect(o.detune);
      o.connect(s.out);
      o.start();
      s.osc.push(o);
    });
    waver.start();
    s.osc.push(waver);
    s.depth = depth;
    s.pan = pan;
    return s;
  }

  /* One voice is made many: the same sound again from either side and the middle,
     each a little late and drifting, as no two people or bows keep together. */
  function crowd(c) {
    var ac = c.ac;
    c.loud.connect(gain(ac, 0.62, c.out));
    c.drift = [[0.013, 0.61, 0.0016, -0.7], [0.021, 0.43, 0.0022, 0.7], [0.029, 0.83, 0.0012, 0.1]].map(function (v) {
      var d = ac.createDelay(0.1), o = ac.createOscillator();
      d.delayTime.value = v[0];
      o.frequency.value = v[1];
      o.connect(gain(ac, v[2], d.delayTime));
      o.start();
      c.loud.connect(d);
      d.connect(gain(ac, 0.5, panner(ac, v[3], c.out)));
      return o;
    });
  }

  function openChoir() {
    var ac = P.audio(), c, i, d, lp, len, noise, b;
    if (!ac || choir) return;
    c = choir = { ac: ac, from: ac.currentTime };
    ear = { clock: -1, moved: P.now(), asked: 0 };
    c.out = gain(ac, 0, P.bus());
    c.out.gain.setTargetAtTime(1, ac.currentTime, 0.2);

    /* an echo a beat and a half behind, darker each time */
    d = ac.createDelay(4);
    d.delayTime.value = BEAT * 1.5;
    lp = filter(ac, 'lowpass', 1900, 0.3, d);
    c.wet = gain(ac, 0.15, lp);                 // faint, or it blurs one chord into the next, until it is asked for
    c.again = gain(ac, 0.28, lp);
    c.out.connect(c.wet);
    d.connect(c.again);
    d.connect(P.bus());
    c.echo = d;

    c.loud = gain(ac, LOUDNESS);
    crowd(c);
    c.mouth = mouth(ac, c.loud, OO);
    c.all = gain(ac, 1);                       // every voice, before the mouth or the bow
    c.sung = gain(ac, tone === 'default' ? 1 : 0, c.mouth.input);
    c.all.connect(c.sung);
    c.bow = filter(ac, 'lowpass', 1600, 0.4, gain(ac, BOWED, c.loud));
    c.wood = [[290, 1.2, 3], [560, 1.4, 2.5], [1300, 1, -4], [2700, 1.2, 4]].reduce(function (to, w) {
      var b = filter(ac, 'peaking', w[0], w[1], to); b.gain.value = w[2]; return b;
    }, c.bow);
    c.bowed = gain(ac, tone === 'strings' ? 1 : 0, filter(ac, 'highpass', 110, 0.5, c.wood));
    c.all.connect(c.bowed);
    c.keys = {};

    c.lead = singer(ac, melody(voice.i)[1], 0, c.all);
    c.rest = [];
    for (i = 0; i < VOICES; i++) c.rest.push(singer(ac, harmony(i)[1], PANS[i], c.all));

    /* breath, more of it the wider the mouth */
    len = Math.floor(ac.sampleRate * 2);
    b = ac.createBuffer(1, len, ac.sampleRate);
    noise = b.getChannelData(0);
    for (i = 0; i < len; i++) noise[i] = Math.random() * 2 - 1;
    c.noise = ac.createBufferSource();
    c.noise.buffer = b;
    c.noise.loop = true;
    c.air = gain(ac, 0, c.loud);
    c.noise.connect(filter(ac, 'bandpass', 3400, 0.7, c.air));
    c.noise.start();

    /* the planted notes have a mouth of their own, always half open */
    c.garden = mouth(ac, gain(ac, 1.8, c.out), AH.map(function (a, i) {
      return [OO[i][0] + (a[0] - OO[i][0]) * 0.6, OO[i][1] + (a[1] - OO[i][1]) * 0.6];
    }));
  }

  function closeChoir() {
    var c = choir;
    if (!c) return;
    choir = null;
    c.out.gain.cancelScheduledValues(c.ac.currentTime);
    c.out.gain.setTargetAtTime(0, c.ac.currentTime, 0.15);
    win.setTimeout(function () {
      c.rest.concat(c.lead).forEach(function (s) { s.osc.forEach(function (o) { o.stop(); }); });
      c.noise.stop();
      c.drift.forEach(function (o) { o.stop(); });
      c.out.disconnect();
      c.echo.disconnect();
    }, 1500);
  }

  /* A phone may put the sound to sleep as its camera comes on, and with hands
     in the air nobody taps to wake it. So its clock is watched: if that stands
     still the sound is asked for again, every second, whatever state it says
     it is in. If it still will not come, the words ask for a tap. */
  var ear = { clock: -1, moved: 0, asked: 0 };

  function rouse() {
    var ac = choir && choir.ac, p;
    if (!ac) return;
    function go() { return ac.resume(); }
    try { p = ac.state === 'running' ? ac.suspend().then(go) : go(); } catch (e) { return; }
    if (p && p.catch) p.catch(function () { /* asked again in a second */ });
  }

  function listen(t) {
    var ac = choir && choir.ac;
    if (!ac) return;
    if (ac.currentTime !== ear.clock) { ear.clock = ac.currentTime; ear.moved = t; }
    if (t - ear.moved > 0.5 && t - ear.asked > 1) { ear.asked = t; rouse(); }
  }
  function deaf() { return !!choir && P.now() - ear.moved > 1.6; }

  /* The first tap is a drop falling in the water, heard as well as seen, so
     that it is plain the sound is on while the camera is got ready. */
  function plip(x, y) {
    var z = P.size(), c = choir, t, o, g;
    if (x == null) { x = z.W / 2; y = z.H / 2; }
    if (pool) pool.hit(x, y, 14 * z.S, 1.3); else rings.push({ x: x, y: y, r: 62 * z.S, born: P.now(), dots: P.dots(18) });
    if (!c) return;
    t = c.ac.currentTime + 0.02;                // if the sound is still waking, its clock waits too
    g = gain(c.ac, 0, P.bus());
    o = c.ac.createOscillator();
    o.frequency.setValueAtTime(hz(67), t);
    o.frequency.exponentialRampToValueAtTime(hz(84), t + 0.07);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.012);
    g.gain.setTargetAtTime(0, t + 0.05, 0.07);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.8);
    o.onended = function () { g.disconnect(); };
  }

  /* struck again: out of the way for an instant, then a little louder than it was */
  function strike(at) {
    var e = P.now() - (at == null ? -9 : at);
    return e < 0.06 ? 0.08 : 1 + 0.45 * Math.exp(-(e - 0.06) / 0.22);
  }

  /* A new note in a tune: a catch of breath, or the bow lifted, while the pitch
     moves, then a start of its own. Without it one slides into the next. */
  var PART = 0.05;
  function part() {
    var e = P.now() - (voice.parted == null ? -9 : voice.parted);
    return e < PART ? 0.04 : 1 + 0.3 * Math.exp(-(e - PART) / 0.16);
  }

  function sing() {
    var c = choir, now, open, k, quick, bloom, n, hit, wave, bow = tone === 'strings', slow = bow ? 2.2 : 1, sus = tone === 'piano' ? 0 : 1;
    if (!c) return;
    now = c.ac.currentTime;
    function to(param, v, quick) { param.setTargetAtTime(v, now, quick); }

    bloom = voice.bloom < 0.04 ? 0 : voice.bloom;
    open = Math.max(smooth(bloom), 0.5 * clamp(voices() / 3, 0, 1));       // chords alone are half open, or small speakers lose them
    /* a high note needs its mouth open around it, or it has nothing to ring in */
    k = hz(melody(voice.i, voice.bend)[1]);
    c.mouth.f.forEach(function (f, i) {
      var at = OO[i][0] + (AH[i][0] - OO[i][0]) * open;
      if (i === 0) at = Math.max(at, k * 0.95);
      to(f[0].frequency, at, 0.05);
      to(f[1].gain, OO[i][1] + (AH[i][1] - OO[i][1]) * open, 0.05);
    });

    pianist();
    to(c.sung.gain, tone === 'default' ? 1 : 0, 0.08);
    to(c.bowed.gain, bow ? 1 : 0, 0.08);
    to(c.bow.frequency, Math.max(1300 + 3400 * open, k * 2), 0.09);        // leaning out is more bow
    /* a section is further apart than a singer is from himself */
    [c.lead].concat(c.rest).forEach(function (s, i) {
      s.osc.slice(0, 2).forEach(function (o, j) { to(o.detune, (j ? 1 : -1) * (bow ? 6 + i : 4), 0.1); });
    });
    to(c.mouth.chest.frequency, Math.max(DOOR[0] + (DOOR[1] - DOOR[0]) * open, k * 1.2), 0.05);
    hit = part();
    quick = hit < 1 ? 0.01 : 0.028;                 // the pitch moves while it cannot be heard to
    c.lead.osc.slice(0, 2).forEach(function (o) { to(o.frequency, k, quick); });
    hit = Math.min(hit, 1) * Math.max(strike(voice.struck), hit);
    to(c.lead.out.gain, sus * 0.34 * Math.pow(bloom, 0.8) * hit, hit < 1 ? 0.012 : hit > 1.08 ? 0.03 : 0.045 * slow);
    to(c.lead.depth.gain, (bow ? 9 : 5) + 45 * (right.wave || 0), 0.05);
    to(c.wet.gain, 0.15 + 0.4 * space, 0.1);
    to(c.again.gain, 0.28 + 0.27 * space, 0.1);

    n = voices();
    hit = strike(chord.struck);
    wave = (left.wave || 0) * (0.5 + 0.5 * Math.sin(P.now() * TAU * 5.5));       // a chord wavers in loudness, so it stays in tune
    c.rest.forEach(function (s, i) {
      var up = clamp(n - i, 0, 1);
      s.up = up;
      /* each a little later than the last into a new chord, as people are */
      s.osc.slice(0, 2).forEach(function (o) { to(o.frequency, hz(harmony(i)[1]), 0.03 + i * 0.012); });
      /* they hum under a closed mouth and sing with an open one */
      to(s.out.gain, sus * up * LOUD[i] * (0.13 + 0.05 * open) * hit * (1 - 0.65 * wave), hit < 1 ? 0.012 : left.wave > 0.1 ? 0.02 : 0.07 * slow);
    });
    to(c.air.gain, sus * (bow ? 0.3 : 1) * (0.012 * open + 0.004 * clamp(n, 0, 1)), 0.06);

    /* the garden: each planted note, a moment before it is due */
    planted.forEach(function (f) {
      if (f.wilt) return;
      if (!f.next) f.next = now + 0.1;
      while (f.next < now - 0.05) f.next += LOOP;    // the page was away
      if (f.next < now + 0.12) {
        chime(f, Math.max(f.next, now));
        f.due = P.now() + f.next - now;
        f.next += LOOP;
      }
      if (f.due && P.now() >= f.due) { f.heard = f.due; f.due = 0; splash(f.x, f.y, [f.name, f.midi], 0.7, 4, 0.8); }
    });
  }

  function chime(f, t) {
    var c = choir, pan = clamp((f.x / P.size().W - 0.5) * 1.5, -0.8, 0.8), s;
    if (tone === 'piano') { P.play(f.midi, pan, 0.8, c.out, t); return; }
    s = singer(c.ac, f.midi, pan, tone === 'strings' ? c.wood : c.garden.input);
    s.out.gain.setValueAtTime(0, t);
    s.out.gain.linearRampToValueAtTime(tone === 'strings' ? 0.55 : 0.32, t + 0.05);
    s.out.gain.setTargetAtTime(0, t + 0.12, 0.42);
    s.osc.forEach(function (o) { o.stop(t + 3); });
    s.osc[0].onended = function () { s.out.disconnect(); };
  }

  /* ─── painting ─────────────────────────────────────────────────── */

  /* The pen writes on the sheet above the water (`above`); the hands are
     painted on the one below it (`pool.under`). */
  var above = P.air.getContext('2d'), ctx = above, scale = 0;

  function plain(alpha, how) {
    var d = scale || P.size().DPR;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.globalCompositeOperation = how || 'source-over';
  }

  /* a bead of water seen from above, `up` off the surface: larger the nearer it
     is, its shadow drawing in under it as it falls */
  function bead(x, y, r, col, up, alpha) {
    var g, k = r * (1 + up * 0.9);
    plain(alpha * 0.2 * (1 - up * 0.6));
    ctx.fillStyle = 'rgb(40,74,82)';
    ctx.beginPath(); ctx.arc(x + 3 + up * 16, y + 4 + up * 20, k * 0.95, 0, TAU); ctx.fill();
    plain(alpha);
    g = ctx.createRadialGradient(x + k * 0.3, y + k * 0.35, k * 0.1, x, y, k);
    g.addColorStop(0, 'rgba(255,255,250,0.75)');
    g.addColorStop(0.55, rgba(col, 0.5));
    g.addColorStop(1, rgba(col, 0.85));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, k, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(x - k * 0.34, y - k * 0.38, k * 0.2, 0, TAU); ctx.fill();
    plain();
  }

  /* everything that touches the water this frame */
  function touch(t, dt) {
    var S = P.size().S, n = voices(), v, p, note, own;
    falling = falling.filter(function (f) {
      if (t < f.at) return true;
      p = place(f.v); note = harmony(f.v);
      splash(p[0], p[1], note, f.hard * (f.v === 3 ? 0.8 : 0.62), f.hard < 1 ? 0 : 2);
      return false;
    });
    if (left.now && !chord.held && left.sign !== 0) { p = 1 - Math.exp(-dt / 0.12); home[0] += (left.x - home[0]) * p; home[1] += (left.y - home[1]) * p; }
    for (v = 0; v < VOICES; v++) {
      own = clamp(n - v, 0, 1);
      if (own < 0.02) continue;
      p = place(v); note = harmony(v);
      if (pool) pool.hum('v' + v, p[0], p[1], own * (0.34 + 0.16 * voice.bloom) * ringing(chord), note[1], P.PIGMENTS[note[1] % 12]);
      label(note[0], p[0], p[1] - 24 * S, 0.62 * own * shown, 12);
    }
    if (voice.bloom > 0.02) {
      note = melody(voice.i, voice.bend);
      if (pool) {
        pool.hum('lead', voice.x, voice.y, (0.35 + 0.65 * voice.bloom) * ringing(voice), note[1], P.PIGMENTS[note[1] % 12], 0);
        brush(dt, P.PIGMENTS[note[1] % 12]);
      }
      label(note[0], clamp(voice.x, 14, P.size().W - 14), Math.max(14, voice.y - 30 * S), 0.9 * shown * clamp(voice.bloom * 4, 0, 1), 15);
    } else wet = null;
    /* a hand moving through the water leaves a wake, whatever it is showing */
    [left, right].forEach(function (h) {
      var q = h.pts && h.from === 'camera' ? h.pts[9] : [h.x, h.y], far;
      if (h.now && h.last && pool) {
        far = Math.hypot(q[0] - h.last[0], q[1] - h.last[1]) / Math.max(dt, 0.004);
        if (far > 50) pool.press(q[0], q[1], 24 * S, clamp((far - 50) / 700, 0, 1));
      }
      h.last = h.now ? [q[0], q[1]] : null;
    });
  }

  /* the drops in the air */
  function drawDrops(t) {
    drops = drops.filter(function (d) {
      var u = (t - d.born) / d.life;
      if (u >= 1) { if (pool) pool.hit(d.tx, d.ty, d.r * 1.4, 0.35, d.col, 0.12); return false; }
      bead(d.x + (d.tx - d.x) * u, d.y + (d.ty - d.y) * u, d.r, d.col, 4 * u * (1 - u) * 0.8, shown);
      return true;
    });
    planted = planted.filter(function (f) { return !f.wilt || t - f.wilt < 1.2; });
    planted.forEach(function (f) {
      f.x += Math.cos(f.way + t * 0.05) * 2.4 * dtOf;      // it drifts, barely
      f.y += Math.sin(f.way + t * 0.05) * 2.4 * dtOf;
      var a = shown * (f.wilt ? 1 - smooth((t - f.wilt) / 1.2) : smooth((t - f.born) / 0.4));
      if (pool) pool.ink(f.x, f.y, 24 * P.size().S, 0.35 * dtOf * a, P.PIGMENTS[f.pig]);
      label(f.name, f.x, f.y - 22 * P.size().S, a * (0.5 + 0.4 * Math.exp(-Math.max(0, t - f.heard) / 0.8)), 12);
    });
  }
  var dtOf = 0;

  /* What lies under the surface: the pond's floor, and the hands. */
  var floor = null;
  function drawUnder() {
    var z = P.size(), u = pool.under, g = P.ground();
    if (!floor || floor.of !== g || floor.width !== u.width) {
      floor = doc.createElement('canvas');
      floor.width = u.width; floor.height = u.height; floor.of = g;
      floor.getContext('2d').drawImage(g, 0, 0, u.width, u.height);
    }
    ctx = u.getContext('2d'); scale = pool.scale;
    plain();
    ctx.drawImage(floor, 0, 0, z.W, z.H);
    drawHands();
    ctx = above; scale = 0;
  }
  function drawHands() {
    [left, right].forEach(function (h) {
      if (!h.here || !h.pts) return;
      drawHand(h);
    });
  }

  /* one pen mark */
  function label(text, x, y, a, size) {
    P.pen(text, x, y, a, size);
  }

  /* A hand: one thin wash, darker at its rim where the water dried, and a
     line of pen marks down each finger. Painted small and laid down larger,
     which softens it. */
  var FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  var PALM = [0, 1, 5, 9, 13, 17];
  var paint = doc.createElement('canvas'), pg = paint.getContext('2d');

  function handShape(p, x0, y0, k, by) {
    var size = Math.hypot(p[0][0] - p[9][0], p[0][1] - p[9][1]) * k;
    function X(i) { return (p[i][0] - x0) * k; }
    function Y(i) { return (p[i][1] - y0) * k; }
    pg.lineJoin = pg.lineCap = 'round';
    pg.beginPath();
    PALM.forEach(function (i, n) { if (n) pg.lineTo(X(i), Y(i)); else pg.moveTo(X(i), Y(i)); });
    pg.closePath();
    pg.lineWidth = Math.max(0.5, size * 0.2 * by);
    pg.fill();
    pg.stroke();
    FINGERS.forEach(function (f, n) {
      for (var j = 0; j < 3; j++) {
        pg.lineWidth = Math.max(0.5, size * (n ? 0.21 - 0.022 * j - (n === 4 ? 0.03 : 0) : 0.25 - 0.03 * j) * by);
        pg.beginPath();
        pg.moveTo(X(f[j]), Y(f[j]));
        pg.lineTo(X(f[j + 1]), Y(f[j + 1]));
        pg.stroke();
      }
    });
  }

  function drawHand(h) {
    var p = h.pts, a = smooth(h.here), k = 0.5, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, m, i;
    if (!p || a < 0.01) return;
    p.forEach(function (q) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
    m = Math.max(x1 - x0, y1 - y0) * 0.2 + 10;
    x0 -= m; y0 -= m; x1 += m; y1 += m;
    paint.width = Math.max(1, Math.min(1400, Math.ceil((x1 - x0) * k)));
    paint.height = Math.max(1, Math.min(1400, Math.ceil((y1 - y0) * k)));
    pg.fillStyle = pg.strokeStyle = 'rgb(64,112,126)';
    handShape(p, x0, y0, k, 1);
    pg.globalCompositeOperation = 'destination-out';
    pg.globalAlpha = 0.42;
    handShape(p, x0, y0, k, 0.72);
    pg.globalAlpha = 1;
    pg.globalCompositeOperation = 'source-over';
    for (i = 0; i < 3; i++) {
      plain(a * [0.17, 0.1, 0.07][i], 'multiply');
      ctx.drawImage(paint, x0 + [0, 5, -4][i], y0 + [0, 3, 6][i], paint.width / k, paint.height / k);
    }

    plain(a * 0.5);
    ctx.font = '10px ' + P.FONT;
    ctx.fillStyle = 'rgb(60,58,57)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    FINGERS.forEach(function (f) {
      for (i = 0; i < 3; i++) {
        var from = p[f[i]], to = p[f[i + 1]], d = Math.hypot(to[0] - from[0], to[1] - from[1]);
        var th = Math.atan2(to[1] - from[1], to[0] - from[0]), n = Math.max(1, Math.min(14, Math.round(d / 9))), j, u;
        for (j = 0; j < n; j++) {
          u = (j + 0.5) / n;
          ctx.save();
          ctx.translate(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u);
          ctx.rotate(th);
          ctx.fillText(i === 2 && j === n - 1 ? 'o' : '-', 0, 0);
          ctx.restore();
        }
      }
    });
    plain();
  }

  /* what each shape is: the chords down the left edge, the notes down the
     right, one at the bottom and seven at the top, with the octave under them */
  var OCTAVES = ['low', 'middle', 'high'];
  function chordName() { return harmony(3)[0] + (chord.minor ? 'm' : ''); }
  function turned() { return right.now && right.from === 'camera' && right.back ? -1 : 0; }
  function tilted(i) { return spell(i, STEPS[i] + head.bend); }
  function drawEdges(a) {
    var z = P.size(), x = z.W < 700 ? 16 : 32, gap = clamp(z.H * 0.032, 21, 30), hi = Math.floor(voice.i / 7), i, j, y, now;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (i = 0; i < 7; i++) {
      y = z.H * 0.38 + (2.5 - i) * gap;
      now = chord.i === i && chord.grow > 0.06;
      label(String(i + 1), x, y, a * (now ? 0.7 : 0.3), 11);
      label(now ? chordName() : tilted(i), x + 22, y, a * (now ? 1 : 0.5), now ? 17 : 13);
      j = i + hi * 7;
      now = voice.i === j && voice.bloom > 0.04;
      label(String(i + 1), z.W - x, y, a * (now ? 0.7 : 0.3), 11);
      label(melody(j, now ? voice.bend : turned())[0], z.W - x - 22, y, a * (now ? 1 : 0.5), now ? 17 : 13);
    }
    y = z.H * 0.38 + 3.6 * gap;
    label(chord.held ? 'kept' : OCTAVES[chord.oct], x + 12, y, a * (chord.held ? 0.8 : 0.45), 11);
    label(OCTAVES[hi], z.W - x - 12, y, a * 0.45, 11);
    /* which side of each hand is showing */
    if (chord.grow > 0.06) label(chord.minor ? 'minor' : 'major', x + 12, y + 17, a * 0.8, 11);
    if (turned()) label('flat', z.W - x - 12, y + 17, a * 0.8, 11);
    plain();
  }

  /* ─── the small picture ────────────────────────────────────────── */

  /* What the camera sees, mirrored and faded back like an old print, with the
     hands mapped over it. */
  var frameBox = doc.createElement('div'), map = doc.createElement('canvas'), mg = map.getContext('2d');
  frameBox.className = 'hands-picture';
  frameBox.setAttribute('aria-hidden', 'true');
  frameBox.appendChild(map);
  doc.body.appendChild(frameBox);

  /* A hand mapped: its bones and joints in pen, each raised finger's tip filled
     with the colour of what it is playing (`nameHand` writes what the hand is
     taken to mean beside the wrist). `p` is where its points are, `k` how large to draw. */
  function mapHand(g, p, hand, k) {
    var sign = hand.sign, n = sign > 0 ? sign : 0;
    var pig = P.PIGMENTS[hand === left ? triad()[0][1] : melody(voice.i, voice.bend)[1] % 12];
    g.lineJoin = g.lineCap = 'round';
    [['rgba(60,58,57,0.45)', 3.4], ['rgba(253,250,243,0.95)', 1.7]].forEach(function (pen) {
      g.strokeStyle = pen[0]; g.lineWidth = pen[1] * k;
      g.beginPath();
      PALM.concat(0).forEach(function (i, j) { if (j) g.lineTo(p[i][0], p[i][1]); else g.moveTo(p[i][0], p[i][1]); });
      FINGERS.forEach(function (f) { f.forEach(function (i, j) { if (j) g.lineTo(p[i][0], p[i][1]); else g.moveTo(p[i][0], p[i][1]); }); });
      g.stroke();
    });
    p.forEach(function (q, i) {
      var lit = sign === 'keep' ? i === 4 || i === 8 : TIPS[n].indexOf(i) >= 0;
      g.beginPath();
      g.arc(q[0], q[1], (lit ? 5 : 1.9) * k, 0, TAU);
      g.fillStyle = lit ? rgba(pig, 1) : 'rgb(253,250,243)';
      g.fill();
      if (lit) { g.strokeStyle = 'rgb(253,250,243)'; g.lineWidth = 1.2 * k; g.stroke(); }
    });
  }
  function nameHand(g, p, hand, k, w, h) {
    var sign = hand.sign, n = sign > 0 ? sign : 0, x, y;
    var text = sign === 'keep' ? 'keep' : sign === 0 ? 'rest' : n ? n + ' · ' + (hand === left ? (chord.i === n - 1 ? harmony(3)[0] : tilted(n - 1)) + (hand.back ? ' minor' : ' major') : melody(n - 1, hand.back ? -1 : 0)[0]) : '';
    if (!text) return;
    g.font = '500 ' + Math.round(12 * Math.min(k, 1.5)) + 'px ' + P.FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    n = g.measureText(text).width / 2 + 5;
    x = clamp(p[0][0], n, w - n); y = clamp(p[0][1] + 13 * k, 12, h - 11);
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(253,250,243,0.9)';
    g.strokeText(text, x, y);
    g.fillStyle = 'rgb(60,58,57)';
    g.fillText(text, x, y);
  }

  /* a short line over the head, tilted as it is, and what that asks for */
  function drawTilt(ox, oy, vw, k, w, h) {
    var e = head.eyes, a, b, mx, my, dx, dy, u = Math.min(1.5, w / 240), text = head.bend > 0 ? 'sharp' : 'flat', x, y;
    if (!e) return;
    a = [ox + (vw - e[0][0]) * k, oy + e[0][1] * k]; b = [ox + (vw - e[1][0]) * k, oy + e[1][1] * k];
    dx = (a[0] - b[0]) * 0.8; dy = (a[1] - b[1]) * 0.8;           // from the person's left eye to the right, left to right in a mirror
    mx = (a[0] + b[0]) / 2 + dy * 2; my = (a[1] + b[1]) / 2 - dx * 2;
    mg.lineCap = 'round';
    [['rgba(60,58,57,0.4)', 3], ['rgba(253,250,243,' + (head.bend ? 1 : 0.75) + ')', 1.6]].forEach(function (pen) {
      mg.strokeStyle = pen[0]; mg.lineWidth = pen[1] * u;
      mg.beginPath(); mg.moveTo(mx - dx, my - dy); mg.lineTo(mx + dx, my + dy); mg.stroke();
    });
    if (!head.bend) return;
    mg.font = '500 ' + Math.round(12 * u) + 'px ' + P.FONT;
    mg.textAlign = 'center'; mg.textBaseline = 'middle';
    x = clamp(mx + dy * 0.6, 24, w - 24); y = clamp(my - Math.abs(dy) - 9 * u, 11, h - 12);
    mg.lineWidth = 4; mg.strokeStyle = 'rgba(253,250,243,0.9)'; mg.fillStyle = 'rgb(60,58,57)';
    mg.strokeText(text, x, y);
    mg.fillText(text, x, y);
  }

  function drawPicture(seen) {
    var z = P.size(), big, v = camera.video, d = Math.min(win.devicePixelRatio || 1, 2), w = frameBox.clientWidth, h = frameBox.clientHeight, k, ox, oy;
    if (!w || !h) return;
    if (map.width !== Math.round(w * d) || map.height !== Math.round(h * d)) { map.width = Math.round(w * d); map.height = Math.round(h * d); }
    mg.setTransform(d, 0, 0, d, 0, 0);
    mg.clearRect(0, 0, w, h);
    k = Math.max(w / v.videoWidth, h / v.videoHeight);        // the video covers its box (object-fit)
    ox = (w - v.videoWidth * k) / 2; oy = (h - v.videoHeight * k) / 2;
    mg.lineJoin = mg.lineCap = 'round';
    /* the two lines between the octaves, where they fall in the picture */
    big = Math.max(z.W / v.videoWidth, z.H / v.videoHeight) * 1.12;
    mg.strokeStyle = 'rgba(253,250,243,0.8)';
    mg.lineWidth = 1;
    mg.setLineDash([3, 5]);
    LINES.forEach(function (u) {
      var y = oy + ((u * z.H - z.H / 2) / big + v.videoHeight / 2) * k;
      mg.beginPath(); mg.moveTo(0, y); mg.lineTo(w, y); mg.stroke();
    });
    mg.setLineDash([]);
    seen.forEach(function (s) {
      var p = s.raw.map(function (q) { return [ox + (1 - q.x) * v.videoWidth * k, oy + q.y * v.videoHeight * k]; });
      mapHand(mg, p, s.hand, w / 240);
      nameHand(mg, p, s.hand, w / 240, w, h);
    });
    drawTilt(ox, oy, v.videoWidth, k, w, h);
  }

  /* ─── once a frame ─────────────────────────────────────────────── */

  var shown = 0;                      // how much of all this is on the page

  function openPool() {
    pool = P.openWater ? P.openWater() || false : false;     // false: it was tried, and cannot be had
    if (!pool) return;
    pool.canvas.className = 'water-play';
    pool.canvas.setAttribute('aria-hidden', 'true');
    P.air.parentNode.insertBefore(pool.canvas, P.air);
  }

  function frame(t, dt) {
    var S = P.size().S;
    dt = dt || 1 / 60;
    shown = clamp(shown + (on ? dt / 0.8 : -dt / 0.8), 0, 1);
    if (!on) P.covered = false;
    if (!on && shown <= 0) { planted = []; drops = []; falling = []; rings = []; if (pool) pool.canvas.style.display = 'none'; return false; }
    if (on) {
      look(t);
      feel(t, dt);
      gestures(t, dt);
      sing();
      listen(t);
      teach(dt);
    }

    P.over(true);                       // the pen, onto the sheet above the water
    dtOf = dt;
    if (pool === null) openPool();
    if (pool && pool.ready()) drawUnder(); else drawHands();
    drawEdges(shown);
    touch(t, dt);
    drawDrops(t);
    if (pool && !pool.ready()) { pool.canvas.style.display = 'none'; P.covered = false; }     // taken away for a while: the piano's water will do
    else if (pool) {
      pool.canvas.style.display = '';
      pool.canvas.style.opacity = smooth(shown);
      pool.draw(t % 3600, dt);
      P.covered = shown >= 1;                    // the piano's own water rests while it cannot be seen
    }

    rings = rings.filter(function (r) { return t - r.born < 2.6; });
    rings.forEach(function (r) {
      var u = (t - r.born) / 2.6, d = r.r * (0.4 + 1.2 * P.easeOut(u)), a = 0.5 * Math.pow(1 - u, 1.6) * shown;
      r.dots.forEach(function (g) { P.pen(g.ch, r.x + Math.cos(g.th) * d, r.y + Math.sin(g.th) * d * 0.94, a * g.w); });
    });
    plain();
    P.over(false);
    return true;
  }

  /* ─── choosing the hands, and putting them down ────────────────── */

  /* When the page opens nothing has been touched yet: no browser will make a
     sound, and nobody has asked for the camera. Both wait for the first tap or
     key, unless it is on its way somewhere else: another sound, another page,
     or how to play. */
  var begun = false;
  var ELSEWHERE = '.keys-sounds button:not([value="hands"]), .site-head, .help, .help-btn';
  function begin(e) {
    var r;
    if (begun || !on) return;
    if (e && e.target && e.target.closest && e.target.closest(ELSEWHERE)) return;
    if (e && e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey || /^(Tab|Shift|Control|Alt|Meta|Escape|\?)$/.test(e.key))) return;
    begun = true;
    openChoir();
    if (e && e.type === 'pointerup' && e.target === P.canvas) { r = P.canvas.getBoundingClientRect(); plip(e.clientX - r.left, e.clientY - r.top); } else plip();
    openCamera();
  }
  ['pointerup', 'keydown'].forEach(function (type) { win.addEventListener(type, begin); });
  win.addEventListener('pointerup', function () { if (on && deaf()) rouse(); });

  P.frame = frame;
  P.onMode = function (m) {
    if ((m === 'hands') === on) return;
    on = !on;
    if (on) {
      openTones();
      afresh();
      begun = false;
      fetchEarly();
      if (!win.navigator.userActivation || win.navigator.userActivation.hasBeenActive) begin();
      else tell('tap anywhere to begin');
    } else {
      closeCamera();
      closeChoir();
      tell('');
      touches = {};
      chord.held = false; chord.grow = 0; voice.bloom = 0;
      left.here = right.here = 0;
    }
  };

  /* a page left in the background is silent, and does not watch */
  doc.addEventListener('visibilitychange', function () {
    if (!on) return;
    if (doc.hidden) { closeCamera(); closeChoir(); touches = {}; chord.held = false; chord.grow = voice.bloom = 0; }
    else if (begun) { openChoir(); openCamera(); }
  });
})();
