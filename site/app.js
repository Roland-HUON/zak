(() => {
  'use strict';
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const lang = document.documentElement.lang === 'en' ? 'en' : 'fr';
  // Texts set from JavaScript, in the page's language (the rest is in the HTML).
  const T = {
    fr: {
      menuOpen: 'Ouvrir le menu', menuClose: 'Fermer le menu',
      download: { macArm: 'Télécharger pour Mac', win: 'Télécharger pour Windows' }
    },
    en: {
      menuOpen: 'Open the menu', menuClose: 'Close the menu',
      download: { macArm: 'Download for Mac', win: 'Download for Windows' }
    }
  }[lang];
  // The film: without JavaScript the native controls do everything. With it, the poster shows one
  // play button, and the controls come back once the film has started.
  const film = $('#film-video');
  const filmPlay = $('#film-play');
  if (film && filmPlay) {
    const showControls = () => { filmPlay.hidden = true; film.controls = true; };
    const startFilm = () => {
      showControls();
      film.focus({preventScroll: true});
      const playing = film.play();
      if (playing) playing.catch(() => {});
    };
    film.controls = false;
    filmPlay.hidden = false;
    filmPlay.addEventListener('click', startFilm);
    film.addEventListener('click', () => { if (!filmPlay.hidden) startFilm(); });
    film.addEventListener('play', showControls);
  }

  const menuButton = $('.menu-toggle');
  const nav = $('#navigation');
  function closeMenu() { nav.classList.remove('open'); menuButton.setAttribute('aria-expanded', 'false'); menuButton.setAttribute('aria-label', T.menuOpen); }
  menuButton.addEventListener('click', () => {
    const open = menuButton.getAttribute('aria-expanded') !== 'true';
    nav.classList.toggle('open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? T.menuClose : T.menuOpen);
  });
  $$('#navigation a').forEach(link => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });
  document.addEventListener('click', event => { if (!event.target.closest('.site-header')) closeMenu(); });

  $('a[href="#mcp-definition"]').addEventListener('click', () => { $('#mcp-definition').open = true; });
  // Product links come from config.js. The HTML already carries working links (latest release, repository):
  // here the download buttons get the build for the visitor's system.
  function safeExternal(value) { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; } catch { return null; } }
  const config = window.ZAK_CONFIG || {};
  const github = safeExternal(config.githubUrl);
  if (github) $$('[data-github]').forEach(link => { link.href = github + (link.dataset.path || ''); });
  // Browsers don't reliably tell Apple Silicon from Intel: Apple Silicon first (every Mac sold since 2021);
  // the Intel build is listed under the main button.
  const ua = navigator.userAgent;
  const build = /Windows/i.test(ua) ? 'win' : /Mac/i.test(ua) && !/iPhone|iPad/i.test(ua) && navigator.maxTouchPoints < 2 ? 'macArm' : null;
  const download = safeExternal(build && config.downloads ? config.downloads[build] : config.downloadUrl) || safeExternal(config.downloadUrl);
  if (download) $$('[data-download]').forEach(link => {
    link.href = download;
    if (build && link.hasAttribute('data-download-label')) link.textContent = T.download[build];
  });
})();
