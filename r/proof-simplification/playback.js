/* Progressive enhancement: the static plot and native video are independent. */
(() => {
  'use strict';
  const plot = document.querySelector('#proof-plot');
  const video = document.querySelector('#proof-video');
  if (!plot || !video) return;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const finite = n => typeof n === 'number' && Number.isFinite(n);
  const ns = 'http://www.w3.org/2000/svg';

  async function enhance() {
    const response = await fetch(plot.dataset.timeline);
    if (!response.ok) return;
    const data = await response.json();
    const {viewBox, axes, timing, points} = data;
    if (data.version !== 1 || !Array.isArray(viewBox) || viewBox.length !== 4 ||
        !viewBox.every(finite) || viewBox[2] <= 0 || viewBox[3] <= 0 ||
        !axes || !['left', 'top', 'width', 'height', 'xOffset', 'xScale', 'yOffset', 'yScale'].every(k => finite(axes[k])) ||
        axes.width <= 0 || axes.height <= 0 || axes.xScale <= 0 || axes.yScale >= 0 ||
        !timing || !['opening', 'progress', 'ending', 'duration', 'fps', 'endpoint'].every(k => finite(timing[k])) ||
        timing.opening < 0 || timing.progress <= 0 || timing.ending < 0 || timing.duration <= 0 || timing.fps <= 0 || timing.endpoint <= 0 ||
        !Array.isArray(points) || !points.length || points[0][0] !== 0 ||
        !points.every((p, i) => Array.isArray(p) && p.length === 3 && p.every(finite) && p[0] >= 0 &&
          p[0] <= timing.endpoint && p[1] >= 0 && p[2] >= p[1] && (!i || p[0] > points[i - 1][0]))) return;

    const svg = document.createElementNS(ns, 'svg');
    const element = (name, attrs, parent = svg) => {
      const e = document.createElementNS(ns, name);
      for (const [key, value] of Object.entries(attrs)) e.setAttribute(key, value);
      parent.append(e);
      return e;
    };
    for (const [key, value] of Object.entries({
      class: 'proof-plot-control', viewBox: viewBox.join(' '), role: 'slider', tabindex: '0',
      'aria-label': 'Animation position by estimated spend', 'aria-orientation': 'horizontal',
      'aria-valuemin': '0', 'aria-valuemax': timing.endpoint, 'aria-controls': video.id,
      'aria-describedby': 'proof-plot-help',
    })) svg.setAttribute(key, value);
    element('rect', {class: 'proof-plot-hit', x: axes.left, y: axes.top, width: axes.width, height: axes.height, fill: 'transparent'});
    const handle = element('g', {class: 'proof-plot-handle'});
    const hit = element('circle', {fill: 'transparent'}, handle);
    const focus = element('circle', {class: 'proof-plot-focus', fill: 'none', stroke: '#173e34', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke'}, handle);
    const dot = element('circle', {fill: '#1f77b4', stroke: 'white', 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke'}, handle);
    const help = document.createElement('span');
    help.id = 'proof-plot-help';
    help.className = 'proof-sr-only';
    help.textContent = 'Drag horizontally to seek. Arrow keys step one video frame; Shift plus arrows or Page Up and Page Down change spend by ten percent. Home and End select the endpoints. Space plays or pauses.';
    // The control covers the picture only, not the download links below it.
    plot.append(help);
    (plot.querySelector('.proof-plot-frame') || plot).append(svg);

    let drag = null, pendingTime = null, seekTimer = 0, lastSeek = -Infinity, frame = 0;
    let frameKind = '', displayedDollars = 0, stopped = false, presentedTime = null;
    const dollarsAt = t => timing.endpoint * clamp((t - timing.opening) / timing.progress, 0, 1);
    const timeAt = d => d <= 0 ? 0 : d >= timing.endpoint ? timing.duration : timing.opening + d / timing.endpoint * timing.progress;
    const seconds = () => pendingTime ?? video.currentTime;
    // A seek can fall between encoded frames. Never show a new proof's code
    // count before that frame is actually displayed by the 30fps source movie.
    const frameTime = t => Math.floor(t * timing.fps + 1e-7) / timing.fps;
    function update(t = seconds(), presented = false) {
      const d = dollarsAt(presented ? Math.round(t * timing.fps) / timing.fps : frameTime(t));
      let i = 0;
      while (i + 1 < points.length && points[i + 1][0] <= d + 1e-9) i++;
      const lines = points[i][1];
      displayedDollars = d;
      // The rounded movie endpoint can slightly exceed the measured plot. Hold
      // its last plotted point through that tail; keep earlier thresholds exact.
      const plottedDollars = Math.min(d, points.at(-1)[0]);
      handle.setAttribute('transform', `translate(${axes.xOffset + plottedDollars * axes.xScale} ${axes.yOffset + lines * axes.yScale})`);
      svg.setAttribute('aria-valuenow', d.toFixed(2));
      svg.setAttribute('aria-valuetext', `$${Math.round(d).toLocaleString('en-GB')} estimated spend; ${lines.toLocaleString('en-GB')} lines of code`);
    }
    function sizeHandle() {
      const scale = svg.getScreenCTM()?.a;
      if (scale > 0) for (const [e, radius] of [[hit, 22], [focus, 11], [dot, 7]]) e.setAttribute('r', radius / scale);
    }
    const observer = new ResizeObserver(sizeHandle);
    observer.observe(plot);
    function stopFrame() {
      if (frameKind === 'video') video.cancelVideoFrameCallback(frame);
      else cancelAnimationFrame(frame);
      frame = 0;
    }
    function watchFrame(seekFrame = false) {
      if (stopped || frame || document.hidden ||
          ((video.paused || video.ended) && !(seekFrame && video.requestVideoFrameCallback))) return;
      if (video.requestVideoFrameCallback) {
        frameKind = 'video';
        frame = video.requestVideoFrameCallback((_, metadata) => {
          frame = 0;
          presentedTime = metadata.mediaTime;
          if (!drag && pendingTime === null) update(metadata.mediaTime, true);
          watchFrame(video.seeking);
        });
      } else {
        frameKind = 'raf';
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (!drag && pendingTime === null) update(Math.floor(video.currentTime * timing.fps + 1e-7) / timing.fps);
          watchFrame();
        });
      }
    }
    function sync(event) {
      if (stopped) return;
      if (event?.type === 'seeking' || event?.type === 'emptied') presentedTime = null;
      // timeupdate/seeked may follow the frame callback. Do not replace its
      // exact presentation timestamp with the rounded native media clock.
      if (!drag && pendingTime === null) {
        if (presentedTime !== null && !video.seeking) update(presentedTime, true);
        else update();
      }
      if (event?.type === 'pause' || event?.type === 'ended') stopFrame();
      watchFrame(event?.type === 'seeking' || event?.type === 'seeked' || event?.type === 'pause');
    }
    function flushSeek() {
      clearTimeout(seekTimer); seekTimer = 0;
      if (pendingTime === null || video.readyState < 1 || !Number.isFinite(video.duration)) return;
      // Starting a seek abandons the one in progress, so a drag that seeks
      // faster than the video can decode would show nothing until it stops.
      // Let each seek land; the latest position goes out when it has.
      if (video.seeking && performance.now() - lastSeek < 1500) return;
      // Media setters use microseconds. Round forward by at most one microsecond
      // so floating-point pointer arithmetic cannot land just before its frame.
      const t = clamp(Math.ceil(pendingTime * 1e6 - 1e-4) / 1e6, 0, video.duration);
      try { video.currentTime = t; pendingTime = null; lastSeek = performance.now(); }
      catch { /* A seek can be retried once metadata is available. */ }
    }
    function seek(d) {
      pendingTime = timeAt(clamp(d, 0, timing.endpoint));
      update(pendingTime);
      flushSeek();
    }
    function pointerDollars(e) {
      const matrix = svg.getScreenCTM();
      if (!matrix) return displayedDollars;
      const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
      const d = clamp((point.x - axes.xOffset) / axes.xScale, 0, timing.endpoint);
      return d >= points.at(-1)[0] ? timing.endpoint : d;
    }
    function play() { video.play().catch(() => {}); }
    // Seeking is only immediate within what has been downloaded, so fetch
    // the whole video as soon as the reader shows interest in the slider.
    function buffer() {
      if (video.preload !== 'auto') { video.preload = 'auto'; if (video.readyState < 1) video.load(); }
    }
    for (const event of ['pointerenter', 'focusin', 'touchstart']) plot.addEventListener(event, buffer, {passive: true});
    // A right-click should reach the plot image underneath, so that the
    // browser offers "Save image as": step aside until the menu has opened.
    svg.addEventListener('pointerdown', e => {
      if (e.button !== 2) return;
      svg.dataset.aside = '';
      setTimeout(() => { delete svg.dataset.aside; }, 400);
    }, true);
    svg.addEventListener('pointerdown', e => {
      if (drag || !e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      svg.focus({preventScroll: true});
      drag = {id: e.pointerId, resume: !video.paused && !video.ended};
      video.pause();
      svg.setPointerCapture(e.pointerId);
      seek(pointerDollars(e), true);
    });
    svg.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      e.preventDefault(); seek(pointerDollars(e));
    });
    function finishDrag(e) {
      if (drag?.id !== e.pointerId) return;
      if (e.type === 'pointerup') seek(pointerDollars(e), true);
      else flushSeek();
      const {resume, id} = drag;
      drag = null;
      if (svg.hasPointerCapture(id)) svg.releasePointerCapture(id);
      sync();
      if (resume && seconds() < timing.duration) play();
    }
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) svg.addEventListener(event, finishDrag);
    svg.addEventListener('click', e => e.preventDefault());
    svg.addEventListener('keydown', e => {
      const step = e.shiftKey ? timing.endpoint / 10 : timing.endpoint / timing.progress / timing.fps;
      const current = dollarsAt(seconds());
      let d;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') d = current + step;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') d = current - step;
      else if (e.key === 'PageUp') d = current + timing.endpoint / 10;
      else if (e.key === 'PageDown') d = current - timing.endpoint / 10;
      else if (e.key === 'Home') d = 0;
      else if (e.key === 'End') d = timing.endpoint;
      else if (e.key === ' ') {
        e.preventDefault();
        if (video.paused) { if (video.ended) seek(0, true); play(); } else video.pause();
        return;
      } else return;
      e.preventDefault(); seek(d, true);
    });
    for (const event of ['play', 'playing', 'pause', 'seeking', 'seeked', 'timeupdate', 'ratechange', 'ended', 'emptied']) video.addEventListener(event, sync);
    video.addEventListener('loadedmetadata', () => { flushSeek(); sync(); });
    video.addEventListener('seeked', flushSeek);
    video.addEventListener('error', () => {
      stopped = true; stopFrame(); clearTimeout(seekTimer); observer.disconnect(); svg.remove(); help.remove();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopFrame(); else { sync(); watchFrame(); }
    });
    update(); sizeHandle(); watchFrame();
  }
  // Fetch, parsing and unsupported-browser failures leave the original media usable.
  enhance().catch(() => {
    plot.querySelector('.proof-plot-control')?.remove();
    plot.querySelector('#proof-plot-help')?.remove();
  });
})();
