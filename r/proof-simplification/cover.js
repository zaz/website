/* OpenAI's cylinder cover of a regular tetrahedron, in four stages.
 * Geometry follows the preprint's coordinates (x, y, sqrt(2) t); see its
 * sections 2 to 4. Drawn with Canvas 2D, so it needs no WebGL.
 * The text for each stage lives in the page; this script only shows the
 * right one and draws the picture.
 */
(() => {
  'use strict';
  const host = document.querySelector('#cylinder-cover');
  if (!host) return;
  const canvas = host.querySelector('canvas'), ctx = canvas.getContext('2d');
  if (!ctx) return;
  const H = Math.SQRT2, center = [0, 0, H/2], extent = 1.65;
  const SECTORS = 24;         // per family, in the two illustrative stages
  const TILT = .45;           // exaggerated, so the tilt is visible
  const ACTUAL_SECTORS = 8e6, ACTUAL_TILT = 1/2000, PATCHES = 72;
  const add = (a, b) => a.map((v, i) => v+b[i]), sub = (a, b) => a.map((v, i) => v-b[i]);
  const mul = (a, s) => a.map(v => v*s), dot = (a, b) => a.reduce((s, v, i) => s+v*b[i], 0);
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const norm = a => Math.hypot(...a), unit = a => mul(a, 1/norm(a));
  const avg = points => mul(points.reduce(add, [0, 0, 0]), 1/points.length);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const vertices = [[-1, 0, 0], [1, 0, 0], [0, -1, H], [0, 1, H]];
  const bodyFaces = [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]].map(ids => ids.map(i => vertices[i]));
  const bodyPlanes = [[[0, 1, -1/H], 0], [[0, -1, -1/H], 0], [[1, 0, 1/H], 1], [[-1, 0, 1/H], 1]];
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const initial = {yaw: -.66, pitch: .36, zoom: 1.25};
  const state = {...initial, stage: 0, n: 1, epsilon: 0, goal: 0};
  let meshes = [], width = 800, height = 500, frame = 0, tween = null, drag = null, hover = null;

  // One cylinder of a family: the sector [l, r] of that family's triangle.
  function sector(j, n, epsilon, family, span) {
    const l = -1+2*j/n, r = -1+2*(j+span)/n;
    const alpha = (1+l*r)/4, beta = (l+r)/4, q = Math.max(Math.abs(l), Math.abs(r));
    const T = .5+epsilon*epsilon*(.001+q*q*(1+q*q)/16);
    const axis = family === 0 ? [1, epsilon*alpha, H*epsilon*beta] : [-epsilon*alpha, 1, H*epsilon*beta];
    const intercept = family === 0 ? [[0, 0, 0], [0, l*T, H*T], [0, r*T, H*T]]
                                   : [[0, 0, H], [l*T, 0, H*(1-T)], [r*T, 0, H*(1-T)]];
    const u = unit(axis);
    const base = intercept.map(p => sub(p, mul(u, dot(sub(p, center), u))));
    return {l, r, u, base, family, j, span};
  }
  // Its faces, cut off at `extent` either side: two ends, then three sides.
  function prism(data) {
    const a = data.base.map(p => sub(p, mul(data.u, extent))), b = data.base.map(p => add(p, mul(data.u, extent)));
    return [a, b, ...[0, 1, 2].map(i => [a[i], a[(i+1)%3], b[(i+1)%3], b[i]])];
  }
  // The part of a solid on the near side of a plane, with the cut capped.
  function clip(faces, normal, bound) {
    const result = [], cuts = [];
    for (const polygon of faces) {
      const output = [];
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i], b = polygon[(i+1)%polygon.length], da = dot(a, normal)-bound, db = dot(b, normal)-bound;
        if (da <= 1e-10) output.push(a);
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
          const p = add(a, mul(sub(b, a), da/(da-db))); output.push(p); cuts.push(p);
        }
      }
      const clean = output.filter((p, i) => norm(sub(p, output[(i+1)%output.length])) > 1e-9);
      if (clean.length >= 3) result.push(clean);
    }
    const unique = cuts.filter((p, i) => !cuts.slice(0, i).some(q => norm(sub(p, q)) < 1e-8));
    if (unique.length >= 3) {
      const c = avg(unique), u = unit(sub(unique[0], c)), v = unit(cross(normal, u));
      const angle = p => Math.atan2(dot(sub(p, c), v), dot(sub(p, c), u));
      unique.sort((a, b) => angle(a)-angle(b));
      result.push(unique);
    }
    return result;
  }

  function rebuild() {
    meshes = [];
    const actual = state.stage === 3, samples = actual ? PATCHES : state.n;
    for (let family = 0; family < 2; family++) for (let i = 0; i < samples; i++) {
      // At actual scale each patch stands for many cylinders: it shows the
      // family's surface, not an individual cylinder of the cover.
      const j = Math.floor(i*state.n/samples), end = Math.floor((i+1)*state.n/samples);
      const data = sector(j, state.n, state.epsilon, family, end-j), full = prism(data);
      let inside = full;
      for (const [normal, bound] of bodyPlanes) inside = clip(inside, normal, bound);
      let skin = full, insideSkin = inside;
      if (actual) {
        // Hide the walls between patches, which exist only because we sampled.
        const planes = [j > 0 && full[2], end < state.n && full[4]].filter(Boolean).map(face => {
          const normal = unit(cross(sub(face[1], face[0]), sub(face[2], face[0])));
          return [normal, dot(face[0], normal)];
        });
        const exterior = face => !planes.some(([normal, bound]) => face.every(p => Math.abs(dot(p, normal)-bound) < 1e-9));
        skin = full.filter(exterior); insideSkin = inside.filter(exterior);
      }
      meshes.push({...data, full, skin, insideSkin});
    }
    requestDraw();
  }

  function camera(p) {
    const [x, y, z] = sub(p, center), cy = Math.cos(state.yaw), sy = Math.sin(state.yaw);
    const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
    const depth = sy*x+cy*y;
    return [cy*x-sy*y, cp*z-sp*depth, cp*depth+sp*z];
  }
  function project(p) {
    const [x, y, z] = camera(p), s = Math.min(width/4.4, height/3.9)*state.zoom*6.5/(6.5-z);
    return [width/2+x*s, height/2-y*s];
  }
  function polygon(points, fill, stroke, lineWidth = 1) {
    ctx.beginPath();
    points.map(project).forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }
  function line(a, b, colour, lineWidth = 1, dash = []) {
    const p = project(a), q = project(b);
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    ctx.strokeStyle = colour; ctx.lineWidth = lineWidth; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
  }
  // Blue for the family covering the lower half, rose for the upper half.
  // Neighbouring slivers differ slightly in hue so they can be told apart.
  function colour(mesh, alpha) {
    const variation = state.stage === 0 || state.stage === 3 ? 0 : 18*(mesh.l+mesh.r)/2;
    return `hsla(${(mesh.family === 0 ? 216 : 338)+variation},${dark.matches ? 88 : 78}%,${dark.matches ? 67 : 51}%,${alpha})`;
  }

  function draw() {
    resetView.hidden = ['yaw', 'pitch', 'zoom'].every(key => Math.abs(state[key]-initial[key]) < 1e-9);
    ctx.clearRect(0, 0, width, height);
    const ink = dark.matches ? '232,236,248' : '42,48,65', actual = state.stage === 3;
    const backToFront = pick => meshes
      .flatMap(mesh => pick(mesh).map(face => ({face, mesh, depth: camera(avg(face))[2]})))
      .sort((a, b) => a.depth-b.depth);
    // Faint: each cylinder continuing beyond the tetrahedron.
    for (const f of backToFront(mesh => mesh.skin)) polygon(f.face, colour(f.mesh, dark.matches ? .052 : .047));
    for (const face of bodyFaces) polygon(face, `rgba(${ink},.022)`);
    // Stronger: the part of each cylinder inside the tetrahedron.
    for (const f of backToFront(mesh => mesh.insideSkin))
      polygon(f.face, colour(f.mesh, dark.matches ? .24 : .19), actual ? null : colour(f.mesh, .24), .65);
    for (const mesh of meshes) {
      const [a, b] = mesh.full;
      if (actual) {
        // Outline each family's surface, not the patches it was sampled with.
        const c = colour(mesh, .58);
        line(a[1], a[2], c, .8); line(b[1], b[2], c, .8);
        if (mesh.j === 0) { line(a[0], a[1], c, .8); line(b[0], b[1], c, .8); line(a[1], b[1], c, .8); line(a[0], b[0], c, .8); }
        if (mesh.j+mesh.span === state.n) { line(a[0], a[2], c, .8); line(b[0], b[2], c, .8); line(a[2], b[2], c, .8); }
        continue;
      }
      const c = colour(mesh, state.stage === 0 ? .58 : .2);
      for (let i = 0; i < 3; i++) line(a[i], b[i], c, .8);
      polygon(a, null, c, .8); polygon(b, null, c, .8);
    }
    // The tetrahedron's edges: solid where they face the viewer, dashed behind.
    const eye = add(center, [6.5*Math.sin(state.yaw)*Math.cos(state.pitch), 6.5*Math.cos(state.yaw)*Math.cos(state.pitch), 6.5*Math.sin(state.pitch)]);
    const facing = bodyFaces.map(face => {
      const c = avg(face); let n = cross(sub(face[1], face[0]), sub(face[2], face[0]));
      if (dot(n, sub(c, center)) < 0) n = mul(n, -1);
      return dot(n, sub(eye, c)) > 0;
    });
    const back = [], front = [];
    for (let i = 0; i < 4; i++) for (let j = i+1; j < 4; j++) {
      const seen = bodyFaces.some((f, k) => facing[k] && f.includes(vertices[i]) && f.includes(vertices[j]));
      (seen ? front : back).push([vertices[i], vertices[j]]);
    }
    for (const e of back) line(...e, `rgba(${ink},.35)`, 1.1, [4, 5]);
    for (const e of front) line(...e, `rgba(${ink},.86)`, 1.8);
    if (actual && Math.abs(state.epsilon-state.goal) < 1e-9) magnifier(ink);
  }

  // At actual scale a family looks like one solid, because a single cylinder is a million
  // times too thin to draw. A magnifying glass shows the surface enlarged until its cylinders
  // can be told apart. It follows the mouse; otherwise it rests in a corner and points at a
  // spot on the blue family's nearer end.
  const ENLARGED = 1e6;
  const inside = (p, shape) => {
    let sign = 0;
    for (let i = 0; i < shape.length; i++) {
      const a = shape[i], b = shape[(i+1)%shape.length], turn = (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
      if (Math.abs(turn) < 1e-9) continue;
      if (sign && Math.sign(turn) !== sign) return false;
      sign = Math.sign(turn);
    }
    return sign !== 0;
  };
  // What the glass sees at a point of the picture: which family, which way its cylinders'
  // edges run on screen, and how far apart they are there, in pixels before enlarging.
  function surfaceAt(p) {
    // The surface on top is the one the line of sight through p meets nearest the eye.
    const k = 6.5*Math.min(width/4.4, height/3.9)*state.zoom, A = (p[0]-width/2)/k, B = -(p[1]-height/2)/k;
    let best = null;
    for (const mesh of meshes) for (const face of mesh.skin) {
      if (!inside(p, face.map(project))) continue;
      const [c0, c1, c2] = face.map(camera), n = cross(sub(c1, c0), sub(c2, c0)), slope = n[2]-n[0]*A-n[1]*B;
      if (Math.abs(slope) < 1e-12) continue;                      // seen edge on
      const depth = (dot(n, c0)-6.5*(n[0]*A+n[1]*B))/slope;       // camera z where the sight line meets the face
      if (!best || depth > best.depth) best = {mesh, face, depth};
    }
    if (!best) return null;
    const {mesh, face} = best, end = face === mesh.full[0] ? 0 : face === mesh.full[1] ? 1 : -1;
    if (end >= 0) {
      // An end: every cross-section is a sliver from the apex to the far side.
      const family = meshes.filter(other => other.family === mesh.family);
      const apex = project(face[0]), l = project(family[0].full[end][1]), r = project(family.at(-1).full[end][2]);
      const d = [p[0]-apex[0], p[1]-apex[1]], e = [r[0]-l[0], r[1]-l[1]], across = d[0]*e[1]-d[1]*e[0];
      if (Math.abs(across) < 1e-9) return null;
      const reach = ((l[0]-apex[0])*e[1]-(l[1]-apex[1])*e[0])/across;   // apex + reach*d lies on the far side
      return {family: mesh.family, along: Math.atan2(d[1], d[0]), pitch: Math.abs(across)/Math.hypot(...d)/reach/state.n};
    }
    if (face !== mesh.full[3]) return {family: mesh.family, pitch: Infinity};   // the flat side of one outermost cylinder
    // The far side: the cylinders' narrow faces, lying side by side along the axis.
    const [a1, a2, , b1] = face.map(project), d = [b1[0]-a1[0], b1[1]-a1[1]];
    return {family: mesh.family, along: Math.atan2(d[1], d[0]),
            pitch: Math.abs(d[0]*(a2[1]-a1[1])-d[1]*(a2[0]-a1[0]))/Math.hypot(...d)/mesh.span};
  }
  function glass(cx, cy, R, seen, ink) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2*Math.PI); ctx.clip();
    ctx.fillStyle = dark.matches ? '#222' : '#fff'; ctx.fillRect(cx-R, cy-R, 2*R, 2*R);
    const hue = seen.family === 0 ? 216 : 338, tint = k => `hsla(${hue+(k%2 ? 10 : -6)},${dark.matches ? 88 : 78}%,${(dark.matches ? 62 : 52)+(k%2 ? 9 : 0)}%,.62)`;
    const pitch = seen.pitch*ENLARGED;
    if (!(pitch < 4*R)) { ctx.fillStyle = tint(0); ctx.fillRect(cx-R, cy-R, 2*R, 2*R); }
    else if (pitch < 2) { ctx.fillStyle = tint(0); ctx.fillRect(cx-R, cy-R, 2*R, 2*R); ctx.fillStyle = tint(1); ctx.fillRect(cx-R, cy-R, 2*R, 2*R); }
    else {
      ctx.translate(cx, cy); ctx.rotate(seen.along);
      const count = Math.ceil(R/pitch)+1;
      for (let k = -count; k <= count; k++) { ctx.fillStyle = tint(Math.abs(k)); ctx.fillRect(-R, (k-.5)*pitch, 2*R, pitch); }
      ctx.strokeStyle = dark.matches ? 'rgba(20,24,34,.8)' : 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.min(1, pitch/4);
      for (let k = -count; k <= count; k++) { ctx.beginPath(); ctx.moveTo(-R, (k+.5)*pitch); ctx.lineTo(R, (k+.5)*pitch); ctx.stroke(); }
    }
    ctx.restore();
    ctx.strokeStyle = `rgba(${ink},.7)`; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2*Math.PI); ctx.stroke();
  }
  function magnifier(ink) {
    const small = width < 480, R = clamp(width*.085, 32, 46);
    ctx.font = `${small ? 11 : 13}px system-ui, sans-serif`; ctx.textBaseline = 'middle';
    const times = `enlarged ${ENLARGED.toLocaleString('en')}×`;
    const seen = hover && surfaceAt(hover);
    if (seen) {
      // Under the mouse, like a real magnifying glass.
      const big = R*1.35;
      glass(hover[0], hover[1], big, seen, ink);
      ctx.fillStyle = `rgba(${ink},.9)`; ctx.textAlign = 'center';
      const below = hover[1]+big+30 < height, x = clamp(hover[0], 74, width-74), gap = small ? 14 : 16;
      const what = seen.pitch === Infinity ? 'the flat side of one cylinder' : 'one strip = one cylinder';
      ctx.fillText(times, x, hover[1]+(below ? big+11 : -big-11-gap));
      ctx.fillText(what, x, hover[1]+(below ? big+11+gap : -big-11));
      return;
    }
    const family = meshes.filter(mesh => mesh.family === 0), first = family[0];
    const end = camera(avg(first.full[1]))[2] > camera(avg(first.full[0]))[2] ? 1 : 0;
    const spot = project(add(mul(first.full[end][0], .3), mul(avg([first.full[end][1], family.at(-1).full[end][2]]), .7)));
    const resting = surfaceAt(spot) || {family: 0, pitch: Infinity};
    const edge = R+(small ? 10 : 22), onLeft = spot[0] < width/2;   // the top corner nearer the spot
    const cx = onLeft ? edge : width-edge, cy = R+(small ? 10 : 18), reach = Math.hypot(cx-spot[0], cy-spot[1]);
    ctx.strokeStyle = `rgba(${ink},.7)`; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(spot[0], spot[1], 4, 0, 2*Math.PI); ctx.stroke();
    if (reach > R+6) {
      ctx.beginPath();
      ctx.moveTo(spot[0]+(cx-spot[0])*4/reach, spot[1]+(cy-spot[1])*4/reach);
      ctx.lineTo(cx-(cx-spot[0])*R/reach, cy-(cy-spot[1])*R/reach); ctx.stroke();
    }
    glass(cx, cy, R, resting, ink);
    // The caption sits beside the glass, on the side away from the corner.
    ctx.fillStyle = `rgba(${ink},.9)`; ctx.textAlign = onLeft ? 'left' : 'right';
    const tx = cx+(onLeft ? 1 : -1)*(R+8), gap = small ? 7 : 9;
    ctx.fillText(times, tx, cy-gap);
    ctx.fillText('one strip = one cylinder', tx, cy+gap);
  }

  function requestDraw() { if (!frame) frame = requestAnimationFrame(tick); }
  function tick(now) {
    frame = 0;
    if (tween) {
      const t = clamp((now-tween.start)/650, 0, 1), s = t*t*(3-2*t);
      state.epsilon = tween.from+(state.goal-tween.from)*s;
      if (t === 1) { state.epsilon = state.goal; tween = null; }
      rebuild();
    }
    draw();
    if (tween) requestDraw();
  }

  function setStage(stage) {
    state.stage = stage;
    state.n = [1, SECTORS, SECTORS, ACTUAL_SECTORS][stage];
    state.goal = [0, 0, TILT, ACTUAL_TILT][stage];
    host.querySelectorAll('.cover-text').forEach(text => { text.hidden = Number(text.dataset.stage) !== stage; });
    if (reduced.matches) { state.epsilon = state.goal; tween = null; }
    else tween = {start: performance.now(), from: state.epsilon};
    rebuild();
  }
  const zoomBy = factor => { state.zoom = clamp(state.zoom*factor, .5, 3); requestDraw(); };

  host.querySelectorAll('[name=cover-stage]').forEach(input => input.addEventListener('change', () => setStage(Number(input.value))));
  // "Reset view" is offered only once the view has been moved.
  const resetView = host.querySelector('.view-reset');
  resetView.querySelector('button').addEventListener('click', () => { Object.assign(state, initial); requestDraw(); });
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, yaw: state.yaw, pitch: state.pitch};
    // A pointer needs no focus ring; Tab and the arrow keys still show it.
    canvas.focus({preventScroll: true, focusVisible: false});
  });
  // The magnifying glass follows a mouse or pen; a finger is busy rotating the picture.
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') {
      const box = canvas.getBoundingClientRect();
      hover = [e.clientX-box.left, e.clientY-box.top];
      if (state.stage === 3) requestDraw();
    }
    if (!drag || drag.id !== e.pointerId) return;
    state.yaw = drag.yaw+(e.clientX-drag.x)*.006;
    state.pitch = clamp(drag.pitch+(e.clientY-drag.y)*.006, -1.35, 1.35);
    requestDraw();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => canvas.addEventListener(name, () => { drag = null; }));
  canvas.addEventListener('pointerleave', () => { hover = null; requestDraw(); });
  // Scrolling zooms only once the picture has been clicked, so the page still scrolls past it.
  canvas.addEventListener('wheel', e => {
    if (document.activeElement !== canvas) return;
    e.preventDefault(); zoomBy(Math.exp(-e.deltaY*.001));
  }, {passive: false});
  canvas.addEventListener('keydown', e => {
    const actions = {
      ArrowLeft: () => { state.yaw -= .1; }, ArrowRight: () => { state.yaw += .1; },
      ArrowUp: () => { state.pitch = clamp(state.pitch-.1, -1.35, 1.35); },
      ArrowDown: () => { state.pitch = clamp(state.pitch+.1, -1.35, 1.35); },
      '+': () => zoomBy(1.1), '=': () => zoomBy(1.1), '-': () => zoomBy(1/1.1),
      '0': () => Object.assign(state, initial),
    };
    if (!actions[e.key]) return;
    e.preventDefault(); actions[e.key](); requestDraw();
  });
  dark.addEventListener('change', requestDraw);
  new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width || !r.height) return;
    width = r.width; height = r.height;
    canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); requestDraw();
  }).observe(canvas);

  host.classList.add('cover-live');
  setStage(Number(host.querySelector('[name=cover-stage]:checked').value));
})();
