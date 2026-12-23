'use strict';

/*
 * The inner pages' header (css/header.css) on a phone: the list of pages
 * folds away behind the word "menu", which opens it as a small dropdown. A
 * tap anywhere else, or Escape, closes it. Wider screens show the list as it
 * is, and without this script it is simply always shown.
 */
(function () {
  var doc = document;
  var head = doc.querySelector('.site-head');
  var nav = head && head.querySelector('.site-nav');
  if (!head || !nav) return;

  /* The photo booth is black and the other pages are pale, so going from one to
     the other the page first goes over into the colour of the next. */
  var DARK = '#080808', PALE = '#dfeae5', booth = /photobooth/.test(location.pathname), veil = null;
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function isBooth(a) { return /photobooth\.html/.test(a.pathname); }
  head.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (!a || calm || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button || isBooth(a) === booth) return;
    e.preventDefault();
    if (veil) return;
    veil = doc.createElement('div');
    veil.className = 'site-veil';
    veil.style.background = booth ? PALE : DARK;
    doc.body.appendChild(veil);
    void veil.offsetWidth;                           // so that it starts from clear
    veil.classList.add('is-down');
    setTimeout(function () { location.href = a.href; }, 520);
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted && veil) { veil.remove(); veil = null; } });       // back again, from the browser's memory
  Array.prototype.forEach.call(nav.querySelectorAll('a'), function (a) {        // the camera is a large picture: have it ready
    if (booth || !isBooth(a)) return;
    a.addEventListener('pointerenter', function () {
      var l = doc.createElement('link');
      l.rel = 'prefetch'; l.as = 'image'; l.href = '../static/photobooth/camera.webp?v=3';
      doc.head.appendChild(l);
    }, { once: true });
  });

  var word = doc.createElement('button');
  word.type = 'button';
  word.className = 'site-menu';
  word.textContent = 'menu';
  nav.id = nav.id || 'site-nav';
  word.setAttribute('aria-controls', nav.id);
  word.setAttribute('aria-expanded', 'false');
  head.insertBefore(word, nav);
  head.classList.add('has-menu');

  function set(open) {
    head.classList.toggle('is-open', open);
    word.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  word.addEventListener('click', function () { set(!head.classList.contains('is-open')); });
  doc.addEventListener('pointerdown', function (e) { if (!head.contains(e.target)) set(false); });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
})();
