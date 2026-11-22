/* An illustration of the definition, not another covering counterexample.
 * The tetrahedron has the shape of the one in cylinders.js, turned so that the light
 * rays run along x and its shadow is a square with sides along y and z. Seen straight on
 * with a level camera, the square is therefore upright, not a diamond.
 * Orthogonal projection is p -> p + (d - dot(p,u))u.
 * Camera movement never changes this shadow.
 */
(() => {
  'use strict';
  const host = document.querySelector('#cylinder-shadow');
  if (!host) return;
  const scene = host.querySelector('.shadow-scene');
  const surfaces = host.querySelector('.shadow-surfaces');
  const rays = host.querySelector('.shadow-rays');
  const edges = host.querySelector('.shadow-edges');
  const labels = host.querySelector('.shadow-labels');
  const dimensions = host.querySelector('.shadow-dimensions');
  const generalFormula = host.querySelector('.shadow-general');
  const calculation = host.querySelector('.shadow-calculation');
  const control = host.querySelector('.shadow-view-toggle');
  const status = host.querySelector('.shadow-status');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const dot = (a,b) => a.reduce((s,x,i) => s+x*b[i],0);
  const add = (a,b) => a.map((x,i) => x+b[i]);
  const sub = (a,b) => a.map((x,i) => x-b[i]);
  const mul = (a,t) => a.map(x => x*t);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit = a => mul(a,1/Math.hypot(...a));
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  // Uniform scaling preserves the example below's shape and gives a 2 × 2 shadow.
  const body = [[-Math.SQRT1_2,1,-1],[-Math.SQRT1_2,-1,1],[Math.SQRT1_2,1,1],[Math.SQRT1_2,-1,-1]];
  const faces = [[0,1,2],[0,3,1],[0,2,3],[1,3,2]];
  const bodyEdges = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
  // In the orthonormal shadow plane: base 1, altitude 1, area 1/2.
  const base = [[-.5,-.5],[.5,-.5],[0,.5]];
  const initial = {yaw: Math.atan2(-8,6), elevation: Math.atan2(5,10), roll: 0, zoom: 1};
  const state = {...initial, straight: false};
  let geometry, pending = false, animation = 0, targetView = null;
  // Looking along the rays from either end shows the shadow straight on, whatever the roll.
  // Side 0 looks from the shadow's side of the plane; side 1 from behind the tetrahedron.
  const straightTargets = [{yaw:0,elevation:0},{yaw:Math.PI,elevation:0}];
  const SNAP_CAPTURE = .1, SNAP_RELEASE = .16;  // radians from the ray direction
  let free = {yaw: initial.yaw, elevation: initial.elevation}, snapSide = null;
  const nearestSide = view => Math.cos(view.yaw) >= 0 ? 0 : 1;
  const straightSide = (view,tolerance) =>
    Math.acos(Math.min(1,Math.abs(Math.cos(view.elevation)*Math.cos(view.yaw)))) < tolerance ? nearestSide(view) : null;
  const isAligned = view => Math.abs(Math.sin(view.yaw))<1e-6 && Math.abs(view.elevation)<1e-6;
  const points = ps => ps.map(p => p.map(x => x.toFixed(3)).join(',')).join(' ');

  function element(tag,attributes,parent) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
    Object.entries(attributes).forEach(([key,value]) => node.setAttribute(key,value));
    parent.append(node);
    return node;
  }
  function hull(ps) {
    const sorted = ps.slice().sort((a,b) => a[0]-b[0] || a[1]-b[1]);
    const turn = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    const half = order => {
      const result=[];
      for (const p of order) {
        while(result.length>1 && turn(result.at(-2),result.at(-1),p)<=1e-10) result.pop();
        result.push(p);
      }
      return result.slice(0,-1);
    };
    return [...half(sorted),...half(sorted.slice().reverse())];
  }

  // Split intersecting transparent faces, as in the counterexample viewer.
  // Averages of face depths give incorrect ordering when the camera rotates.
  function bsp(polygons) {
    if (!polygons.length) return null;
    const normal=polygons[0].normal,distance=dot(normal,polygons[0].ps[0]);
    const front=[],back=[],same=[],epsilon=1e-7;
    for (const polygon of polygons) {
      const ds=polygon.ps.map(p=>dot(normal,p)-distance);
      const hasFront=ds.some(d=>d>epsilon),hasBack=ds.some(d=>d<-epsilon);
      if (!hasFront && !hasBack) {same.push(polygon);continue;}
      if (!hasBack) {front.push(polygon);continue;}
      if (!hasFront) {back.push(polygon);continue;}
      const f=[],b=[];
      for(let i=0;i<polygon.ps.length;i++) {
        const j=(i+1)%polygon.ps.length,p=polygon.ps[i],q=polygon.ps[j],a=ds[i],z=ds[j];
        if(a>=-epsilon) f.push(p);
        if(a<=epsilon) b.push(p);
        if((a>epsilon&&z<-epsilon)||(a<-epsilon&&z>epsilon)) {
          const intersection=add(p,mul(sub(q,p),a/(a-z)));
          f.push(intersection);b.push(intersection);
        }
      }
      if(f.length>=3) front.push({...polygon,ps:f});
      if(b.length>=3) back.push({...polygon,ps:b});
    }
    return {normal,same,front:bsp(front),back:bsp(back)};
  }
  function ordered(tree,eye,output) {
    if(!tree) return;
    const front=dot(tree.normal,eye)>=0;
    ordered(front?tree.back:tree.front,eye,output);
    output.push(...tree.same);
    ordered(front?tree.front:tree.back,eye,output);
  }

  function prepare() {
    const u=[1,0,0],v=[0,1,0],w=[0,0,1],distance=2.6;
    const inSpace=([x,y],t)=>add(mul(u,t),add(mul(v,x),mul(w,y)));
    const shadow=hull(body.map(p=>[dot(p,v),dot(p,w)]));
    const projected=body.map(p=>add(p,mul(u,distance-dot(p,u))));
    const bounds=[0,1].map(i=>[Math.min(...shadow.map(p=>p[i]))-.23,Math.max(...shadow.map(p=>p[i]))+.23]);
    const plane=[[bounds[0][0],bounds[1][0]],[bounds[0][1],bounds[1][0]],[bounds[0][1],bounds[1][1]],[bounds[0][0],bounds[1][1]]].map(p=>inSpace(p,distance));
    const back=base.map(p=>inSpace(p,-1.6)),front=base.map(p=>inSpace(p,distance));
    const shadowWorld=shadow.map(p=>inSpace(p,distance)),polygons=[];
    const polygon=(ps,fill,opacity)=>polygons.push({ps,fill,opacity,normal:unit(cross(sub(ps[1],ps[0]),sub(ps[2],ps[0])))});
    faces.forEach(face=>polygon(face.map(i=>body[i]),'#737a85',.16));
    base.forEach((p,i)=>{const j=(i+1)%base.length;polygon([back[i],back[j],front[j],front[i]],'#2865d9',.09);});
    polygon(plane,'#737a85',.035);
    polygon(shadowWorld,'#737a85',.24);
    polygon(front,'#2865d9',.55);
    geometry={u,shadow,shadowWorld,projected,plane,back,front,tree:bsp(polygons),all:[...body,...plane,...back,...front]};
    host.dataset.shadowVertices=String(shadow.length);
  }

  function draw() {
    const c=Math.cos(state.yaw),s=Math.sin(state.yaw),e=Math.cos(state.elevation),f=Math.sin(state.elevation);
    const eye=[e*c,e*s,f],right0=[-s,c,0],up0=[-f*c,-f*s,e];
    const right=add(mul(right0,Math.cos(state.roll)),mul(up0,Math.sin(state.roll)));
    const up=sub(mul(up0,Math.cos(state.roll)),mul(right0,Math.sin(state.roll)));
    const raw=p=>[dot(p,right),dot(p,up)],all=geometry.all.map(raw);
    const bounds=[0,1].map(i=>[Math.min(...all.map(p=>p[i])),Math.max(...all.map(p=>p[i]))]);
    const scale=Math.min(106,450/(bounds[0][1]-bounds[0][0]),265/(bounds[1][1]-bounds[1][0]))*state.zoom;
    const centre=bounds.map(b=>(b[0]+b[1])/2);
    const screen=p=>{const [x,y]=raw(p);return [250+(x-centre[0])*scale,165-(y-centre[1])*scale];};
    const aligned=state.straight && isAligned(state);
    host.classList.toggle('is-straight',aligned);
    dimensions.setAttribute('aria-hidden',String(!aligned));
    generalFormula.setAttribute('aria-hidden',String(aligned));
    calculation.setAttribute('aria-hidden',String(!aligned));
    surfaces.replaceChildren();rays.replaceChildren();edges.replaceChildren();labels.replaceChildren();
    const polygons=[];ordered(geometry.tree,eye,polygons);
    polygons.forEach(p=>element('polygon',{points:points(p.ps.map(screen)),fill:p.fill,'fill-opacity':p.opacity},surfaces));
    const outline=(ps,colour,opacity,width=1.5,dash=null)=>element('polygon',{
      points:points(ps.map(screen)),stroke:colour,'stroke-opacity':opacity,'stroke-width':width,...(dash?{'stroke-dasharray':dash}:{})
    },edges);
    const line=(a,b,colour,opacity,width,parent=edges)=>{
      const [x1,y1]=screen(a),[x2,y2]=screen(b);
      if(parent===rays && Math.hypot(x2-x1,y2-y1)<1) return;
      return element('line',{x1,y1,x2,y2,...(colour?{stroke:colour,'stroke-opacity':opacity,'stroke-width':width}:{})},parent);
    };
    body.forEach((p,i)=>line(p,geometry.projected[i],null,null,null,rays));
    outline(geometry.plane,'#9199a2',.65,1,'5 5').classList.add('shadow-plane-outline');
    outline(geometry.shadowWorld,'#343b44',.85,1.6);
    outline(geometry.back,'#1d4fb0',.4,1);
    outline(geometry.front,'#1d4fb0',.9,1.8);
    base.forEach((p,i)=>line(geometry.back[i],geometry.front[i],'#2865d9',.45,1));
    bodyEdges.forEach(([i,j])=>line(body[i],body[j],'#1f2429',.85,1.8));
    body.forEach(p=>{const [cx,cy]=screen(p);element('circle',{cx,cy,r:2.4,fill:'#343b44'},edges);});
    const label=(ps,text,below)=>{
      const qs=ps.map(screen),x=qs.reduce((s,p)=>s+p[0],0)/qs.length;
      const y=below?Math.max(...qs.map(p=>p[1]))+22:Math.min(...qs.map(p=>p[1]))-13;
      element('text',{x,y:clamp(y,17,343)},labels).textContent=text;
    };
    label(body,'tetrahedron',false);label(geometry.plane,'shadow',true);
    if(aligned) drawDimensions(screen);
    scene.dataset.bodyPoints=points(body.map(screen));
    scene.dataset.sectionPoints=points(geometry.front.map(screen));
    host.dataset.view=JSON.stringify(state);
  }
  function drawDimensions(screen) {
    dimensions.replaceChildren();
    // Lay the dimensions out with the triangle upright, then turn them to match the picture.
    const tilted=geometry.front.map(screen),mid=[(tilted[0][0]+tilted[1][0])/2,(tilted[0][1]+tilted[1][1])/2];
    const tilt=Math.atan2(tilted[2][0]-mid[0],mid[1]-tilted[2][1]),ct=Math.cos(tilt),st=Math.sin(tilt);
    const all=geometry.shadowWorld.map(screen),centre=[0,1].map(i=>all.reduce((sum,p)=>sum+p[i],0)/all.length);
    const turn=(p,c,s)=>[centre[0]+(p[0]-centre[0])*c-(p[1]-centre[1])*s,centre[1]+(p[0]-centre[0])*s+(p[1]-centre[1])*c];
    const upright=p=>turn(p,ct,-st),place=p=>turn(p,ct,st);
    const square=all.map(upright),triangle=tilted.map(upright);
    const left=Math.min(...square.map(p=>p[0])),right=Math.max(...square.map(p=>p[0]));
    const top=Math.min(...square.map(p=>p[1])),bottom=Math.max(...square.map(p=>p[1]));
    const line=(a0,b0,extra={})=>{const a=place(a0),b=place(b0);return element('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:'#444','stroke-width':1.2,...extra},dimensions);};
    const extension=(a,b)=>line(a,b,{'stroke-opacity':.5,'stroke-width':1});
    const measure=(a,b)=>line(a,b,{'marker-start':'url(#shadow-dimension-arrow)','marker-end':'url(#shadow-dimension-arrow)'});
    const label=(x0,y0,text)=>{const [x,y]=place([x0,y0]);element('text',{x,y},dimensions).textContent=text;};
    // Square width and height, on adjacent outer sides.
    const widthY=top-22,heightX=right+22;
    extension([left,top-4],[left,widthY-5]);extension([right,top-4],[right,widthY-5]);
    measure([left,widthY],[right,widthY]);label((left+right)/2,widthY-11,'2');
    extension([right+4,top],[heightX+5,top]);extension([right+4,bottom],[heightX+5,bottom]);
    measure([heightX,top],[heightX,bottom]);label(heightX+13,(top+bottom)/2,'2');
    // Triangle base, with an internal perpendicular altitude and right-angle mark.
    const [a,b,apex]=triangle,baseY=a[1]+18,foot=[apex[0],a[1]];
    extension([a[0],a[1]+4],[a[0],baseY+5]);extension([b[0],b[1]+4],[b[0],baseY+5]);
    measure([a[0],baseY],[b[0],baseY]);label((a[0]+b[0])/2,baseY+12,'1');
    line(apex,foot,{'stroke-dasharray':'3 3','marker-start':'url(#shadow-dimension-arrow)','marker-end':'url(#shadow-dimension-arrow)'});
    label(foot[0]+13,(apex[1]+foot[1])/2,'1');
    element('polyline',{points:points([[foot[0]+7,foot[1]],[foot[0]+7,foot[1]-7],[foot[0],foot[1]-7]].map(place)),fill:'none',stroke:'#444','stroke-width':1},dimensions);
  }
  function render() {
    if(pending) return;
    pending=true;
    requestAnimationFrame(()=>{pending=false;draw();});
  }
  function stopAnimation() {cancelAnimationFrame(animation);animation=0;targetView=null;}
  // A view's camera frame: the screen's right and up directions, and the direction to the eye.
  const frameOf = view => {
    const c=Math.cos(view.yaw),s=Math.sin(view.yaw),e=Math.cos(view.elevation),f=Math.sin(view.elevation);
    const right0=[-s,c,0],up0=[-f*c,-f*s,e],cr=Math.cos(view.roll),sr=Math.sin(view.roll);
    return [add(mul(right0,cr),mul(up0,sr)),sub(mul(up0,cr),mul(right0,sr)),[e*c,e*s,f]];
  };
  const anglesOf = ([right,,eye]) => {
    const elevation=Math.asin(clamp(eye[2],-1,1)),yaw=Math.atan2(eye[1],eye[0]);
    const c=Math.cos(yaw),s=Math.sin(yaw),e=Math.cos(elevation),f=Math.sin(elevation);
    return {yaw,elevation,roll:Math.atan2(dot(right,[-f*c,-f*s,e]),dot(right,[-s,c,0]))};
  };
  // The single rotation that carries one camera frame onto another.
  const turnBetween = (from,to) => {
    const angle=Math.acos(clamp((from.reduce((sum,row,i)=>sum+dot(row,to[i]),0)-1)/2,-1,1));
    const twice=from.reduce((sum,row,i)=>add(sum,cross(row,to[i])),[0,0,0]),length=Math.hypot(...twice);
    return {angle,axis:length>1e-6?mul(twice,1/length):null};
  };
  const turned = (v,axis,angle) => add(add(mul(v,Math.cos(angle)),mul(cross(axis,v),Math.sin(angle))),mul(axis,dot(axis,v)*(1-Math.cos(angle))));
  const viewKeys=['yaw','elevation','roll','zoom'];
  const settle=target=>{for(const key of viewKeys) state[key]=target[key];};
  // The target may keep moving while the view glides towards it (see applyFree).
  function moveTo(target,duration=1000) {
    stopAnimation();
    if(reducedMotion.matches) {settle(target);draw();return;}
    const start={...state},time=performance.now();targetView=target;
    // A fixed destination is reached by one rotation about one axis: the shortest turn.
    // A destination that follows the pointer is tracked angle by angle instead.
    const from=frameOf(start),turn=target.follow?{axis:null}:turnBetween(from,frameOf(target));
    function step(now) {
      const t=Math.min(1,(now-time)/duration),ease=t*t*(3-2*t);
      if(turn.axis) {
        Object.assign(state,anglesOf(from.map(row=>turned(row,turn.axis,turn.angle*ease))));
        state.zoom=start.zoom+(target.zoom-start.zoom)*ease;
      } else {
        for(const key of ['elevation','roll','zoom']) state[key]=start[key]+(target[key]-start[key])*ease;
        state.yaw=start.yaw+Math.atan2(Math.sin(target.yaw-start.yaw),Math.cos(target.yaw-start.yaw))*ease;
      }
      draw();
      if(t<1) animation=requestAnimationFrame(step);
      else {settle(target);animation=0;targetView=null;draw();}
    }
    animation=requestAnimationFrame(step);
  }
  // The straight-on view on one side that is nearest the current view: swing the eye onto
  // the ray direction by the smallest turn, without otherwise twisting the picture.
  // With `square`, finish with the square upright: the nearest quarter turn to that.
  const straightTarget = (side,zoom,square) => {
    const from=frameOf(state),goal=[side?-1:1,0,0],axis=cross(from[2],goal),length=Math.hypot(...axis);
    const angle=Math.acos(clamp(dot(from[2],goal),-1,1));
    const roll=length>1e-9?anglesOf(from.map(row=>turned(row,mul(axis,1/length),angle))).roll:state.roll;
    return {...straightTargets[side],roll:square?Math.round(roll/(Math.PI/2))*Math.PI/2:roll,zoom};
  };
  function straightView(side=nearestSide(state),duration=1000,zoom=1.12,square=true) {
    state.straight=true;control.textContent='reset view';snapSide=side;
    free={yaw:straightTargets[side].yaw,elevation:0};
    moveTo(straightTarget(side,zoom,square),duration);
    status.textContent='Looking along the light rays: the square is 2 by 2. The triangle has base 1 and altitude 1, so its relative area is one eighth.';
  }
  function resetView() {
    state.straight=false;control.textContent='view straight on';snapSide=null;
    moveTo(initial);status.textContent='Oblique view restored. Drag to rotate.';
  }
  // Show the freely rotated view, unless it is so nearly straight on that it snaps.
  // Leaving a snapped view needs a slightly larger turn than entering it.
  function applyFree() {
    const side=straightSide(free,snapSide===null?SNAP_CAPTURE:SNAP_RELEASE);
    if(side!==null) {
      if(snapSide!==side || (!targetView && !(state.straight && isAligned(state)))) straightView(side,240,state.zoom,false);
      return;
    }
    if(snapSide!==null || state.straight) {
      snapSide=null;state.straight=false;control.textContent='view straight on';
      status.textContent='Drag to rotate.';
    }
    if(targetView?.follow) {targetView.yaw=free.yaw;targetView.elevation=free.elevation;}
    else if(targetView || Math.abs(state.roll)>1e-9 || Math.abs(state.zoom-1)>1e-9)
      moveTo({yaw:free.yaw,elevation:free.elevation,roll:0,zoom:1,follow:true},200);
    else {state.yaw=free.yaw;state.elevation=free.elevation;render();}
  }
  const beginFree=()=>{if(snapSide===null) free={yaw:state.yaw,elevation:state.elevation};};
  control.addEventListener('click',()=>{
    if(state.straight) resetView(); else straightView();
  });

  let pointer=null;
  scene.addEventListener('pointerdown',event=>{
    if(event.button!==0 || pointer) return;
    scene.focus({preventScroll:true});scene.setPointerCapture(event.pointerId);
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY};scene.classList.add('is-dragging');
    beginFree();applyFree();
  });
  scene.addEventListener('pointermove',event=>{
    if(!pointer || event.pointerId!==pointer.id) return;
    free.yaw-=(event.clientX-pointer.x)*.009;
    free.elevation=clamp(free.elevation+(event.clientY-pointer.y)*.009,-1.45,1.45);
    pointer.x=event.clientX;pointer.y=event.clientY;applyFree();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']) scene.addEventListener(event,e=>{
    if(pointer?.id===e.pointerId) {pointer=null;scene.classList.remove('is-dragging');}
  });
  scene.addEventListener('keydown',event=>{
    const delta={ArrowLeft:[.12,0],ArrowRight:[-.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[event.key];
    if(delta) {event.preventDefault();beginFree();free.yaw+=delta[0];free.elevation=clamp(free.elevation+delta[1],-1.45,1.45);applyFree();}
    else if(event.key==='Home'||event.key==='0') {event.preventDefault();resetView();}
  });
  function finishAnimation() {
    if(!targetView) return;
    const target=targetView;stopAnimation();settle(target);render();
  }
  reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches) finishAnimation();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden) finishAnimation();});
  host.restoreShadowView=view=>{
    if(!view || !['yaw','elevation','roll','zoom'].every(k=>Number.isFinite(view[k]))) return;
    stopAnimation();Object.assign(state,{yaw:view.yaw,elevation:clamp(view.elevation,-1.45,1.45),roll:view.roll,zoom:clamp(view.zoom,.8,1.2),
      straight:typeof view.straight==='boolean'?view.straight:isAligned(view)});
    snapSide=state.straight?nearestSide(state):null;free={yaw:state.yaw,elevation:state.elevation};
    control.textContent=state.straight?'reset view':'view straight on';draw();
  };
  prepare();draw();host.querySelector('.shadow-controls').hidden=false;
})();
