/* A click extends the cross-section past both viewport edges. No autoplay. */
(() => {
  'use strict';
  const host = document.querySelector('#cylinder-extrusion');
  if (!host) return;
  const control = host.querySelector('.extrusion-control');
  const drawing = host.querySelector('svg');
  const drawingLink = host.querySelector('.extrusion-drawing-link');
  const prompt = host.querySelector('.extrusion-prompt');
  const guides = [...host.querySelectorAll('.extrusion-guides line')];
  const sides = [...host.querySelectorAll('.extrusion-side')];
  const ends = [...host.querySelectorAll('.extrusion-end')];
  const solid = host.querySelector('.extrusion-solid');
  const section = host.querySelector('.extrusion-section');
  const fade = host.querySelector('#extrusion-fade');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 640, amount = 0, expanded = false, frame = 0;
  const points = vertices => vertices.map(p => p.join(',')).join(' ');

  function draw() {
    // Keep the tilt modest at every viewport width, including 4K.
    const extent = width / 2 + 90;
    const slope = Math.min(.12, 40 / extent);
    const base = [[-42, 60], [-18, -65], [58, 35]]
      .map(([x, y]) => [width / 2 + x, 130 + y]);
    const shift = amount * extent;
    const left = base.map(([x, y]) => [x - shift, y + shift * slope]);
    const right = base.map(([x, y]) => [x + shift, y - shift * slope]);
    base.forEach(([x, y], i) => {
      guides[i].setAttribute('x1', 0);
      guides[i].setAttribute('y1', y + x * slope);
      guides[i].setAttribute('x2', width);
      guides[i].setAttribute('y2', y - (width - x) * slope);
      const j = (i + 1) % base.length;
      sides[i].setAttribute('points', points([left[i], left[j], right[j], right[i]]));
    });
    ends[0].setAttribute('points', points(left));
    ends[1].setAttribute('points', points(right));
    section.setAttribute('points', points(base));
    solid.setAttribute('visibility', amount > 0 ? 'visible' : 'hidden');
    host.dataset.state = amount === 0 ? 'ready' : amount === 1 ? 'extruded' : 'extruding';
  }

  function resize() {
    // clientWidth excludes the scrollbar; the drawing must not create one.
    width = document.documentElement.clientWidth;
    const left = host.getBoundingClientRect().left;
    drawing.style.width = `${width}px`;
    drawing.style.marginLeft = `${-left}px`;
    drawing.setAttribute('viewBox', `0 0 ${width} 260`);
    // Fade near the cross-section, even on very wide screens.
    const radius = Math.min(width / 2, 480);
    fade.setAttribute('x1', width / 2 - radius);
    fade.setAttribute('x2', width / 2 + radius);
    draw();
  }

  function finish() {
    cancelAnimationFrame(frame);
    frame = 0;
    amount = expanded ? 1 : 0;
    draw();
  }

  control.addEventListener('click', event => {
    event.preventDefault();
    expanded = !expanded;
    control.setAttribute('aria-expanded', String(expanded));
    drawingLink.setAttribute('aria-label', expanded ? 'Reset the extrusion' : 'Extrude the triangle');
    prompt.textContent = expanded ? 'click to reset' : 'click to extrude';
    cancelAnimationFrame(frame);
    if (!expanded || reducedMotion.matches) return finish();
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / 1800);
      amount = t * t * (3 - 2 * t);
      draw();
      frame = t < 1 ? requestAnimationFrame(step) : 0;
    }
    frame = requestAnimationFrame(step);
  });
  drawingLink.addEventListener('click', event => { event.preventDefault(); control.click(); });
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) finish(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); });
  window.addEventListener('resize', resize);
  resize();
  control.hidden = false;
})();
