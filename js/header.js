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
