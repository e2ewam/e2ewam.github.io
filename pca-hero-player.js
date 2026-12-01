import { createFallback } from './pca-hero-fallback.js?v=20261201-4x';
import { createWebGLRenderer } from './pca-hero-webgl.js?v=20261201-left-arm';

const FPS = 30;
const MOBILE_BREAKPOINT = '(max-width: 640px)';
const MEDIA_BASE = new URL('./media/pca-hero/', import.meta.url);
const DESKTOP_SOURCE = 'stacked_4x_H10_W2.0-web.mp4';
const MOBILE_SOURCE = 'stacked-mobile-4x.mp4';

function mediaUrl(name) {
  const url = new URL(name, MEDIA_BASE);
  url.searchParams.set('v', '20261201-arm-switch');
  return url.href;
}

function createDecoder(container) {
  const video = document.createElement('video');
  video.className = 'pca-decoder';
  video.defaultMuted = true;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.poster = mediaUrl('poster-stacked-4x.jpg');
  video.setAttribute('aria-hidden', 'true');
  container.prepend(video);
  return video;
}

export function mountPcaPlayer(stage, { initialSplit = 50 } = {}) {
  const layer = stage.querySelector('.pca-layer');
  const canvas = stage.querySelector('canvas');
  const divider = stage.querySelector('[role="slider"]');
  const playButton = stage.querySelector('.pca-play');
  const playIcon = stage.querySelector('.pca-play-icon');
  const pauseIcon = stage.querySelector('.pca-pause-icon');
  const status = stage.querySelector('.pca-status') ?? stage.parentElement?.querySelector('.pca-status');
  const leftLabel = stage.querySelector('.pca-label-left');
  const rightLabel = stage.querySelector('.pca-label-right');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const narrowViewport = matchMedia(MOBILE_BREAKPOINT);
  // WebKit may transform Rec.709 video to sRGB on 2D canvas uploads.
  const isWebKit = /AppleWebKit/.test(navigator.userAgent) && !/(Chrome|Chromium|Edg|OPR)\//.test(navigator.userAgent);
  const webgl = isWebKit ? createWebGLRenderer(canvas) : null;
  const context = webgl ? null : canvas.getContext?.('2d', { alpha: false });
  const canComposite = Boolean(webgl || context);
  const video = canComposite ? createDecoder(layer) : createFallback(layer, mediaUrl);

  let split = 50;
  let latentSide = 'right';
  let active = false;
  let interactive = false;
  let inView = !('IntersectionObserver' in window);
  let userWantsPlayback = null;
  let frameRequest = null;
  let lastFrameIndex = -1;
  let resumeTime = null;
  let waitingForRestoredTime = false;
  let drag = null;
  const supportsVideoFrames = typeof video.requestVideoFrameCallback === 'function'
    && typeof video.cancelVideoFrameCallback === 'function';

  function isVisible() {
    return active && inView && !document.hidden;
  }

  function drawFrame() {
    if (!canComposite || !isVisible() || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
        || video.seeking || waitingForRestoredTime) return;

    const { width, height } = canvas;
    const sourceHeight = video.videoHeight / 2;
    const x = Math.round(width * split / 100);
    const latentOnLeft = latentSide === 'left';
    if (webgl) {
      if (!webgl.draw(video, x, latentOnLeft)) return;
    } else {
      if (x > 0) drawLayer(latentOnLeft ? sourceHeight : 0, 0, x, !latentOnLeft);
      if (x < width) drawLayer(latentOnLeft ? 0 : sourceHeight, x, width - x, latentOnLeft);
    }
    canvas.hidden = false;

    function drawLayer(sourceY, clipX, clipWidth, smooth) {
      context.save();
      context.beginPath();
      context.rect(clipX, 0, clipWidth, height);
      context.clip();
      context.imageSmoothingEnabled = smooth;
      context.drawImage(video, 0, sourceY, video.videoWidth, sourceHeight, 0, 0, width, height);
      context.restore();
    }
  }

  function renderedFrame(_now, metadata) {
    frameRequest = null;
    if (video.paused || !isVisible()) return;
    const frameIndex = Math.floor((metadata?.mediaTime ?? video.currentTime) * FPS + .001);
    if (metadata || frameIndex !== lastFrameIndex) {
      lastFrameIndex = frameIndex;
      drawFrame();
    }
    scheduleFrame();
  }

  function scheduleFrame() {
    if (!canComposite || !isVisible() || frameRequest !== null || video.paused) return;
    frameRequest = supportsVideoFrames
      ? video.requestVideoFrameCallback(renderedFrame)
      : requestAnimationFrame(renderedFrame);
  }

  function stopFrames() {
    if (frameRequest === null) return;
    if (supportsVideoFrames) video.cancelVideoFrameCallback(frameRequest);
    else cancelAnimationFrame(frameRequest);
    frameRequest = null;
  }

  function updateLabels() {
    const width = stage.clientWidth;
    if (leftLabel) setOpacity(leftLabel, width * split / 100, leftLabel.offsetLeft);
    if (rightLabel) {
      setOpacity(rightLabel, width * (100 - split) / 100, width - rightLabel.offsetLeft - rightLabel.offsetWidth);
    }

    function setOpacity(label, available, inset) {
      const space = available - label.offsetWidth - inset;
      label.style.opacity = Math.min(1, Math.max(0, (space + 18) / 36));
    }
  }

  function setSplit(percent, { redraw = true, side = latentSide } = {}) {
    if (!Number.isFinite(percent)) return;
    split = Math.min(100, Math.max(0, percent));
    latentSide = side;
    const integer = Math.round(split);
    const original = latentSide === 'left' ? 100 - integer : integer;
    stage.style.setProperty('--split', `${split}%`);
    stage.dataset.latentSide = latentSide;
    stage.dataset.edge = split < 5 ? 'left' : split > 95 ? 'right' : '';
    divider?.setAttribute('aria-valuenow', integer);
    divider?.setAttribute('aria-valuetext', `Original ${original}%, PCA ${100 - original}%`);
    updateLabels();
    if (redraw && !canvas.hidden) drawFrame();
  }

  function splitAt(clientX) {
    const bounds = stage.getBoundingClientRect();
    if (bounds.width > 0) setSplit((clientX - bounds.left) / bounds.width * 100);
  }

  function setInteractive(value) {
    interactive = Boolean(value && divider && playButton);
    if (!divider || !playButton) return;
    divider.tabIndex = interactive ? 0 : -1;
    divider.setAttribute('aria-disabled', String(!interactive));
    playButton.disabled = !interactive;
    if (!interactive && drag !== null) {
      if (stage.hasPointerCapture(drag.id)) stage.releasePointerCapture(drag.id);
      drag = null;
    }
  }

  stage.addEventListener('pointerdown', event => {
    if (!interactive || !event.isPrimary || event.button !== 0 || playButton.contains(event.target)) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moving: event.pointerType !== 'touch' };
    if (drag.moving) {
      stage.setPointerCapture(event.pointerId);
      divider.focus({ preventScroll: true });
      splitAt(event.clientX);
    }
  });

  stage.addEventListener('pointermove', event => {
    if (!interactive || drag?.id !== event.pointerId) return;
    const dx = Math.abs(event.clientX - drag.x);
    const dy = Math.abs(event.clientY - drag.y);
    if (!drag.moving && dx > 4 && dx > dy) drag.moving = true;
    if (drag.moving) splitAt(event.clientX);
  });

  stage.addEventListener('pointerup', event => {
    if (!interactive || drag?.id !== event.pointerId) return;
    if (drag.moving || Math.abs(event.clientY - drag.y) <= 4) splitAt(event.clientX);
    drag = null;
  });

  for (const event of ['pointercancel', 'lostpointercapture']) {
    stage.addEventListener(event, () => { drag = null; });
  }

  divider?.addEventListener('keydown', event => {
    if (!interactive) return;
    const step = event.shiftKey ? 10 : 2;
    switch (event.key) {
      case 'ArrowLeft': case 'ArrowDown': setSplit(split - step); break;
      case 'ArrowRight': case 'ArrowUp': setSplit(split + step); break;
      case 'Home': setSplit(0); break;
      case 'End': setSplit(100); break;
      default: return;
    }
    event.preventDefault();
  });

  function updateButton() {
    if (!playButton) return;
    const paused = video.paused;
    const action = paused ? 'Play' : 'Pause';
    playButton.setAttribute('aria-label', action);
    playButton.title = action;
    playIcon?.toggleAttribute('hidden', !paused);
    pauseIcon?.toggleAttribute('hidden', paused);
  }

  function updatePlayback() {
    const visible = isVisible() && !waitingForRestoredTime;
    const automatic = visible && !reducedMotion.matches && userWantsPlayback === null;
    video.autoplay = automatic;
    if (!(automatic || (visible && userWantsPlayback === true))) {
      if (!video.paused) video.pause();
      stopFrames();
      return;
    }
    if (video.paused) video.play().catch(updateButton);
    else scheduleFrame();
  }

  function setActive(value) {
    active = Boolean(value);
    updatePlayback();
    if (active && !canvas.hidden) drawFrame();
  }

  function togglePlayback() {
    if (!active) return;
    userWantsPlayback = video.paused;
    updatePlayback();
  }

  function loadSource() {
    if (!canComposite) return;
    const source = mediaUrl(narrowViewport.matches ? MOBILE_SOURCE : DESKTOP_SOURCE);
    if (video.src === source) return;
    resumeTime = video.currentTime || resumeTime;
    waitingForRestoredTime = resumeTime !== null;
    stopFrames();
    lastFrameIndex = -1;
    video.autoplay = false;
    video.src = source;
    video.load();
  }

  video.addEventListener('loadedmetadata', () => {
    if (resumeTime !== null) {
      video.currentTime = resumeTime;
      resumeTime = null;
    }
    updatePlayback();
  });

  video.addEventListener('seeked', () => {
    waitingForRestoredTime = false;
    lastFrameIndex = -1;
    if (!canvas.hidden) drawFrame();
    updatePlayback();
  });

  video.addEventListener('playing', () => { updateButton(); scheduleFrame(); });
  video.addEventListener('play', updateButton);
  video.addEventListener('pause', () => { updateButton(); stopFrames(); });
  video.addEventListener('error', () => {
    if (status) {
      status.textContent = 'The comparison video could not be played.';
      status.hidden = false;
    }
    updateButton();
  });
  video.addEventListener('loadeddata', () => { if (status) status.hidden = true; });
  playButton?.addEventListener('click', () => { if (interactive) togglePlayback(); });

  if ('ResizeObserver' in window) new ResizeObserver(updateLabels).observe(stage);
  else window.addEventListener('resize', updateLabels);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      updatePlayback();
    }).observe(stage);
  }
  reducedMotion.addEventListener('change', updatePlayback);
  document.addEventListener('visibilitychange', updatePlayback);
  narrowViewport.addEventListener('change', loadSource);

  setSplit(initialSplit);
  setInteractive(false);
  loadSource();
  updateButton();
  return { video, setActive, setInteractive, getSplit: () => split, setSplit, togglePlayback };
}
