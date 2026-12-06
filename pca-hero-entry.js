const useNativeVideo = matchMedia('(max-width: 820px), (hover: none) and (pointer: coarse)');

if (useNativeVideo.matches) {
  mountNativeHero();
} else {
  import('./pca-hero-scroll.js?v=20261201-arm-switch');
}

function mountNativeHero() {
  const hero = document.querySelector('#top.pca-hero');
  const stage = hero.querySelector('.pca-stage--hero');
  const layer = stage.querySelector('.pca-layer');
  const root = document.documentElement;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const video = document.createElement('video');
  const play = document.createElement('button');

  video.className = 'pca-native-clip';
  video.defaultMuted = true;
  video.muted = true;
  video.playsInline = true;
  video.loop = true;
  video.preload = 'metadata';
  video.poster = 'media/pca-hero/poster-mobile-pca.jpg?v=20261206';
  video.hidden = true;
  video.setAttribute('aria-hidden', 'true');
  layer.append(video);

  play.type = 'button';
  play.className = 'pca-native-play';
  play.setAttribute('aria-label', 'Play latent-space animation');
  play.hidden = true;
  stage.append(play);

  let inView = !('IntersectionObserver' in window);
  let userRequestedMotion = false;
  let requiresGesture = false;
  let startupTimer = 0;
  stage.classList.add('pca-stage--native');
  showPoster();

  function isRevealed() {
    return !root.classList.contains('intro-pending') || root.classList.contains('intro-handoff');
  }

  function showPoster() {
    video.hidden = true;
    stage.dataset.latentSide = 'right';
    stage.dataset.nativeLatent = 'right';
  }

  function updateLabel() {
    const time = video.currentTime;
    // The native MP4 follows the same sweep as the desktop hero, encoded at 2.25×.
    const sourceTime = time * 2.25;
    const left = sourceTime >= 36.9 && sourceTime < 74.45;
    const betweenSides = (sourceTime > 36.4 && sourceTime < 37.8)
      || (sourceTime > 74 && sourceTime < 75.15);
    stage.dataset.latentSide = left ? 'left' : 'right';
    stage.dataset.nativeLatent = time < 1.82 || betweenSides ? 'none' : stage.dataset.latentSide;
  }

  function requireGesture() {
    stopStartupTimer();
    requiresGesture = true;
    video.pause();
    showPoster();
    play.hidden = false;
  }

  function stopStartupTimer() {
    clearTimeout(startupTimer);
    startupTimer = 0;
  }

  function startPlayback(fromGesture = false) {
    if (!video.paused && !video.hidden) return;
    video.hidden = false;
    if (!video.hasAttribute('src')) video.src = 'media/pca-hero/hero-mobile-pca.mp4?v=20261206';
    if (!startupTimer) startupTimer = setTimeout(requireGesture, 4000);
    // Wait for WebKit to read the silent track layout before attempting autoplay.
    if (!fromGesture && video.readyState < HTMLMediaElement.HAVE_METADATA) return;
    video.play().catch(error => {
      if (error.name !== 'AbortError' && !video.error) requireGesture();
    });
  }

  function sync() {
    const revealed = isRevealed();
    if (revealed) hero.dataset.pcaPhase = 'background';
    const motionAllowed = !reducedMotion.matches || userRequestedMotion;
    if (!revealed || !inView || document.hidden || !motionAllowed) {
      stopStartupTimer();
      video.pause();
      if (!motionAllowed) showPoster();
      if (revealed && !motionAllowed) play.hidden = false;
      return;
    }
    if (!requiresGesture) startPlayback();
  }

  video.addEventListener('loadedmetadata', sync);
  video.addEventListener('playing', () => {
    stopStartupTimer();
    play.hidden = true;
    updateLabel();
  });
  video.addEventListener('timeupdate', () => {
    if (!video.hidden) updateLabel();
  });
  video.addEventListener('error', () => {
    stopStartupTimer();
    requiresGesture = true;
    showPoster();
    play.hidden = true;
  });

  play.addEventListener('click', () => {
    userRequestedMotion = true;
    requiresGesture = false;
    startPlayback(true);
  });

  if (root.classList.contains('intro-pending')) {
    const opening = new MutationObserver(() => {
      sync();
      if (!root.classList.contains('intro-pending')) opening.disconnect();
    });
    opening.observe(root, { attributeFilter: ['class'] });
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }).observe(stage);
  }
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', sync);
  sync();
}
