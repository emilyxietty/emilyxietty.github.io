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
 *                         minor, and the right hand's note is a duet, a second
 *                         voice above it that fits the chord
 *   a quick dip           sound it again, as if tapping the water
 *   a shake               it wavers
 *   hands far apart       echo
 *
 * What is heard happens to the water (drops.js). A chord is a drop for each
 * voice, falling round the left hand: rings roll out from it, its colour
 * billows out, and while it is held the water goes on ringing there, closer
 * the higher the note, and where their rings cross is the pattern of the
 * chord. A note is a koi in its colour, let go from the right hand's raised
 * fingertips. It circles them for as long as the note is held and swims off
 * when the next one comes; a planted note's koi stays where it was left, and
 * comes up to sing every time the loop comes round. Koi and hands are both
 * under the surface, bent by all this. A small picture in the corner shows what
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
  var chord = { i: 0, oct: 1, minor: false, grow: 0, held: false, since: 0, settled: 0 };
  var voice = { i: 7, bloom: 0, y: 0, x: 0, since: 0, settled: 7 };
  var planted = [];                   // planted notes
  var rings = [];
  var fish = [];                      // the notes of the right hand: `lead` is the one being sung
  var pool = null, drops = [], falling = [], home = [0, 0];     // the live water, beads in the air, chord notes about to land
  var clearing = 0;
  var duet = 0;                       // how much of the second voice there is
  var space = 0;                      // how far apart the hands are, as echo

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
    ['turn the right hand over and a second voice joins in', function () { return done.duet || done.wait > 14; }],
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
  var MINOR_STEP = 5, DUET_STEP = 6, DIP_STEP = 7, SHAKE_STEP = 10, APART_STEP = 11;     // these count only when asked for
  var done, step = 0;
  function afresh() {
    step = 0;
    done = { sung: 0, grown: 0, notes: 0, chords: 0, least: 1, most: 0, octaves: 0, thumbs: 0, minor: false, duet: false, dipped: false, shook: false, apart: false, wait: 0, held: false, planted: false, cleared: false, after: 0 };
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

  var camera = { state: 'off', video: null, stream: null, finder: null, last: -1, turn: 0 };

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
      fetchAll(MODEL, 'model')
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
      return make('GPU').catch(function () { return make('CPU'); });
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
    var i = chord.i, r = STEPS[i];
    return [[i, r], [(i + 2) % 7, (r + (chord.minor ? 3 : 4)) % 12], [(i + 4) % 7, (r + 7) % 12]];
  }

  /* The chord as voices: root, third and fifth close together, always, so it is
     plainly that chord; then its root again down low, and last an octave up.
     Everything but the low one moves with the octave. Each is [name, pitch]. */
  function harmony(v) {
    var t = triad(), up = 12 * (chord.oct - 1), root = fold(t[0][1], 53);
    if (v === 3) return [LETTERS[chord.i], fold(t[0][1], 40)];
    if (v === 4) return [LETTERS[chord.i], root + 12 + up];
    return [spell(t[v][0], t[v][1]), root + [0, chord.minor ? 3 : 4, 7][v] + up];
  }
  var LOUD = [1.1, 0.95, 0.9, 1.2, 0.55];

  /* how many voices of it are singing */
  function voices() {
    var g = chord.grow;
    if (g < 0.05) return 0;
    return 3 * clamp((g - 0.05) / 0.07, 0, 1) + clamp((g - 0.3) / 0.25, 0, 1) + clamp((g - 0.78) / 0.17, 0, 1);
  }
  function spell(step, pc) { var d = (pc - STEPS[step] + 18) % 12 - 6; return LETTERS[step] + (d > 0 ? '#' : d < 0 ? 'b' : ''); }

  /* The note of a shape (0 to 6, and 7 more for each octave up), as [name,
     pitch]. It bends to the chord being held: over d major an f is an f#, and
     over c minor an e is an e flat. */
  function melody(i) {
    var step = i % 7, pc = STEPS[step];
    if (chord.grow > 0.06) triad().forEach(function (n) { if (n[0] === step) pc = n[1]; });
    return [spell(step, pc), 48 + 12 * Math.floor(i / 7) + pc];
  }

  /* the shape whose note goes with that one: the next of the chord's own above
     it, not too near, or a third up when there is no chord */
  function partner(i) {
    var s, own = triad().map(function (n) { return n[0]; });
    if (chord.grow > 0.06) for (s = 2; s < 5; s++) if (own.indexOf((i + s) % 7) >= 0) return i + s;
    return i + 2;
  }

  function look(t) {
    var v = camera.video, r, seen, z, k, ox, oy;
    if (camera.state !== 'on' || !v || v.readyState < 2 || v.currentTime === camera.last) return;
    camera.last = v.currentTime;
    try { r = camera.finder.detectForVideo(v, win.performance.now()); } catch (e) { return; }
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
    if (from === 'pointer' || (sign !== null && t - h.came > 0.2 && h.rawFor > (sign === 'keep' ? 0.2 : sign === 0 ? 0.09 : 0.065))) h.sign = sign;
  }

  /* ─── the mouse, or a finger, instead of a camera ──────────────── */

  /* Only once it is known that there is no camera: while one is on its way, or
     in use, a thumb resting on a phone would be playing chords.
     The right of the water is the right hand and the left the left. Pressing
     opens the hand and letting go closes it, except that a chord stays when
     it is let go, so that one pointer can sing over it. A quick tap plants
     the note, or stops the chord. */
  var touches = {};
  (function wirePointers() {
    var c = P.canvas;
    function at(e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    c.addEventListener('pointerdown', function (e) {
      if (!on || camera.state !== 'none' || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var p = at(e), side = p[0] < P.size().W / 2 ? 'left' : 'right';
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      e.preventDefault();
      if (side === 'left') { chord.held = false; }
      touches[e.pointerId] = { side: side, x: p[0], y: p[1], at: P.now(), open: 0 };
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
        if (tap) chord.grow = 0; else { chord.held = true; done.held = true; }
      } else if (tap) {
        plant(f.x, f.y, zone(f.y, 21, -1));
      }
    }
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
  })();

  function feel(t, dt) {
    Object.keys(touches).forEach(function (id) {
      var f = touches[id], h = f.side === 'left' ? left : right;
      /* the first moment is kept closed, in case it is only a tap */
      if (t - f.at > 0.16) f.open += (1 - f.open) * (1 - Math.exp(-dt / 0.55));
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
    if (i === what.i) { if (t - what.since > 0.3) what.settled = i; return false; }
    what.i = i;
    what.since = t;
    return true;
  }
  function meant(what, t) { return t - what.since > 0.45 ? what.i : what.settled; }

  function gestures(t, dt) {
    var soft = 1 - Math.exp(-dt / 0.09), s, i, grow = 0, bloom = 0, fell = false, sang = false;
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
        chord.i = chord.settled = meant(chord, t);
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
        if (change(chord, s - 1, t)) { fell = true; done.chords++; }
        grow = left.much;
      }
    } else if (left.now && !chord.held && chord.grow > 0.06) grow = left.much;
    if (grow > 0 && chord.grow < 0.03) fell = true;
    if (grow > 0 && chord.minor !== chord.wasMinor) { chord.wasMinor = chord.minor; fell = true; }
    /* a dip: strike it again, unless it has only just been struck */
    if (left.dips && !fell && chord.grow > 0.06 && t - chord.since > 0.2) { fell = true; chord.struck = t; if (step === DIP_STEP) done.dipped = true; }
    left.dips = 0;
    if (fell) chordDrops(1);
    if (!chord.held) chord.grow += grow > 0 ? (grow - chord.grow) * soft : -Math.min(chord.grow, dt / 0.5);

    /* the right hand: which note, and how open the mouth is */
    s = right.now ? right.sign : null;
    if (s === 'keep') {
      if (!right.kept && voice.bloom > 0.04) {
        i = meant(voice, t);
        plant(voice.x, voice.y, i);
        if (duet > 0.5) plant(voice.x, voice.y, partner(i), 2);
      }
      right.kept = true;
    } else if (s === 0) right.kept = false;
    else if (s) {
      right.kept = false;
      i = s - 1 + 7 * right.oct;
      if (step === 1 && s > 5 && i !== voice.i) done.thumbs++;
      if (step === 3 && Math.floor(i / 7) !== Math.floor(voice.i / 7)) done.octaves++;
      if (change(voice, i, t) || voice.bloom < 0.02) { sang = true; done.notes++; }
      bloom = right.much;
      voice.x = right.x; voice.y = right.y;
      if (step === 2) { done.least = Math.min(done.least, bloom); done.most = Math.max(done.most, bloom); }
    } else if (right.now && voice.bloom > 0.04) bloom = right.much;       // between two shapes: go on singing
    if (right.dips && !sang && voice.bloom > 0.04 && t - voice.since > 0.2) { sang = true; voice.struck = t; if (step === DIP_STEP) done.dipped = true; }
    right.dips = 0;
    duet = clamp(duet + (right.now && right.back && voice.bloom > 0.02 ? dt / 0.15 : -dt / 0.2), 0, 1);
    if (duet > 0.9 && step === DUET_STEP) done.duet = true;
    i = left.now && right.now && left.from === 'camera' && right.from === 'camera' ? smooth((Math.abs(right.x - left.x) / P.size().W - 0.52) / 0.3) : 0;
    space += (i - space) * (1 - Math.exp(-dt / (i > space ? 0.25 : 0.9)));
    if (space > 0.5 && step === APART_STEP) done.apart = true;
    if (sang) { letGo(); splash(voice.x, voice.y, melody(voice.i), 0.55 + 0.45 * right.much, 3, 0.3); }
    voice.bloom += bloom > 0 ? (bloom - voice.bloom) * soft : -Math.min(voice.bloom, dt / 0.16);

    /* two fists, for a moment: everything goes back to being empty */
    clearing = left.now && right.now && left.sign === 0 && right.sign === 0 ? clearing + dt : 0;
    if (clearing > 0.9) {
      done.cleared = done.cleared || step === LESSON.length - 1;
      planted.forEach(function (f) { f.wilt = f.wilt || t; });
    }
  }

  /* leave a note on the water, to sing at this moment of every loop */
  function plant(x, y, i, part) {                     // `part` 2 is the second voice's
    var z = P.size(), living = planted.filter(function (f) { return !f.wilt; }), tries, near, a, t = P.now(), at = 0, note = melody(i);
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
    fish.forEach(function (q) { if (q.lead === (part || 1)) { q.lead = 0; q.home = planted[planted.length - 1]; } });    // the koi that sang it stays with it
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

  /* ─── the koi of the right hand ─── */

  /* `lead` is 1 for the koi of the note being sung, 2 for the second voice's */
  function letGo(part) { fish.forEach(function (q) { if (q.lead && (!part || q.lead === part)) { q.lead = 0; q.off = P.now(); } }); }

  /* a planted note's koi comes up to sing */
  function surface(f) {
    var at = f;
    fish.forEach(function (q) { if (q.home === f) { q.sung = P.now(); at = { x: q.px, y: q.py }; } });
    splash(at.x, at.y, [f.name, f.midi], 0.8, 4, 0.3);
  }

  /* two that sing together circle opposite ways */
  function otherWay() { var q = fish.filter(function (f) { return f.lead === 1; })[0]; return q ? -q.way : 1; }

  function moveFish(t, dt) {
    var z = P.size();
    [1, 2].forEach(function (part) {
      var i = part === 1 ? voice.i : partner(voice.i), note = melody(i), mine = fish.filter(function (q) { return q.lead === part; })[0];
      if (voice.bloom <= 0.02 || part === 2 && duet < 0.3) { letGo(part); return; }
      if (mine && part === 2 && mine.name !== note[0]) { letGo(2); mine = null; }      // the chord changed under it
      if (mine) return;
      fish.push({
        b: P.koi(note[1] % 12), name: note[0], lead: part, off: 0, home: null, born: t, sung: t,
        long: [172, 146, 122][Math.min(2, Math.floor(i / 7))] * z.S, len: 0, open: 0.6, px: voice.x, py: voice.y,
        th: rnd(0, TAU), phase: rnd(0, TAU), way: part === 2 ? otherWay() : Math.random() < 0.5 ? 1 : -1, curve: rnd(-0.2, 0.2)
      });
      if (fish.length > 16) fish.shift();
    });
    fish = fish.filter(function (q) {
      if (q.home && q.home.wilt && !q.off) q.off = t;
      return !q.off || t - q.off < 7 && q.px > -200 && q.px < z.W + 200 && q.py > -200 && q.py < z.H + 200;
    });
    fish.forEach(function (q) {
      var to = q.lead ? { x: clamp(voice.x, Math.min(170 * z.S, z.W * 0.24), z.W - Math.min(170 * z.S, z.W * 0.24)), y: clamp(voice.y, 150 * z.S, z.H - 170 * z.S) } : q.home, dart = Math.exp(-(t - (q.off || q.sung)) / 0.6), pace, want, far, r, turn;
      if (q.lead) q.open += (0.6 + 0.4 * voice.bloom - q.open) * (1 - Math.exp(-dt / 0.2));    // it grows as the voice opens
      q.len = q.long * q.open * (q.home ? 0.86 : 1) * (0.55 + 0.45 * smooth((t - q.born) / 0.4));
      if (to && !q.off) {
        /* round and round it, a body's length across; straight for it when it has moved away */
        r = q.long * (q.lead === 2 ? 0.78 : 0.5);
        far = Math.hypot(q.px - to.x, q.py - to.y);
        want = Math.atan2(q.py - to.y, q.px - to.x) + q.way * (Math.PI / 2 + clamp((far - r) / r, -1, 1) * 1.3);
        turn = Math.atan2(Math.sin(want - q.th), Math.cos(want - q.th));
        q.th += clamp(turn * 6, -4.5, 4.5) * dt;
        pace = q.len * (0.55 + 0.7 * dart + clamp((far - r * 1.6) / r, 0, 3.5));
      } else {
        want = Math.atan2(z.H * 0.5 - q.py, z.W * 0.5 - q.px) - q.th;
        if (q.off && t - q.off < 1.6) q.th += Math.atan2(Math.sin(want), Math.cos(want)) * 1.5 * dt;
        q.th += (q.curve + 0.12 * Math.sin(t * 0.7 + q.phase)) * dt;
        pace = q.len * (0.28 + 1.1 * dart);
      }
      q.px += Math.cos(q.th) * pace * dt;
      q.py += Math.sin(q.th) * pace * dt;
      q.phase += (3 + 5 * Math.min(3, pace / q.len) + (q.lead ? 16 * (right.wave || 0) : 0)) * dt;
      /* its tail stirs the water */
      if (pool) pool.press(q.px - Math.cos(q.th) * q.len * 0.4, q.py - Math.sin(q.th) * q.len * 0.4, 8 * z.S, 0.32 * Math.sin(q.phase) * Math.min(1.4, pace / q.len));
    });
  }
  function seen(q, t) { return shown * smooth((t - q.born) / 0.25) * (q.off ? 1 - smooth((t - q.off - 3.5) / 3.5) : 1); }
  function drawFish(t) {
    fish.forEach(function (q) { P.swim(q, seen(q, t), ctx, scale || P.size().DPR); });
    plain();
  }
  /* its name swims beside it, on the side nearer the top of the page */
  function nameFish(t) {
    fish.forEach(function (q) {
      var x = Math.sin(q.th), y = -Math.cos(q.th);
      if (y > 0) { x = -x; y = -y; }
      label(q.name, q.px + x * q.len * 0.24, q.py + y * q.len * 0.24, (q.lead ? 0.9 : 0.6) * seen(q, t), q.lead ? 15 : 12);
    });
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

  /* ─── the choir ────────────────────────────────────────────────── */

  /* Every voice is a pair of buzzing strings, a hair apart, with a waver of
     its own. They all go through one mouth, which opens from a hum to an "ah"
     with the right hand. Most of what is heard is the notes themselves through
     a door that opens (`chest`); the vowel is four resonances laid over that,
     and they are kept faint, because a strong one picks out overtones that are
     not in the chord. */
  var choir = null, LOUDNESS = 1.5;
  /* [where the resonance is, how loud], closed and open */
  var OO = [[330, 0.1], [820, 0.05], [2300, 0.02], [3300, 0.01]];
  var AH = [[760, 0.2], [1240, 0.12], [2650, 0.1], [3500, 0.06]];
  var SHARPNESS = [1.6, 2.6, 5, 6];
  var DOOR = [380, 1500];             // the chest, closed and open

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

    c.loud = gain(ac, LOUDNESS, c.out);
    c.mouth = mouth(ac, c.loud, OO);
    c.all = gain(ac, 1, c.mouth.input);        // every voice, before the mouth

    c.lead = singer(ac, melody(voice.i)[1], 0, c.all);
    c.second = singer(ac, melody(partner(voice.i))[1], 0.3, c.all);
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
      c.rest.concat(c.lead, c.second).forEach(function (s) { s.osc.forEach(function (o) { o.stop(); }); });
      c.noise.stop();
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

  function sing() {
    var c = choir, now, open, k, k2, bloom, n, hit, wave;
    if (!c) return;
    now = c.ac.currentTime;
    function to(param, v, quick) { param.setTargetAtTime(v, now, quick); }

    bloom = voice.bloom < 0.04 ? 0 : voice.bloom;
    open = smooth(bloom);
    /* a high note needs its mouth open around it, or it has nothing to ring in */
    k = hz(melody(voice.i)[1]);
    k2 = hz(melody(partner(voice.i))[1]);
    c.mouth.f.forEach(function (f, i) {
      var at = OO[i][0] + (AH[i][0] - OO[i][0]) * open;
      if (i === 0) at = Math.max(at, k * 0.95);
      to(f[0].frequency, at, 0.05);
      to(f[1].gain, OO[i][1] + (AH[i][1] - OO[i][1]) * open, 0.05);
    });

    to(c.mouth.chest.frequency, Math.max(DOOR[0] + (DOOR[1] - DOOR[0]) * open, k * 1.2), 0.05);
    c.lead.osc.slice(0, 2).forEach(function (o) { to(o.frequency, k, 0.028); });
    c.second.osc.slice(0, 2).forEach(function (o) { to(o.frequency, k2, 0.035); });
    hit = strike(voice.struck);
    to(c.lead.out.gain, 0.34 * Math.pow(bloom, 0.8) * hit, hit < 1 ? 0.012 : 0.045);
    to(c.second.out.gain, 0.24 * Math.pow(bloom, 0.8) * duet * hit, hit < 1 ? 0.012 : 0.06);
    [c.lead, c.second].forEach(function (s) { to(s.depth.gain, 5 + 45 * (right.wave || 0), 0.05); });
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
      to(s.out.gain, up * LOUD[i] * (0.13 + 0.05 * open) * hit * (1 - 0.65 * wave), hit < 1 ? 0.012 : left.wave > 0.1 ? 0.02 : 0.07);
    });
    to(c.air.gain, 0.012 * open + 0.004 * clamp(n, 0, 1), 0.06);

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
      if (f.due && P.now() >= f.due) { f.heard = f.due; f.due = 0; surface(f); }
    });
  }

  function chime(f, t) {
    var c = choir, s = singer(c.ac, f.midi, clamp((f.x / P.size().W - 0.5) * 1.5, -0.8, 0.8), c.garden.input);
    s.out.gain.setValueAtTime(0, t);
    s.out.gain.linearRampToValueAtTime(0.2, t + 0.05);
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
      if (pool) pool.hum('v' + v, p[0], p[1], own * (0.34 + 0.16 * voice.bloom), note[1], P.PIGMENTS[note[1] % 12]);
      label(note[0], p[0], p[1] - 24 * S, 0.62 * own * shown, 12);
    }
    if (voice.bloom > 0.02) {
      note = melody(voice.i);
      if (pool) pool.hum('lead', voice.x, voice.y, 0.35 + 0.65 * voice.bloom, note[1], P.PIGMENTS[note[1] % 12], 0.3);
      if (pool && duet > 0.1) {
        note = melody(partner(voice.i));
        pool.hum('duet', voice.x + 70 * S, voice.y - 40 * S, duet * (0.3 + 0.5 * voice.bloom), note[1], P.PIGMENTS[note[1] % 12], 0.3);
      }
    }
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
    });
  }
  var dtOf = 0;

  /* What lies under the surface: the pond's floor, the hands, and the koi over them. */
  var floor = null;
  function drawUnder(t) {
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
    drawFish(t);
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
  function chordName() { return LETTERS[chord.i] + (chord.minor ? 'm' : ''); }
  function drawEdges(a) {
    var z = P.size(), x = z.W < 700 ? 16 : 32, gap = clamp(z.H * 0.032, 21, 30), hi = Math.floor(voice.i / 7), i, j, y, now;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (i = 0; i < 7; i++) {
      y = z.H * 0.38 + (2.5 - i) * gap;
      now = chord.i === i && chord.grow > 0.06;
      label(String(i + 1), x, y, a * (now ? 0.7 : 0.3), 11);
      label(now ? chordName() : LETTERS[i], x + 22, y, a * (now ? 1 : 0.5), now ? 17 : 13);
      j = i + hi * 7;
      now = voice.i === j && voice.bloom > 0.04;
      label(String(i + 1), z.W - x, y, a * (now ? 0.7 : 0.3), 11);
      label(melody(j)[0], z.W - x - 22, y, a * (now ? 1 : 0.5), now ? 17 : 13);
    }
    y = z.H * 0.38 + 3.6 * gap;
    label(chord.held ? 'kept' : OCTAVES[chord.oct], x + 12, y, a * (chord.held ? 0.8 : 0.45), 11);
    label(OCTAVES[hi], z.W - x - 12, y, a * 0.45, 11);
    /* which side of each hand is showing */
    if (chord.grow > 0.06) label(chord.minor ? 'minor' : 'major', x + 12, y + 17, a * 0.8, 11);
    if (duet > 0.05) label('duet', z.W - x - 12, y + 17, a * 0.8 * duet, 11);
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
    var pig = P.PIGMENTS[hand === left ? STEPS[chord.i] : melody(voice.i)[1] % 12];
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
    var text = sign === 'keep' ? 'keep' : sign === 0 ? 'rest' : n ? n + ' · ' + (hand === left ? LETTERS[n - 1] + (hand.back ? ' minor' : ' major') : melody(n - 1)[0] + (hand.back ? ' duet' : '')) : '';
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
    if (!on && shown <= 0) { planted = []; fish = []; drops = []; falling = []; rings = []; if (pool) pool.canvas.style.display = 'none'; return false; }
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
    moveFish(t, dt);
    if (pool && pool.ready()) drawUnder(t); else { drawHands(); drawFish(t); }
    drawEdges(shown);
    touch(t, dt);
    nameFish(t);
    drawDrops(t);
    if (pool) {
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
