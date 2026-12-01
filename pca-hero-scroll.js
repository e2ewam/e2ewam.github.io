import { mountPcaPlayer } from './pca-hero-player.js?v=20261201-arm-switch';

const hero = document.querySelector('#top.pca-hero');
const stage = hero.querySelector('.pca-stage--hero');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const introRoot = document.documentElement;
const finalSplit = 43;
const player = mountPcaPlayer(stage, { initialSplit: reducedMotion.matches ? finalSplit : 100 });
const { video } = player;

for (const clip of stage.querySelectorAll('video')) {
  clip.defaultPlaybackRate = 2.25;
  clip.playbackRate = clip.defaultPlaybackRate;
}

const originalHold = 1450;
const revealDuration = 2350;
const latentHold = 620;
const returnDuration = 1400;
const fullLatentAt = originalHold + revealDuration;
const returnAt = fullLatentAt + latentHold;
const settleAt = returnAt + returnDuration;

// Times in the source clip, so the reveal follows the arm at any playback rate.
const leftArmStarts = 35.55;
const rightLatentClearedAt = 36.9;
const leftLatentSettledAt = 39.2;
const rightArmApproachesFaucet = 73.1;
const leftLatentClearedAt = 74.45;
const rightLatentSettledAt = 76.25;

let sweepFrame = 0;
let elapsed = 0;
let previousFrame;
let inView = !('IntersectionObserver' in window);
const introFinished = () => !introRoot.classList.contains('intro-pending');

function stopSweep() {
  if (sweepFrame) cancelAnimationFrame(sweepFrame);
  sweepFrame = 0;
  previousFrame = undefined;
}

function smoothstep(progress) {
  return progress * progress * (3 - 2 * progress);
}

function switchLatentSide(time, from, to, start, clear, end) {
  const retreating = time < clear;
  const side = retreating ? from : to;
  const edge = side === 'left' ? 0 : 100;
  const progress = retreating
    ? 1 - smoothstep((time - start) / (clear - start))
    : smoothstep((time - clear) / (end - clear));
  hero.dataset.pcaSweep = `${side}-${retreating ? 'retreating' : 'revealing'}`;
  player.setSplit(edge + (finalSplit - edge) * progress, { side, redraw: false });
  return true;
}

function updateArmSweep() {
  const time = video.currentTime;
  if (time >= leftArmStarts && time < leftLatentSettledAt) {
    return switchLatentSide(time, 'right', 'left', leftArmStarts, rightLatentClearedAt, leftLatentSettledAt);
  }
  if (time >= rightArmApproachesFaucet && time < rightLatentSettledAt) {
    return switchLatentSide(time, 'left', 'right', rightArmApproachesFaucet, leftLatentClearedAt, rightLatentSettledAt);
  }
  const showLeft = time >= leftLatentSettledAt && time < rightArmApproachesFaucet;
  const phase = showLeft ? 'left' : 'centered';
  if (hero.dataset.pcaSweep !== phase) {
    hero.dataset.pcaSweep = phase;
    player.setSplit(finalSplit, { side: showLeft ? 'left' : 'right' });
  }
  return false;
}

function animateSweep(now) {
  sweepFrame = 0;
  if (previousFrame !== undefined) elapsed += now - previousFrame;
  previousFrame = now;
  if (elapsed < originalHold) {
    hero.dataset.pcaSweep = 'original';
  } else if (elapsed < fullLatentAt) {
    hero.dataset.pcaSweep = 'revealing';
    player.setSplit(100 * (1 - smoothstep((elapsed - originalHold) / revealDuration)), { redraw: false });
  } else if (elapsed < returnAt) {
    hero.dataset.pcaSweep = 'latent';
    player.setSplit(0, { redraw: false });
  } else if (elapsed < settleAt) {
    hero.dataset.pcaSweep = 'settling';
    player.setSplit(finalSplit * smoothstep((elapsed - returnAt) / returnDuration), { redraw: false });
  } else if (!updateArmSweep()) {
    previousFrame = undefined;
    return;
  }
  sweepFrame = requestAnimationFrame(animateSweep);
}

function syncSweep() {
  if (reducedMotion.matches) {
    stopSweep();
    elapsed = settleAt;
    hero.dataset.pcaSweep = 'centered';
    player.setSplit(finalSplit, { side: 'right' });
    return;
  }
  if (video.paused || video.seeking || video.readyState < 2 || !inView || document.hidden || !introFinished()) {
    stopSweep();
  } else if (!sweepFrame && (elapsed < settleAt || updateArmSweep())) {
    sweepFrame = requestAnimationFrame(animateSweep);
  }
}

function syncHero() {
  const revealed = introFinished() || introRoot.classList.contains('intro-handoff');
  if (revealed) hero.dataset.pcaPhase = 'background';
  player.setActive(revealed && inView && !document.hidden);
  syncSweep();
}

if (!introFinished()) {
  const opening = new MutationObserver(() => {
    syncHero();
    if (introFinished()) opening.disconnect();
  });
  opening.observe(introRoot, { attributeFilter: ['class'] });
}

if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncHero();
  }).observe(hero);
}

for (const event of ['playing', 'pause', 'timeupdate', 'seeked']) video.addEventListener(event, syncSweep);
video.addEventListener('waiting', stopSweep);
document.addEventListener('visibilitychange', syncHero);
reducedMotion.addEventListener('change', syncSweep);
syncHero();
