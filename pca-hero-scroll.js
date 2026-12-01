import { mountPcaPlayer } from './pca-hero-player.js?v=20261201-restab';

const hero = document.querySelector('#top.pca-hero');
const runway = hero.closest('.pca-hero-runway');
const stage = hero.querySelector('.pca-stage--hero');
const next = hero.querySelector('.pca-hero-next');
const motionButton = hero.querySelector('#motion-toggle');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const introRoot = document.documentElement;
const player = mountPcaPlayer(stage);
const { video } = player;
for (const clip of stage.querySelectorAll('video')) {
  clip.defaultPlaybackRate = 1.35;
  clip.playbackRate = clip.defaultPlaybackRate;
}
let phase = 'intro';
const canRevealVideo = () => !introRoot.classList.contains('intro-pending') || introRoot.classList.contains('intro-handoff');
let introReady = canRevealVideo();
let active = false;
let scheduledScene = 0;

function updatePhase() {
  scheduledScene = 0;
  const bounds = runway.getBoundingClientRect();
  const offset = Math.max(0, -bounds.top);
  const handoffDistance = Math.min(108, hero.offsetHeight * .14);
  const nextPhase = !introReady && offset < handoffDistance ? 'intro'
    : offset >= handoffDistance ? 'background' : 'interactive';
  const wasActive = active;
  active = nextPhase !== 'intro' && bounds.bottom > 0 && bounds.top < innerHeight && !document.hidden;

  if (phase !== nextPhase) {
    phase = nextPhase;
    hero.dataset.pcaPhase = phase;
    const interactive = phase === 'interactive';
    stage.inert = !interactive;
    player.setInteractive(interactive);
    if (phase === 'background') player.setSplit(50);
  }
  if (wasActive !== active) player.setActive(active);
  updateMotionButton();
}

function queuePhase() {
  if (!scheduledScene) scheduledScene = requestAnimationFrame(updatePhase);
}

function updateMotionButton() {
  motionButton.textContent = video.paused ? 'Play background ▶' : 'Pause background Ⅱ';
  motionButton.setAttribute('aria-pressed', String(video.paused));
}

if (!introReady) {
  const opening = new MutationObserver(() => {
    if (!canRevealVideo()) return;
    opening.disconnect();
    introReady = true;
    queuePhase();
  });
  opening.observe(introRoot, { attributeFilter: ['class'] });
}

next.addEventListener('click', event => {
  if (phase !== 'interactive') return;
  event.preventDefault();
  const start = runway.getBoundingClientRect().top + scrollY;
  const travel = runway.offsetHeight - hero.offsetHeight;
  window.scrollTo({ top: start + travel * .42, behavior: reduced.matches ? 'instant' : 'smooth' });
});

for (const link of document.querySelectorAll('a[href="#top"]')) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: reduced.matches ? 'instant' : 'smooth' });
  });
}

motionButton.addEventListener('click', player.togglePlayback);
for (const event of ['play', 'playing', 'pause']) video.addEventListener(event, updateMotionButton);
for (const event of ['scroll', 'resize', 'pageshow']) window.addEventListener(event, queuePhase, { passive: true });
document.addEventListener('visibilitychange', updatePhase);
reduced.addEventListener('change', updateMotionButton);
updatePhase();
