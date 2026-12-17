'use strict';

/*
 * Inner pages: wrap the .navbar in a top bar with the EMILYXIE wordmark on
 * the left, and add a "Home" tab. Both lead back to the pond (index.html).
 *
 * Paths are resolved relative to the site root via data-root on <html>
 * (".." on pages/*.html) so it works from any base URL.
 */
(function () {
  var ROOT = document.documentElement.getAttribute('data-root') || '.';
  var POND = ROOT + '/index.html';

  function decorate() {
    var nav = document.querySelector('.navbar');
    if (!nav || nav.hasAttribute('data-topbar')) return;
    nav.setAttribute('data-topbar', '');

    if (!document.querySelector('.nf-logo')) {
      var bar = document.createElement('div');
      bar.className = 'topbar';
      var logo = document.createElement('a');
      logo.className = 'nf-logo';
      logo.href = POND;
      logo.textContent = 'EMILYXIE';
      nav.parentNode.insertBefore(bar, nav);
      bar.appendChild(logo);
      bar.appendChild(nav);
    }

    var home = document.createElement('a');
    home.className = 'nav-link';
    home.href = POND;
    home.textContent = 'Home';
    nav.insertBefore(home, nav.firstChild);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', decorate);
  } else {
    decorate();
  }
})();
