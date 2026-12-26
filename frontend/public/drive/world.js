// The drive: a city expressway from morning, through the night, to the next morning.
(()=>{
const $=i=>document.getElementById(i), root=document.documentElement;
let R;
try{R=new THREE.WebGLRenderer({canvas:$('sky'),antialias:true,powerPreference:'high-performance'})}catch(e){root.classList.add('flat');return}
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const V=THREE.Vector3, C=h=>new THREE.Color(h), mix=(a,b,t)=>a+(b-a)*t, cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), sm=x=>{x=cl(x);return x*x*(3-2*x)};
R.outputEncoding=THREE.sRGBEncoding;
let dpr=Math.min(devicePixelRatio||1,1.75);R.setPixelRatio(dpr);
const S=new THREE.Scene(), cam=new THREE.PerspectiveCamera(50,1,.3,6000);
S.fog=new THREE.Fog(0x0a1628,40,520);

// Random and noise
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const h2=(x,y)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)};
const ns=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=sm(x-i),v=sm(y-j);return mix(mix(h2(i,j),h2(i+1,j),u),mix(h2(i,j+1),h2(i+1,j+1),u),v)};
const fbm=(x,y,o=4)=>{let a=.5,t=0;while(o--){t+=a*ns(x,y);x=x*2.03+9;y=y*2.03+5;a*=.5}return t};
const ridge=(x,y,o=6)=>{let a=.55,t=0,w=1;while(o--){let n=1-Math.abs(ns(x,y)*2-1);n*=n*w;w=cl(n*1.8);t+=a*n;x=x*2.07+3;y=y*2.07+7;a*=.5}return t};

// The road. s is metres driven, c is metres right of the centre line.
const GAP=135, LEN=GAP*12+260;
const rx=s=>17*Math.sin(s*.0055)+6*Math.sin(s*.0131+1), ry=s=>2.2*Math.sin(s*.0052);
const at=(s,c=0,y=0)=>{const d=(rx(s+1)-rx(s-1))/2,l=Math.hypot(d,1);return new V(rx(s)+c/l,ry(s)+y,-s+c*d/l)};
const cv=(w,h,f)=>{const k=document.createElement('canvas');k.width=w;k.height=h;f(k.getContext('2d'),w,h);const t=new THREE.CanvasTexture(k);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t};
function ribbon(c0,c1,y0,y1,from,to,step,vlen,mat){
  const p=[],uv=[],ix=[];let n=0;
  for(let s=from;s<=to;s+=step,n++){for(const[c,y,u]of[[c0,y0,0],[c1,y1,1]]){const q=at(s,c,y);p.push(q.x,q.y,q.z);uv.push(u,s/vlen)}
    if(n)ix.push(2*n-2,2*n-1,2*n,2*n-1,2*n+1,2*n)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
  const m=new THREE.Mesh(g,mat);S.add(m);return m}
const roadT=cv(512,1024,(x,w,h)=>{x.fillStyle='#3a3c40';x.fillRect(0,0,w,h);
  for(let i=0;i<26000;i++){const g=40+rnd()*50|0;x.fillStyle=`rgba(${g},${g},${g+3},.5)`;x.fillRect(rnd()*w,rnd()*h,2,2)}
  x.fillStyle='#0002';for(const q of[.14,.33,.61,.8]){x.fillRect(q*w,0,34,h)}
  x.fillStyle='#e9e6dc';x.fillRect(18,0,9,h);x.fillRect(w-27,0,9,h);x.fillStyle='#ffd23c';x.fillRect(w/2-5,0,10,h*.42)});
roadT.wrapS=roadT.wrapT=THREE.RepeatWrapping;
const DS=THREE.DoubleSide;
ribbon(-5.6,5.6,.04,.04,-80,LEN+420,4,14,new THREE.MeshPhongMaterial({map:roadT,shininess:22,specular:0x222830,side:DS}));
const steel=new THREE.MeshPhongMaterial({color:0x9aa2a8,shininess:60,side:DS});
for(const c of[-7.2,7.2]){ribbon(c,c*1.012,.42,.6,-80,LEN+420,5,10,steel);ribbon(c*1.012,c,.6,.8,-80,LEN+420,5,10,steel)}

// Ground, rising into hills away from the road
{const W=[];for(let i=-26;i<=26;i++)W.push(Math.sign(i)*(Math.abs(i)<5?Math.abs(i)*2.2:11+Math.pow(Math.abs(i)-5,1.75)*1.25));
 const p=[],col=[],ix=[],n=W.length;let r=0;const a=C(0x4a5a3a),b=C(0x77735f),q=new THREE.Color();
 for(let s=-100;s<=LEN+500;s+=9,r++){W.forEach((c,i)=>{const d=cl((Math.abs(c)-12)/110),f=fbm(s*.018,c*.018+20);
   const flat=.12+.5*(1-sm(s/320)), v=at(s,c,-.12+(d*d*75*f+Math.pow(d,.8)*9*(f-.35)+fbm(s*.2,c*.2,2)*.5*cl((Math.abs(c)-7)/6))*flat);
   p.push(v.x,v.y,v.z);q.copy(a).lerp(b,cl(fbm(s*.05,c*.05,3)*1.5-.2));q.multiplyScalar(.6+.7*h2(s,i));col.push(q.r,q.g,q.b);
   if(r&&i){const k=r*n+i;ix.push(k-n-1,k-n,k-1,k-n,k,k-1)}})}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(ix);g.computeVertexNormals();
 S.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:DS})))}

// Sky and mountains travel with the driver
const U={top:{value:C(0)},mid:{value:C(0)},hor:{value:C(0)},sun:{value:0},star:{value:0},day:{value:0},time:{value:0},night:{value:0},dir:{value:new V(.42,.05,-1).normalize()}};
const far=new THREE.Group();S.add(far);
far.add(new THREE.Mesh(new THREE.SphereGeometry(4500,32,20),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:U,
 vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 d;uniform vec3 top,mid,hor,dir;uniform float sun,star,time;
 float h(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.71)))*43758.55);}
 void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,mid,smoothstep(0.,.2,y));c=mix(c,top,smoothstep(.14,.6,y));
 float a=max(dot(v,dir),0.);c+=sun*(vec3(1.,.55,.2)*pow(a,14.)*.5+vec3(1.,.8,.45)*pow(a,160.)*.7+vec3(1.,.95,.8)*smoothstep(.99955,.9997,a));
 vec3 q=v*230.;vec3 id=floor(q);float n=h(id);float r=length(fract(q)-.5);c+=star*step(.9965,n)*smoothstep(.34,.0,r)*(.65+.35*sin(time*2.+n*900.))*smoothstep(.03,.25,y);
 gl_FragColor=vec4(c,1.);
 #include <encodings_fragment>
 }`})));
function range(r0,r1,hgt,snow,off,haze){
  const A=230,B=26,g=new THREE.BufferGeometry(),p=[],hh=[],ix=[];
  for(let j=0;j<=B;j++)for(let i=0;i<=A;i++){const a=-2.15+4.3*i/A,t=j/B,r=mix(r0,r1,t),x=Math.sin(a)*r,z=-Math.cos(a)*r;
    const env=Math.sin(Math.PI*cl(t*.98+.01)),y=hgt*env*(.22+ridge(x*.0011+off,z*.0011+off))-30;p.push(x,y,z);hh.push(y/hgt);
    if(i&&j){const k=j*(A+1)+i;ix.push(k-A-2,k-A-1,k-1,k-A-1,k,k-1)}}
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('hh',new THREE.Float32BufferAttribute(hh,1));g.setIndex(ix);g.computeVertexNormals();
  far.add(new THREE.Mesh(g,new THREE.ShaderMaterial({side:DS,uniforms:Object.assign({snow:{value:snow},haze:{value:haze}},U),
  vertexShader:'attribute float hh;varying float y;varying vec3 n,w;void main(){y=hh;n=normal;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying float y;varying vec3 n,w;uniform vec3 hor,mid,dir;uniform float snow,haze,day,sun;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float a=.5,t=0.;for(int i=0;i<4;i++){t+=a*ns(p);p=p*2.1+7.;a*=.5;}return t;}
  void main(){vec3 m=normalize(n);if(m.y<0.)m=-m;vec2 q=vec2(atan(w.x,-w.z)*1500.,w.y);
  float e=fb(q*.02),k=fb(q*.02+vec2(.35,.0)),k2=fb(q*.02+vec2(0.,.35));m=normalize(m+vec3(e-k,.0,e-k2)*2.6);float l=max(dot(m,normalize(vec3(.75,.5,.35))),0.);
  float s=snow*smoothstep(.34,.5,y+m.y*.3-.2+(e-.5)*.3);vec3 c=mix(vec3(.07,.085,.08),vec3(.8,.86,.95),s)*(.16+1.05*l)*(.75+.5*e);
  c*=mix(vec3(.12,.17,.28),mix(vec3(1.),vec3(1.25,.86,.62),sun),day);
  c=mix(c,mix(hor,mid,.35)*.8,haze+(1.-haze)*(1.-smoothstep(-.05,.3,y))*.75);gl_FragColor=vec4(c,1.);
  #include <encodings_fragment>
  }`})))}
range(2300,4100,820,1,3.1,.42);

// Lights
const amb=new THREE.HemisphereLight(0xffffff,0x443c30,.5), sunL=new THREE.DirectionalLight(0xffc890,.6);sunL.position.set(60,40,-90);S.add(amb,sunL);
const head=new THREE.SpotLight(0xfff0d0,2,130,.52,.75,1.1);S.add(head,head.target);
const glowT=cv(128,128,(x)=>{const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#fff');g.addColorStop(.12,'#fffc');g.addColorStop(.35,'#fff3');g.addColorStop(1,'#fff0');x.fillStyle=g;x.fillRect(0,0,128,128)});
const spr=(c,k,o=1)=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:c,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:o}));s.scale.set(k,k,1);return s};
const pts=(list,c,k)=>{const g=new THREE.BufferGeometry().setFromPoints(list),m=new THREE.PointsMaterial({map:glowT,color:c,size:k,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true});S.add(new THREE.Points(g,m));return m};
{const l=[],r=[],e=[];for(let s=0;s<LEN+300;s+=16){l.push(at(s,-7.1,.95));r.push(at(s,7.1,.95));e.push(at(s+3,0,.1))}
 pts(l,0xff5a3a,.8);pts(r,0xffd060,.8);pts(e,0xffc850,.5)}
const town=[],cold=[];for(let i=0;i<1500;i++){const k=Math.pow(rnd(),.55),s=k*(LEN+480),c=(rnd()<.5?-1:1)*(34+rnd()*170);(rnd()<.7?town:cold).push(at(s,c,4+rnd()*26*(1-k*.6)))}
const night=[pts(town,0xffb45e,2.6),pts(cold,0xcfe2ff,2.2)];
// Street lamps on the way into Mohali
const pole=new THREE.MeshLambertMaterial({color:0x565c62});
{const from=30,n=Math.floor((LEN+200-from)/40),P=new THREE.InstancedMesh(new THREE.CylinderGeometry(.09,.15,9,6),pole,n),A=new THREE.InstancedMesh(new THREE.BoxGeometry(2.6,.12,.2),pole,n),L=[],m=new THREE.Matrix4();
 const poolM=new THREE.MeshBasicMaterial({map:glowT,color:0xffc98a,opacity:.34,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}),pg=new THREE.PlaneGeometry(17,17).rotateX(-Math.PI/2);
 for(let i=0;i<n;i++){const s=from+i*40,k=i%2?1:-1;{const j=Math.round((s+14)/GAP)-1,e=document.querySelectorAll('.stop')[j],S0=(j+1)*GAP;if(e&&s>S0-40&&s<S0+6&&k===(e.classList.contains('r')?-1:1)){m.setPosition(0,-500,0);P.setMatrixAt(i,m);A.setMatrixAt(i,m);continue}}const a=at(s,k*8.4,4.5);m.setPosition(a);P.setMatrixAt(i,m);const b=at(s,k*7.2,9);m.setPosition(b);A.setMatrixAt(i,m);L.push(at(s,k*6.1,8.85));const q=new THREE.Mesh(pg,poolM);q.position.copy(at(s,k*4.2,.09));S.add(q)}
 S.add(P,A);night.push(pts(L,0xffd49a,5),poolM)}

// The city: tower blocks with windows that light up after dark
{const n=520,g=new THREE.BoxGeometry(1,1,1).translate(0,.5,0),mat=new THREE.ShaderMaterial({uniforms:U,
  vertexShader:`varying vec3 q,n,w;varying float id;varying vec3 sc;void main(){vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));q=position*sc;n=normalize(mat3(instanceMatrix)*(normal/sc/sc));id=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);vec4 m=modelViewMatrix*p;gl_Position=projectionMatrix*m;}`,
  fragmentShader:`varying vec3 q,n,w,sc;varying float id;uniform vec3 hor,mid;uniform float night,day,sun;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  void main(){vec3 a=abs(n);float glass=step(.62,id);
  vec3 wall=mix(mix(vec3(.62,.55,.45),vec3(.42,.46,.52),step(.3,id)),vec3(.12,.2,.3),glass);
  float l=.42+.58*max(dot(n,normalize(vec3(.6,.5,.5))),0.);vec3 c=wall*l;float g=0.;
  if(a.y<.5){float u=(a.x>a.z?q.z+sc.z*.5:q.x+sc.x*.5);vec2 z=vec2(u/3.1,q.y/3.5),i=floor(z),f=fract(z);
   float win=step(.16,f.x)*step(f.x,mix(.76,.93,glass))*step(.24,f.y)*step(f.y,mix(.78,.9,glass));
   float k=h(i+id*91.);vec3 sky=mix(mid,hor,.4)*(.3+.5*k);c=mix(c,mix(wall*.35,sky,.65),win*.85);
   g=win*step(.56,h(i*1.7+id*37.))*(.45+.55*k);c*=mix(1.,.1,night);
   vec3 warm=mix(vec3(1.,.74,.38),vec3(.72,.86,1.),step(.78,h(i+3.)));c+=warm*g*night*.95;
   c+=vec3(1.,.75,.05)*step(sc.y-.7,q.y)*step(.88,id)*night;}
  else c*=mix(.8,.1,night);
  float d=length(w-cameraPosition);c=mix(c,mix(hor,mid,.4)*.82,smoothstep(120.,900.,d)*.86);
  gl_FragColor=vec4(c,1.);
  #include <encodings_fragment>
  }`});
 const B=new THREE.InstancedMesh(g,mat,n),o=new THREE.Object3D();B.frustumCulled=false;
 for(let i=0;i<n;i++){const s=rnd()*(LEN+520)-20,side=rnd()<.5?-1:1,row=rnd(),c=side*(50+row*150),big=.55+.45*Math.sin(Math.PI*cl(s/(LEN+300))),p=at(s,c,-3);
  o.position.copy(p);o.rotation.y=(rnd()-.5)*.3;o.scale.set(11+rnd()*15,(9+Math.pow(rnd(),2.2)*78)*big*(.6+row*.75),11+rnd()*15);o.updateMatrix();B.setMatrixAt(i,o.matrix)}
 S.add(B)}

// Hoardings whose slats turn to show the next screen
const stops=[...document.querySelectorAll('.stop')], boards=[], dim=[], walls={};
const F='Poppins,"Segoe UI",Arial,sans-serif', NAVY='#0b1733', YEL='#ffc107';
const lamp=new THREE.MeshBasicMaterial({color:0xfff2d0}), frameM=new THREE.MeshLambertMaterial({color:0x1b2a50});
const box=(w,h,d,m,x,y,z,g)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);b.position.set(x,y,z);g.add(b);return b};
const LAT=13, W0=15.5;
const pic=n=>{const t=new THREE.Texture(),e=new Image();t.anisotropy=8;t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;e.onload=()=>{t.image=e;t.needsUpdate=true};e.src=PHOTOS[n];t.pic=e;return t};
const raw=(w,h,f)=>{const k=document.createElement('canvas');k.width=w;k.height=h;const t=new THREE.CanvasTexture(k);t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;t.anisotropy=8;t.draw=()=>{f(k.getContext('2d'),w,h);t.needsUpdate=true};t.draw();return t};
const slatMat=(A)=>new THREE.ShaderMaterial({uniforms:{A:{value:A},B:{value:A},p:{value:0}},
  vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 u;uniform sampler2D A,B;uniform float p;void main(){float N=26.,i=floor(u.x*N),f=fract(u.x*N)-.5;
  float t=clamp(p*1.7-i/N*.7,0.,1.);t=t*t*(3.-2.*t);float c=cos(t*3.14159);float a=abs(c);vec4 k=vec4(.03,.05,.1,1.);
  if(abs(f)<a*.5){vec2 v=vec2((i+.5+f/max(a,.02))/N,u.y);k=c>0.?texture2D(A,v):texture2D(B,v);k.rgb*=.45+.55*a;}gl_FragColor=vec4(k.rgb,1.);}`});
function hoarding(i,tex,w=W0,h=w/1.6){
  const s=(i+1)*GAP,side=stops[i].classList.contains('r')?-1:1,g=new THREE.Group(),y=h/2+3.4;
  g.position.copy(at(s,side*LAT));const f=at(s-26,-2.6);g.rotation.y=Math.atan2(f.x-g.position.x,f.z-g.position.z);
  for(const x of[-w*.3,w*.3])box(.46,y+h*.3,.46,pole,x,(y+h*.3)/2-1,-.5,g);
  box(w+.7,h+.7,.4,frameM,0,y,-.24,g);box(w+.7,.12,1.3,pole,0,y-h/2-.6,.4,g);
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),slatMat(tex[0]));m.position.set(0,y,.03);g.add(m);
  for(const x of[-w*.36,-w*.12,w*.12,w*.36]){box(.5,.16,.3,lamp,x,y-h/2-.42,.95,g);const q=spr(0xffe6b0,3,.45);q.position.set(x,y-h/2-.35,1.1);g.add(q);night.push(q.material)}
  S.add(g);g.updateMatrixWorld();boards[i]={s,w:w+1,p:g.localToWorld(new V(0,y,0))};
  walls[i]={u:m.material.uniforms,tex,k:0,to:-1,t:0,hold:false};return g}
function turn(i,k){const b=walls[i];if(!b||k===b.k&&b.to<0||k===b.to)return;if(b.to>=0){b.k=b.to;b.u.A.value=b.tex[b.k]}b.to=k;b.u.B.value=b.tex[k];b.u.p.value=0}
addEventListener('slide',e=>{const d=e.detail;if(d.user){if(walls[d.stop])walls[d.stop].hold=true;turn(d.stop,d.k)}});
function flip(now,dt){for(const i in walls){const b=walls[i];
  if(b.to>=0){b.u.p.value=still?1:Math.min(1,b.u.p.value+dt/1.15);if(b.u.p.value>=1){b.k=b.to;b.to=-1;b.u.A.value=b.tex[b.k];b.u.p.value=0}}
  else if(!still&&+i===idx&&wa>.6&&!b.hold&&b.tex.length>1){b.t+=dt;if(b.t>5){b.t=0;const k=(b.k+1)%b.tex.length;turn(+i,k);dispatchEvent(new CustomEvent('slide',{detail:{stop:+i,k}}))}}}}

// Boards drawn live
const text=(x,s,X,Y,z,max,col,w=800,al='left')=>{x.textAlign=al;x.fillStyle=col;do x.font=`${w} ${z}px ${F}`;while(x.measureText(s).width>max&&(z-=2));x.fillText(s,X,Y)};
const need=n=>{const e=new Image();e.src=PHOTOS[n];return e}, shots={thar:need('thar'),nexon:need('nexon'),vitara:need('vitara'),scorpio:need('scorpio'),logo:need('logo')};
const cover=(x,e,X,Y,w,h)=>{if(!e.width)return;const k=Math.max(w/e.width,h/e.height),a=w/k,b=h/k;x.drawImage(e,(e.width-a)/2,(e.height-b)/2,a,b,X,Y,w,h)};
const priceT=raw(1280,800,(x)=>{const b=BOARD.price;x.fillStyle=NAVY;x.fillRect(0,0,1280,800);if(!b)return;
  const cx=640,cy=520,R=360,col={'Great deal':'#25c08c','Fair price':'#4f8dff','Overpriced':'#ff7a3d'}[b.deal];x.lineCap='butt';
  const ang=v=>Math.PI*(1+cl((v/b.e-.7)/.6));[[.7,.9,'#25c08c'],[.9,1.12,'#4f8dff'],[1.12,1.3,'#ff7a3d']].forEach(([p,q,c])=>{x.strokeStyle=c;x.lineWidth=64;x.beginPath();x.arc(cx,cy,R,ang(b.e*p)+.012,ang(b.e*q)-.012);x.stroke()});
  const a=ang(b.ask);x.strokeStyle='#fff';x.lineWidth=14;x.lineCap='round';x.beginPath();x.moveTo(cx+Math.cos(a)*215,cy+Math.sin(a)*215);x.lineTo(cx+Math.cos(a)*(R+44),cy+Math.sin(a)*(R+44));x.stroke();
  text(x,b.text,cx,470,112,440,'#fff',800,'center');text(x,'fair value',cx,530,44,400,'#bcc6de',600,'center');
  text(x,b.name+', '+b.km,cx,640,60,1180,'#fff',700,'center');text(x,b.deal,cx,744,84,900,col,800,'center');text(x,'AI price check',cx,72,46,800,YEL,700,'center')});
addEventListener('price',priceT.draw);
const aucT=raw(1280,800,x=>{const a=BOARD.auction||{};x.fillStyle='#070b16';x.fillRect(0,0,1280,800);cover(x,shots.thar,0,0,1280,560);const g=x.createLinearGradient(0,300,0,570);g.addColorStop(0,'#070b1600');g.addColorStop(1,'#070b16');x.fillStyle=g;x.fillRect(0,290,1280,280);
  x.fillStyle='#d3281e';x.beginPath();x.rect(48,44,170,70);x.fill();text(x,'Live',133,95,46,150,'#fff',700,'center');
  x.fillStyle='#070b16d9';x.fillRect(820,40,412,176);text(x,a.time||'',1026,176,138,380,YEL,800,'center');
  text(x,'2023 Mahindra Thar',50,590,50,700,'#fff',700);text(x,a.bid||'',46,738,150,760,'#fff',800);
  text(x,(a.lead||'')+(a.time==='SOLD'?' won':a.lead==='You'?' are winning':' is winning'),1232,592,56,500,a.lead==='You'?'#4be08a':'#ff8a70',700,'right')});
addEventListener('auction',aucT.draw);
const revT=raw(1280,800,x=>{const b=BOARD.review;x.fillStyle='#eef1f7';x.fillRect(0,0,1280,800);if(!b)return;cover(x,shots[b.p],0,0,1280,610);x.fillStyle=NAVY;x.fillRect(0,600,1280,200);
  text(x,b.t,48,690,62,1184,'#fff',700);text(x,b.stamp?'Decision recorded':'Waiting for review',48,760,42,900,YEL,600);
  if(b.stamp){const ok=b.stamp==='Approved',c=ok?'#0a9a6d':'#d3281e';x.save();x.translate(640,300);x.rotate(-.13);x.fillStyle='#ffffffe6';x.fillRect(-400,-105,800,210);x.strokeStyle=c;x.lineWidth=16;x.strokeRect(-384,-89,768,178);text(x,b.stamp,0,50,140,700,c,800,'center');x.restore()}});
addEventListener('review',revT.draw);
const certT=raw(1280,800,x=>{x.fillStyle='#fff';x.fillRect(0,0,1280,800);x.fillStyle='#08795a';x.fillRect(0,0,1280,190);text(x,'CarVypaar Certified',50,124,82,820,'#fff');text(x,'92/100',1230,124,82,330,'#fff',800,'right');
  ['Engine','Gearbox','Brakes','Suspension','Tyres','Body and paint','Interior','Electricals','Documents'].forEach((n,i)=>{const X=50+(i%2)*600,Y=282+Math.floor(i/2)*104;text(x,n,X,Y,46,360,NAVY,600);text(x,i===4?'Fair':'Good',X+560,Y,46,160,i===4?'#a86400':'#08795a',700,'right');x.fillStyle='#d9deea';x.fillRect(X,Y+28,560,3)});
  text(x,'Sample report',650,698,46,560,'#4c5872',600)});
const endT=raw(1280,800,x=>{x.fillStyle=NAVY;x.fillRect(0,0,1280,800);x.fillStyle=YEL;x.fillRect(0,600,1280,200);const e=shots.logo;if(e.width)x.drawImage(e,90,190,1100,1100*e.height/e.width);text(x,'carvypaar.vercel.app',640,728,92,1160,NAVY,800,'center')});
const redraw=[priceT.draw,aucT.draw,revT.draw,certT.draw,endT.draw];Object.values(shots).forEach(e=>e.onload=()=>redraw.forEach(f=>f()));

hoarding(0,['home'].map(pic));hoarding(1,['cars','car','guide'].map(pic));hoarding(2,[priceT]);hoarding(3,[pic('sell')]);
hoarding(4,[aucT]);hoarding(5,['showroom','dealer','dealer1','bulk','team'].map(pic));hoarding(6,[revT,pic('admin'),pic('insights')]);
hoarding(7,['offers','drives','wallet'].map(pic));hoarding(8,[certT]);hoarding(11,[endT]);

// The welcome arch, and overhead signs for the technology
function gantry(s,label,arch){
  const g=new THREE.Group(),H=arch?13:11;g.position.copy(at(s));g.rotation.y=Math.atan2(at(s-20).x-g.position.x,20);
  for(const x of[-8.8,8.8])box(arch?1.1:.4,H,arch?1.1:.4,arch?frameM:pole,x,H/2,0,g);box(18.6,.4,.4,pole,0,H-.3,0,g);box(18.6,.4,.4,pole,0,H-4.6,0,g);
  const t=raw(1600,460,x=>{x.fillStyle=arch?NAVY:'#0f5a3c';x.fillRect(0,0,1600,460);if(arch){const e=shots.logo;if(e.width)x.drawImage(e,110,80,1380,1380*e.height/e.width)}else{x.strokeStyle='#fff';x.lineWidth=12;x.strokeRect(18,18,1564,424);x.textBaseline='middle';text(x,label,800,238,230,1420,'#fff',700,'center');x.textBaseline='alphabetic'}});redraw.push(t.draw);
  const m=new THREE.Mesh(new THREE.PlaneGeometry(15,4.3),slatMat(t));m.position.set(0,H-2.5,.35);g.add(m);S.add(g)}
gantry(GAP*1.42,'',true);
{const s=11*GAP;['Next.js','FastAPI','PostgreSQL'].forEach((n,i)=>gantry(s-GAP*.66+i*31-6,n));gantry(s,'Python + React');boards[10]={s,w:17,p:at(s,0,8.4)}}

// A lit showroom full of real cars, just past the dealer hoarding
{const s=6*GAP+34,g=new THREE.Group();g.position.copy(at(s,-27));const f=at(s-40,-2);g.rotation.y=Math.atan2(f.x-g.position.x,f.z-g.position.z);
 box(34,.5,16,pole,0,.1,-6,g);box(34,1.5,16,frameM,0,8.6,-6,g);box(34,8,.4,new THREE.MeshLambertMaterial({color:0xdfe5ef,emissive:0x59606e}),0,4.2,-13.6,g);for(const x of[-16.8,-5.6,5.6,16.8])box(.4,8,.4,frameM,x,4.2,1.8,g);
 ['fronx','safari','baleno'].forEach((n,i)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(10.4,6.5),slatMat(pic(n)));m.position.set((i-1)*11.2,4.4,1);g.add(m)});
 const t=raw(1600,120,x=>{x.fillStyle=YEL;x.fillRect(0,0,1600,120);text(x,'Verified dealer showroom',800,86,84,1500,NAVY,800,'center')});redraw.push(t.draw);const m=new THREE.Mesh(new THREE.PlaneGeometry(33.4,1.5),slatMat(t));m.position.set(0,8.6,2.05);g.add(m);
 for(const x of[-11,0,11]){const q=spr(0xfff0d0,9,.35);q.position.set(x,7.4,2.4);g.add(q);night.push(q.material)}S.add(g)}

// Three giant phones
{const i=9,s=(i+1)*GAP,g=new THREE.Group(),h=11.4,w=h*390/800;g.position.copy(at(s,-LAT));const f=at(s-26,-2.6);g.rotation.y=Math.atan2(f.x-g.position.x,f.z-g.position.z);
 const R1=(a,b,r)=>{const p=new THREE.Shape();p.moveTo(-a/2+r,-b/2);p.lineTo(a/2-r,-b/2);p.quadraticCurveTo(a/2,-b/2,a/2,-b/2+r);p.lineTo(a/2,b/2-r);p.quadraticCurveTo(a/2,b/2,a/2-r,b/2);p.lineTo(-a/2+r,b/2);p.quadraticCurveTo(-a/2,b/2,-a/2,b/2-r);p.lineTo(-a/2,-b/2+r);p.quadraticCurveTo(-a/2,-b/2,-a/2+r,-b/2);return p};
 ['p1','p2','p3'].forEach((n,k)=>{const y=7+(k===1?1.1:0),x=(k-1)*6.3,b=new THREE.Mesh(new THREE.ExtrudeGeometry(R1(w+.5,h+.5,.85),{depth:.5,bevelEnabled:true,bevelSize:.08,bevelThickness:.08,curveSegments:10}),new THREE.MeshPhongMaterial({color:0x10141f,shininess:80}));b.position.set(x,y,-.55);g.add(b);
  const q=new THREE.ShapeGeometry(R1(w,h,.6),10),P=q.attributes.position,uv=q.attributes.uv;for(let j=0;j<P.count;j++)uv.setXY(j,P.getX(j)/w+.5,P.getY(j)/h+.5);const m=new THREE.Mesh(q,new THREE.ShaderMaterial({uniforms:{A:{value:pic(n)}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform sampler2D A;void main(){gl_FragColor=vec4(texture2D(A,u).rgb,1.);}'}));m.position.set(x,y,.08);g.add(m);box(.5,y,.5,pole,x,y/2-1.4,-.4,g)});
 S.add(g);g.updateMatrixWorld();boards[i]={s,w:19.5,p:g.localToWorld(new V(0,7.4,0))}}
document.fonts&&Promise.all(['600','700','800'].map(w=>document.fonts.load(w+' 40px Poppins'))).then(()=>redraw.forEach(f=>f())).catch(()=>{});

// Traffic: only its lights are visible. India drives on the left, so oncoming cars pass on the right.
const cars=[];if(!still)for(let i=0;i<13;i++){const on=i<8,g=new THREE.Group();
  for(const x of[-.75,.75]){const a=spr(on?0xfff1d6:0xff2a18,on?3.4:1.5);a.position.set(x,.8,0);g.add(a);const b=spr(on?0xffe2b0:0xff2a18,on?1.8:.9,.3);b.position.set(x,.12,.5);b.scale.y=.5;g.add(b)}
  S.add(g);cars.push({g,on,s:rnd()*LEN,v:on?-(17+rnd()*9):19+rnd()*5})}

// Time of day along the drive: morning, golden hour, night, morning
const K=[[0,'#2f7fc4','#8cc4ea','#dcecf2',.35,0,1],[.16,'#3a7fb8','#a5c4d4','#ffd79a',.9,0,.92],[.27,'#1c3566','#7b6f92','#ff9d5c',1.1,.1,.5],[.36,'#070f26','#142550','#4a3a5c',.1,.8,.1],[.72,'#050c20','#0f1d42','#2a3357',0,1,.07],[.87,'#1b4a7e','#7f93b4','#ffb877',.8,.15,.5],[1,'#2f86cc','#97cdee','#fff0cf',.8,0,1]]
 .map(k=>[k[0],C(k[1]),C(k[2]),C(k[3]),k[4],k[5],k[6]].map(v=>v.isColor?v.convertSRGBToLinear():v));
function hour(t){let i=1;while(i<K.length-1&&t>K[i][0])i++;const a=K[i-1],b=K[i],u=sm((t-a[0])/(b[0]-a[0]));
  U.top.value.copy(a[1]).lerp(b[1],u);U.mid.value.copy(a[2]).lerp(b[2],u);U.hor.value.copy(a[3]).lerp(b[3],u);U.sun.value=mix(a[4],b[4],u);U.star.value=mix(a[5],b[5],u);const d=U.day.value=mix(a[6],b[6],u);
  S.fog.color.copy(U.hor.value).lerp(U.mid.value,.35).multiplyScalar(.75);amb.intensity=.1+d*.95;sunL.intensity=d*1.1;head.intensity=mix(2.6,.3,d);
  const n=cl(1.2-d*1.35);U.night.value=n;night.forEach((m,j)=>m.opacity=(j===3?.34:1)*n);dim.forEach(m=>m.color.setScalar(mix(.98,.9,n)))}

// Scroll position to road position
let A=[],W=1,H=1,wide=true;const T=Math.tan(25*Math.PI/180);
function size(){W=innerWidth;H=innerHeight;wide=W>860;R.setSize(W,H,false);cam.aspect=W/H;
  A=stops.map((e,i)=>{const r=e.getBoundingClientRect(),top=r.top+scrollY,a=i?top+(wide?0:-H*.1):0,b=Math.max(a,top+r.height-H),q=boards[i];
    return{a,b,s:q.s-cl(q.w/((wide?.5:.93)*2*T*cam.aspect),17,44),p:q.p,dir:e.classList.contains('r')?-1:1}})}
size();addEventListener('resize',size);new ResizeObserver(size).observe(document.body);
const lerpV=new V(), look=new V();
function goal(y){
  let i=0;while(i<A.length-1&&y>=A[i+1].a-3)i++;const a=A[i],b=A[i+1];
  if(y<=a.b||!b)return{s:a.s+(a.b>a.a?cl((y-a.a)/(a.b-a.a))*2:0),i,wa:1,wb:0};
  const u=(y-a.b)/(b.a-a.b),e0=a.b>a.a?2:0;return{s:mix(a.s+e0,b.s,sm(u)),i,wa:1-sm(u/.2),wb:sm((u-.62)/.38)}}

// Driving
let g0=goal(scrollY),s=g0.s-34,wa=1,wb=0,idx=g0.i,ox=0,oy=0,kmh=0,last=performance.now(),slow=0,cruise=false,carry=0,mx=0,my=0;
const links=[...document.querySelectorAll('nav a')],owner=['start','buy','price','sell','auction','dealers','admin','garage','trust','app','tech','end'];
if(matchMedia('(hover:hover)').matches&&!still)addEventListener('pointermove',e=>{mx=e.clientX/W-.5;my=e.clientY/H-.5});
let shown=-1;
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min((now-last)/1000,.5);last=now;if(document.hidden||!dt)return;
  if(cruise){carry+=H*.2*Math.min(dt,.1);const n=Math.floor(carry);if(n){carry-=n;scrollBy(0,n)}if(scrollY+H>=root.scrollHeight-2)setCruise(false)}
  const g=goal(scrollY),k=still?1:1-Math.exp(-dt*3.4),was=s;
  if(Math.abs(g.s-s)>GAP*2.5)s=g.s-Math.sign(g.s-s)*GAP; // a link jumped far: skip most of the road
  s+=(g.s-s)*k;
  if(g.i!==idx){if(g.i===idx+1){wa=wb;wb=0}else if(g.i===idx-1){wb=wa;wa=0}else wa=wb=0;idx=g.i}
  wa+=(g.wa-wa)*k;wb+=(g.wb-wb)*k;
  const a=A[idx],b=A[idx+1];
  cam.position.copy(at(s,-2.6,1.75));
  if(!still)cam.position.y+=Math.sin(now*.011)*.012*cl(kmh/60);
  look.copy(at(s+30,-1.4,2.6));look.lerp(a.p,wa);if(b)look.lerp(b.p,wb);
  look.x+=mx*1.6;look.y-=my*.9;cam.lookAt(look);
  const bend=(rx(s+14)-2*rx(s)+rx(s-14))/196;if(!still)cam.rotateZ(-bend*cl(kmh/80)*18);
  const q=wa*a.dir+(b?wb*b.dir:0),m=Math.max(wa,wb);ox=wide?q*.235:0;oy=wide?0:m*.235;
  cam.setViewOffset(W,H,-ox*W,oy*H,W,H);
  far.position.set(cam.position.x,0,cam.position.z);
  head.position.copy(cam.position);head.position.y-=.7;head.target.position.copy(at(s+38,-1.6,0));
  hour(cl((s-A[0].s)/(A[A.length-1].s-A[0].s)));U.time.value=now/1000;
  for(const c of cars){c.s+=c.v*dt;if(c.on&&c.s<s-30)c.s=s+320+rnd()*260;if(!c.on&&(c.s>s+380||c.s<s-20))c.s=s+90+rnd()*120;if(c.s>LEN+380)c.s=LEN+380;c.g.position.copy(at(c.s,c.on?2.7:-2.7));c.g.children.forEach((q,j)=>q.material.opacity=(j%2?.3:1)*(.12+.88*U.night.value))}
  kmh+=(cl(Math.abs(s-was)/dt*1.7,0,168)-kmh)*(1-Math.exp(-dt*5));
  const v=Math.round(kmh);$('kmh').textContent=v;$('ndl').setAttribute('transform',`rotate(${-80+v/168*160} 33 36)`);
  if(idx!==shown){shown=idx;links.forEach(l=>l.hash==='#'+owner[idx]?l.setAttribute('aria-current','true'):l.removeAttribute('aria-current'))}
  if(eng){eng.o1.frequency.setTargetAtTime(38+kmh*.62,ac.currentTime,.08);eng.o2.frequency.setTargetAtTime(57+kmh*.93,ac.currentTime,.08);eng.f.frequency.setTargetAtTime(170+kmh*6,ac.currentTime,.1);eng.w.gain.setTargetAtTime(kmh/168*.09,ac.currentTime,.15)}
  flip(now,dt);
  R.render(S,cam);
  slow=dt>.034?slow+1:Math.max(0,slow-1);if(slow>45&&dpr>.8){dpr=Math.max(.8,dpr*.8);R.setPixelRatio(dpr);R.setSize(W,H,false);slow=0} // keep slower phones smooth
}
// Cruise control stops as soon as the visitor scrolls
function setCruise(v){cruise=v;$('cruise').setAttribute('aria-pressed',v)}
$('cruise').onclick=()=>setCruise(!cruise);
for(const e of['wheel','touchmove'])addEventListener(e,()=>cruise&&setCruise(false),{passive:true});
addEventListener('keydown',e=>{if(['ArrowDown','ArrowUp','PageDown','PageUp','Home','End','Escape'].includes(e.key))setCruise(false)});
addEventListener('click',e=>{if(e.target.closest('a[href^="#"],.pn button,.pn select,.pn input,summary'))setCruise(false)});

// Sound is made in the browser, and stays off until asked for
let ac,eng=null;const audio=()=>{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume();return ac};
$('snd').onclick=()=>{const on=!eng;$('snd').setAttribute('aria-pressed',on);
  if(!on){eng.g.gain.setTargetAtTime(0,ac.currentTime,.1);const e=eng;eng=null;setTimeout(()=>[e.o1,e.o2,e.n].forEach(x=>x.stop()),600);return}
  audio();const g=ac.createGain(),f=ac.createBiquadFilter(),w=ac.createGain(),o1=ac.createOscillator(),o2=ac.createOscillator(),n=ac.createBufferSource(),b=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),d=b.getChannelData(0);
  let z=0;for(let i=0;i<d.length;i++){z=z*.96+(Math.random()*2-1)*.04;d[i]=z*6}
  o1.type='sawtooth';o2.type='triangle';f.type='lowpass';f.frequency.value=170;n.buffer=b;n.loop=true;w.gain.value=0;g.gain.value=0;g.gain.setTargetAtTime(.16,ac.currentTime,.4);
  o1.connect(f);o2.connect(f);f.connect(g);n.connect(w);w.connect(ac.destination);g.connect(ac.destination);[o1,o2,n].forEach(x=>x.start());eng={g,f,w,o1,o2,n}};
$('horn').onclick=()=>{audio();const g=ac.createGain(),t=ac.currentTime;g.gain.setValueAtTime(0,t);
  for(const[p,l]of[[0,.13],[.2,.42]]){g.gain.linearRampToValueAtTime(0,t+p);g.gain.linearRampToValueAtTime(.09,t+p+.02);g.gain.setValueAtTime(.09,t+p+l);g.gain.linearRampToValueAtTime(0,t+p+l+.04)}
  g.connect(ac.destination);for(const f of[415,523]){const o=ac.createOscillator();o.type='square';o.frequency.value=f;const q=ac.createBiquadFilter();q.type='lowpass';q.frequency.value=2200;o.connect(q);q.connect(g);o.start(t);o.stop(t+.8)}};
requestAnimationFrame(frame);
})();
