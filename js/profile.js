'use strict';

/*
 * Shared "Who's watching?" profile logic.
 *
 * Loaded on every page. Responsibilities:
 *   - PROFILES: the five profiles, their art, and where each one lands
 *   - get/set/clear the chosen profile in localStorage
 *   - inject a "Home" tab + profile avatar into every .navbar so each page
 *     can jump to the Netflix-style home or back to the picker
 *
 * Paths are resolved relative to the site root via data-root on <html>
 * ("." on index.html, ".." on pages/*.html) so it works from any base URL.
 */
(function () {
  var ROOT = document.documentElement.getAttribute('data-root') || '.';
  var KEY  = 'ex.profile';

  var PROFILES = {
    'stalker': {
      label: 'Stalker', emoji: '👀',
      image: ROOT + '/images/netflix-1.png',
      landing: ROOT + '/pages/home.html',
      tint: 'lavender'
    },
    'ghibli-lover': {
      label: 'Ghibli Lover', emoji: '🌿',
      image: ROOT + '/images/soot_48.png',
      fit: 'contain',                 // small transparent sprite: centre it on the tint
      landing: ROOT + '/pages/ghiblify.html',
      tint: 'mint'
    },
    'gojo-satoru': {
      label: 'Gojo Satoru', emoji: '🕶️',
      image: ROOT + '/images/gojo.gif',
      landing: ROOT + '/pages/home.html',
      tint: 'sky'
    },
    'potential-employer': {
      label: 'Potential Employer', emoji: '💼',
      image: ROOT + '/images/netflix-2.jpg',
      landing: ROOT + '/pages/resume.html',
      tint: 'butter'
    },
    'other': {
      label: 'Other', emoji: '✨',
      image: ROOT + '/images/netflix-3.png',
      landing: ROOT + '/pages/home.html',
      tint: 'blush'
    }
  };
  var ORDER = ['stalker', 'ghibli-lover', 'gojo-satoru', 'potential-employer', 'other'];

  function safeGet() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function safeSet(v) {
    try { localStorage.setItem(KEY, v); } catch (e) { /* private mode etc. */ }
  }
  function safeClear() {
    try { localStorage.removeItem(KEY); } catch (e) {}
  }

  var api = {
    ROOT: ROOT,
    PROFILES: PROFILES,
    ORDER: ORDER,
    get: function () {
      var id = safeGet();
      return PROFILES[id] ? id : null;
    },
    set: function (id) {
      if (PROFILES[id]) safeSet(id);
    },
    clear: safeClear,
    landingFor: function (id) {
      return (PROFILES[id] || PROFILES.other).landing;
    },
    pickerUrl: ROOT + '/index.html?switch=1',
    homeUrl:   ROOT + '/pages/home.html'
  };
  window.EXProfile = api;

  /* ─── navbar injection ─────────────────────────────────────────── */
  function decorateNavbar() {
    var nav = document.querySelector('.navbar');
    if (!nav || nav.hasAttribute('data-profile-decorated')) return;
    nav.setAttribute('data-profile-decorated', '');

    // Inner pages: wrap the navbar in a top bar with the EMILYXIE wordmark
    // on the left (home/picker ship their own bar).
    if (!document.querySelector('.nf-logo')) {
      var bar = document.createElement('div');
      bar.className = 'topbar';
      var logo = document.createElement('a');
      logo.className = 'nf-logo';
      logo.href = api.pickerUrl;
      logo.textContent = 'EMILYXIE';
      nav.parentNode.insertBefore(bar, nav);
      bar.appendChild(logo);
      bar.appendChild(nav);
    }

    // "Home" tab, first in the bar (skip if the page already has one)
    if (!nav.querySelector('[data-nav-home]')) {
      var home = document.createElement('a');
      home.className = 'nav-link';
      home.href = api.homeUrl;
      home.textContent = 'Home';
      home.setAttribute('data-nav-home', '');
      if (document.body.classList.contains('is-netflix-home')) home.classList.add('active');
      nav.insertBefore(home, nav.firstChild);
    }

    // profile avatar → back to the picker
    var id = api.get();
    var p  = id ? PROFILES[id] : null;
    var chip = document.createElement('a');
    chip.className = 'nav-profile' + (p ? ' nav-profile--' + p.tint : '');
    chip.href = api.pickerUrl;
    chip.title = p ? 'Watching as ' + p.label + ' — switch profile' : 'Who\'s watching?';
    chip.setAttribute('aria-label', chip.title);
    if (p && p.image) {
      var img = document.createElement('img');
      img.src = p.image;
      img.alt = '';
      if (p.fit === 'contain') chip.classList.add('nav-profile--contain');
      chip.appendChild(img);
    } else {
      chip.textContent = p ? p.emoji : '👤';
    }
    nav.appendChild(chip);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', decorateNavbar);
  } else {
    decorateNavbar();
  }
})();
