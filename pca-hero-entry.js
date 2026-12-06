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
  const animation = document.createElement('img');

  video.className = 'pca-native-clip';
  video.defaultMuted = true;
  video.muted = true;
  video.playsInline = true;
  video.loop = true;
  video.preload = 'metadata';
  video.poster = 'media/pca-hero/poster-mobile-pca.jpg?v=20261206';
  video.hidden = true;
  video.setAttribute('aria-hidden', 'true');
  animation.className = 'pca-native-animation';
  animation.alt = '';
  animation.hidden = true;
  layer.append(video, animation);

  let inView = !('IntersectionObserver' in window);
  let usingAnimation = false;
  let startupTimer = 0;
  stage.classList.add('pca-stage--native');
  showPoster();

  function isRevealed() {
    return !root.classList.contains('intro-pending') || root.classList.contains('intro-handoff');
  }

  function showPoster() {
    video.hidden = true;
    animation.hidden = true;
    stage.dataset.nativeContent = 'poster';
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

  function useAnimatedImage() {
    if (usingAnimation) return;
    stopStartupTimer();
    usingAnimation = true;
    showPoster();
    video.pause();
    video.removeAttribute('src');
    video.load();
    sync();
  }

  function stopStartupTimer() {
    clearTimeout(startupTimer);
    startupTimer = 0;
  }

  function showAnimation() {
    if (!animation.hasAttribute('src')) {
      animation.src = 'media/pca-hero/hero-mobile-pca.webp?v=20261206-auto';
    }
    if (!animation.complete || !animation.naturalWidth) return;
    animation.hidden = false;
    stage.dataset.nativeContent = 'image';
    stage.dataset.nativeLatent = 'none';
  }

  function startPlayback() {
    if (!video.paused && !video.hidden) return;
    video.hidden = false;
    if (!video.hasAttribute('src')) video.src = 'media/pca-hero/hero-mobile-pca.mp4?v=20261206';
    if (!startupTimer) startupTimer = setTimeout(useAnimatedImage, 4000);
    // Wait for WebKit to read the silent track layout before attempting autoplay.
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) return;
    video.play().catch(error => {
      if (error.name !== 'AbortError') useAnimatedImage();
    });
  }

  function sync() {
    const revealed = isRevealed();
    if (revealed) hero.dataset.pcaPhase = 'background';
    const motionAllowed = !reducedMotion.matches;
    if (!revealed || !inView || document.hidden || !motionAllowed) {
      stopStartupTimer();
      video.pause();
      if (!motionAllowed) showPoster();
      return;
    }
    if (usingAnimation) showAnimation();
    else startPlayback();
  }

  video.addEventListener('loadedmetadata', sync);
  video.addEventListener('playing', () => {
    if (usingAnimation || reducedMotion.matches) return;
    stopStartupTimer();
    stage.dataset.nativeContent = 'video';
    updateLabel();
  });
  video.addEventListener('timeupdate', () => {
    if (stage.dataset.nativeContent === 'video') updateLabel();
  });
  video.addEventListener('error', useAnimatedImage);
  animation.addEventListener('load', sync);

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
