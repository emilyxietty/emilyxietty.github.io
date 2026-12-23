/* Ease: how hard a page may ask its computer to work.
 *
 * The water on the pond and the music page is worked out afresh
 * for every pixel, which is nothing to a good laptop and far too much for an
 * old one. So the page watches how long its frames take, and when they come
 * too slowly the water is drawn on a smaller canvas and stretched, which hardly
 * shows since water is soft. It is tried larger again after a good while, once.
 *
 *   Ease.water   how large to draw the water, 1 or less, against its usual size
 *   Ease.rest    true when it should also be drawn only every other frame
 *   Ease.tick(t) once a frame, with the time in seconds
 *   Ease.on(fn)  called when `water` changes
 *   Ease.soft(gl) tells it what draws the page: with no graphics card at all it
 *                starts from the lightest, rather than finding out slowly
 */
(function (win) {
  var WATER = [1, 0.7, 0.5, 0.36], LAST = WATER.length - 1, KEY = 'ease';
  var level = 0, heard = [], from = 0, was = 0, n = 0, slow = 0, good = 0, tried = false;

  function keep() { try { win.sessionStorage.setItem(KEY, level); } catch (e) { /* only so the next page need not learn it again */ } }
  try { level = Math.min(LAST, Math.max(0, +win.sessionStorage.getItem(KEY) || 0)); } catch (e) { level = 0; }

  function go(to) {
    to = Math.min(LAST, Math.max(0, to));
    if (to === level) return;
    level = to;
    from = 0; slow = good = 0;
    show(); keep();
    heard.forEach(function (fn) { fn(); });
  }
  function show() { Ease.level = level; Ease.water = WATER[level]; Ease.rest = level === LAST; }

  var Ease = win.Ease = {
    on: function (fn) { heard.push(fn); },
    tick: function (t) {
      var gap = t - was, each;
      was = t;
      /* a start, a change, or a page that was out of sight: let it settle first */
      if (!from || gap > 1.2 || gap <= 0) { from = t; n = -4; return; }
      if (++n <= 0) { from = t; return; }
      if (t - from < 0.8 || n < 5) return;
      each = (t - from) / n; from = t; n = 0;
      if (each > 0.045) { good = 0; go(each > 0.08 ? LAST : level + 1); return; }
      if (each > 0.021 && level < LAST - 1) {         // under 48 a second, twice running. (a screen saving its battery stops at 30, and is not made to rest)
        good = 0;
        if (++slow > 1) go(level + 1);
        return;
      }
      slow = 0;
      if (each < 0.0175 && level && !tried && ++good > 14) { tried = true; go(level - 1); }
    },
    soft: function (gl) {
      var more, name = '';
      try {
        more = gl.getExtension('WEBGL_debug_renderer_info');
        name = gl.getParameter(gl.RENDERER) + ' ' + (more ? gl.getParameter(more.UNMASKED_RENDERER_WEBGL) : '');
      } catch (e) { return; }
      if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name)) { tried = true; go(LAST); }
    }
  };
  show();
})(window);
