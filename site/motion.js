(() => {
  'use strict';
  const body = document.body;
  const en = document.documentElement.lang === 'en';
  const T = en
    ? { menuOpen: 'Open the menu', pause: 'Pause animations', resume: 'Resume animations' }
    : { menuOpen: 'Ouvrir le menu', pause: 'Mettre les animations en pause', resume: 'Réactiver les animations' };
  const header = document.querySelector('.site-header');
  const navigation = document.querySelector('#navigation');
  const menuButton = document.querySelector('.menu-toggle');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = document.querySelector('#motion-toggle');
  const stage = document.querySelector('#character-stage');
  const bird = document.querySelector('#bird-button');
  const finale = document.querySelector('#finale');
  const finalSticky = document.querySelector('.finale-sticky');
  const finalCopy = document.querySelector('.final-copy');
  const finalBird = document.querySelector('.landing-bird');
  const finalPanel = document.querySelector('.final-panel');
  let pausedByUser = false;
  let switchTimer = null;
  let blinkTimer = null;
  let automaticBlinkTimer = null;
  let keyboardFinale = false;
  let frame = null;
  let inView = false;
  const motionAllowed = () => !pausedByUser && !reducedMotion.matches;

  function switchAssistant() {
    body.dataset.assistant = body.dataset.assistant === 'claude' ? 'chatgpt' : 'claude';
  }
  function restartAlternation() {
    clearInterval(switchTimer);
    if (motionAllowed() && !document.hidden) switchTimer = setInterval(switchAssistant, 5200);
  }
  document.querySelector('#change-assistant')?.addEventListener('click', () => {
    switchAssistant();
    restartAlternation();
  });
  function blink() {
    if (!motionAllowed() || bird.classList.contains('blink')) return;
    bird.classList.add('blink');
    clearTimeout(blinkTimer);
    blinkTimer = setTimeout(() => bird.classList.remove('blink'), 750);
  }
  bird.addEventListener('click', blink);
  function restartBlinking() {
    clearInterval(automaticBlinkTimer);
    if (motionAllowed() && !document.hidden && inView) {
      automaticBlinkTimer = setInterval(() => blink(), 6800);
    }
  }
  const clamp = value => Math.max(0, Math.min(1, value));
  const smoothstep = (start, end, value) => {
    const x = clamp((value - start) / (end - start));
    return x * x * (3 - 2 * x);
  };
  function updateScroll() {
    frame = null;
    if (document.hidden) return;
    const showHeader = scrollY > 24;
    header.classList.toggle('is-visible', showHeader);
    header.inert = !showHeader;
    if (!showHeader) {
      navigation.classList.remove('open');
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.setAttribute('aria-label', T.menuOpen);
    }
    const rect = finale.getBoundingClientRect();
    const travel = Math.max(1, finale.offsetHeight - finalSticky.offsetHeight);
    const birdSize = finalBird.offsetWidth;
    const initialScale = Math.max(1, finalCopy.clientWidth * 1.13 / birdSize);
    // The bird starts shrinking the moment its top enters the screen, before the scene pins:
    // `lead` is how far the page still scrolls between that moment and the pin.
    const composition = finalBird.offsetParent;
    // The big bird's top starts flush with the section before, as long as the plum panel
    // still has some way to rise (on a phone the bird is small: it starts lower instead).
    const lift = birdSize * (initialScale - 1) * .696667;
    const rest = composition.offsetTop + finalBird.offsetTop;
    const initialSurface = Math.max(80, lift - rest);
    const birdTop = rest + initialSurface - lift;
    const initialY = initialSurface + birdSize * (initialScale - 1) * .2;
    const lead = Math.min(innerHeight, Math.max(0, innerHeight - birdTop));
    const rawProgress = clamp((lead - rect.top) / (travel + lead));
    const progress = motionAllowed() && !keyboardFinale ? rawProgress : 1;
    // Quick at first (the shrink shows from the first scroll), gentle on landing.
    const arrival = 1 - (1 - clamp(progress / .88)) ** 2;
    const scale = 1 + (initialScale - 1) * (1 - arrival);
    const flightY = initialY * (1 - arrival);
    // Anchor the shared surface at y=418/600. The SVG preserves the curved
    // negative space below this line; the compact panel finishes flush with the scene.
    const surfaceY = flightY - birdSize * .2 * (scale - 1);
    finale.style.setProperty('--flight-scale', scale.toFixed(4));
    finale.style.setProperty('--landing-y', `${surfaceY.toFixed(2)}px`);
    finale.style.setProperty('--copy-opacity', smoothstep(.74, .96, progress).toFixed(4));
    finale.dataset.progress = progress.toFixed(3);
  }
  function scheduleFrame() { if (frame === null && !document.hidden) frame = requestAnimationFrame(updateScroll); }
  addEventListener('scroll', scheduleFrame, {passive:true});
  addEventListener('resize', scheduleFrame, {passive:true});
  // Keyboard navigation exposes the final action immediately, regardless of scroll position.
  finalPanel.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) { keyboardFinale = true; updateScroll(); }
  });
  const stageObserver = new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting;
    restartBlinking();
    if (inView) blink();
  }, {threshold:.35});
  stageObserver.observe(stage);
  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); revealObserver.unobserve(entry.target); }
    });
  }, {threshold:.08});
  document.querySelectorAll('.essentials .section-heading,.benefits article,.mcp-copy,.prompt-examples,.everyday-head,.everyday-stage,.feature-list,.open-source-heading,.open-source-copy,.faq .section-heading').forEach(element => {
    if (motionAllowed() && element.getBoundingClientRect().top > innerHeight) {
      element.classList.add('reveal');
      revealObserver.observe(element);
    }
  });
  // The contribution squares live: a few change level every beat, one lights up as a fresh commit.
  const grid = document.querySelector('.contribution-grid');
  if (grid) {
    const cells = [...grid.children];
    let gridInView = false;
    new IntersectionObserver(([entry]) => { gridInView = entry.isIntersecting; }).observe(grid);
    const setLevel = (cell, level) => { cell.className = cell.className.replace(/level-\d/, `level-${level}`); };
    setInterval(() => {
      if (!gridInView || document.hidden || !motionAllowed()) return;
      for (let n = 0; n < 4; n++) {
        const cell = cells[Math.floor(Math.random() * cells.length)];
        const level = Number(cell.className.match(/level-(\d)/)?.[1] ?? 0);
        // Drift one step at a time, so the pattern breathes instead of flickering.
        setLevel(cell, Math.max(0, Math.min(4, level + (Math.random() < .5 ? -1 : 1))));
      }
      const fresh = cells[Math.floor(Math.random() * cells.length)];
      if (fresh.classList.contains('fresh')) return;
      setLevel(fresh, 4);
      fresh.classList.add('fresh');
      setTimeout(() => fresh.classList.remove('fresh'), 1400);
    }, 420);
  }
  function syncMotion() {
    const enabled = motionAllowed();
    body.classList.toggle('motion-paused', !enabled);
    body.classList.toggle('motion-ready', enabled);
    body.classList.toggle('finale-enhanced', !reducedMotion.matches);
    toggle.hidden = reducedMotion.matches;
    toggle.setAttribute('aria-pressed', String(!enabled));
    const label = enabled ? T.pause : T.resume;
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    toggle.querySelector('use').setAttribute('href', enabled ? '#i-pause' : '#i-play');
    if (!enabled) {
      bird.classList.remove('blink');
      clearTimeout(blinkTimer);
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    }
    restartAlternation();
    restartBlinking();
    updateScroll();
  }
  toggle.addEventListener('click', () => { pausedByUser = !pausedByUser; syncMotion(); });
  reducedMotion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', () => { restartAlternation(); restartBlinking(); if (!document.hidden) scheduleFrame(); });
  syncMotion();
})();
// everyday:start
// The « everyday » block: one feature open at a time, its scene on the stage. The progress line
// under the open title is the timer: when its CSS animation ends, the next feature opens.
(() => {
  const root = document.querySelector('.everyday');
  if (!root || !root.querySelector('.feature')) return;
  const features = [...root.querySelectorAll('.feature')];
  const scenes = [...root.querySelectorAll('.scene')];
  const label = root.querySelector('.stage-label');
  const count = root.querySelector('.stage-count');
  let current = 0;
  const show = index => {
    current = (index + features.length) % features.length;
    features.forEach((feature, n) => {
      feature.classList.toggle('is-active', n === current);
      feature.querySelector('button').setAttribute('aria-expanded', String(n === current));
    });
    scenes.forEach((scene, n) => scene.classList.toggle('is-active', n === current));
    label.textContent = features[current].dataset.label;
    count.textContent = `0${current + 1} / 0${features.length}`;
  };
  features.forEach((feature, n) => {
    feature.querySelector('button').addEventListener('click', () => show(n));
    feature.querySelector('.feature-progress i').addEventListener('animationend', () => show(current + 1));
  });
  // Room for the longest caption, so that opening another feature never moves what follows.
  const list = root.querySelector('.feature-list');
  const reserve = () => {
    const closed = features.reduce((sum, feature) => sum + feature.offsetHeight - feature.querySelector('.feature-caption').offsetHeight, 0);
    list.style.minHeight = `${closed + Math.max(...features.map(feature => feature.querySelector('.feature-caption p').offsetHeight))}px`;
  };
  root.classList.add('is-interactive');
  reserve();
  addEventListener('resize', reserve, {passive:true});
  document.fonts?.ready.then(reserve);
  new IntersectionObserver(([entry]) => root.classList.toggle('in-view', entry.isIntersecting), {threshold:.3}).observe(root);
})();
// everyday:end
