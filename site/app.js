(() => {
  'use strict';
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const lang = document.documentElement.lang === 'en' ? 'en' : 'fr';
  // Texts set from JavaScript, in the page's language (the rest is in the HTML).
  const T = {
    fr: {
      colors: ['Passe Zak dans un thème violet, avec une touche de rose.', 'Un navigateur qui prend tes couleurs. Regarde le résultat.', 'Le thème violet et les accents roses sont appliqués.', 'Tes couleurs, dans chaque coin du navigateur.'],
      layout: ['Mets ma barre de favoris à gauche.', 'Ton espace suit tes habitudes. Regarde le résultat.', 'Ta barre de favoris est maintenant à gauche.', 'Ton organisation, du côté qui te convient.'],
      favorites: ['Ajoute Figma et GitHub à mes favoris.', 'Tes outils habituels, toujours à portée de clic.', 'Figma et GitHub ont rejoint tes favoris.', 'Tes sites préférés trouvent leur place.'],
      apply: 'Voir la transformation', replay: 'Rejouer la transformation', preparing: 'La transformation se prépare…', inProgress: 'Aperçu du changement en cours…',
      before: 'Le navigateur, avant ta demande.', menuOpen: 'Ouvrir le menu', menuClose: 'Fermer le menu',
      download: { macArm: 'Télécharger pour Mac', win: 'Télécharger pour Windows' }
    },
    en: {
      colors: ['Give Zak a purple theme, with a touch of pink.', 'A browser that takes your colors. See the result.', 'The purple theme and the pink accents are applied.', 'Your colors, in every corner of the browser.'],
      layout: ['Put my favorites bar on the left.', 'Your space follows your habits. See the result.', 'Your favorites bar is now on the left.', 'Your organization, on the side that suits you.'],
      favorites: ['Add Figma and GitHub to my favorites.', 'Your usual tools, always one click away.', 'Figma and GitHub have joined your favorites.', 'Your favorite sites find their place.'],
      apply: 'See the change', replay: 'Replay the change', preparing: 'Getting the change ready…', inProgress: 'Previewing the change…',
      before: 'The browser, before your request.', menuOpen: 'Open the menu', menuClose: 'Close the menu',
      download: { macArm: 'Download for Mac', win: 'Download for Windows' }
    }
  }[lang];
  const texts = ([prompt, idle, result, caption]) => ({ prompt, idle, result, caption });
  const preview = $('#zak-preview');
  const prompt = $('#demo-prompt');
  const response = $('#demo-response p');
  const applyButton = $('#apply-demo');
  const resetButton = $('#reset-demo');
  const favorites = $('#demo-favorites');
  const initialFavorites = favorites.innerHTML;
  const modeData = {
    colors: {
      ...texts(T.colors),
      apply: () => preview.classList.add('theme-violet')
    },
    layout: {
      ...texts(T.layout),
      apply: () => preview.classList.add('sidebar-left')
    },
    favorites: {
      ...texts(T.favorites),
      apply: () => {
        const add = $('.add-favorite', favorites);
        const figma = document.createElement('span');
        figma.textContent = 'Fi'; figma.title = 'Figma'; figma.className = 'favorite-figma demo-highlight';
        const github = document.createElement('span');
        github.textContent = 'GH'; github.title = 'GitHub'; github.className = 'favorite-github demo-highlight';
        favorites.insertBefore(figma, add); favorites.insertBefore(github, add);
      }
    }
  };
  let currentMode = 'colors';
  let timer = null;
  let applied = false;

  function restorePreview() {
    clearTimeout(timer);
    preview.classList.remove('theme-violet', 'sidebar-left');
    favorites.innerHTML = initialFavorites;
    applyButton.disabled = false;
    applyButton.removeAttribute('aria-busy');
    $('span', applyButton).textContent = T.apply;
    $('use', applyButton).setAttribute('href', '#i-play');
    resetButton.hidden = true;
    $('.response-symbol').textContent = '✧';
    $('#demo-state').textContent = T.before;
    applied = false;
  }

  function selectMode(mode, shouldApply = false) {
    if (!modeData[mode]) return;
    restorePreview(); currentMode = mode;
    prompt.textContent = modeData[mode].prompt;
    response.textContent = modeData[mode].idle;
    $$('[data-scenario]').forEach(button => {
      const selected = button.dataset.scenario === mode;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    if (shouldApply) applyMode();
  }

  function applyMode() {
    if (applied) restorePreview();
    const selectedMode = currentMode;
    applyButton.disabled = true;
    applyButton.setAttribute('aria-busy', 'true');
    $('span', applyButton).textContent = T.preparing;
    response.textContent = T.inProgress;
    timer = setTimeout(() => {
      if (selectedMode !== currentMode) return;
      modeData[currentMode].apply();
      response.textContent = modeData[currentMode].result;
      $('#demo-state').textContent = modeData[currentMode].caption;
      $('.response-symbol').textContent = '✓';
      applyButton.disabled = false;
      applyButton.removeAttribute('aria-busy');
      $('span', applyButton).textContent = T.replay;
      $('use', applyButton).setAttribute('href', '#i-check');
      resetButton.hidden = false;
      applied = true;
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 30 : 650);
  }

  $$('[data-scenario]').forEach(button => button.addEventListener('click', () => selectMode(button.dataset.scenario)));
  applyButton.addEventListener('click', applyMode);
  resetButton.addEventListener('click', () => selectMode(currentMode));
  $$('[data-try]').forEach(button => button.addEventListener('click', () => {
    selectMode(button.dataset.try, true);
    $('#demo').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
    applyButton.focus({preventScroll:true});
  }));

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
