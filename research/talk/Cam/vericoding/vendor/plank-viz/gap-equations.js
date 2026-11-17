'use strict';
(() => {
const G=window.PlankGeometry,{PlankModel,PlankDiagram}=window.PlankWidgets;
const subscripts='₁₂₃',plankColors=['var(--violet)','var(--green)','var(--red)'];
// x in the parameter plot is the signed offset divided by 220. Work in those
// same coordinates, so the displayed bounds are x ± wW/2 without pixel units.
const coordinateScale=220;

// A fixed formula for the area of a bounded intersection of half-planes.
// On line r, z(t) = c_r(a_r,b_r)/Q_r + t(-b_r,a_r). The other
// inequalities bound t below and above. Its surviving boundary segment
// contributes c_r (t_max-t_min)/2 to the oriented shoelace area.
// Parallel exclusions remove an edge; earlier identical outward boundaries
// take precedence so a repeated constraint is counted only once.
function boundaryArea(lines){
 let twiceArea=0;
 for(let r=0;r<lines.length;r++){
  const p=lines[r],q=p.a*p.a+p.b*p.b;let lower=-Infinity,upper=Infinity,excluded=false;
  for(let s=0;s<lines.length;s++)if(s!==r){
   const h=lines[s],d=p.a*h.b-h.a*p.b,dot=p.a*h.a+p.b*h.b,b=h.c-p.c*dot/q;
   const parallel=Math.abs(d)<=1e-10*Math.sqrt(q*(h.a*h.a+h.b*h.b));
   const tolerance=1e-12*Math.max(1,Math.abs(h.c),Math.abs(p.c*dot/q));
   if(parallel){
    if(b < -tolerance || s<r&&dot>0&&Math.abs(b)<=tolerance){excluded=true;break;}
   }else if(d<0)lower=Math.max(lower,b/d);
   else upper=Math.min(upper,b/d);
  }
  if(!excluded&&upper>lower&&Number.isFinite(lower)&&Number.isFinite(upper))twiceArea+=p.c*(upper-lower);
 }
 return Math.max(0,twiceArea/2);
}

function evaluate(body,planks,indices=[0,1,2,3,4,5,6,7]){
 const triangle=body.map(p=>p.map(x=>x/coordinateScale)),bodyArea=G.measure(triangle).area;
 const edges=triangle.map((p,i)=>{
  const q=triangle[(i+1)%triangle.length],dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy),a=dy/length,b=-dx/length;
  const c=a*p[0]+b*p[1];
  return {a,b,c,name:'T'+(i+1)};
 });
 return indices.map(index=>{
  const code=index.toString(2).padStart(3,'0'),lines=edges.concat(planks.map((p,i)=>{
   const low=code[i]==='0',sign=low?1:-1;
   return {a:sign*p.nx,b:sign*p.ny,c:sign*(low?p.lo:p.hi)/coordinateScale,name:'P'+(i+1)};
  })),vertices=[];
  // Every vertex of this bounded intersection lies on two of its six lines.
  // Cramer's rule supplies the branch's rational vertex expressions; membership
  // in all six half-planes supplies the piecewise conditions.
  for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){
   // Unit normals make this an angular tolerance. Extremely near-parallel
   // intersections amplify roundoff; their vanishing wedge is below display
   // resolution, so let the remaining constraints supply the limiting cell.
   const p=lines[i],q=lines[j],d=p.a*q.b-q.a*p.b;if(Math.abs(d)<1e-10)continue;
   const u=(p.c*q.b-q.c*p.b)/d,v=(p.a*q.c-q.a*p.c)/d;
   if(!Number.isFinite(u)||!Number.isFinite(v)||lines.some(l=>l.a*u+l.b*v>l.c+1e-12))continue;
   if(vertices.some(p=>Math.hypot(p.u-u,p.v-v)<1e-11))continue;
   vertices.push({u,v,pair:[i,j]});
  }
  if(vertices.length){
   const center=vertices.reduce((s,p)=>[s[0]+p.u/vertices.length,s[1]+p.v/vertices.length],[0,0]);
   vertices.sort((a,b)=>Math.atan2(a.v-center[1],a.u-center[0])-Math.atan2(b.v-center[1],b.u-center[0]));
   // A canonical start keeps an exact symbolic piece unchanged on rotation
   // until its actual boundary changes, including across atan2's branch cut.
   const keys=vertices.map(v=>6*v.pair[0]+v.pair[1]),first=keys.indexOf(Math.min(...keys));
   vertices.push(...vertices.splice(0,first));
  }
  // The translated shoelace sum is algebraically identical and avoids
  // cancellation when a very small gap is far from the coordinate origin.
  let twiceArea=0;
  for(let i=1;i+1<vertices.length;i++){const p=vertices[0],q=vertices[i],r=vertices[i+1];twiceArea+=(q.u-p.u)*(r.v-p.v)-(q.v-p.v)*(r.u-p.u);}
  const area=Math.min(bodyArea,Math.abs(twiceArea)/2),fraction=area/bodyArea;
  const active=[...new Set(vertices.flatMap(v=>v.pair))].sort((a,b)=>a-b);
  const piece=fraction===0?{type:'zero'}:vertices.length===3&&active.length===3?
   {type:'triangle',edges:active}:{type:'polygon',pairs:vertices.map(v=>v.pair)};
  return {index,code,lines,vertices,area,fraction,bodyArea,piece};
 });
}

const fixed=(value,places)=>{
 const rounded=Math.abs(value)<.5*10**-places?0:value;
 return rounded.toFixed(places).replace('-', '−');
};
const percentFormat=new Intl.NumberFormat('en',{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2});
const tinyPercentFormat=new Intl.NumberFormat('en',{style:'percent',notation:'scientific',maximumSignificantDigits:3});
const percentage=value=>(value>0&&value<.0000005?tinyPercentFormat:percentFormat).format(value);
const setText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
const mathSub=(name,index)=>`<msub><mi>${name}</mi><mn>${index}</mn></msub>`;
const determinantMath=(r,s)=>mathSub('D',`${r+1}${s+1}`);
const crossMath=(p,q)=>`<msub><mi>E</mi><mrow><mn>${p[0]+1}${p[1]+1}</mn><mo>,</mo><mn>${q[0]+1}${q[1]+1}</mn></mrow></msub>`;
function pieceMath(cell){
 const name=`<msub class="gap-function-name"><mi>g</mi><mn>${cell.index}</mn></msub><mo>=</mo>`;
 if(cell.piece.type==='zero')return `<math display="block"><mrow>${name}<mn>0</mn></mrow></math>`;
 let numerator,denominator='<mn>2</mn><mo>|</mo><mi>K</mi><mo>|</mo>';
 if(cell.piece.type==='triangle'){
  const [r,s,t]=cell.piece.edges;
  const n=mathSub('c',r+1)+determinantMath(s,t)+'<mo>−</mo>'+mathSub('c',s+1)+determinantMath(r,t)+'<mo>+</mo>'+mathSub('c',t+1)+determinantMath(r,s);
  numerator=`<msup><mrow><mo>(</mo>${n}<mo>)</mo></mrow><mn>2</mn></msup>`;
  denominator+='<mo>|</mo>'+determinantMath(r,s)+determinantMath(r,t)+determinantMath(s,t)+'<mo>|</mo>';
 }else{
  const pairs=cell.piece.pairs;
  numerator='<mo>|</mo>'+pairs.map((pair,i)=>(i?'<mo>+</mo>':'')+crossMath(pair,pairs[(i+1)%pairs.length])).join('')+'<mo>|</mo>';
 }
 return `<math display="block"><mrow>${name}<mfrac><mrow>${numerator}</mrow><mrow>${denominator}</mrow></mfrac></mrow></math>`;
}
const pieceKey=cell=>JSON.stringify(cell.piece);
const pieceCondition=cell=>cell.fraction===0?'This gap has no area.':
 'Corners: '+cell.vertices.map(v=>v.pair.map(k=>cell.lines[k].name).join(' ∩ ')).join('; ')+'.';
// Independent check of the early formulas for individual boundary types.
function pieceValue(cell){
 const d=(r,s)=>cell.lines[r].a*cell.lines[s].b-cell.lines[s].a*cell.lines[r].b;
 if(cell.piece.type==='zero')return 0;
 if(cell.piece.type==='triangle'){
  const [r,s,t]=cell.piece.edges,n=cell.lines[r].c*d(s,t)-cell.lines[s].c*d(r,t)+cell.lines[t].c*d(r,s);
  return n*n/(2*cell.bodyArea*Math.abs(d(r,s)*d(r,t)*d(s,t)));
 }
 const cross=(p,q)=>{
  const [r,s]=p.map(k=>cell.lines[k]),[t,u]=q.map(k=>cell.lines[k]);
  return ((r.c*s.b-s.c*r.b)*(t.a*u.c-u.a*t.c)-(r.a*s.c-s.a*r.c)*(t.c*u.b-u.c*t.b))/(d(...p)*d(...q));
 };
 const pairs=cell.piece.pairs;
 return Math.abs(pairs.reduce((sum,p,i)=>sum+cross(p,pairs[(i+1)%pairs.length]),0))/(2*cell.bodyArea);
}

// A one-dimensional slice of the actual gap function. Sampling never writes
// to the live model. Position/width breakpoints are projections of the other
// five half-planes' polygon vertices; angle slices are sampled adaptively.
function parameterSlice(body,planks,gap,parameter,currentQ){
 const index=Math.floor(parameter/3),kind=parameter%3,p=planks[index],code=gap.toString(2).padStart(3,'0');
 const angleStart=p.angle-currentQ*Math.PI,range=kind===0?[-1,1]:kind===1?[0,1]:[angleStart*180/Math.PI,(angleStart+Math.PI)*180/Math.PI];
 const cache=new Map();
 const at=t=>{
  if(cache.has(t))return cache.get(t);
  const angle=kind===2?angleStart+t*Math.PI:p.angle,nx=-Math.sin(angle),ny=Math.cos(angle);
  const offset=kind===0?(t-.5)*440:p.offset,rw=kind===1?t:p.rw,span=G.bodyProjection(body,nx,ny).width,width=rw*span;
  const moving={...p,angle,nx,ny,offset,rw,span,width,lo:offset-width/2,hi:offset+width/2};
  const cell=evaluate(body,planks.map((plank,j)=>j===index?moving:plank),[gap])[0];
  const projections=kind===2?body.map(v=>nx*v[0]+ny*v[1]):null;
  const support=projections?':'+projections.indexOf(Math.min(...projections))+','+projections.indexOf(Math.max(...projections)):'';
  const sample={t,y:cell.fraction,key:pieceKey(cell)+support};cache.set(t,sample);return sample;
 };
 let cuts=[0,1],samples=[];
 if(kind<2){
  let polygon=body;
  for(let j=0;j<3;j++)if(j!==index){const q=planks[j];polygon=code[j]==='0'?G.clip(polygon,q.nx,q.ny,q.lo):G.clip(polygon,-q.nx,-q.ny,-q.hi);}
  const sign=code[index]==='0'?1:-1,a=kind===0?sign*440:-p.span/2,b=kind===0?-sign*220-p.rw*p.span/2:sign*p.offset;
  for(const v of polygon){const t=(sign*(p.nx*v[0]+p.ny*v[1])-b)/a;if(t>1e-10&&t<1-1e-10)cuts.push(t);}
  cuts.sort((a,b)=>a-b);cuts=cuts.filter((t,i)=>!i||t-cuts[i-1]>1e-9);
  for(let i=0;i+1<cuts.length;i++)for(let j=0;j<32;j++)samples.push(at(cuts[i]+(cuts[i+1]-cuts[i])*j/32));
  samples.push(at(1));
 }else{
  const initial=Array.from({length:65},(_,i)=>at(i/64)),tolerance=Math.max(1e-8,Math.max(...initial.map(s=>s.y))/3000);
  const subdivide=(a,b,depth)=>{
   const mid=at((a.t+b.t)/2),bend=Math.abs(mid.y-(a.y+b.y)/2);
   if(depth<12&&(bend>tolerance||a.key!==mid.key||mid.key!==b.key)){
    subdivide(a,mid,depth+1);subdivide(mid,b,depth+1);
   }else samples.push(a);
  };
  for(let i=0;i+1<initial.length;i++)subdivide(initial[i],initial[i+1],0);
  samples.push(initial.at(-1));
  for(let i=1;i<samples.length;i++)if(samples[i].key!==samples[i-1].key)cuts.push((samples[i].t+samples[i-1].t)/2);
  cuts.sort((a,b)=>a-b);
 }
 const runs=[];
 for(let i=0;i+1<cuts.length;i++){
  const lo=cuts[i],hi=cuts[i+1],key=at((lo+hi)/2).key,previous=runs.at(-1);
  if(previous?.key===key)previous.hi=hi;else runs.push({lo,hi,key});
 }
 if(kind<2)for(const run of runs){
  const a=at(run.lo).y,b=at((run.lo+run.hi)/2).y,c=at(run.hi).y;
  // In each fixed-angle interval the true function has degree at most two.
  // These are its exact quadratic Bézier coefficients, not a smoothing fit.
  run.quadratic=[a,2*b-(a+c)/2,c];
 }
 return {range,samples,runs,kind,parameter,gap};
}

const svgElement=(tag,attributes,parent)=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value]of Object.entries(attributes))node.setAttribute(key,value);parent?.append(node);return node;};
const parameterSymbol=parameter=>['x','w','θ'][parameter%3]+subscripts[Math.floor(parameter/3)];
const gapSymbol=index=>'g'+'₀₁₂₃₄₅₆₇'[index];
// Algebraic restriction of the current polygon formula to one parameter.
// No curve fitting: substitute polynomial line coefficients into Cramer's rule
// and the shoelace formula. Coefficients are floating-point geometric data.
const polyTrim=p=>{while(p.length>1&&Math.abs(p.at(-1))<1e-13)p.pop();return p;};
const polyAdd=(a,b)=>polyTrim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>(a[i]||0)+(b[i]||0)));
const polyScale=(a,k)=>polyTrim(a.map(x=>x*k));
const polyMul=(a,b)=>{const p=Array(a.length+b.length-1).fill(0);a.forEach((x,i)=>b.forEach((y,j)=>p[i+j]+=x*y));return polyTrim(p);};
const polyAt=(p,x)=>p.reduceRight((v,c)=>v*x+c,0);
function sliceFormula(body,planks,cell,parameter){
 const index=Math.floor(parameter/3),kind=parameter%3,p=planks[index],sign=cell.code[index]==='0'?1:-1;
 const anchor=kind===2&&Math.abs(Math.cos(p.angle/2))<.25?Math.PI:0;
 const current=kind===0?p.offset/coordinateScale:kind===1?p.rw:Math.tan((p.angle-anchor)/2);
 const symbol=kind===2?'t'+subscripts[index]:parameterSymbol(parameter);
 if(!cell.vertices.length||cell.fraction===0)return {numerator:[0],denominator:[1],current,symbol,anchor,parameter};
 const lines=cell.lines.map(l=>({a:[l.a],b:[l.b],c:[l.c]}));
 let moving;
 if(kind<2){
  moving={a:[sign*p.nx],b:[sign*p.ny],c:kind===0?[-p.rw*p.span/(2*coordinateScale),sign]:[sign*p.offset/coordinateScale,-p.span/(2*coordinateScale)]};
 }else{
  const sa=Math.sin(anchor),ca=Math.cos(anchor);
  const nx=[-sa,-2*ca,sa],ny=[ca,-2*sa,-ca];
  const projections=body.map(v=>p.nx*v[0]+p.ny*v[1]);
  const lo=projections.indexOf(Math.min(...projections)),hi=projections.indexOf(Math.max(...projections));
  const dx=(body[hi][0]-body[lo][0])/coordinateScale,dy=(body[hi][1]-body[lo][1])/coordinateScale;
  const span=polyAdd(polyScale(nx,dx),polyScale(ny,dy));
  moving={a:polyScale(nx,sign),b:polyScale(ny,sign),c:polyAdd(polyScale([1,0,1],sign*p.offset/coordinateScale),polyScale(span,-p.rw/2))};
 }
 lines[3+index]=moving;
 const vertices=cell.vertices.map(v=>{
  const [a,b]=v.pair.map(i=>lines[i]);
  return {x:polyAdd(polyMul(a.c,b.b),polyScale(polyMul(b.c,a.b),-1)),y:polyAdd(polyMul(a.a,b.c),polyScale(polyMul(b.a,a.c),-1)),d:polyAdd(polyMul(a.a,b.b),polyScale(polyMul(b.a,a.b),-1))};
 });
 // Use a common denominator for the at most two moving intersection vertices.
 const denominators=[];
 for(const v of vertices){
  if(v.d.length===1){v.x=polyScale(v.x,1/v.d[0]);v.y=polyScale(v.y,1/v.d[0]);v.d=[1];v.factor=-1;}
  else{v.factor=denominators.findIndex(d=>JSON.stringify(d)===JSON.stringify(v.d));if(v.factor<0){v.factor=denominators.length;denominators.push(v.d);}}
 }
 // Squared factors also cover the (degenerate) case where adjacent corners
 // have identical denominator polynomials.
 const powers=denominators.map((_,k)=>vertices.some((v,i)=>v.factor===k&&vertices[(i+1)%vertices.length].factor===k)?2:1);
 let denominator=[1];denominators.forEach((d,k)=>{for(let j=0;j<powers[k];j++)denominator=polyMul(denominator,d);});
 let numerator=[0];
 vertices.forEach((v,i)=>{
  const w=vertices[(i+1)%vertices.length];let term=polyAdd(polyMul(v.x,w.y),polyScale(polyMul(v.y,w.x),-1));
  denominators.forEach((d,k)=>{for(let j=0;j<powers[k]-(v.factor===k)-(w.factor===k);j++)term=polyMul(term,d);});
  numerator=polyAdd(numerator,term);
 });
 const orientation=Math.sign(polyAt(numerator,current)/polyAt(denominator,current))||1;
 numerator=polyScale(numerator,orientation/(2*cell.bodyArea));
 const normalization=Math.max(...denominator.map(Math.abs))*(polyAt(denominator,current)<0?-1:1);
 numerator=polyScale(numerator,1/normalization);denominator=polyScale(denominator,1/normalization);
 return {numerator,denominator,current,symbol,anchor,parameter};
}
function polynomialMath(p,symbol,termsPerLine=Infinity){
 const terms=[];
 for(let k=p.length-1;k>=0;k--){const c=p[k];if(Math.abs(c)<.005)continue; // deck: 2 decimal places; terms that round to zero are dropped
  const magnitude=Math.abs(c),number=magnitude.toFixed(2);
  terms.push(`${c<0?'<mo>−</mo>':terms.length?'<mo>+</mo>':''}${k&&number==='1.00'?'':`<mn>${number}</mn>`}${k? k===1?`<mi>${symbol}</mi>`:`<msup><mi>${symbol}</mi><mn>${k}</mn></msup>`:''}`);
 }
 if(terms.length>termsPerLine){
  const lines=[];
  for(let i=0;i<terms.length;i+=termsPerLine)lines.push(`<mtr><mtd><mrow>${terms.slice(i,i+termsPerLine).join('')}</mrow></mtd></mtr>`);
  return `<mtable columnalign="left" rowspacing=".15em">${lines.join('')}</mtable>`;
 }
 return terms.join('')||'<mn>0</mn>';
}
function sliceFormulaMath(formula,index,termsPerLine=Infinity){
 const {numerator,denominator,symbol}=formula;
 const color=plankColors[Math.floor(formula.parameter/3)];
 const name=`<mrow class="gap-function-name">${mathSub('g',index)}</mrow><mo stretchy="false">(</mo><mi>${symbol}</mi><mo stretchy="false">)</mo><mo>≈</mo>`;
 const math=denominator.length===1&&termsPerLine===Infinity
  ?`<math displaystyle="true"><mrow>${name}${polynomialMath(polyScale(numerator,1/denominator[0]),symbol)}</mrow></math>`
  :`<math class="gap-slice-name"><mrow>${name}</mrow></math><math class="gap-slice-value" displaystyle="${denominator.length===1}">${denominator.length===1?polynomialMath(polyScale(numerator,1/denominator[0]),symbol,termsPerLine):`<mfrac><mrow>${polynomialMath(numerator,symbol,termsPerLine)}</mrow><mrow>${polynomialMath(denominator,symbol,termsPerLine)}</mrow></mfrac>`}</math>`;
 return math.replaceAll(`<mi>${symbol}</mi>`,`<mi style="color:${color}">${symbol}</mi>`);
}

class GapFunctionPlot {
 constructor(story,root){
  this.story=story;this.root=root;this.host=root.querySelector('.gap-chart');this.cacheKey=null;this.pointer=null;
  this.svg=svgElement('svg',{tabindex:0,role:'slider','aria-orientation':'horizontal'},this.host);
  const seek=event=>{const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(this.svg.getScreenCTM().inverse());story.model.setParameter(story.lastParameter,Math.max(0,Math.min(1,(point.x-this.left)/(this.right-this.left))));};
  this.svg.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();this.pointer=event.pointerId;this.svg.setPointerCapture(event.pointerId);this.svg.classList.add('dragging');this.svg.focus({preventScroll:true});seek(event);});
  this.svg.addEventListener('pointermove',event=>{if(event.pointerId===this.pointer){event.preventDefault();seek(event);}});
  const stop=event=>{if(event.pointerId===this.pointer)this.endDrag();};
  for(const type of ['pointerup','pointercancel','lostpointercapture'])this.svg.addEventListener(type,stop);
  this.svg.addEventListener('keydown',event=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
   event.preventDefault();const q=story.model.q[story.lastParameter],step=event.shiftKey?.002:.01;
   const value=event.key==='Home'?0:event.key==='End'?1:q+(['ArrowLeft','ArrowDown'].includes(event.key)?-step:step);story.model.setParameter(story.lastParameter,value);
  });
  new ResizeObserver(()=>{if(!root.hidden){this.draw();this.updatePoint();}}).observe(this.host);
 }
 endDrag(){const pointer=this.pointer;this.pointer=null;this.svg.classList.remove('dragging');if(pointer!==null&&this.svg.hasPointerCapture(pointer))this.svg.releasePointerCapture(pointer);}
 update(){
  if(this.root.hidden)return;
  const s=this.story,gap=Number.parseInt(s.selected,2),parameter=s.lastParameter;
  const key=JSON.stringify([gap,parameter,s.model.q.map((q,i)=>i===parameter?null:q),s.model.body]);
  this.root.style.setProperty('--cell-color',`var(--cell-${gap})`);
  if(key!==this.cacheKey){this.slice=parameterSlice(s.model.body,s.model.planks(),gap,parameter,s.model.q[parameter]);this.cacheKey=key;this.draw();}
  this.updatePoint();
  rootText(this.root,'.gap-plot-description',`${['Position','Relative width','Angle'][parameter%3]} of plank ${Math.floor(parameter/3)+1}. ${parameter%3===2?`Rational in ${s.formulas[gap].symbol} = tan((${parameterSymbol(parameter)}${s.formulas[gap].anchor?' − π':''})/2), with angles in radians.`:'Quadratic pieces, with angles fixed.'}`);
  const heading=this.root.querySelector('h2'),title=`<math>${mathSub('g',gap)}<mo>(</mo>${mathSub(['x','w','θ'][parameter%3],Math.floor(parameter/3)+1)}<mo>)</mo></math>`;
  if(heading.innerHTML!==title)heading.innerHTML=title;
  const cell=s.cells[gap];
  const run=this.slice.runs.find(r=>s.model.q[parameter]>=r.lo&&s.model.q[parameter]<=r.hi),range=this.slice.range;
  const interval=run?`${parameter%3===2?'Approximate interval':'Interval'}: ${fixed(range[0]+run.lo*(range[1]-range[0]),4)} ≤ ${parameterSymbol(parameter)} ≤ ${fixed(range[0]+run.hi*(range[1]-range[0]),4)}${parameter%3===2?'°':''}. `:'';
  rootText(this.root,'.gap-piece-condition',interval+(parameter%3===2?`For finite ${s.formulas[gap].symbol} and a nonzero denominator. `:'')+pieceCondition(cell));
 }
 draw(){
  if(!this.slice||this.root.hidden||!this.host.clientWidth)return;
  const presentation=this.host.closest('.presentation-page'),font=presentation?parseFloat(getComputedStyle(this.host).fontSize):12;
  const {samples,range,parameter,gap,runs}=this.slice,w=presentation?this.host.clientWidth:Math.min(600,this.host.clientWidth),h=Math.max(200,Math.min(350*font/12,w*.62));
  this.left=5*font;this.right=w-1.5*font;this.top=28*font/12;this.bottom=h-4*font;
  const peak=Math.max(...samples.map(p=>p.y)),magnitude=10**Math.floor(Math.log10(peak||1)),step=[.2,.5,1,2].map(x=>x*magnitude).find(x=>Math.ceil(peak/x)<=5)||magnitude;
  this.yMax=peak?Math.min(1,Math.ceil(peak/step)*step):1;
  const x=t=>this.left+t*(this.right-this.left),y=value=>this.bottom-value/this.yMax*(this.bottom-this.top);
  this.svg.setAttribute('viewBox',`0 0 ${w} ${h}`);this.svg.replaceChildren();
  this.shade=svgElement('rect',{y:this.top,height:this.bottom-this.top,class:'gap-current-interval'},this.svg);
  for(let i=0;i<=4;i++){
   const value=this.yMax*i/4,py=y(value);
   svgElement('line',{x1:this.left,y1:py,x2:this.right,y2:py,class:'gap-chart-grid'},this.svg);
   svgElement('text',{x:this.left-10,y:py,dy:'.35em','text-anchor':'end',class:'gap-chart-tick'},this.svg).textContent=new Intl.NumberFormat('en',{style:'percent',maximumSignificantDigits:3}).format(value);
   const t=i/4,px=x(t),v=range[0]+t*(range[1]-range[0]);
   svgElement('line',{x1:px,y1:this.bottom,x2:px,y2:this.bottom+5,class:'gap-chart-axis'},this.svg);
   svgElement('text',{x:px,y:this.bottom+22*font/12,'text-anchor':'middle',class:'gap-chart-tick'},this.svg).textContent=fixed(v,this.slice.kind===2?0:2).replace(/\.00$/,'')+(this.slice.kind===2?'°':'');
  }
  for(const run of runs.slice(1))svgElement('line',{x1:x(run.lo),x2:x(run.lo),y1:this.top,y2:this.bottom,class:'gap-piece-boundary'},this.svg);
  svgElement('path',{d:`M${this.left},${this.top}V${this.bottom}H${this.right}`,class:'gap-chart-axis'},this.svg);
  svgElement('text',{x:this.left,y:17*font/12,class:'gap-chart-label'},this.svg).textContent=gapSymbol(gap);
  svgElement('text',{x:(this.left+this.right)/2,y:h-4,'text-anchor':'middle',class:'gap-chart-label',fill:plankColors[Math.floor(parameter/3)]},this.svg).textContent=parameterSymbol(parameter);
  this.path=(points,intervals=runs)=>this.slice.kind<2?intervals.map(r=>`M${x(r.lo)},${y(r.quadratic[0])}Q${x((r.lo+r.hi)/2)},${y(r.quadratic[1])} ${x(r.hi)},${y(r.quadratic[2])}`).join(''):points.map((p,i)=>`${i?'L':'M'}${x(p.t)},${y(p.y)}`).join('');
  svgElement('path',{d:this.path(samples),class:'gap-curve'},this.svg);
  this.currentCurve=svgElement('path',{class:'gap-curve gap-curve-current'},this.svg);
  this.guide=svgElement('line',{y2:this.bottom,class:'gap-current-guide'},this.svg);
  this.point=svgElement('circle',{r:5.5,class:'gap-plot-point'},this.svg);
  this.hit=svgElement('circle',{r:16,class:'gap-plot-hit'},this.svg);
 }
 updatePoint(){
  if(!this.slice||!this.point)return;
  const s=this.story,{parameter,gap,range,runs,samples}=this.slice,t=s.model.q[parameter],value=range[0]+t*(range[1]-range[0]),area=s.cells[gap].fraction;
  const x=this.left+t*(this.right-this.left),y=this.bottom-area/this.yMax*(this.bottom-this.top),run=runs.find(r=>t>=r.lo&&t<=r.hi)||runs.at(-1);
  this.shade.setAttribute('x',this.left+run.lo*(this.right-this.left));this.shade.setAttribute('width',(run.hi-run.lo)*(this.right-this.left));
  this.currentCurve.setAttribute('d',this.path(samples.filter(p=>p.t>=run.lo-1e-9&&p.t<=run.hi+1e-9),[run]));
  this.guide.setAttribute('x1',x);this.guide.setAttribute('x2',x);this.guide.setAttribute('y1',y);
  for(const node of [this.point,this.hit]){node.setAttribute('cx',x);node.setAttribute('cy',y);}
  const text=`${parameterSymbol(parameter)} = ${fixed(value,this.slice.kind===2?2:3)}${this.slice.kind===2?'°':''} · ${gapSymbol(gap)} = ${percentage(area)}`;
  for(const [name,v]of Object.entries({'aria-label':`Gap ${gap} area against ${['position','relative width','angle'][parameter%3]} of plank ${Math.floor(parameter/3)+1}`,'aria-valuemin':range[0],'aria-valuemax':range[1],'aria-valuenow':value,'aria-valuetext':text}))this.svg.setAttribute(name,v);
 }
}
function rootText(root,selector,text){setText(root.querySelector(selector),text);}

class GapCellStory {
 constructor(root){
  this.root=root;this.model=new PlankModel('gaps');this.rows=[];this.selected=null;this.lastParameter=0;this.previousQ=this.model.q.slice();
  this.live=root.querySelector('.gap-live-values');this.details=root.querySelector('.gap-formula-details');this.plotPanel=root.querySelector('.gap-function-plot');
  this.diagram=new PlankDiagram(root.querySelector('.gap-diagram'),this.model,{cellColors:true,cellLabels:true});
  this.diagram.bindHints(root);
  const list=root.querySelector('.gap-equations');
  for(let i=0;i<8;i++){
   const code=i.toString(2).padStart(3,'0'),item=document.createElement('li'),button=document.createElement('button');
   button.type='button';button.className='gap-equation';button.dataset.gap=code;button.style.setProperty('--cell-color',`var(--cell-${i})`);
   button.innerHTML=`<span class="gap-equation-name">g<sub>${i}</sub><small>${code}</small></span><span class="gap-arguments"><span>(</span>${plankColors.map((color,j)=>`<span class="gap-input-triple" style="--axis-color:${color}"></span>${j<2?'<span class="gap-argument-separator">;</span>':''}`).join('')}<span>)</span></span><span class="gap-result"><span class="gap-approx">≈</span> <output></output></span>`;
   item.append(button);list.append(item);
   const row={code,item,button,triples:[...button.querySelectorAll('.gap-input-triple')],output:button.querySelector('output')};this.rows.push(row);
   button.addEventListener('pointerenter',()=>this.highlight(code));button.addEventListener('pointerleave',()=>this.highlight(this.selected));
   button.addEventListener('focus',()=>this.highlight(code));button.addEventListener('blur',()=>this.highlight(this.selected));
   button.setAttribute('aria-controls','gapFunctionPlot');
   button.addEventListener('click',()=>this.showPlot(i,button));
  }
  root.querySelector('.gap-reset').addEventListener('click',()=>{this.selected=null;this.lastParameter=0;this.previousQ=this.model.initial.slice();this.setPanel('values');this.model.reset();this.highlight(null);});
  const toggle=root.querySelector('.gap-formula-toggle'),details=root.querySelector('.gap-formula-details'),info=root.querySelector('.gap-info');
  const disclosures=new Map();
  for(const section of details.querySelectorAll('details')){
   const summary=section.querySelector(':scope > summary'),content=document.createElement('div');
   content.className='gap-disclosure-content';
   while(summary.nextSibling)content.append(summary.nextSibling);
   section.append(content);
   let animation=null,target=section.open;
   const setOpen=(open,animate=true)=>{
    const height=section.open?content.getBoundingClientRect().height:0;
    animation?.cancel();animation=null;target=open;
    if(!animate||matchMedia('(prefers-reduced-motion:reduce)').matches){section.open=open;content.style.overflow='';return;}
    section.open=true;
    const end=open?content.getBoundingClientRect().height:0;
    content.style.overflow='hidden';
    const running=animation=content.animate([{height:height+'px'},{height:end+'px'}],{duration:280,easing:'cubic-bezier(.22,.65,.3,1)',fill:'forwards'});
    running.onfinish=()=>{if(animation===running){section.open=open;running.cancel();animation=null;content.style.overflow='';}};
   };
   summary.addEventListener('click',event=>{event.preventDefault();setOpen(!(animation?target:section.open));});
   disclosures.set(section,setOpen);
  }
  this.infoButtons=[...root.querySelectorAll('.gap-info,.gap-formula-toggle')];
  let formulaTrigger=info;
  const showFormulas=(open,trigger=info,full=false)=>{
   if(open)formulaTrigger=trigger;
   this.setPanel(open?'formulas':'values');
   if(open){
    if(trigger===info)for(const setOpen of disclosures.values())setOpen(false,false);
    const complete=details.querySelector('.gap-complete-formula');if(full)disclosures.get(complete)(true,false);
    details.scrollTop=0;details.focus({preventScroll:!matchMedia('(max-width:700px)').matches});
    if(full)requestAnimationFrame(()=>complete.scrollIntoView({block:'nearest'}));
   }
   else formulaTrigger.focus({preventScroll:true});
  };
  this.showFormulas=showFormulas;
  info.addEventListener('click',()=>showFormulas(details.hidden,info));
  toggle?.addEventListener('click',()=>showFormulas(true,toggle));
  root.querySelector('.gap-formulas-close').addEventListener('click',()=>showFormulas(false));
  details.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();showFormulas(false);}});
  const fullEquations=root.querySelector('.gap-full-equations');
  if(fullEquations)for(let i=0;i<8;i++){
   const line=document.createElement('div'),bits=i.toString(2).padStart(3,'0');line.className='gap-math';
   line.innerHTML=`<math display="block"><mrow>${mathSub('g',i)}<mo>(</mo><mi>q</mi><mo>)</mo><mo>=</mo><mi>F</mi><mo>(</mo>${[0,1,2].map(j=>`<msubsup style="color:${plankColors[j]}"><mi>P</mi><mn>${j+1}</mn><mn>${bits[j]}</mn></msubsup>`).join('<mo>,</mo>')}<mo>)</mo></mrow></math>`;
   fullEquations.append(line);
  }
  const cases=root.querySelector('.gap-case-formulas');
  for(let i=0;i<8;i++){
   const line=document.createElement('div'),expression=document.createElement('div'),condition=document.createElement('p');line.style.setProperty('--cell-color',`var(--cell-${i})`);
   expression.className='gap-piece-expression';
   condition.className='gap-piece-condition';line.append(expression,condition);cases.append(line);Object.assign(this.rows[i],{pieceExpression:expression,condition});
  }
  this.plot=new GapFunctionPlot(this,this.plotPanel);
  root.querySelector('.gap-plot-close').addEventListener('click',()=>this.closePlot());
  this.plotPanel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();this.closePlot();}});
  this.model.addEventListener('change',()=>this.update());window.PlankWidgets.theme.addEventListener('change',()=>this.diagram.updateHover());this.update();
 }
 setPanel(panel){
  this.closePlot(false);
  this.live.hidden=panel!=='values';this.details.hidden=panel!=='formulas';
  for(const button of this.infoButtons)button.setAttribute('aria-expanded',String(panel==='formulas'));
  this.highlight(this.selected);
 }
 showPlot(index,trigger){
  const row=this.rows[index],code=row.code;
  if(!this.plotPanel.hidden&&this.selected===code&&!this.plotClosing){this.closePlot();return;}
  const reopening=this.plotClosing&&this.selected===code;
  const startHeight=reopening?this.plotPanel.getBoundingClientRect().height:0,startOpacity=reopening?getComputedStyle(this.plotPanel).opacity:0;
  this.plotAnimation?.cancel();this.plotAnimation=null;this.plotClosing=false;this.plotPanel.style.overflow="";
  this.plot.endDrag();this.plotTrigger=trigger||row.button;
  row.item.append(this.plotPanel);
  this.selected=code;this.plotPanel.hidden=false;this.plot.update();this.highlight(code);
  this.plotPanel.focus({preventScroll:true});
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
   const panel=this.plotPanel,height=panel.getBoundingClientRect().height;
   panel.style.overflow='hidden';
   const animation=this.plotAnimation=panel.animate([{height:startHeight+'px',opacity:startOpacity},{height:height+'px',opacity:1}],{duration:280,easing:'cubic-bezier(.22,.65,.3,1)'});
   animation.onfinish=()=>{if(this.plotAnimation===animation){this.plotAnimation=null;panel.style.overflow='';}};
  }
 }
 closePlot(restoreFocus=true){
  const panel=this.plotPanel,height=panel.getBoundingClientRect().height,opacity=getComputedStyle(panel).opacity;
  this.plotAnimation?.cancel();this.plotAnimation=null;
  this.plot?.endDrag();
  if(restoreFocus)this.plotTrigger?.focus({preventScroll:true});
  const finish=()=>{panel.hidden=true;panel.style.overflow='';this.plotAnimation=null;this.plotClosing=false;this.selected=null;this.highlight(null);};
  if(panel.hidden||!restoreFocus||matchMedia('(prefers-reduced-motion:reduce)').matches){finish();return;}
  this.plotClosing=true;panel.style.overflow='hidden';
  const style=getComputedStyle(panel);
  const animation=this.plotAnimation=panel.animate([
   {height:height+'px',opacity,paddingTop:style.paddingTop,paddingBottom:style.paddingBottom,marginBottom:style.marginBottom},
   {height:'0px',opacity:0,paddingTop:'0px',paddingBottom:'0px',marginBottom:'0px'}
  ],{duration:280,easing:'cubic-bezier(.22,.65,.3,1)',fill:'forwards'});
  animation.onfinish=()=>{if(this.plotAnimation===animation){finish();animation.cancel();}};
 }

 update(){
  this.root.querySelector('.gap-reset').hidden=!this.model.changed;
  const changed=this.model.q.flatMap((q,i)=>Math.abs(q-this.previousQ[i])>1e-12?[i]:[]),active=(this.model.active||[]).filter(i=>changed.includes(i));
  if(changed.length)this.lastParameter=(active.length?active:changed).at(-1);
  this.previousQ=this.model.q.slice();
  const {body,planks}=this.diagram.frame;
  this.cells=evaluate(body,planks);
  const bodyKey=JSON.stringify(body);
  if(this.coordinateBodyKey!==bodyKey){
   this.coordinateBodyKey=bodyKey;
   const fraction=x=>{for(let d=1;d<=5000;d++){const n=Math.round(x*d);if(Math.abs(x-n/d)<1e-11)return (d===1?String(n):`${n}/${d}`).replace('-', '−');}return x.toPrecision(9);};
   const vertices=body.map((v,i)=>`v${subscripts[i]} = (${v.map(x=>fraction(x/coordinateScale)).join(', ')})`).join('; ');
   rootText(this.root,'.gap-coordinate-note',`For this triangle: ${vertices}; |K| = ${fraction(G.measure(body).area/(coordinateScale*coordinateScale))}.`);
  }
  this.formulas=this.cells.map(cell=>sliceFormula(body,planks,cell,this.lastParameter));
  this.inputs=planks.map(p=>[p.offset/coordinateScale,p.rw,p.angle*180/Math.PI]);
  const triples=this.inputs.map(p=>`${fixed(p[0],3)}, ${fixed(p[1],3)}, ${fixed(p[2],2)}°`);
  for(let i=0;i<8;i++){
   const row=this.rows[i],cell=this.cells[i];
   if(row.sliceExpression){
    const math=sliceFormulaMath(this.formulas[i],i);if(row.sliceExpression.innerHTML!==math)row.sliceExpression.innerHTML=math;
    row.button.classList.toggle('has-stacked-formula',this.formulas[i].denominator.length>1);
   }
   row.triples.forEach((node,j)=>{setText(node,triples[j]);node.title=`x${subscripts[j]} = ${this.inputs[j][0].toPrecision(12)}, w${subscripts[j]} = ${this.inputs[j][1].toPrecision(12)}, θ${subscripts[j]} = ${this.inputs[j][2].toPrecision(12)}°`;});
   setText(row.output,percentage(cell.fraction));row.output.title=cell.fraction.toPrecision(12)+' of the triangle’s area';
   row.button.classList.toggle('is-empty',cell.fraction===0);
   row.button.setAttribute('aria-label',`Gap ${i}, sides ${cell.code}: ${percentage(cell.fraction)} of the triangle. Expand formula and graph.`);
   const expression=pieceMath(cell);if(row.pieceExpression.innerHTML!==expression)row.pieceExpression.innerHTML=expression;
   setText(row.condition,pieceCondition(cell));
  }
  this.onSliceUpdate?.();
  this.highlight(this.selected);
  this.plot.update();
 }
 highlight(code){
  this.diagram.highlightCell(code);
  for(const row of this.rows){row.button.classList.toggle('is-selected',row.code===code);row.button.setAttribute('aria-pressed',String(row.code===this.selected));row.button.setAttribute('aria-expanded',String(!this.plotPanel.hidden&&row.code===this.selected));}
 }
}

window.PlankWidgets.GapCellStory=GapCellStory;
window.PlankGapEquations={evaluate,pieceMath,pieceValue,parameterSlice,sliceFormula,sliceFormulaMath,boundaryArea,coordinateScale};
})();
