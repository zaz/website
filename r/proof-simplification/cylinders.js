/* Actual triangular bases and axes come from the exact four/six constructions.
 * The mesh renderer is adapted from the project's cylinder-comparison viewer.
 * No external libraries or services are needed. Rendering happens on demand.
 */
(() => {
  'use strict';
  const host = document.querySelector('#cylinder-figure');
  if (!host) return;
  const canvas = host.querySelector('canvas');
  // `canvas` stays the size of the stage and takes input. The scene is drawn on
  // a larger layer behind it, so cylinders can run past the stage's edges;
  // that layer ignores the pointer, leaving the controls it covers usable.
  const view = document.createElement('canvas');
  view.className = 'model-view'; view.hidden = true; view.setAttribute('aria-hidden', 'true');
  canvas.before(view);
  function layout() {
    const stage = canvas.getBoundingClientRect(), style = getComputedStyle(view);
    const spill = name => parseFloat(style.getPropertyValue(name)) || 0;
    const x = Math.max(0, Math.min(stage.width*spill('--spill-x'), stage.left, document.documentElement.clientWidth-stage.right));
    const y = stage.height*spill('--spill-y');
    Object.assign(view.style, {left: `${-x}px`, top: `${-y}px`, width: `${stage.width+2*x}px`, height: `${stage.height+2*y}px`});
  }
  const fallback = host.querySelector('#model-fallback');
  const error = host.querySelector('#model-error');
  const controls = host.querySelector('#model-controls');
  const initial = {yaw: -.7863002014160156, elevation: .5511998901367189, zoom: 1.2, explode: 0};
  const state = {...initial, count: 4};
  const descriptions = {
    6: {title: 'Six cylinders', word: 'six'},
    4: {title: 'Four cylinders', word: 'four'},
  };
  const colours = {
    6: ['#2865d9', '#12a5b8', '#6a4fd8', '#f08a24', '#f2b632', '#ce3976'],
    4: ['#2865d9', '#12a5b8', '#f08a24', '#ce3976'],
  };
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const subtract = (a, b) => a.map((v, i) => v-b[i]);
  const dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i+2), 16)/255);
  let drawScene = null, pending = false;


  const unit = v => { const length = Math.hypot(...v); return v.map(x => x/length); };
  const center = points => [0,1,2].map(i => points.reduce((sum,p) => sum+p[i],0)/points.length);
  function face(points, inside, colour, alpha) {
    let normal = unit(cross(subtract(points[1],points[0]),subtract(points[2],points[0])));
    if (dot(normal,subtract(center(points),inside)) < 0) {
      points = points.slice().reverse(); normal = normal.map(v => -v);
    }
    return {points, normal, colour, alpha};
  }

  // Split intersecting transparent faces once, then order them from the eye.
  // This avoids both coincident-depth artifacts and whole-triangle alpha sorting.
  function bsp(polygons) {
    if (!polygons.length) return null;
    const normal = polygons[0].normal, distance = dot(normal,polygons[0].points[0]);
    const front = [], back = [], same = [], epsilon = 1e-7;
    for (const polygon of polygons) {
      const distances = polygon.points.map(p => dot(normal,p)-distance);
      const hasFront = distances.some(d => d > epsilon), hasBack = distances.some(d => d < -epsilon);
      if (!hasFront && !hasBack) { same.push(polygon); continue; }
      if (!hasBack) { front.push(polygon); continue; }
      if (!hasFront) { back.push(polygon); continue; }
      const f = [], b = [];
      for (let i=0; i<polygon.points.length; i++) {
        const j=(i+1)%polygon.points.length, p=polygon.points[i], q=polygon.points[j];
        const a=distances[i], z=distances[j];
        if (a >= -epsilon) f.push(p);
        if (a <= epsilon) b.push(p);
        if ((a > epsilon && z < -epsilon) || (a < -epsilon && z > epsilon)) {
          const t=a/(a-z), intersection=p.map((v,k) => v+t*(q[k]-v));
          f.push(intersection); b.push(intersection);
        }
      }
      if (f.length >= 3) front.push({...polygon,points:f});
      if (b.length >= 3) back.push({...polygon,points:b});
    }
    return {normal,distance,same,front:bsp(front),back:bsp(back)};
  }
  function ordered(tree, eye, output) {
    if (!tree) return;
    const inFront = dot(tree.normal,eye) >= tree.distance;
    ordered(inFront ? tree.back : tree.front,eye,output);
    output.push(...tree.same);
    ordered(inFront ? tree.front : tree.back,eye,output);
  }

  function makeRenderer(models) {
    const gl=view.getContext('webgl',{antialias:true});
    if (!gl) throw new Error('The interactive view is unavailable in this browser. The image is still available.');
    const vertexSource=`
      attribute vec3 position;
      attribute vec3 normal;
      attribute vec3 colour;
      attribute float opacity;
      uniform mat3 rotation;
      uniform vec2 scale;
      varying vec3 vNormal;
      varying vec4 vColour;
      void main() {
        vec3 p=rotation*position;
        gl_Position=vec4(p.xy*scale,-p.z*.12,1.0-p.z*.18);
        vNormal=rotation*normal;
        vColour=vec4(colour,opacity);
      }`;
    const fragmentSource=`
      precision mediump float;
      uniform float edges;
      varying vec3 vNormal;
      varying vec4 vColour;
      void main() {
        float light=1.0;
        if(edges<.5) light=.82+.18*abs(dot(normalize(vNormal),normalize(vec3(-.4,.7,1.0))));
        gl_FragColor=vec4(vColour.rgb*light,vColour.a);
      }`;
    const compile=(kind,source) => {
      const shader=gl.createShader(kind);gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error('The 3D view could not be initialized.');
      return shader;
    };
    const program=gl.createProgram();
    const shaders=[compile(gl.VERTEX_SHADER,vertexSource),compile(gl.FRAGMENT_SHADER,fragmentSource)];
    shaders.forEach(shader => gl.attachShader(program,shader));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('The 3D view could not be initialized.');
    shaders.forEach(shader => gl.deleteShader(shader));gl.useProgram(program);
    const attributes=Object.fromEntries(['position','normal','colour','opacity'].map(n => [n,gl.getAttribLocation(program,n)]));
    const uniforms=Object.fromEntries(['rotation','scale','edges'].map(n => [n,gl.getUniformLocation(program,n)]));
    const fillBuffer=gl.createBuffer(),edgeBuffer=gl.createBuffer();
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    gl.enable(gl.BLEND);// The layer is transparent, so its alpha channel has to accumulate too.
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
    let cachedKey='',tree=null,lineCount=0;
    function prepare() {
      const key=state.count+':'+state.explode;
      if(key===cachedKey) return;
      cachedKey=key;
      const polygons=[],lines=[];
      const addEdges=(points,pairs,colour,alpha) => {
        for(const [a,b] of pairs) for(const p of [points[a],points[b]]) lines.push(...p,0,0,0,...colour,alpha);
      };
      const tetra=[[1,0,-.5],[-1,0,-.5],[0,1,.5],[0,-1,.5]];
      for(const indices of [[0,1,2],[0,3,1],[0,2,3],[1,3,2]]) polygons.push(face(indices.map(i => tetra[i]),[0,0,0],[.45,.48,.52],.13));
      for(const [i,piece] of models[state.count].pieces.entries()) {
        const colour=rgb(colours[state.count][i]),middle=center(piece.base);
        const offset=middle.map(v => v*1.8*state.explode);
        offset[2]+=(piece.family==='lower'?-.3:.3)*state.explode;
        const points=[-1.2,1.2].flatMap(t => piece.base.map(p => p.map((v,k) => v+t*piece.axis[k]+offset[k])));
        const inside=center(points);
        for(const indices of [[0,1,2],[3,5,4],[0,3,4,1],[1,4,5,2],[2,5,3,0]]) polygons.push(face(indices.map(j => points[j]),inside,colour,.18));
        addEdges(points,[[0,1],[1,2],[2,0],[3,4],[4,5],[5,3],[0,3],[1,4],[2,5]],colour.map(v => v*.8),.64);
      }
      // The tetrahedron's outline remains legible through the translucent cover.
      addEdges(tetra,[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]],[.12,.14,.16],.85);
      tree=bsp(polygons);lineCount=lines.length/10;
      gl.bindBuffer(gl.ARRAY_BUFFER,edgeBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lines),gl.DYNAMIC_DRAW);
    }
    function draw(buffer,count,mode) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      for(const [name,size,offset] of [['position',3,0],['normal',3,12],['colour',3,24],['opacity',1,36]]) {
        gl.enableVertexAttribArray(attributes[name]);gl.vertexAttribPointer(attributes[name],size,gl.FLOAT,false,40,offset);
      }
      gl.drawArrays(mode,0,count);
    }
    return () => {
      const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.round(view.clientWidth*dpr),h=Math.round(view.clientHeight*dpr);
      if(!w||!h) return;
      if(view.width!==w||view.height!==h){view.width=w;view.height=h;}
      prepare();gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
      const c=Math.cos(state.yaw),s=Math.sin(state.yaw),e=Math.cos(state.elevation),f=Math.sin(state.elevation);
      gl.uniformMatrix3fv(uniforms.rotation,false,new Float32Array([c,-f*s,e*s,-s,-f*c,e*c,0,e,f]));
      const size=Math.min(canvas.clientWidth,canvas.clientHeight)*dpr*.62*state.zoom/(1+.45*state.explode);gl.uniform2f(uniforms.scale,size/w,size/h);
      const polygons=[];ordered(tree,[e*s/.18,e*c/.18,f/.18],polygons);
      const vertices=[];
      for(const polygon of polygons) for(let i=1;i+1<polygon.points.length;i++) for(const p of [polygon.points[0],polygon.points[i],polygon.points[i+1]]) vertices.push(...p,...polygon.normal,...polygon.colour,polygon.alpha);
      gl.bindBuffer(gl.ARRAY_BUFFER,fillBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
      gl.uniform1f(uniforms.edges,0);draw(fillBuffer,vertices.length/10,gl.TRIANGLES);
      gl.uniform1f(uniforms.edges,1);draw(edgeBuffer,lineCount,gl.LINES);
      canvas.dataset.rendered='true';canvas.dataset.pieces=String(state.count);canvas.dataset.view=JSON.stringify(state);canvas.dataset.geometry='actual-prisms';
    };
  }

  function render() {
    const moved = Object.keys(initial).some(key => Math.abs(state[key]-initial[key]) > 1e-9);
    const resetView = host.querySelector('.view-reset');
    if (resetView) resetView.hidden = !moved;
    if (!drawScene || pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; drawScene(); });
  }
  function zoomBy(factor) { state.zoom = clamp(state.zoom*factor, .45, 2.5); render(); }
  function reset() {
    Object.assign(state, initial);
    host.querySelector('#model-explode').value = 0;
    host.querySelector('#model-amount').value = '0%';
    render();
  }
  function chooseModel(count) {
    state.count = count;
    const info = descriptions[count];
    fallback.src = `/r/proof-simplification/${info.word}-prisms.svg`;
    fallback.alt = `${info.title}, translucent and extended through the outlined tetrahedron.`;
    canvas.setAttribute('aria-label', `${info.title}, translucent and extended through the tetrahedron. Drag or use arrow keys to rotate. Plus and minus zoom; zero resets.`);
    render();
  }

  // The local development preview uses this to retain a reader's view on reload.
  host.restoreCylinderView = view => {
    if (!view || ![4, 6].includes(view.count) ||
        !['yaw', 'elevation', 'zoom', 'explode'].every(k => Number.isFinite(view[k]))) return;
    Object.assign(state, {yaw: view.yaw, elevation: clamp(view.elevation, -1.5, 1.5),
      zoom: clamp(view.zoom, .45, 2.5), explode: clamp(view.explode, 0, 1)});
    host.querySelectorAll('[name=cylinder-model]').forEach(input => {
      input.checked = Number(input.value) === view.count;
    });
    const amount = Math.round(state.explode*100);
    host.querySelector('#model-explode').value = amount;
    host.querySelector('#model-amount').value = `${amount}%`;
    chooseModel(view.count);
  };

  const pointers = new Map();
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    // A pointer needs no focus ring; Tab and the arrow keys still show it.
    canvas.focus({preventScroll: true, focusVisible: false});
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const before = pointers.get(event.pointerId), after = [event.clientX, event.clientY];
    if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)[1];
      const distance = Math.hypot(before[0]-other[0], before[1]-other[1]);
      if (distance > 0) zoomBy(Math.hypot(after[0]-other[0], after[1]-other[1])/distance);
    } else {
      state.yaw += (after[0]-before[0])*.009;
      state.elevation = clamp(state.elevation+(after[1]-before[1])*.009, -1.5, 1.5);
    }
    pointers.set(event.pointerId, after); render();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => canvas.addEventListener(name, event => pointers.delete(event.pointerId)));
  canvas.addEventListener('wheel', event => {
    if (document.activeElement !== canvas) return;
    event.preventDefault(); zoomBy(Math.exp(-event.deltaY*.0015));
  }, {passive: false});
  canvas.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '0'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft') state.yaw -= .1;
    if (event.key === 'ArrowRight') state.yaw += .1;
    if (event.key === 'ArrowUp') state.elevation = clamp(state.elevation-.1, -1.5, 1.5);
    if (event.key === 'ArrowDown') state.elevation = clamp(state.elevation+.1, -1.5, 1.5);
    if (event.key === '+' || event.key === '=') zoomBy(1.1);
    if (event.key === '-') zoomBy(1/1.1);
    if (event.key === '0') reset();
    render();
  });
  host.querySelectorAll('[name=cylinder-model]').forEach(input => input.addEventListener('change', () => chooseModel(Number(input.value))));
  host.querySelector('#model-explode').addEventListener('input', event => {
    state.explode = Number(event.target.value)/100;
    host.querySelector('#model-amount').value = `${event.target.value}%`; render();
  });
  // "Reset view" is offered only once the view has been moved.
  const resetView = host.querySelector('.view-reset');
  resetView.querySelector('button').addEventListener('click', reset);
  host.querySelector('#model-zoom-in').addEventListener('click', () => zoomBy(1.1));
  host.querySelector('#model-zoom-out').addEventListener('click', () => zoomBy(1/1.1));
  function showError(message) {
    drawScene = null; canvas.hidden = view.hidden = true; controls.hidden = true; fallback.hidden = false;
    error.textContent = message; error.hidden = false;
    host.querySelectorAll('[name=cylinder-model]').forEach(input => { input.disabled = true; });
  }
  view.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    showError('The 3D view was interrupted. Reload to restore it, or use the image and downloadable models.');
  });
  fetch('/r/proof-simplification/cylinders.json')
    .then(response => { if (!response.ok) throw new Error('The models could not be loaded.'); return response.json(); })
    .then(models => {
      drawScene = makeRenderer(models);
      canvas.hidden = view.hidden = false; fallback.hidden = true; controls.hidden = false;
      chooseModel(Number(host.querySelector('[name=cylinder-model]:checked').value));
      const resized = () => { layout(); render(); };
      new ResizeObserver(resized).observe(canvas);
      addEventListener('resize', resized);
      render();
    })
    .catch(problem => showError(problem.message));
})();
