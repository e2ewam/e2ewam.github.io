const HALF_FRAME = 1 / 60;

function makeVideo(className, file, poster) {
  const video = document.createElement('video');
  video.className = className;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.poster = poster;
  video.src = file;
  video.setAttribute('aria-hidden', 'true');
  return video;
}

export function createFallback(container, mediaUrl) {
  const master = makeVideo(
    'pca-fallback-original',
    mediaUrl('original_4x_crop.mp4'),
    mediaUrl('poster_original_4x.jpg'),
  );
  const follower = makeVideo(
    'pca-fallback-pca',
    mediaUrl('pca_4x_H10_W2.0.mp4'),
    mediaUrl('poster_pca_4x.jpg'),
  );
  master.loop = true;
  container.append(master, follower);

  let running = false;
  let pendingFrame = null;
  const useVideoFrames = typeof master.requestVideoFrameCallback === 'function'
    && typeof master.cancelVideoFrameCallback === 'function';

  function syncTime(overridePendingSeek = false) {
    if (follower.readyState < HTMLMediaElement.HAVE_METADATA) return;
    if (follower.seeking && !overridePendingSeek) return;
    const time = Number.isFinite(follower.duration)
      ? Math.min(master.currentTime, follower.duration)
      : master.currentTime;
    if (Math.abs(time - follower.currentTime) > HALF_FRAME) follower.currentTime = time;
  }

  function playFollower() {
    if (running && !master.paused && !master.seeking && follower.paused && !follower.seeking) {
      follower.play().catch(() => {
        // The next master play or follower readiness event can restart playback.
      });
    }
  }

  function tick() {
    pendingFrame = null;
    if (!running || !container.contains(master)) return;
    syncTime();
    if (follower.ended) playFollower();
    scheduleFrame();
  }

  function scheduleFrame() {
    if (pendingFrame !== null) return;
    pendingFrame = useVideoFrames
      ? master.requestVideoFrameCallback(tick)
      : requestAnimationFrame(tick);
  }

  function start() {
    running = !master.paused && !master.seeking;
    syncTime(true);
    if (!running) return;
    playFollower();
    scheduleFrame();
  }

  function stop() {
    running = false;
    follower.pause();
    if (pendingFrame !== null) {
      if (useVideoFrames) master.cancelVideoFrameCallback(pendingFrame);
      else cancelAnimationFrame(pendingFrame);
      pendingFrame = null;
    }
    syncTime(true);
  }

  for (const event of ['play', 'playing', 'seeked']) master.addEventListener(event, start);
  for (const event of ['pause', 'seeking', 'waiting', 'ended']) master.addEventListener(event, stop);
  for (const event of ['loadedmetadata', 'timeupdate']) {
    master.addEventListener(event, () => syncTime());
  }
  follower.addEventListener('loadedmetadata', () => syncTime(true));
  for (const event of ['canplay', 'seeked']) follower.addEventListener(event, playFollower);

  return master;
}
