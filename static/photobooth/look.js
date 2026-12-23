'use strict';

/*
 * The finding of hands, faces and the person's outline, for the photo booth
 * (pages/photobooth.html), with MediaPipe.
 *
 * It is slow work, and done on the page it would hold up every picture, so this
 * file is also a worker: the page loads it, and it starts itself again on a
 * thread of its own. Where that cannot be done it works on the page after all.
 * Nothing it is shown leaves the browser.
 *
 * Look.open(told) resolves, once hands can be found, to { see(video) }, which
 * looks once and resolves when it has. What was found is told as it comes:
 * told.hands([21 points each]), told.faces([{ x, y, w, h }]), told.you(ImageData,
 * whose alpha is the person). Everything is measured from 0 to 1 across the
 * camera's picture.
 */
(function (all) {
  var LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  var MODELS = 'https://storage.googleapis.com/mediapipe-models/';
  var HAND = MODELS + 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  var FACE = MODELS + 'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
  var SELF = MODELS + 'image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite';

  /* the finder itself; `chips` is what to run it on, the first that will do */
  function finder(chips, told) {
    var hand = null, self = null, face = null, beat = 0, level = null, time = 0, toil = 0;

    function open(what, files, options, n) {
      options.baseOptions.delegate = chips[n = n || 0];
      options.runningMode = 'VIDEO';
      return what.createFromOptions(files, options).catch(function (e) {
        if (n + 1 < chips.length) return open(what, files, options, n + 1);
        throw e;
      });
    }
    function load() {
      return import(LIB + '/vision_bundle.mjs').then(function (m) {
        return m.FilesetResolver.forVisionTasks(LIB + '/wasm').then(function (files) {
          return open(m.HandLandmarker, files, {
            baseOptions: { modelAssetPath: HAND }, numHands: 2,
            minHandDetectionConfidence: 0.4, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.5
          }).then(function (h) {
            hand = h;
            /* without these the room stays as it is, and nobody can sit on you */
            open(m.ImageSegmenter, files, { baseOptions: { modelAssetPath: SELF }, outputConfidenceMasks: true, outputCategoryMask: false })
              .then(function (s) { self = s; return open(m.FaceDetector, files, { baseOptions: { modelAssetPath: FACE }, minDetectionConfidence: 0.5 }); })
              .then(function (f) { face = f; }).catch(function () { /* no matter */ });
          });
        });
      });
    }

    function hands(pic) { told.hands(hand.detectForVideo(pic, time).landmarks || []); }
    function faces(pic, w, h) {
      try {
        told.faces(face.detectForVideo(pic, time).detections.map(function (d) {
          var b = d.boundingBox;
          return { x: b.originX / w, y: b.originY / h, w: b.width / w, h: b.height / h };
        }));
      } catch (e) { face = null; told.faces([]); }
    }
    /* the outline is steadied from one look to the next */
    function outline(pic) {
      try {
        self.segmentForVideo(pic, time, function (found) {
          var m = found.confidenceMasks && found.confidenceMasks[0], v, i, k, img;
          if (!m) return;
          v = m.getAsFloat32Array();
          if (!level || level.length !== v.length) level = new Float32Array(v.length);
          img = new ImageData(m.width, m.height);
          for (i = 0; i < v.length; i++) {
            k = (v[i] - 0.3) / 0.45;
            level[i] += ((k < 0 ? 0 : k > 1 ? 1 : k) - level[i]) * 0.65;
            img.data[i * 4 + 3] = 255 * level[i];
          }
          told.you(img);
        });
      } catch (e) { self = null; told.you(null); }
    }
    /* hands every other time, so that no one look has too much to do; on a slow
       computer two times in three, since fingers matter more than the outline */
    function see(pic, w, h) {
      var began = performance.now(), turns = toil > (chips.length > 1 ? 10 : 30) ? 3 : 2;
      time = Math.max(time + 1, performance.now());
      beat++;
      if (self && beat % turns === 1) { if (face && beat % (turns * 3) === 1) faces(pic, w, h); else outline(pic); }
      else hands(pic);
      toil += (Math.min(performance.now() - began, 100) - toil) * 0.15;
    }
    return { load: load, see: see };
  }

  /* ─── as the worker ────────────────────────────────────────────── */

  if (!all.document) {
    var mine = finder(['CPU'], {                     // the graphics chip is left to the drawing
      hands: function (h) { all.postMessage({ hands: h }); },
      faces: function (f) { all.postMessage({ faces: f }); },
      you: function (y) { all.postMessage({ you: y }, y ? [y.data.buffer] : []); }
    });
    all.onmessage = function (e) {
      var pic = e.data.pic, bad = false;
      if (!pic) {
        mine.load().then(function () { all.postMessage({ ready: true }); }, function () { all.postMessage({ no: true }); });
        return;
      }
      try { mine.see(pic, pic.width, pic.height); } catch (err) { bad = true; }
      pic.close();
      all.postMessage(bad ? { no: true } : { seen: true });
    };
    return;
  }

  /* ─── on the page ──────────────────────────────────────────────── */

  var FILE = document.currentScript && document.currentScript.src;

  function here(told) {
    var f = finder(['GPU', 'CPU'], told);
    return f.load().then(function () {
      return { see: function (v) { return new Promise(function (go) { f.see(v, v.videoWidth, v.videoHeight); go(); }); } };
    });
  }
  function apart(told) {
    return new Promise(function (go, no) {
      if (!FILE || !all.Worker || !all.OffscreenCanvas || !all.createImageBitmap) { no(); return; }
      var w = new Worker(FILE), done = null, fail = null, small = true;
      function lost() { w.terminate(); no(); if (fail) fail(new Error('lost')); fail = done = null; }
      function shrunk(v) {                           // the finder needs no more than this, and it is less to carry
        var k = Math.min(1, 480 / Math.min(v.videoWidth, v.videoHeight));
        if (!small) return createImageBitmap(v);
        return createImageBitmap(v, { resizeWidth: Math.round(v.videoWidth * k), resizeHeight: Math.round(v.videoHeight * k), resizeQuality: 'low' })
          .catch(function () { small = false; return createImageBitmap(v); });
      }
      w.onerror = lost;
      w.onmessage = function (e) {
        var d = e.data, f;
        if (d.hands) told.hands(d.hands);
        else if (d.faces) told.faces(d.faces);
        else if ('you' in d) told.you(d.you);
        else if (d.seen) { f = done; done = fail = null; if (f) f(); }
        else if (d.no) lost();
        else if (d.ready) go({
          apart: true,
          see: function (v) {
            return shrunk(v).then(function (pic) {
              return new Promise(function (ok, bad) { done = ok; fail = bad; w.postMessage({ pic: pic }, [pic]); });
            });
          }
        });
      };
      w.postMessage({ load: true });
    });
  }

  all.Look = { open: function (told) { return apart(told).catch(function () { return here(told); }); } };
})(self);
