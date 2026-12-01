import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

(() => {
  'use strict';
window.addEventListener('error', (event) => {
  const message = document.getElementById('runtime-error');
  if (message && event.message) {
    message.hidden = false;
    message.textContent = 'Ошибка запуска 3D-сцены: ' + event.message + '. Проверьте интернет-соединение и поддержку WebGL.';
  }
});
window.addEventListener('unhandledrejection', (event) => {
  const message = document.getElementById('runtime-error');
  if (message) {
    message.hidden = false;
    message.textContent = 'Не удалось загрузить 3D-библиотеку. Обновите страницу и проверьте интернет-соединение.';
  }
});

  const $ = id => document.getElementById(id);
  // The simulation uses scaled game units (not a precision ephemeris).
  const SUN_GM = 100;
  const EARTH_GM = 0.16;
  const EARTH_RADIUS = 0.1065;
  const KM_SCALE = EARTH_RADIUS / 6371;
  const STEP = 0.25;
  const planets = [
    {key:'mercury',name:'Меркурий',orbit:387,ecc:.2056,inc:7,node:48.3,radius:0.0405,visualRadius:0.264,gm:EARTH_GM*.0553,color:'#aaa39b',phase:1.1,type:'rocky'},
    {key:'venus',name:'Венера',orbit:723,ecc:.0068,inc:3.39,node:76.7,radius:0.101175,visualRadius:0.615,gm:EARTH_GM*.815,color:'#d8b477',phase:2,type:'venus'},
    {key:'earth',name:'Земля',orbit:1000,ecc:.0167,inc:0,node:0,radius:0.1065,visualRadius:0.654,gm:EARTH_GM,color:'#438ee5',phase:0,type:'earth'},
    {key:'mars',name:'Марс',orbit:1524,ecc:.0934,inc:1.85,node:49.6,radius:0.0569,visualRadius:0.348,gm:EARTH_GM*.107,color:'#c85b43',phase:2.5,type:'mars'},
    {key:'jupiter',name:'Юпитер',orbit:5204,ecc:.0489,inc:1.3,node:100.5,radius:1.1928,visualRadius:2.42,gm:EARTH_GM*317.8,color:'#d5ad82',phase:.6,type:'jupiter'},
    {key:'saturn',name:'Сатурн',orbit:9533,ecc:.0565,inc:2.49,node:113.7,radius:0.973,visualRadius:1.98,gm:EARTH_GM*95.2,color:'#d8c58d',phase:2.8,type:'saturn'},
    {key:'uranus',name:'Уран',orbit:19190,ecc:.0457,inc:.77,node:74, radius:0.426,visualRadius:0.86,gm:EARTH_GM*14.5,color:'#83d9df',phase:1.4,type:'uranus'},
    {key:'neptune',name:'Нептун',orbit:30060,ecc:.0113,inc:1.77,node:131,radius:0.411,visualRadius:0.83,gm:EARTH_GM*17.1,color:'#4777e8',phase:4.1,type:'neptune'}
  ];
  const captureRadius=p=>p.radius*25;

  const canvas = $('game');
  if (!window.WebGLRenderingContext) { throw new Error('WebGL не поддерживается этим браузером'); }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false}); }
  catch (error) { const box = $('runtime-error'); if (box) { box.hidden = false; box.textContent = 'Не удалось создать 3D-сцену: браузер не поддерживает WebGL или аппаратное ускорение отключено.'; } throw error; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x120624, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x120624, 0.000008);
  const ORTHO_VIEW_HEIGHT = 18000;
  const camera = new THREE.OrthographicCamera(-ORTHO_VIEW_HEIGHT/2, ORTHO_VIEW_HEIGHT/2, ORTHO_VIEW_HEIGHT/2, -ORTHO_VIEW_HEIGHT/2, 0.01, 300000);
  // Isometric free-navigation start pose; the camera is not parented to any world object.
  camera.position.set(7200, 9200, 10400);
  camera.lookAt(0, 0, 0);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.zoomSpeed = 1.15;
  controls.screenSpacePanning = true;
  controls.enableRotate = true;
  controls.dampingFactor = 0.065;
  controls.minDistance = 1;
  controls.maxDistance = 300000;
  controls.minZoom = 0.025;
  controls.maxZoom = 12000;
  controls.enablePan = true;
  controls.target.set(0, 0, 0);
  // Desktop camera convention: RMB rotates, MMB pans; touch retains OrbitControls one-/two-finger gestures.
  controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
  controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
  controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
  controls.touches.ONE = THREE.TOUCH.ROTATE;
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  controls.update();

  scene.add(new THREE.AmbientLight(0x8998bb, 1.1));
  const sunLight = new THREE.PointLight(0xffffff, 2600, 0, 1.35);
  scene.add(sunLight);
  const sunUniforms={uTime:{value:0}};
  const sunMaterial=new THREE.ShaderMaterial({uniforms:sunUniforms,vertexShader:`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`
    varying vec2 vUv; uniform float uTime;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
    void main(){vec2 uv=vUv;float n=noise(uv*vec2(48.,24.)+vec2(uTime*.34,-uTime*.21));float cells=noise(uv*vec2(135.,68.)+n*2.8+uTime*.1);float wave=sin(uv.y*85.+sin(uv.x*24.+uTime*.22)*2.2+uTime*.35);float hot=clamp(.42+n*.35+cells*.28+wave*.08,0.,1.);vec3 deep=vec3(.68,.095,.018),orange=vec3(1.,.31,.035),gold=vec3(1.,.78,.28),white=vec3(1.,.96,.75);vec3 col=mix(deep,orange,smoothstep(.08,.65,hot));col=mix(col,gold,smoothstep(.48,.88,hot));col=mix(col,white,smoothstep(.91,1.,hot)*.55);gl_FragColor=vec4(col,1.);}
  `});
  const sun = new THREE.Mesh(new THREE.SphereGeometry(5.25, 96, 72), sunMaterial);
  scene.add(sun);
  const solarCorona=new THREE.Mesh(new THREE.SphereGeometry(6.45,48,32),new THREE.MeshBasicMaterial({color:0xff6b25,transparent:true,opacity:.12,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false}));
  scene.add(solarCorona);

  // Build detailed procedural texture maps so planets are textured spheres, not flat coloured dots.
  function makePlanetTexture(type, base) {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const W=c.width,H=c.height;
    const ctx = c.getContext('2d');
    ctx.fillStyle = base; ctx.fillRect(0,0,c.width,c.height);
    const rand = (() => { let seed = type.split('').reduce((a,ch)=>a+ch.charCodeAt(0),37); return () => { seed=(seed*1664525+1013904223)>>>0; return seed/4294967296; }; })();
    if (type === 'earth') {
      // ocean gradients and stylized continent masses
      const ocean=ctx.createLinearGradient(0,0,0,H); ocean.addColorStop(0,'#1c5d9c'); ocean.addColorStop(.5,'#1f78b9'); ocean.addColorStop(1,'#12385f'); ctx.fillStyle=ocean;ctx.fillRect(0,0,W,H);
      for(let i=0;i<38;i++){const x=rand()*W,y=rand()*H,rx=18+rand()*65,ry=12+rand()*42;ctx.fillStyle=rand()>.35?'#56884d':'#8d9b59';ctx.beginPath();ctx.ellipse(x,y,rx,ry,rand()*Math.PI,0,Math.PI*2);ctx.fill();
        for(let j=0;j<4;j++){ctx.beginPath();ctx.ellipse(x+(rand()-.5)*rx*2,y+(rand()-.5)*ry*2,rx*.25,ry*.22,rand()*3,0,Math.PI*2);ctx.fill();}}
      for(let i=0;i<180;i++){ctx.fillStyle=`rgba(255,255,255,${.08+rand()*.22})`;ctx.beginPath();ctx.ellipse(rand()*W,rand()*H,8+rand()*45,2+rand()*9,rand()*3,0,Math.PI*2);ctx.fill();}
      ctx.fillStyle='#e7f5ff';ctx.fillRect(0,0,W,20);ctx.fillRect(0,H-20,W,20);
    } else if (type === 'earth-clouds') {
      ctx.clearRect(0,0,W,H);
      ctx.save();ctx.filter='blur(2px)';
      for(let i=0;i<230;i++){
        const x=rand()*W,y=rand()*H,rx=10+rand()*70,ry=3+rand()*17;
        ctx.fillStyle=`rgba(246,251,255,${.08+rand()*.22})`;
        ctx.beginPath();ctx.ellipse(x,y,rx,ry,rand()*.35,0,Math.PI*2);ctx.fill();
        for(let j=0;j<3;j++){
          const px=x+(rand()-.5)*rx*1.4,py=y+(rand()-.5)*ry*1.8;
          ctx.beginPath();ctx.ellipse(px,py,rx*(.18+rand()*.24),ry*(.4+rand()*.6),rand()*.5,0,Math.PI*2);ctx.fill();
        }
      }
      ctx.restore();
    } else if (type === 'jupiter' || type === 'saturn' || type === 'venus' || type === 'uranus' || type === 'neptune') {
      const bands = type==='jupiter'?24:(type==='saturn'?36:(type==='venus'?14:22));
      for(let i=0;i<bands;i++){const y=i*H/bands;ctx.fillStyle=(type==='venus'||type==='uranus'||type==='neptune')?`rgba(${type==='uranus'?'185,245,245':type==='neptune'?'100,140,255':'255,235,190'},${.08+rand()*.22})`:`rgba(${type==='saturn'?'112,77,45':'115,65,39'},${.08+rand()*.32})`;ctx.fillRect(0,y,W,H/bands*(.3+rand()*.8));
        if(rand()>.4){ctx.strokeStyle='rgba(255,245,220,.15)';ctx.lineWidth=1+rand()*5;ctx.beginPath();ctx.moveTo(0,y+rand()*24);for(let x=0;x<=W;x+=64)ctx.lineTo(x,y+Math.sin(x*.02+i)*rand()*9);ctx.stroke();}}
      if(type==='jupiter'){ctx.fillStyle='#a95c43';ctx.beginPath();ctx.ellipse(700,290,70,28,-.08,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#e2b18a';ctx.lineWidth=6;ctx.stroke();}
      if(type==='venus'){for(let i=0;i<100;i++){ctx.strokeStyle='rgba(255,250,225,.12)';ctx.lineWidth=2+rand()*5;ctx.beginPath();ctx.moveTo(rand()*W,rand()*H);ctx.bezierCurveTo(rand()*W,rand()*H,rand()*W,rand()*H,rand()*W,rand()*H);ctx.stroke();}}
    } else {
      for(let i=0;i<700;i++){const x=rand()*W,y=rand()*H,r=rand()*2.6;ctx.fillStyle=`rgba(${type==='mars'?'210,120,80':'255,255,255'},${.04+rand()*.18})`;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
      if(type==='mars'){for(let i=0;i<35;i++){ctx.fillStyle='rgba(75,35,26,.22)';ctx.beginPath();ctx.ellipse(rand()*W,rand()*H,5+rand()*30,3+rand()*12,rand()*3,0,Math.PI*2);ctx.fill();}}
      if(type==='rocky'||type==='mars'){
        for(let i=0;i<190;i++){
          const x=rand()*W,y=rand()*H,r=2+rand()*(type==='mars'?13:19);
          const g=ctx.createRadialGradient(x-r*.22,y-r*.28,r*.12,x,y,r);
          g.addColorStop(0,'rgba(24,25,32,.40)');g.addColorStop(.58,'rgba(35,31,33,.16)');g.addColorStop(.78,'rgba(235,221,203,.22)');g.addColorStop(1,'rgba(20,19,25,0)');
          ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
        }
      }
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; tex.wrapS=THREE.RepeatWrapping; tex.anisotropy=4; return tex;
  }
  const starPositions=[];
  for(let i=0;i<2400;i++){const v=new THREE.Vector3().randomDirection().multiplyScalar(17500+Math.random()*10000);starPositions.push(v.x,v.y,v.z);}
  const starGeometry=new THREE.BufferGeometry();starGeometry.setAttribute('position',new THREE.Float32BufferAttribute(starPositions,3));
  scene.add(new THREE.Points(starGeometry,new THREE.PointsMaterial({color:0xcbd8ff,size:1.5,sizeAttenuation:true})));

  function orbitalPosition(p, angle) {
    const inc=THREE.MathUtils.degToRad(p.inc), node=THREE.MathUtils.degToRad(p.node), c=Math.cos(angle), s=Math.sin(angle);
    const r=p.orbit*(1-(p.ecc||0)*(p.ecc||0))/(1+(p.ecc||0)*c);
    return new THREE.Vector3(r*(Math.cos(node)*c-Math.sin(node)*s*Math.cos(inc)), r*s*Math.sin(inc), r*(Math.sin(node)*c+Math.cos(node)*s*Math.cos(inc)));
  }
  const planetMeshes={};
  for(const p of planets){
    const points=[];for(let i=0;i<=360;i++)points.push(orbitalPosition(p,i*Math.PI/180));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:p.color,transparent:true,opacity:.48})));
    const visualRadius=p.visualRadius||p.radius*2;
    const surfaceMap=makePlanetTexture(p.type,p.color);
    const material=new THREE.MeshPhysicalMaterial({map:surfaceMap,roughness:p.type==='earth'?.52:.82,metalness:0,clearcoat:p.type==='earth'?.32:0,clearcoatRoughness:.42});
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(visualRadius,96,72),material);scene.add(mesh);
    const atmosphereColor={mercury:0xbfc9d6,earth:0x60bfff,venus:0xe9bd79,mars:0xe98362,jupiter:0xd9a47a,saturn:0xe8d3a0,uranus:0x80e8ee,neptune:0x5e9dff}[p.key];
    const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(visualRadius*1.035,64,48),new THREE.MeshBasicMaterial({color:atmosphereColor,transparent:true,opacity:p.key==='earth'?.13:.075,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false}));mesh.add(atmosphere);
    if(p.key==='earth'){
      const cloudMap=makePlanetTexture('earth-clouds','#ffffff');
      const cloudLayer=new THREE.Mesh(new THREE.SphereGeometry(visualRadius*1.014,96,72),new THREE.MeshPhongMaterial({map:cloudMap,transparent:true,opacity:.20,depthWrite:false,side:THREE.FrontSide}));
      cloudLayer.name='earth-cloud-layer';mesh.add(cloudLayer);
      const oceanGlow=new THREE.Mesh(new THREE.SphereGeometry(visualRadius*1.022,64,48),new THREE.MeshBasicMaterial({color:0x69bfff,transparent:true,opacity:.055,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false}));mesh.add(oceanGlow);
    }
    if(p.key==='saturn') {
      const ringMat=new THREE.MeshStandardMaterial({color:0xd2bf91,side:THREE.DoubleSide,transparent:true,opacity:.76,roughness:1,metalness:0});
      const ring=new THREE.Mesh(new THREE.RingGeometry(visualRadius*1.22,visualRadius*2.18,160),ringMat);ring.rotation.x=Math.PI/2;mesh.add(ring);
      const innerRing=new THREE.Mesh(new THREE.RingGeometry(visualRadius*1.05,visualRadius*1.2,128),new THREE.MeshBasicMaterial({color:0xeee0b8,side:THREE.DoubleSide,transparent:true,opacity:.58,depthWrite:false}));innerRing.rotation.x=Math.PI/2;mesh.add(innerRing);
    }
    const labelCanvas=document.createElement('canvas');labelCanvas.width=256;labelCanvas.height=64;const cx=labelCanvas.getContext('2d');cx.font='28px system-ui';cx.fillStyle='#fff';cx.shadowColor='#000';cx.shadowBlur=5;cx.fillText(p.name,7,42);
    const label=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(labelCanvas),transparent:true,depthTest:false}));label.scale.set(22,5.5,1);scene.add(label);
    planetMeshes[p.key]={mesh,label};
  }
  // Vertical projection guides make the 3D height above/below the ecliptic readable.
  const projectionGuides={};
  const makeProjection=(color)=>{const line=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color,transparent:true,opacity:.32}));const dot=new THREE.Mesh(new THREE.CircleGeometry(2.2,20),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.5,side:THREE.DoubleSide}));dot.rotation.x=-Math.PI/2;scene.add(line,dot);return{line,dot};};
  for(const p of planets)projectionGuides[p.key]=makeProjection(p.color);
  const shipProjection=makeProjection(0x8cecff);
  // Each planet has a transparent spherical capture field, a fixed circular guide and a marker ball.
  const captureFields={};
  for(const p of planets){
    const r=captureRadius(p),group=new THREE.Group();
    const shell=new THREE.Mesh(new THREE.SphereGeometry(r,32,24),new THREE.MeshBasicMaterial({color:p.color,transparent:true,opacity:.012,depthWrite:false,side:THREE.DoubleSide}));
    const outline=new THREE.Mesh(new THREE.SphereGeometry(r*1.002,24,16),new THREE.MeshBasicMaterial({color:p.color,wireframe:true,transparent:true,opacity:.035,depthWrite:false}));
    const ring=new THREE.Mesh(new THREE.RingGeometry(r*.992,r*1.008,96),new THREE.MeshBasicMaterial({color:p.color,side:THREE.DoubleSide,transparent:true,opacity:.065,depthWrite:false}));
    ring.rotation.x=-Math.PI/2;
    const marker=new THREE.Mesh(new THREE.SphereGeometry(Math.max(.12,r*.025),12,8),new THREE.MeshBasicMaterial({color:p.color}));
    marker.position.set(r,0,0);group.add(shell,outline,ring,marker);scene.add(group);captureFields[p.key]=group;
  }
  // Major natural satellites of the gas/ice giants (illustrative scaled orbits).
  const moonData=[
    {name:'Луна',parent:'earth',distance:6.43,size:0.0291,rate:.23,phase:.4,color:0xbfc4cc},
    {name:'Ио',parent:'jupiter',distance:16,size:0.02375,rate:.20,phase:0,color:0xe8d59a},
    {name:'Европа',parent:'jupiter',distance:20,size:0.0215,rate:.13,phase:1.7,color:0xd8c9ad},
    {name:'Ганимед',parent:'jupiter',distance:25,size:0.02575,rate:.085,phase:3.1,color:0x9e9585},
    {name:'Каллисто',parent:'jupiter',distance:32,size:0.0235,rate:.055,phase:4.4,color:0x817c78},
    {name:'Титан',parent:'saturn',distance:20,size:0.02575,rate:.075,phase:1.1,color:0xd6a65b},
    {name:'Рея',parent:'saturn',distance:14,size:0.016,rate:.12,phase:2.6,color:0xbcb9b1},
    {name:'Энцелад',parent:'saturn',distance:11,size:0.0115,rate:.17,phase:4.6,color:0xe9f1ef},
    {name:'Титания',parent:'uranus',distance:11,size:.35,rate:.09,phase:.7,color:0xc1d5d7},
    {name:'Тритон',parent:'neptune',distance:11,size:.4,rate:-.10,phase:2.2,color:0xc9d6e7}
  ];
  const moonMeshes=moonData.map(m=>{const mesh=new THREE.Mesh(new THREE.SphereGeometry(m.size,20,16),new THREE.MeshStandardMaterial({color:m.color,roughness:1}));scene.add(mesh);const c=document.createElement('canvas');c.width=192;c.height=48;const x=c.getContext('2d');x.font='22px system-ui';x.fillStyle='#f2f4ff';x.shadowColor='#000';x.shadowBlur=4;x.fillText(m.name,4,32);const label=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthTest:false}));label.scale.set(15,3.75,1);scene.add(label);return{data:m,mesh,label};});
  // Dense, deterministic asteroid belt between Mars and Jupiter, rendered efficiently as instanced geometry.
  const asteroidBelt=new THREE.Group();
  const beltGeo=new THREE.DodecahedronGeometry(1,0);
  const beltMat=new THREE.MeshStandardMaterial({color:0x77717f,roughness:1,metalness:.08,flatShading:true});
  const beltCount=340,beltMesh=new THREE.InstancedMesh(beltGeo,beltMat,beltCount),beltDummy=new THREE.Object3D();
  let beltSeed=0x51a7;
  const beltRand=()=>{beltSeed=(beltSeed*1664525+1013904223)>>>0;return beltSeed/4294967296;};
  for(let i=0;i<beltCount;i++){
    const a=beltRand()*Math.PI*2,r=2380+beltRand()*1180,y=(beltRand()-.5)*175,scale=.9+beltRand()*5.8;
    beltDummy.position.set(Math.cos(a)*r,y,Math.sin(a)*r);beltDummy.rotation.set(beltRand()*3,beltRand()*3,beltRand()*3);beltDummy.scale.set(scale*.8,scale*.55,scale);beltDummy.updateMatrix();beltMesh.setMatrixAt(i,beltDummy.matrix);
  }
  beltMesh.instanceMatrix.needsUpdate=true;asteroidBelt.add(beltMesh);scene.add(asteroidBelt);

  const ship=new THREE.Group();ship.name='SOLAR VOYAGE / interplanetary craft';ship.scale.setScalar(0.01);scene.add(ship); // visual scale only; ship state and thrust remain in world units
  const hullMat=new THREE.MeshStandardMaterial({color:0xb7c6d8,metalness:.78,roughness:.28});
  const darkMetal=new THREE.MeshStandardMaterial({color:0x273448,metalness:.82,roughness:.35});
  const goldMat=new THREE.MeshStandardMaterial({color:0xc49a5a,metalness:.72,roughness:.3});
  const blueGlow=new THREE.MeshBasicMaterial({color:0x6de7ff,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false});
  const core=new THREE.Mesh(new THREE.CylinderGeometry(.105,.13,.95,12),hullMat);core.rotation.x=Math.PI/2;ship.add(core);
  const nose=new THREE.Mesh(new THREE.ConeGeometry(.12,.42,12),new THREE.MeshStandardMaterial({color:0xdce8f1,metalness:.66,roughness:.2}));nose.rotation.x=Math.PI/2;nose.position.z=.66;ship.add(nose);
  const aftModule=new THREE.Mesh(new THREE.CylinderGeometry(.19,.16,.36,16),darkMetal);aftModule.rotation.x=Math.PI/2;aftModule.position.z=-.55;ship.add(aftModule);
  const truss=new THREE.Mesh(new THREE.CylinderGeometry(.026,.026,1.95,8),goldMat);truss.rotation.x=Math.PI/2;ship.add(truss);
  const habRing=new THREE.Group();habRing.name='rotating centrifugal habitat';habRing.position.z=-.05;
  const ringMesh=new THREE.Mesh(new THREE.TorusGeometry(.48,.055,12,64),goldMat);habRing.add(ringMesh);
  const ringDeck=new THREE.Mesh(new THREE.TorusGeometry(.48,.012,6,64),new THREE.MeshStandardMaterial({color:0x9edfff,emissive:0x183d54,metalness:.5,roughness:.4}));habRing.add(ringDeck);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;const spoke=new THREE.Mesh(new THREE.BoxGeometry(.028,.035,.78),darkMetal);spoke.position.set(Math.cos(a)*.24,Math.sin(a)*.24,0);spoke.rotation.z=a;habRing.add(spoke);}
  const habPod=new THREE.Mesh(new THREE.CylinderGeometry(.16,.16,.22,12),hullMat);habPod.rotation.x=Math.PI/2;habPod.position.z=.02;habRing.add(habPod);ship.add(habRing);
  const panelMat=new THREE.MeshStandardMaterial({color:0x173a6c,metalness:.28,roughness:.42,emissive:0x081d3b,emissiveIntensity:.4,side:THREE.DoubleSide});
  const panelFrame=new THREE.MeshStandardMaterial({color:0x9db5ca,metalness:.85,roughness:.25});
  for(const side of [-1,1]){
    const boom=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,.95,8),goldMat);boom.rotation.z=Math.PI/2;boom.position.set(side*.73,0,-.2);ship.add(boom);
    const panel=new THREE.Mesh(new THREE.BoxGeometry(1.05,.018,.62),panelMat);panel.position.set(side*1.35,0,-.22);ship.add(panel);
    const rib=new THREE.Mesh(new THREE.BoxGeometry(1.09,.035,.035),panelFrame);rib.position.set(side*1.35,0,-.22);ship.add(rib);
    for(let k=0;k<4;k++){const cell=new THREE.Mesh(new THREE.BoxGeometry(.012,.022,.58),new THREE.MeshBasicMaterial({color:0x69b9ff,transparent:true,opacity:.52}));cell.position.set(side*(.93+k*.28),.017,-.22);ship.add(cell);}
  }
  const dish=new THREE.Mesh(new THREE.SphereGeometry(.2,18,10,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0xd5dce8,metalness:.7,roughness:.3,side:THREE.DoubleSide}));dish.position.set(0,.22,.72);dish.rotation.x=-Math.PI/2;ship.add(dish);
  const dishStem=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.38,8),goldMat);dishStem.position.set(0,.13,.72);ship.add(dishStem);
  const engineGlow=[];
  for(const x of [-.095,.095]){
    const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.09,.13,.2,12),darkMetal);nozzle.rotation.x=Math.PI/2;nozzle.position.set(x,0,-.83);ship.add(nozzle);
    const plume=new THREE.Mesh(new THREE.ConeGeometry(.095,.76,12),blueGlow);plume.rotation.x=-Math.PI/2;plume.position.set(x,0,-1.27);ship.add(plume);engineGlow.push(plume);
    const inner=new THREE.Mesh(new THREE.ConeGeometry(.042,.48,10),new THREE.MeshBasicMaterial({color:0xb4fbff,transparent:true,opacity:.82,blending:THREE.AdditiveBlending,depthWrite:false}));inner.rotation.x=-Math.PI/2;inner.position.set(x,0,-1.22);ship.add(inner);engineGlow.push(inner);
  }
  const shipLight=new THREE.PointLight(0x4bd7ff,1.15,10);shipLight.position.z=-.55;ship.add(shipLight);
  ship.userData={habRing,engineGlow,lastHeading:new THREE.Vector3(0,0,1)};
  const trail=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x58e7ff,transparent:true,opacity:.8}));scene.add(trail);
  const prediction=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:0xffd779,dashSize:3,gapSize:2,transparent:true,opacity:.85}));scene.add(prediction);
  const thrustArrow=new THREE.ArrowHelper(new THREE.Vector3(1,0,0),new THREE.Vector3(),1,0x8cecff,3,1.5);thrustArrow.visible=false;scene.add(thrustArrow);
  const targetMarker=new THREE.Group();
  const markerMaterial=new THREE.LineBasicMaterial({color:0xffe58a,depthTest:false,transparent:true,opacity:.98});
  for(const axis of [new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)]){const pts=[axis.clone().multiplyScalar(-7),axis.clone().multiplyScalar(7)];targetMarker.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),markerMaterial));}
  targetMarker.add(new THREE.Mesh(new THREE.SphereGeometry(2.2,12,8),new THREE.MeshBasicMaterial({color:0xffe58a,wireframe:true,depthTest:false})));targetMarker.visible=false;scene.add(targetMarker);
  const maneuverMarker=new THREE.Group();maneuverMarker.name='impulse-navigation-marker';
  const maneuverMarkerMat=new THREE.MeshBasicMaterial({color:0x8cecff,wireframe:true,depthTest:false});
  maneuverMarker.add(new THREE.Mesh(new THREE.SphereGeometry(.035,14,10),maneuverMarkerMat));
  const maneuverMarkerRing=new THREE.Mesh(new THREE.TorusGeometry(.075,.009,8,40),new THREE.MeshBasicMaterial({color:0xffd779,depthTest:false}));maneuverMarker.add(maneuverMarkerRing);maneuverMarkerRing.rotation.x=Math.PI/2;
  const maneuverStem=new THREE.Mesh(new THREE.CylinderGeometry(.008,.008,.18,8),new THREE.MeshBasicMaterial({color:0x8cecff,depthTest:false}));maneuverStem.position.y=.09;maneuverMarker.add(maneuverStem);maneuverMarker.visible=false;scene.add(maneuverMarker);
  const maneuverMarkerLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x8cecff,transparent:true,opacity:.7,depthTest:false}));scene.add(maneuverMarkerLine);
  const maneuverPlaneGuide=new THREE.LineLoop(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x8cecff,transparent:true,opacity:.25,depthTest:false}));scene.add(maneuverPlaneGuide);
  const maneuverRaycaster=new THREE.Raycaster(),maneuverPointer=new THREE.Vector2();

  // Contract-route pickups and collision hazards are rebuilt for every launch.
  const missionObjects=[];
  const state={phase:'setup',mode:'sandbox',contract:null,time:0,epochDay:300,ship:{x:100,y:0,z:0,vx:0,vy:0,vz:0},previousShip:null,trail:[],totalDv:0,fuel:7.5,timeScale:1,captureArmed:{},cameraFocus:'free',paused:false,charges:3,maxCharges:3,dragging:false,dragStart:null,dragOrigin:null,closestApproach:Infinity,bulletTime:false,previousStep:STEP,bonuses:[],hazards:[],collected:new Set(),waypointReached:false,radiation:0,damage:0,scoreMultiplier:1,navigationMode:'impulse',planeMode:'auto',planeNode:0,planeInclination:0,markerAzimuth:0,markerPlacementActive:false,markerRadius:1.1,cameraKeys:new Set(),pilot:{orientation:new THREE.Quaternion(),keys:new Set(),main:false,micro:false,initialized:false}};
  function buildPickup(id,type,pos,value){
    const group=new THREE.Group();
    const capsule=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,5,10,1),new THREE.MeshStandardMaterial({color:type==='fuel'?0x8cffc5:type==='charge'?0xbca5ff:0x8ee8ff,metalness:.58,roughness:.24,emissive:type==='fuel'?0x164d32:type==='charge'?0x38205e:0x12465a,emissiveIntensity:1.1}));
    group.add(capsule);capsule.rotation.z=Math.PI/2;
    const ring=new THREE.Mesh(new THREE.TorusGeometry(3.2,.23,8,32),new THREE.MeshBasicMaterial({color:type==='fuel'?0x8cffc5:type==='charge'?0xbca5ff:0x8ee8ff,transparent:true,opacity:.85}));group.add(ring);ring.rotation.y=Math.PI/2;
    const core=new THREE.Mesh(new THREE.SphereGeometry(1.15,12,10),new THREE.MeshBasicMaterial({color:0xffffff}));group.add(core);
    const light=new THREE.PointLight(type==='fuel'?0x70ffc2:type==='charge'?0xbca5ff:0x75e8ff,1.8,45);group.add(light);
    group.position.copy(pos);scene.add(group);missionObjects.push({id,type,mesh:group,radius:12,value,baseY:pos.y});
  }
  function buildHazard(id,pos,index){
    const group=new THREE.Group();
    const rockCount=4+(index%4);
    for(let k=0;k<rockCount;k++){
      const radius=3.2+(k%3)*2.1;
      const rock=new THREE.Mesh(new THREE.IcosahedronGeometry(radius,1),new THREE.MeshStandardMaterial({color:k%2?0x66616c:0x8b7781,roughness:1,flatShading:true}));
      rock.position.set((Math.sin(k*7+index)*1.5)*radius,(Math.cos(k*4+index)*1.3)*radius,(k-2)*radius*.6);rock.rotation.set(k*.6,index*.2,k*.35);group.add(rock);
    }
    if(index%2===1){
      const wreck=new THREE.Group();
      const body=new THREE.Mesh(new THREE.BoxGeometry(3,3,10),new THREE.MeshStandardMaterial({color:0x8794a6,metalness:.75,roughness:.4}));wreck.add(body);
      for(const side of [-1,1]){const panel=new THREE.Mesh(new THREE.BoxGeometry(14,.3,5),new THREE.MeshStandardMaterial({color:0x243d6c,metalness:.3,roughness:.4,side:THREE.DoubleSide}));panel.position.x=side*8;wreck.add(panel);}
      wreck.position.set(10,8,-10);group.add(wreck);
    }
    const beacon=new THREE.Mesh(new THREE.TorusGeometry(18,1.1,8,48),new THREE.MeshBasicMaterial({color:0xff718d,transparent:true,opacity:.22,wireframe:true}));group.add(beacon);beacon.rotation.x=Math.PI/2;
    group.position.copy(pos);scene.add(group);missionObjects.push({id,type:'hazard',mesh:group,radius:13+index%4*2,value:.18,spin:.003+index*.0002});
  }
  function buildMissionObjects(){
    for(const o of missionObjects)scene.remove(o.mesh);missionObjects.length=0;state.collected.clear();
    const start=planets.find(p=>p.key===$('startPlanet').value)||planets[2],target=planets.find(p=>p.key===$('targetPlanet').value)||planets[3];
    const a=orbitalPosition(start,start.phase+meanMotion(start)*state.epochDay),b=orbitalPosition(target,target.phase+meanMotion(target)*state.epochDay);
    const diff=b.clone().sub(a),side=new THREE.Vector3(-diff.z,0,diff.x).normalize();
    const waypoint=state.contract?.waypointKey?planets.find(p=>p.key===state.contract.waypointKey):null;
    for(let i=0;i<4;i++){
      const t=.16+i*.19,pos=a.clone().lerp(b,t).add(side.clone().multiplyScalar((i%2?1:-1)*(38+i*7))).add(new THREE.Vector3(0,(i%3-1)*30,0));
      buildPickup('pickup-'+i,i===0?'fuel':i===1?'charge':i===2?'score':'fuel',pos,i===0?Math.max(1.2,state.fuel*.055):i===1?1:i===2?.25:Math.max(1,state.fuel*.04));
    }
    const hazardCount=Math.min(9,5+Math.floor(Math.abs(planets.indexOf(start)-planets.indexOf(target))*.55));
    for(let i=0;i<hazardCount;i++){
      const t=.12+i*(.76/Math.max(1,hazardCount-1)),pos=a.clone().lerp(b,t).add(side.clone().multiplyScalar((i%2?1:-1)*(20+(i%3)*13))).add(new THREE.Vector3(0,(i%3-1)*24,((i%2)?13:-13)));
      buildHazard('debris-'+i,pos,i);
    }
    if(waypoint){const wp=orbitalPosition(waypoint,waypoint.phase+meanMotion(waypoint)*state.epochDay);const marker=new THREE.Mesh(new THREE.TorusGeometry(captureRadius(waypoint)*1.08,2,8,64),new THREE.MeshBasicMaterial({color:0xbda8ff,transparent:true,opacity:.32,wireframe:true}));marker.position.copy(wp);marker.rotation.x=Math.PI/2;scene.add(marker);missionObjects.push({id:'waypoint-marker',type:'marker',mesh:marker,radius:0,value:0});}
  }
  const meanMotion=p=>Math.sqrt(SUN_GM/Math.pow(p.orbit,3));
  // A visible capture/influence zone: a modest fraction of each planet's Hill radius.
  function anglesAt(absoluteDay){return Object.fromEntries(planets.map(p=>[p.key,p.phase+meanMotion(p)*absoluteDay]));}
  function bodyPositions(absoluteDay){const a=anglesAt(absoluteDay);return Object.fromEntries(planets.map(p=>[p.key,orbitalPosition(p,a[p.key])]));}
  const contractTypes={
    express:{name:'ЭКСПРЕСС',rule:'Жёсткий лимит времени. Дополнительный запас ΔV компенсирует высокую скорость перелёта.'},
    eco:{name:'ЭКО-РЕЙС',rule:'Большой запас времени, но мало топлива и зарядов коррекции. Используйте гравитационные манёвры.'},
    tourist:{name:'ТУРИСТ',rule:'Перед захватом орбиты цели пройдите вблизи промежуточной планеты.'}
  };
  function configureSandbox(){
    state.mode='sandbox';state.contract=null;state.waypointReached=false;
    const f=$('fuel'),t=$('timeLimit');
    $('startPlanet').disabled=false;$('targetPlanet').disabled=false;f.disabled=false;t.disabled=false;
    f.parentElement?.querySelectorAll('.range-nudge').forEach(b=>b.disabled=false);t.parentElement?.querySelectorAll('.range-nudge').forEach(b=>b.disabled=false);
    f.max=String(window.uiManager?.getFuelCapacity?.()||20);f.value=Math.min(+f.value,+f.max);t.min='500';t.max='5000';t.min='500';t.value=Math.min(5000,Math.max(1500,+t.value));
    $('fuelVal').textContent=(+f.value).toFixed(2);$('timeLimitVal').textContent=t.value;$('briefReward').textContent='+300 CR';$('challengeCard').hidden=true;
    window.uiManager?.refreshContractBrief?.();
  }
  function generateChallenge(){
    const startIndex=Math.floor(Math.random()*planets.length);let targetIndex=Math.floor(Math.random()*planets.length);while(targetIndex===startIndex)targetIndex=Math.floor(Math.random()*planets.length);
    const start=planets[startIndex],target=planets[targetIndex],maxIndex=Math.max(startIndex,targetIndex),distance=Math.abs(startIndex-targetIndex);
    const typeKey=['express','eco','tourist'][Math.floor(Math.random()*3)],type=contractTypes[typeKey];
    let waypoint=null;if(typeKey==='tourist'){const choices=planets.filter(p=>p.key!==start.key&&p.key!==target.key);const between=choices.filter(p=>p.orbit>Math.min(start.orbit,target.orbit)&&p.orbit<Math.max(start.orbit,target.orbit));const pool=between.length?between:choices;waypoint=pool[Math.floor(Math.random()*pool.length)];}
    const outer=maxIndex>=4;
    let reward=outer?5000+(maxIndex-4)*650+Math.random()*450:1000+distance*350+Math.random()*260;
    reward=Math.round(THREE.MathUtils.clamp(reward,1000,7000));
    let fuelBase=outer?18+(maxIndex-4)*5.4+distance*1.1:7+distance*2.6;
    let chargeBase=outer?4+Math.ceil(distance*.75):2+distance;
    let timeLimit=typeKey==='express'?260+maxIndex*85+distance*115:typeKey==='eco'?3200+maxIndex*500+distance*260:1500+maxIndex*260+distance*130;
    if(typeKey==='express'){fuelBase*=1.42;chargeBase+=2;}
    if(typeKey==='eco'){fuelBase*=.57;chargeBase=Math.max(1,chargeBase-2);}
    if(typeKey==='tourist'){fuelBase*=1.08;}
    const fuel=Math.min(90,Math.round((fuelBase+(window.uiManager?.getFuelUpgradeBonus?.()||0))*4)/4);
    const charges=Math.min(30,chargeBase+(window.uiManager?.getChargeUpgradeBonus?.()||0));
    state.mode='challenge';state.contract={type:typeKey,reward,fuel,charges,timeLimit,waypointKey:waypoint?.key||null,waypointReached:false,startKey:start.key,targetKey:target.key};state.waypointReached=false;
    $('startPlanet').value=start.key;$('targetPlanet').value=target.key;updateMissionOptions();
    $('startPlanet').disabled=true;$('targetPlanet').disabled=true;
    const fuelInput=$('fuel');fuelInput.disabled=true;fuelInput.parentElement?.querySelectorAll('.range-nudge').forEach(b=>b.disabled=true);fuelInput.max='100';fuelInput.value=String(fuel);$('fuelVal').textContent=fuel.toFixed(2);
    $('timeLimit').disabled=true;$('timeLimit').parentElement?.querySelectorAll('.range-nudge').forEach(b=>b.disabled=true);$('timeLimit').min='100';$('timeLimit').max='12000';$('timeLimit').value=String(Math.min(12000,timeLimit));$('timeLimitVal').textContent=String(Math.min(12000,timeLimit));
    $('challengeType').textContent='КОНТРАКТ · '+type.name;$('challengeRoute').textContent='МАРШРУТ · '+start.name.toUpperCase()+' → '+target.name.toUpperCase();
    $('challengeReward').textContent='+'+reward.toLocaleString('ru-RU')+' CR';$('challengeRules').textContent=type.rule+' Бюджет миссии: '+fuel.toFixed(1)+' ΔV и '+charges+' зарядов.';
    const waypointEl=$('challengeWaypoint');waypointEl.hidden=!waypoint;waypointEl.textContent=waypoint?'ПРОМЕЖУТОЧНАЯ ТОЧКА · '+waypoint.name.toUpperCase()+' — пройдите рядом до прибытия к цели.':'';
    $('briefReward').textContent='+'+reward.toLocaleString('ru-RU')+' CR';
    window.uiManager.contract=state.contract;window.uiManager?.refreshContractBrief?.();
    $('missionTarget').textContent='ЦЕЛЬ · '+target.name.toUpperCase();
    if(state.phase==='setup')updatePrediction();
    return state.contract;
  }
  window.__solarSetMode=mode=>{if(mode==='challenge')state.mode='challenge';else configureSandbox();};
  window.__solarGenerateContract=()=>generateChallenge();
  window.__solarGetMissionCharges=()=>state.mode==='challenge'&&state.contract?state.contract.charges:(window.uiManager?.getMaxCharges?.()||3);
  function acceleration(x,y,z,t){let ax=0,ay=0,az=0;const r=Math.max(Math.hypot(x,y,z),3),g=SUN_GM/(r*r*r);ax-=g*x;ay-=g*y;az-=g*z;const bodies=bodyPositions(state.epochDay+t);for(const p of planets){const b=bodies[p.key],dx=x-b.x,dy=y-b.y,dz=z-b.z,d=Math.max(Math.hypot(dx,dy,dz),Math.max(1.2,p.radius*.35)),f=p.gm/(d*d*d);ax-=f*dx;ay-=f*dy;az-=f*dz;}return{x:ax,y:ay,z:az};}
  function integrate(s,dt,t){const deriv=(q,tt)=>{const a=acceleration(q.x,q.y,q.z,tt);return{x:q.vx,y:q.vy,z:q.vz,vx:a.x,vy:a.y,vz:a.z};};const add=(q,k,f)=>({x:q.x+k.x*f,y:q.y+k.y*f,z:q.z+k.z*f,vx:q.vx+k.vx*f,vy:q.vy+k.vy*f,vz:q.vz+k.vz*f});const k1=deriv(s,t),k2=deriv(add(s,k1,dt/2),t+dt/2),k3=deriv(add(s,k2,dt/2),t+dt/2),k4=deriv(add(s,k3,dt),t+dt);for(const key of ['x','y','z','vx','vy','vz'])s[key]+=dt/6*(k1[key]+2*k2[key]+2*k3[key]+k4[key]);}
  function initialShip(){const day=+$('startDay').value,start=planets.find(p=>p.key===$('startPlanet').value)||planets[2],angle=start.phase+meanMotion(start)*day,planetPos=orbitalPosition(start,angle),eps=.01,pa=orbitalPosition(start,start.phase+meanMotion(start)*(day-eps)),pb=orbitalPosition(start,start.phase+meanMotion(start)*(day+eps)),planetVel=pb.sub(pa).multiplyScalar(1/(2*eps));const radial=planetPos.clone().normalize(),normal=radial.clone().cross(planetVel).normalize(),prograde=normal.clone().cross(radial).normalize(),physicalRadius=({mercury:2439.7,venus:6051.8,earth:6371,mars:3389.5,jupiter:69911,saturn:58232,uranus:25362,neptune:24622}[start.key]||6371)*KM_SCALE,r=physicalRadius+(+$('orbitAlt').value)*KM_SCALE,v=Math.sqrt(start.gm/r);return{x:planetPos.x+radial.x*r,y:planetPos.y+radial.y*r,z:planetPos.z+radial.z*r,vx:planetVel.x+prograde.x*v,vy:planetVel.y+prograde.y*v,vz:planetVel.z+prograde.z*v};}
  // Render-only clearance keeps the visually enlarged rocky bodies from hiding the spacecraft. Physics remains at the true orbital coordinates.
  function renderedShipPosition(q,dayOverride){const day=Number.isFinite(dayOverride)?dayOverride:((state.phase==='setup'||state.phase==='aiming')?+$('startDay').value:state.epochDay+state.time);let result=new THREE.Vector3(q.x,q.y,q.z);for(const body of planets){if(!['rocky','venus','earth','mars'].includes(body.type))continue;const center=orbitalPosition(body,body.phase+meanMotion(body)*day),delta=result.clone().sub(center),distance=delta.length(),clearance=(body.visualRadius||body.radius*3)+.045;if(distance<clearance){if(distance<1e-9)delta.set(1,0,0);else delta.normalize();result.copy(center).addScaledVector(delta,clearance);}}return result;}
  function planeFrame(q){
    const origin=new THREE.Vector3(q.x,q.y,q.z),velocity=new THREE.Vector3(q.vx,q.vy,q.vz);
    let normal;
    if(state.planeMode==='manual'){
      const node=THREE.MathUtils.degToRad(state.planeNode),inc=THREE.MathUtils.degToRad(state.planeInclination);
      normal=new THREE.Vector3(Math.sin(node)*Math.sin(inc),Math.cos(inc),Math.cos(node)*Math.sin(inc)).normalize();
    } else {
      normal=origin.clone().cross(velocity);
      if(normal.lengthSq()<1e-10)normal.set(0,1,0);else normal.normalize();
    }
    let prograde=velocity.clone().addScaledVector(normal,-velocity.dot(normal));
    if(prograde.lengthSq()<1e-10){prograde.set(0,0,1).addScaledVector(normal,-normal.z);if(prograde.lengthSq()<1e-10)prograde.set(1,0,0).addScaledVector(normal,-normal.x);}
    prograde.normalize();
    const crossTrack=normal.clone().cross(prograde).normalize();
    return {origin,normal,prograde,crossTrack};
  }
  function aimVector(q,azDeg,elDeg){
    const frame=planeFrame(q),az=THREE.MathUtils.degToRad(azDeg),el=THREE.MathUtils.degToRad(elDeg);
    return frame.prograde.multiplyScalar(Math.cos(az)*Math.cos(el)).add(frame.crossTrack.multiplyScalar(Math.sin(az)*Math.cos(el))).add(frame.normal.multiplyScalar(Math.sin(el))).normalize();
  }
  function syncMarkerVisual(q){
    if(!q)return;
    const frame=planeFrame(q),rad=state.markerRadius,az=THREE.MathUtils.degToRad(state.markerAzimuth),dir=frame.prograde.clone().multiplyScalar(Math.cos(az)).add(frame.crossTrack.clone().multiplyScalar(Math.sin(az))).normalize();frame.origin.copy(renderedShipPosition(q));
    const markerPos=frame.origin.clone().addScaledVector(dir,rad);maneuverMarker.position.copy(markerPos);maneuverMarker.visible=state.phase==='aiming'||state.phase==='editing';
    maneuverMarkerLine.geometry.dispose();maneuverMarkerLine.geometry=new THREE.BufferGeometry().setFromPoints([frame.origin,markerPos]);
    const ringPoints=[];for(let i=0;i<96;i++){const a=i/96*Math.PI*2;ringPoints.push(frame.origin.clone().addScaledVector(frame.prograde,Math.cos(a)*rad).addScaledVector(frame.crossTrack,Math.sin(a)*rad));}
    maneuverPlaneGuide.geometry.dispose();maneuverPlaneGuide.geometry=new THREE.BufferGeometry().setFromPoints(ringPoints);maneuverPlaneGuide.visible=maneuverMarker.visible;
    maneuverMarkerLine.visible=maneuverMarker.visible;
  }
  function setAimPrecision(distance,radius){const miss=Math.max(0,distance-radius),mode=$('difficulty').value;const step=mode==='hard'?1:mode==='medium'?(miss<1?0.05:miss<10?0.2:1):(miss<0.25?0.0001:miss<1?0.0005:miss<3?0.002:miss<10?0.01:miss<30?0.05:miss<100?0.15:0.5);$('trajectory').step=String(step);$('elevation').step=String(step);}
  function updatePrediction(){
    if(state.phase==='setup')state.epochDay=+$('startDay').value;
    const s=state.phase==='setup'?initialShip():{...state.ship},points=[],startT=state.phase==='setup'?0:state.time;
    if(state.phase==='editing'||state.phase==='aiming'){
      const d=aimVector(s,+$('trajectory').value,+$('elevation').value),dv=+$('impulse').value;
      s.vx+=d.x*dv;s.vy+=d.y*dv;s.vz+=d.z*dv;
    }
    const target=planets.find(p=>p.key===$('targetPlanet').value)||planets[3];let best={distance:Infinity,t:0,pos:null,ship:null};const predictionCount=Math.round(1250*(window.uiManager?.getPredictionMultiplier?.()||1)),predictionStride=STEP*4;
    for(let i=0;i<predictionCount;i++){
      const t=i*predictionStride;points.push(renderedShipPosition(s,state.epochDay+startT+t));
      const targetPos=orbitalPosition(target, target.phase+meanMotion(target)*(state.epochDay+startT+t));
      const distance=Math.hypot(s.x-targetPos.x,s.y-targetPos.y,s.z-targetPos.z);
      if(distance<best.distance)best={distance,t,pos:targetPos.clone(),ship:new THREE.Vector3(s.x,s.y,s.z)};
      for(let j=0;j<4;j++)integrate(s,STEP,startT+(i*4+j)*STEP);
    }
    prediction.geometry.dispose();prediction.geometry=new THREE.BufferGeometry().setFromPoints(points);prediction.computeLineDistances();state.closestApproach=best.distance;const apLevel=window.uiManager?.getAutopilotLevel?.()||0;prediction.material.color.set(apLevel>0&&best.distance<captureRadius(target)*(apLevel===1?1.35:apLevel===2?2.2:1)?0x8cffb2:0xffd779);
    if(best.pos){setAimPrecision(best.distance,captureRadius(target));targetMarker.position.copy(best.pos);targetMarker.visible=true;const status=$('targetStatus');const targetName=target?.name||'выбранной планеты';if(status)status.textContent=(best.distance<captureRadius(target)?'Возможное попадание':'Ближайшее сближение')+' с '+targetName+': примерно через '+best.t.toFixed(1)+' дн., расстояние '+best.distance.toFixed(2)+' ед. масштаба. Крестик показывает положение планеты в этот момент.';}
    syncMarkerVisual(state.phase==='setup'?initialShip():state.ship);
  }
  function updateHud(){
    $('hud-speed').textContent=Math.hypot(state.ship.vx,state.ship.vy,state.ship.vz).toFixed(3);$('hud-time').textContent=Math.floor(state.time)+' дн.';$('hud-dv').textContent=state.totalDv.toFixed(2)+' / '+state.fuel.toFixed(2);
    const limit=Math.max(1,+$('timeLimit').value||1500),remaining=Math.max(0,limit-state.time);
    window.uiManager?.updateTime(remaining/limit,Math.ceil(remaining)+' дн.');
    window.uiManager?.updateFuel(Math.max(0,state.fuel-state.totalDv),state.fuel,(state.phase==='aiming'||state.phase==='editing')?+$('impulse').value:0);
    window.uiManager?.updateCharges(state.charges,state.maxCharges);window.uiManager?.updateHull?.(100-state.damage);window.__solarCurrentCharges=state.charges;
  }
  function updateRadiation(){
    const distance=Math.hypot(state.ship.x,state.ship.y,state.ship.z);
    const level=THREE.MathUtils.clamp((980-distance)/760,0,1);state.radiation=level;
    const pct=Math.round(level*100),bar=$('radiationBar'),value=$('radiationValue'),stateLabel=$('radiationState'),hud=$('radiationHud'),warning=$('radiationWarning');
    if(bar)bar.style.width=pct+'%';if(value)value.textContent=pct+'%';
    const gameplayActive=['aiming','editing','flying'].includes(state.phase);
    const critical=gameplayActive&&level>=.97;
    if(hud)hud.classList.toggle('critical',critical);
    if(stateLabel){stateLabel.textContent=critical?'КРИТИЧЕСКИЙ ПЕРЕГРЕВ':level>.68?'СИЛЬНЫЕ ПОМЕХИ':level>.28?'ПОВЫШЕННЫЙ ФОН':'НОРМА';}
    document.body.style.setProperty('--radiation-intensity',String(level*.72));
    document.body.classList.toggle('radiation-active',level>.08);document.body.classList.toggle('radiation-critical',critical);
    if(warning)warning.hidden=!(critical&&state.phase!=='won'&&state.phase!=='lost');
    const action=$('hudAction');
    if(action){
      action.disabled=critical;
      if(critical)action.textContent='ПОМЕХИ ЭЛЕКТРОНИКИ';
      else if(state.phase==='aiming')action.textContent=state.navigationMode==='manual'?'РУЧНОЙ СТАРТ':'ЗАПУСК';
      else if(state.phase==='flying'||state.phase==='editing')action.textContent='КОРРЕКЦИЯ';
    }
    if($('tiltSlider'))$('tiltSlider').disabled=critical;
    if($('applyImpulseBtn'))$('applyImpulseBtn').disabled=critical;
    if($('pilotMainBurn'))$('pilotMainBurn').disabled=critical;
    if($('pilotMicroBurn'))$('pilotMicroBurn').disabled=critical;
    document.querySelectorAll('[data-pilot-turn]').forEach(button=>button.disabled=critical);
    if($('trajectory'))$('trajectory').disabled=critical;
    if($('elevation'))$('elevation').disabled=critical;
    if(critical){state.markerPlacementActive=false;document.body.classList.remove('marker-placement');$('markerPlaceBtn').classList.remove('active');$('markerPlaceBtn').textContent='УСТАНОВИТЬ МАРКЕР НА КАРТЕ';state.pilot.main=false;state.pilot.micro=false;}
  }
  function resize(){const w=canvas.clientWidth||640,h=canvas.clientHeight||400;renderer.setSize(w,h,false);const aspect=w/h,halfH=ORTHO_VIEW_HEIGHT/2;camera.left=-halfH*aspect;camera.right=halfH*aspect;camera.top=halfH;camera.bottom=-halfH;camera.updateProjectionMatrix();}
  new ResizeObserver(resize).observe(canvas);resize();
  function updatePlanetPositions(absoluteDay){
    const a=anglesAt(absoluteDay);for(const p of planets){const v=orbitalPosition(p,a[p.key]),o=planetMeshes[p.key];o.mesh.position.copy(v);o.label.position.copy(v).add(new THREE.Vector3(0,(p.visualRadius||p.radius*2)+40,0));captureFields[p.key].position.copy(v);if(p.key==='earth'){const cloud=o.mesh.getObjectByName('earth-cloud-layer');if(cloud)cloud.rotation.y+=.0009;}}
    for(const m of moonMeshes){const d=m.data,parent=planetMeshes[d.parent].mesh.position,angle=d.phase+absoluteDay*d.rate,pos=new THREE.Vector3(parent.x+Math.cos(angle)*d.distance,parent.y+Math.sin(angle)*d.distance*.22,parent.z+Math.sin(angle)*d.distance);m.mesh.position.copy(pos);m.label.position.copy(pos).add(new THREE.Vector3(0,d.size+1.5,0));}
    asteroidBelt.rotation.y=absoluteDay*.000014;
  }
  function updateProjectionGuides(){for(const p of planets){const pos=planetMeshes[p.key].mesh.position,g=projectionGuides[p.key];g.line.geometry.dispose();g.line.geometry=new THREE.BufferGeometry().setFromPoints([pos,new THREE.Vector3(pos.x,0,pos.z)]);g.dot.position.set(pos.x,.4,pos.z);}const q=ship.position,g=shipProjection;g.line.geometry.dispose();g.line.geometry=new THREE.BufferGeometry().setFromPoints([q,new THREE.Vector3(q.x,0,q.z)]);g.dot.position.set(q.x,.5,q.z);}
  function checkMissionObjects(){
    const t=performance.now()*.001;
    for(const o of missionObjects){
      if(o.type==='marker')continue;
      o.mesh.rotation.y+=o.type==='hazard'?(o.spin||.004):.012;o.mesh.rotation.x+=o.type==='hazard'?.002:.006;
      if(o.type!=='hazard'&&o.mesh.position)o.mesh.position.y=o.baseY+Math.sin(t*1.6+missionObjects.indexOf(o))*2.2;
      if(state.collected.has(o.id))continue;
      const physicalShipPosition=new THREE.Vector3(state.ship.x,state.ship.y,state.ship.z);if(physicalShipPosition.distanceTo(o.mesh.position)>=o.radius)continue;
      state.collected.add(o.id);o.mesh.visible=false;
      if(o.type==='fuel'){
        state.fuel=Math.min(100,state.fuel+o.value);$('impulse').max=Math.max(0,state.fuel-state.totalDv).toFixed(2);$('impulseHint').textContent='ТОПЛИВНАЯ КАПСУЛА · восстановлено '+o.value.toFixed(1)+' ΔV';
      } else if(o.type==='charge'){
        state.charges=Math.min(state.maxCharges+2,state.charges+1);state.maxCharges=Math.max(state.maxCharges,state.charges);$('impulseHint').textContent='ЗАРЯД КОРРЕКЦИИ · +1 ячейка';
      } else if(o.type==='score'){
        state.scoreMultiplier+=o.value;$('impulseHint').textContent='НАВИГАЦИОННЫЙ МАЯК · множитель награды x'+state.scoreMultiplier.toFixed(2);
      } else if(o.type==='hazard'){
        state.damage=Math.min(100,state.damage+25);state.totalDv=Math.min(state.fuel,state.totalDv+.18);
        const velocity=new THREE.Vector3(state.ship.vx,state.ship.vy,state.ship.vz);velocity.add(new THREE.Vector3((Math.random()-.5)*.03,(Math.random()-.5)*.024,(Math.random()-.5)*.03));state.ship.vx=velocity.x;state.ship.vy=velocity.y;state.ship.vz=velocity.z;
        $('impulseHint').textContent='СТОЛКНОВЕНИЕ С ОБЛОМКАМИ · корпус повреждён на 25%, курс сбит';
        if(state.damage>=100){finishFlight(false,'КА потерян: критическое повреждение корпуса после столкновений с космическим мусором.');return;}
      }
      updateHud();
    }
  }
  function refreshTrail(){trail.geometry.dispose();trail.geometry=new THREE.BufferGeometry().setFromPoints(state.trail.map(p=>renderedShipPosition(p,Number.isFinite(p.day)?p.day:state.epochDay+state.time)));}
  function finishFlight(won,message){
    state.phase=won?'won':'lost';state.pilot.main=false;state.pilot.micro=false;state.pilot.keys.clear();document.body.classList.add('mission-ended');document.body.classList.remove('manual-pilot-active','navigation-aiming','impulse-edit-active','marker-placement');$('resultText').className=won?'win':'lose';$('resultText').textContent=message;$('result-panel').classList.remove('hidden');
    const action=$('hudAction');if(action){action.textContent=won?'МИССИЯ ВЫПОЛНЕНА':'МИССИЯ ЗАВЕРШЕНА';action.disabled=true;}
    if(won&&!state.rewardPaid){state.rewardPaid=true;const base=state.mode==='challenge'?(state.contract?.reward||1000):300;const payout=state.mode==='challenge'?Math.round(base*state.scoreMultiplier):300;window.uiManager?.addCredits?.(payout);$('resultText').textContent+=' Награда: +'+payout.toLocaleString('ru-RU')+' CR.';}
  }
  function checkPlanetCollision(){
    const day=state.epochDay+state.time,prevDay=day-(state.previousStep||STEP),targetKey=$('targetPlanet').value,prev=state.previousShip||state.ship;
    for(const p of planets){
      const b=orbitalPosition(p,p.phase+meanMotion(p)*day),bp=orbitalPosition(p,p.phase+meanMotion(p)*prevDay),dx=state.ship.x-b.x,dy=state.ship.y-b.y,dz=state.ship.z-b.z,d=Math.hypot(dx,dy,dz),zone=captureRadius(p);
      const rx=prev.x-bp.x,ry=prev.y-bp.y,rz=prev.z-bp.z,vx=dx-rx,vy=dy-ry,vz=dz-rz,v2=vx*vx+vy*vy+vz*vz,u=v2>1e-16?Math.max(0,Math.min(1,-(rx*vx+ry*vy+rz*vz)/v2)):1,closest=Math.hypot(rx+vx*u,ry+vy*u,rz+vz*u);
      if(d>zone||closest>zone)state.captureArmed[p.key]=true;
      if(state.contract?.type==='tourist'&&p.key===state.contract.waypointKey&&!state.waypointReached&&Math.min(d,closest)<=zone*1.35){
        state.waypointReached=true;state.contract.waypointReached=true;$('targetStatus').textContent='Промежуточная точка '+p.name+' пройдена. Теперь выполните захват орбиты '+(planets.find(x=>x.key===targetKey)?.name||'целевой планеты')+'.';
        $('challengeWaypoint').textContent='✓ ПРОМЕЖУТОЧНАЯ ТОЧКА · '+p.name.toUpperCase()+' ПРОЙДЕНА';
      }
      if(p.key===targetKey&&state.captureArmed[p.key]&&Math.min(d,closest)<=zone){
        const targetName=p.name;
        if(state.contract?.type==='tourist'&&!state.waypointReached){$('targetStatus').textContent='Контракт ТУРИСТ: сначала пройдите вблизи промежуточной планеты '+(planets.find(x=>x.key===state.contract.waypointKey)?.name||'')+'.';}
        else {
          const eps=.05,ta=orbitalPosition(p,p.phase+meanMotion(p)*(day-eps)),tb=orbitalPosition(p,p.phase+meanMotion(p)*(day+eps)),tv=tb.sub(ta).multiplyScalar(1/(2*eps)),rv=Math.hypot(state.ship.vx-tv.x,state.ship.vy-tv.y,state.ship.vz-tv.z);
          if(rv<.08){finishFlight(true,'ЗАХВАТ ОРБИТЫ '+targetName.toUpperCase()+'! Относительная скорость '+rv.toFixed(3)+'. Миссия выполнена.');return true;}
          else if(Math.min(d,closest)<zone*.9){$('targetStatus').textContent='Перелёт: скорость относительно '+targetName+' слишком высока ('+rv.toFixed(2)+'). Нужна тормозная коррекция.';}
        }
      }
      if(p.key!==$('startPlanet').value&&d<(p.radius*2)+0.0002){finishFlight(false,'КА потерян: столкновение с планетой '+p.name+'. Для победы нужно войти в зону захвата на безопасной относительной скорости.');return true;}
    }
    return false;
  }
  let cameraView='iso';const cameraOffset=new THREE.Vector3(0,80,180);let menuDay=0;
  function currentFocusPosition(){if(state.phase==='setup'&&(document.body.classList.contains('title-screen')||document.body.classList.contains('hangar-screen')))return null;if(state.cameraFocus==='free')return null;const day=(state.phase==='setup'||state.phase==='aiming')?+$('startDay').value:state.epochDay+state.time;if(state.cameraFocus==='target'){const tp=planets.find(p=>p.key===$('targetPlanet').value)||planets[3];return orbitalPosition(tp,tp.phase+meanMotion(tp)*day);}const q=(state.phase==='setup'||state.phase==='aiming')?state.ship||initialShip():state.ship;return renderedShipPosition(q);}
  function snapCameraToFocus(){const focus=currentFocusPosition();if(!focus)return;let offset=(state.phase==='setup'||state.phase==='aiming')?new THREE.Vector3(0,18,42):cameraOffset;if(cameraView==='iso'){const L=Math.max(90,offset.length());offset.set(L*.58,L*.72,L*.58);}if(cameraView==='top'){const L=Math.max(90,offset.length());offset.set(0,L*Math.sin(THREE.MathUtils.degToRad(75)),L*Math.cos(THREE.MathUtils.degToRad(75)));}if(cameraView==='side'){const L=Math.max(90,offset.length());offset.set(L,L*.025,0);}controls.target.copy(focus);camera.position.copy(focus).add(offset);camera.zoom=state.phase==='setup'?1:5000;camera.updateProjectionMatrix();controls.update();}
  window.__solarSetPaused=value=>{state.paused=!!value;};window.__solarSetTimeScale=value=>{state.timeScale=Math.max(1,Number(value)||1);};window.__solarSetCameraMode=mode=>{
    if(mode==='system'){cameraView='system';state.cameraFocus='free';document.body.classList.remove('cockpit-view');controls.enabled=true;controls.target.set(0,0,0);camera.position.set(0,24000,24000);camera.zoom=.9;camera.up.set(0,1,0);camera.lookAt(0,0,0);camera.updateProjectionMatrix();controls.update();return;}
    if(mode==='cockpit'){cameraView='cockpit';state.cameraFocus='free';document.body.classList.add('cockpit-view');controls.enabled=false;camera.zoom=5000;camera.updateProjectionMatrix();return;}
    document.body.classList.remove('cockpit-view');cameraView=mode==='top'||mode==='side'?mode:'iso';state.cameraFocus='ship';controls.enabled=true;camera.up.set(0,1,0);camera.zoom=5000;camera.updateProjectionMatrix();const focus=currentFocusPosition();if(focus){let offset=cameraOffset.clone();if(cameraView==='top'){const L=Math.max(90,cameraOffset.length());offset.set(0,L*Math.sin(THREE.MathUtils.degToRad(75)),L*Math.cos(THREE.MathUtils.degToRad(75)));}if(cameraView==='side'){const L=Math.max(90,cameraOffset.length());offset.set(L,L*.025,0);}const dest=focus.clone().add(offset);const from=camera.position.clone(),targetFrom=controls.target.clone();let n=0;const animate=()=>{n++;const k=1-Math.pow(1-n/18,3);camera.position.copy(from).lerp(dest,k);controls.target.copy(targetFrom).lerp(focus,k);if(n<18)requestAnimationFrame(animate);};animate();}
  };window.__solarSetSensitivity=value=>{controls.rotateSpeed=Math.max(.2,Math.min(2,Number(value)||1));};
  const MAIN_ENGINE_DV_PER_DAY=.08,RCS_DV_PER_DAY=MAIN_ENGINE_DV_PER_DAY*.001,PILOT_TURN_RATE=.72;
  function setNavigationMode(mode){
    state.navigationMode=mode==='manual'?'manual':'impulse';
    const manual=state.navigationMode==='manual';
    if(manual&&state.markerPlacementActive)setMarkerPlacement(false);
    if(manual&&state.phase==='flying'&&!state.pilot.initialized){const velocity=new THREE.Vector3(state.ship.vx,state.ship.vy,state.ship.vz);if(velocity.lengthSq()<1e-10)velocity.set(0,0,1);state.pilot.orientation.setFromUnitVectors(new THREE.Vector3(0,0,1),velocity.normalize());state.pilot.initialized=true;}
    $('navManualMode').classList.toggle('selected',manual);$('navImpulseMode').classList.toggle('selected',!manual);
    $('manualPilotPanel').hidden=!manual;
    $('manualStartWrap').hidden=!(manual&&state.phase==='aiming');
    $('impulse-controls').classList.toggle('hidden',manual||state.phase==='flying');
    $('trajectoryEditActions').classList.toggle('hidden',manual||state.phase==='flying');
    document.body.classList.toggle('manual-pilot-active',manual&&state.phase!=='setup');
    document.body.classList.toggle('navigation-aiming',state.phase==='aiming');
    document.body.classList.toggle('impulse-edit-active',state.phase==='editing');
    $('flightModeHint').textContent=manual?'Ручной режим: ориентируйте корабль и управляйте тягой. Микродвигатели не расходуют заряды коррекции.':'Импульсная навигация: задайте точку маркером, проверьте прогноз и подтвердите манёвр.';
    $('pilotStatus').textContent=manual?'РУЧНОЕ УПРАВЛЕНИЕ АКТИВНО':'ОЖИДАНИЕ КОМАНД';
    const action=$('hudAction');if(action&&state.phase==='aiming')action.textContent=manual?'РУЧНОЙ СТАРТ':'ЗАПУСК';
  }
  function pilotForward(){return new THREE.Vector3(0,0,1).applyQuaternion(state.pilot.orientation).normalize();}
  function applyPilotControls(h){
    if(state.navigationMode!=='manual'||state.phase!=='flying'||state.radiation>=.97)return;
    const keys=state.pilot.keys,yaw=(keys.has('d')?1:0)-(keys.has('a')?1:0),pitch=(keys.has('w')?1:0)-(keys.has('s')?1:0),roll=(keys.has('e')?1:0)-(keys.has('q')?1:0);
    const turnMagnitude=Math.abs(yaw)+Math.abs(pitch)+Math.abs(roll);
    if(turnMagnitude>0){
      state.pilot.orientation.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw*PILOT_TURN_RATE*h));
      state.pilot.orientation.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),pitch*PILOT_TURN_RATE*h));
      state.pilot.orientation.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),roll*PILOT_TURN_RATE*h));
      const attitudeCost=Math.min(Math.max(0,state.fuel-state.totalDv),RCS_DV_PER_DAY*h*turnMagnitude);state.totalDv+=attitudeCost;
    }
    const isMain=state.pilot.main||keys.has('space'),isMicro=state.pilot.micro||keys.has('shift');
    let rate=isMain?MAIN_ENGINE_DV_PER_DAY:isMicro?RCS_DV_PER_DAY:0;
    if(rate>0){const dv=Math.min(Math.max(0,state.fuel-state.totalDv),rate*h),forward=pilotForward();state.ship.vx+=forward.x*dv;state.ship.vy+=forward.y*dv;state.ship.vz+=forward.z*dv;state.totalDv+=dv;}
    if(state.totalDv>=state.fuel-1e-8){state.pilot.main=false;state.pilot.micro=false;$('pilotStatus').textContent='ТОПЛИВО ИСЧЕРПАНО';}
    else if(isMain)$('pilotStatus').textContent='ОСНОВНОЙ ДВИГАТЕЛЬ · ТЯГА';
    else if(isMicro||turnMagnitude>0)$('pilotStatus').textContent='МАНЕВРОВЫЕ ДВИГАТЕЛИ · КОРРЕКЦИЯ';
    else $('pilotStatus').textContent='ОЖИДАНИЕ КОМАНД';
  }
  function startManualFlight(){
    if(state.phase!=='aiming')return;
    const velocity=new THREE.Vector3(state.ship.vx,state.ship.vy,state.ship.vz);if(velocity.lengthSq()<1e-10)velocity.set(0,0,1);
    state.pilot.orientation.setFromUnitVectors(new THREE.Vector3(0,0,1),velocity.normalize());state.pilot.initialized=true;state.pilot.keys.clear();state.pilot.main=false;state.pilot.micro=false;
    state.phase='flying';setMarkerPlacement(false);maneuverMarker.visible=false;maneuverMarkerLine.visible=false;maneuverPlaneGuide.visible=false;thrustArrow.visible=false;state.trail=[{...state.ship,day:state.epochDay+state.time}];state.captureArmed=Object.fromEntries(planets.map(p=>[p.key,p.key!==$('startPlanet').value]));
    $('setup-panel').classList.add('hidden');$('trajectoryEditActions').classList.add('hidden');$('manualStartWrap').hidden=true;
    window.uiManager?.setScreen?.('game');state.cameraFocus='ship';setNavigationMode('manual');snapCameraToFocus();updateHud();
  }
  window.__solarManualLaunch=startManualFlight;window.__solarGetNavigationMode=()=>state.navigationMode;
  $('navManualMode').addEventListener('click',()=>{if(state.phase==='editing')return;setNavigationMode('manual');});
  $('navImpulseMode').addEventListener('click',()=>{
    if(state.phase==='flying'&&state.navigationMode==='manual'){
      if(window.__solarBeginCorrection?.()===false){$('pilotStatus').textContent='НЕТ ЗАРЯДОВ ДЛЯ ИМПУЛЬСНОЙ КОРРЕКЦИИ';return;}
    } else setNavigationMode('impulse');
  });
  $('manualStartBtn').addEventListener('click',startManualFlight);
  function bindHoldButton(button,activate,deactivate){
    if(!button)return;
    const down=e=>{e.preventDefault();activate();button.classList.add('active');try{button.setPointerCapture(e.pointerId);}catch(_){}};
    const up=e=>{if(e)e.preventDefault();deactivate();button.classList.remove('active');};
    button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up);
  }
  bindHoldButton($('pilotMainBurn'),()=>state.pilot.main=true,()=>state.pilot.main=false);
  bindHoldButton($('pilotMicroBurn'),()=>state.pilot.micro=true,()=>state.pilot.micro=false);
  document.querySelectorAll('[data-pilot-turn]').forEach(button=>{
    const map={'pitch-up':'w','pitch-down':'s','yaw-left':'a','yaw-right':'d','roll-left':'q','roll-right':'e'},key=map[button.dataset.pilotTurn];
    bindHoldButton(button,()=>state.pilot.keys.add(key),()=>state.pilot.keys.delete(key));
  });
  function isTypingTarget(target){return !!target?.closest?.('input,select,textarea,[contenteditable="true"]');}
  window.addEventListener('keydown',e=>{
    if(isTypingTarget(e.target))return;
    const key=e.key.toLowerCase(),manual=state.navigationMode==='manual'&&state.phase==='flying';
    if(manual){
      if(['w','a','s','d','q','e'].includes(key)){state.pilot.keys.add(key);e.preventDefault();}
      if(e.code==='Space'){state.pilot.keys.add('space');e.preventDefault();}
      if(e.key==='Shift'||e.code==='ShiftLeft'||e.code==='ShiftRight'){state.pilot.keys.add('shift');e.preventDefault();}
    }
    if(['arrowup','arrowdown','arrowleft','arrowright'].includes(key)||(!manual&&['w','a','s','d'].includes(key)))state.cameraKeys.add(key);
  });
  window.addEventListener('keyup',e=>{
    const key=e.key.toLowerCase();state.pilot.keys.delete(key);state.cameraKeys.delete(key);
    if(e.code==='Space')state.pilot.keys.delete('space');if(e.key==='Shift')state.pilot.keys.delete('shift');
  });
  window.addEventListener('blur',()=>{state.pilot.keys.clear();state.cameraKeys.clear();state.pilot.main=false;state.pilot.micro=false;});
  function panCameraFromKeys(){
    if(!state.cameraKeys.size)return;
    const forward=new THREE.Vector3();camera.getWorldDirection(forward);const right=new THREE.Vector3().crossVectors(forward,camera.up).normalize();
    const units=(camera.top-camera.bottom)/Math.max(1,canvas.clientHeight)*9,move=new THREE.Vector3();
    if(state.cameraKeys.has('arrowleft')||state.cameraKeys.has('a'))move.addScaledVector(right,-units);if(state.cameraKeys.has('arrowright')||state.cameraKeys.has('d'))move.addScaledVector(right,units);
    if(state.cameraKeys.has('arrowup')||state.cameraKeys.has('w'))move.addScaledVector(camera.up,units);if(state.cameraKeys.has('arrowdown')||state.cameraKeys.has('s'))move.addScaledVector(camera.up,-units);
    camera.position.add(move);controls.target.add(move);
  }

  function loop(){requestAnimationFrame(loop);if(state.phase==='flying'&&!state.paused){const steps=Math.min(40,Math.round(state.timeScale*4));for(let i=0;i<steps;i++){state.previousShip={...state.ship};state.previousStep=STEP;if(state.time<3){const h=STEP/10;for(let j=0;j<10;j++){applyPilotControls(h);integrate(state.ship,h,state.time+j*h);}}else{applyPilotControls(STEP);integrate(state.ship,STEP,state.time);}state.time+=STEP;if(checkPlanetCollision())break;if(Math.hypot(state.ship.x,state.ship.y,state.ship.z)>80000){finishFlight(false,'КА потерян: аппарат покинул пределы моделируемой системы.');break;}}state.trail.push({...state.ship,day:state.epochDay+state.time});if(state.trail.length>4000)state.trail.shift();refreshTrail();updateHud();if(state.phase==='flying'&&state.time>+$('timeLimit').value)finishFlight(false,'КА потерян: время полёта истекло.');}else if(state.phase==='editing'&&state.bulletTime&&!state.paused){const h=STEP*.2;state.previousShip={...state.ship};state.previousStep=h;integrate(state.ship,h,state.time);state.time+=h;if(checkPlanetCollision()){}else if(Math.hypot(state.ship.x,state.ship.y,state.ship.z)>80000)finishFlight(false,'КА потерян: аппарат покинул пределы моделируемой системы.');state.trail.push({...state.ship,day:state.epochDay+state.time});if(state.trail.length>4000)state.trail.shift();refreshTrail();updateHud();if(state.phase==='editing'&&state.time>+$('timeLimit').value)finishFlight(false,'КА потерян: время полёта истекло.');}
    if(state.phase==='setup'&&(document.body.classList.contains('title-screen')||document.body.classList.contains('hangar-screen')))menuDay+=.003;
    updatePlanetPositions((state.phase==='setup'||state.phase==='aiming')?+$('startDay').value+menuDay:state.epochDay+state.time);
    const s=(state.phase==='setup'||state.phase==='aiming')?(state.ship||initialShip()):state.ship;ship.position.copy(renderedShipPosition(s));
    if(state.navigationMode==='manual'&&state.phase==='flying'){ship.quaternion.copy(state.pilot.orientation);}else{const heading=(state.phase==='aiming'||state.phase==='editing')?aimVector(s,+$('trajectory').value,+$('elevation').value):new THREE.Vector3(s.vx,s.vy,s.vz);if(heading.lengthSq()<1e-10)heading.set(0,0,1);else heading.normalize();ship.userData.lastHeading.lerp(heading,.16).normalize();ship.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),ship.userData.lastHeading);}
    if(cameraView==='cockpit'&&['aiming','editing','flying'].includes(state.phase)){
      const forward=new THREE.Vector3(0,0,1).applyQuaternion(ship.quaternion).normalize(),up=new THREE.Vector3(0,1,0).applyQuaternion(ship.quaternion).normalize();
      camera.position.copy(ship.position).addScaledVector(forward,-.018).addScaledVector(up,.006);camera.up.copy(up);controls.target.copy(ship.position).addScaledVector(forward,500);camera.lookAt(controls.target);
    }
    const showImpulseMarker=(state.phase==='aiming'||state.phase==='editing')&&state.navigationMode==='impulse';maneuverMarker.visible=showImpulseMarker;maneuverMarkerLine.visible=showImpulseMarker;maneuverPlaneGuide.visible=showImpulseMarker;thrustArrow.visible=showImpulseMarker;
    ship.userData.habRing.rotation.z+=.012;const plumePulse=.82+Math.sin(performance.now()*.012)*.18,plumeActive=state.navigationMode==='manual'&&state.phase==='flying'&&(state.pilot.main||state.pilot.micro||state.pilot.keys.has('space')||state.pilot.keys.has('shift'));ship.userData.engineGlow.forEach((plume,i)=>{plume.visible=plumeActive;plume.scale.set(1,plumePulse*(i%2?.72:1),1);});
    sunUniforms.uTime.value=performance.now()*.001;solarCorona.rotation.y+=.0012;
    updateRadiation();updateProjectionGuides();if(state.phase==='flying')checkMissionObjects();ship.visible=!(document.body.classList.contains('title-screen')||document.body.classList.contains('hangar-screen'));
    {const focusPos=currentFocusPosition();if(focusPos){const delta=focusPos.clone().sub(controls.target);camera.position.add(delta);controls.target.copy(focusPos);}}
    panCameraFromKeys();if(cameraView!=='cockpit')controls.update();const shake=state.radiation>.72?(state.radiation-.72)*.7:0;const jx=Math.sin(performance.now()*.031)*shake,jy=Math.cos(performance.now()*.027)*shake*.65;
    camera.position.x+=jx;camera.position.y+=jy;renderer.render(scene,camera);camera.position.x-=jx;camera.position.y-=jy;
    if(window.__hideFallbackSolarScene)window.__hideFallbackSolarScene();}
  function showTab(which){$('setup-params').classList.toggle('hidden',which!=='params');$('impulse-controls').classList.toggle('hidden',which!=='impulse');$('paramsTab').classList.toggle('active',which==='params');$('impulseTab').classList.toggle('active',which==='impulse');}
  const dateToDay=value=>{const d=new Date(value+'T00:00:00Z'),epoch=Date.UTC(2026,0,1);return Math.max(0,Math.min(1000,Math.round((d.getTime()-epoch)/86400000)));};
  $('startDate').addEventListener('change',()=>{$('startDay').value=dateToDay($('startDate').value);state.epochDay=+$('startDay').value;if(state.phase==='setup')updatePrediction();});
  const orbitRanges={mercury:[200,10000],venus:[200,10000],earth:[200,35786],mars:[200,17000],jupiter:[1000,500000],saturn:[1000,500000],uranus:[1000,300000],neptune:[1000,300000]};
  function updateMissionOptions(){const start=$('startPlanet').value,target=$('targetPlanet');if(target.value===start){const next=planets.find(p=>p.key!==start);target.value=next.key;}const range=orbitRanges[start]||orbitRanges.earth,orbit=$('orbitAlt');orbit.min=range[0];orbit.max=range[1];orbit.step=range[0]>=1000?100:10;orbit.value=Math.min(range[1],Math.max(range[0],+$('orbitAlt').value));$('orbitAltVal').textContent=orbit.value;target.querySelectorAll('option').forEach(o=>o.disabled=o.value===start);if(state.phase==='setup')updatePrediction();}
  $('startPlanet').addEventListener('change',()=>{updateMissionOptions();if(state.phase==='setup'){state.ship=initialShip();snapCameraToFocus();}const target=planets.find(p=>p.key===$('targetPlanet').value);if(target)$('missionTarget').textContent='ЦЕЛЬ · '+target.name.toUpperCase();});$('difficulty').addEventListener('change',updateMissionOptions);
  $('paramsTab').addEventListener('click',()=>showTab('params'));
  $('impulseTab').addEventListener('click',()=>{showTab('impulse');if(state.phase==='aiming'){$('trajectoryEditActions').classList.remove('hidden');$('applyImpulseBtn').textContent='Запустить КА';setNavigationMode('impulse');updatePrediction();}else if(state.phase==='flying'||state.phase==='editing'){$('setup-panel').classList.remove('hidden');state.previousNavigationMode=state.navigationMode;state.phase='editing';setNavigationMode('impulse');$('trajectoryEditActions').classList.remove('hidden');const remaining=Math.max(0,state.fuel-state.totalDv);$('impulse').max=remaining.toFixed(2);$('impulse').value=Math.min(+$('impulse').value,remaining).toFixed(2);$('impulseVal').textContent=(+$('impulse').value).toFixed(2);$('fuelPreview').textContent=(+$('impulse').value).toFixed(2)+' ΔV';updatePrediction();}else{ $('trajectoryEditActions').classList.add('hidden');updatePrediction();}});
  window.__solarBeginCorrection=()=>{if(state.radiation>=.97){$('impulseHint').textContent='ПЕРЕГРЕВ / ПОМЕХИ ЭЛЕКТРОНИКИ. Отдалитесь от Солнца, чтобы восстановить управление.';return false;}if(state.phase!=='flying'||state.charges<=0)return false;state.charges=Math.max(0,state.charges-1);state.correctionChargePaid=true;state.bulletTime=true;document.body.classList.add('correction-mode');$('impulseTab').click();$('impulseHeading').textContent='Коррекция · BULLET TIME 0.05×';updateHud();return true;};
  function calculateAutopilotVector(){
    const target=planets.find(p=>p.key===$('targetPlanet').value)||planets[3],dv=+$('impulse').value;
    let base;
    if(state.phase==='flying'||state.phase==='editing') base={...state.ship};
    else {base=initialShip();}
    const start=state.phase==='flying'||state.phase==='editing'?state.time:0;
    let best={score:Infinity,az:0,el:0};
    function test(az,el){
      const d=aimVector(base,az,el),q={...base,vx:base.vx+d.x*dv,vy:base.vy+d.y*dv,vz:base.vz+d.z*dv};
      let score=Infinity,bestDay=0;
      for(let i=0;i<900;i++){
        const t=start+i*2,tp=orbitalPosition(target,target.phase+meanMotion(target)*(state.epochDay+t));
        const dist=Math.hypot(q.x-tp.x,q.y-tp.y,q.z-tp.z);
        if(dist<score){score=dist;bestDay=t;}
        integrate(q,2,start+i*2);
        if(Math.hypot(q.x,q.y,q.z)>80000)break;
      }
      if(score<best.score)best={score,az,el,day:bestDay};
    }
    for(let az=-180;az<=180;az+=45)for(let el=-90;el<=90;el+=45)test(az,el);
    let center={...best};
    for(let az=center.az-18;az<=center.az+18;az+=3)for(let el=Math.max(-90,center.el-18);el<=Math.min(90,center.el+18);el+=3)test(az,el);
    center={...best};
    for(let az=center.az-3;az<=center.az+3;az+=.5)for(let el=Math.max(-90,center.el-3);el<=Math.min(90,center.el+3);el+=.5)test(az,el);
    $('trajectory').value=best.az;$('elevation').value=best.el;
    $('trajectory').dispatchEvent(new Event('input',{bubbles:true}));
    $('targetStatus').textContent='Автонаводка рассчитала перехват движущейся планеты: ближайшее сближение через '+best.day.toFixed(0)+' дн., промах '+best.score.toFixed(3)+' (радиус зоны захвата '+captureRadius(target).toFixed(3)+').';
    updatePrediction();
  }
  // Level 3 exposes the same numerical trajectory optimiser as an autopilot command.
  window.__solarAutoPilot=()=>{if((window.uiManager?.getAutopilotLevel?.()||0)<3)return;if(state.phase!=='aiming'&&state.phase!=='editing')return;calculateAutopilotVector();$('impulseHint').textContent='Автопилот подобрал вектор по численному прогнозу. Проверьте пунктир и подтвердите импульс.';};
  // Map-based impulse marker: place a point on the selected orbital plane instead of dragging the spacecraft like a slingshot.
  const tilt=$('tiltControl'),tiltSlider=$('tiltSlider'),tiltValue=$('tiltValue');
  function syncTilt(){tiltSlider.value=$('elevation').value;tiltValue.textContent=Math.round(+$('elevation').value)+'°';}
  function updateThrustArrow(){const q=state.ship||initialShip(),d=aimVector(q,+$('trajectory').value,+$('elevation').value),len=Math.max(.12,Math.min(1.7,+$('impulse').value*.3)),pos=renderedShipPosition(q);thrustArrow.position.copy(pos);thrustArrow.setDirection(d);thrustArrow.setLength(len,Math.max(.035,len*.18),Math.max(.018,len*.09));thrustArrow.visible=(state.phase==='aiming'||state.phase==='editing')&&state.navigationMode==='impulse';syncMarkerVisual(q);}
  function setMarkerPlacement(active){state.markerPlacementActive=!!active;document.body.classList.toggle('marker-placement',state.markerPlacementActive);$('markerPlaceBtn').classList.toggle('active',state.markerPlacementActive);$('markerPlaceBtn').textContent=state.markerPlacementActive?'ВЫБЕРИТЕ ТОЧКУ НА КАРТЕ…':'УСТАНОВИТЬ МАРКЕР НА КАРТЕ';if(state.markerPlacementActive)$('impulseHint').textContent='Выберите точку мышью или касанием. Маркер будет спроецирован на текущую орбитальную плоскость.';}
  function setMarkerFromEvent(e){
    const q=state.ship||initialShip(),rect=canvas.getBoundingClientRect(),frame=planeFrame(q);frame.origin.copy(renderedShipPosition(q));
    maneuverPointer.x=((e.clientX-rect.left)/rect.width)*2-1;maneuverPointer.y=-((e.clientY-rect.top)/rect.height)*2+1;
    maneuverRaycaster.setFromCamera(maneuverPointer,camera);
    const plane=new THREE.Plane(frame.normal,-frame.normal.dot(frame.origin)),hit=new THREE.Vector3();
    if(!maneuverRaycaster.ray.intersectPlane(plane,hit)){$('impulseHint').textContent='Не удалось пересечь луч камеры с орбитальной плоскостью. Измените угол камеры и повторите.';return false;}
    const delta=hit.sub(frame.origin);delta.addScaledVector(frame.normal,-delta.dot(frame.normal));
    if(delta.length()<.06){$('impulseHint').textContent='Выберите точку подальше от корабля, чтобы задать направление импульса.';return false;}
    state.markerRadius=THREE.MathUtils.clamp(delta.length(),.15,1.5);state.markerAzimuth=THREE.MathUtils.radToDeg(Math.atan2(delta.dot(frame.crossTrack),delta.dot(frame.prograde)));
    $('trajectory').value=String(state.markerAzimuth);$('trajectory').dispatchEvent(new Event('input',{bubbles:true}));
    $('markerState').textContent='МАРКЕР ЗАФИКСИРОВАН · '+(state.planeMode==='auto'?'AUTO':'MANUAL');
    setMarkerPlacement(false);updatePrediction();updateThrustArrow();return true;
  }
  canvas.addEventListener('pointerdown',e=>{if(!state.markerPlacementActive||state.radiation>=.97||(state.phase!=='aiming'&&state.phase!=='editing'))return;e.preventDefault();e.stopPropagation();setMarkerFromEvent(e);},{capture:true});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  $('markerPlaceBtn').addEventListener('click',()=>setMarkerPlacement(!state.markerPlacementActive));
  $('markerAutoPlaneBtn').addEventListener('click',()=>{state.planeMode='auto';$('markerAutoPlaneBtn').classList.add('selected');$('markerManualPlaneBtn').classList.remove('selected');$('manualPlaneControls').hidden=true;$('markerState').textContent='ОРБИТАЛЬНАЯ ПЛОСКОСТЬ · AUTO';updatePrediction();updateThrustArrow();});
  $('markerManualPlaneBtn').addEventListener('click',()=>{state.planeMode='manual';$('markerManualPlaneBtn').classList.add('selected');$('markerAutoPlaneBtn').classList.remove('selected');$('manualPlaneControls').hidden=false;$('markerState').textContent='ОРБИТАЛЬНАЯ ПЛОСКОСТЬ · MANUAL';updatePrediction();updateThrustArrow();});
  $('planeNode').addEventListener('input',()=>{state.planeNode=+$('planeNode').value;$('planeNodeVal').textContent=state.planeNode+'°';updatePrediction();updateThrustArrow();});
  $('planeInclination').addEventListener('input',()=>{state.planeInclination=+$('planeInclination').value;$('planeInclinationVal').textContent=state.planeInclination+'°';updatePrediction();updateThrustArrow();});
  document.querySelectorAll('[data-marker-shift]').forEach(button=>button.addEventListener('click',()=>{$('trajectory').value=THREE.MathUtils.clamp(+$('trajectory').value+(+button.dataset.markerShift)*5,-180,180);$('trajectory').dispatchEvent(new Event('input',{bubbles:true}));}));
  tiltSlider.addEventListener('input',()=>{$('elevation').value=tiltSlider.value;$('elevation').dispatchEvent(new Event('input',{bubbles:true}));syncTilt();updateThrustArrow();});
  $('focusShipBtn').addEventListener('click',()=>{state.cameraFocus='ship';snapCameraToFocus();});
  $('focusTargetBtn').addEventListener('click',()=>{state.cameraFocus='target';snapCameraToFocus();});$('freeCameraBtn').addEventListener('click',()=>{state.cameraFocus='free';});
  $('launchBtn').addEventListener('click',()=>{
    document.body.classList.remove('mission-ended','cockpit-view');cameraView='iso';controls.enabled=true;camera.up.set(0,1,0);document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view==='ship'));state.epochDay=+$('startDay').value;state.time=0;state.fuel=+$('fuel').value;state.totalDv=0;
    state.maxCharges=state.mode==='challenge'&&state.contract?state.contract.charges:(window.uiManager?.getMaxCharges?.()||3);state.charges=state.maxCharges;
    state.paused=false;state.rewardPaid=false;state.waypointReached=false;state.damage=0;state.scoreMultiplier=1;state.radiation=0;
    if(state.contract)state.contract.waypointReached=false;
    state.ship=initialShip();state.phase='aiming';state.cameraFocus='ship';cameraView='iso';controls.enabled=true;document.body.classList.remove('cockpit-view','mission-ended');state.captureArmed={};state.previousShip={...state.ship};state.trail=[{...state.ship,day:state.epochDay+state.time}];buildMissionObjects();
    $('impulse').max=state.fuel.toFixed(2);$('impulse').value=Math.min(+$('impulse').value,state.fuel).toFixed(2);state.markerAzimuth=+$('trajectory').value;state.planeMode='auto';$('markerAutoPlaneBtn').classList.add('selected');$('markerManualPlaneBtn').classList.remove('selected');$('manualPlaneControls').hidden=true;setNavigationMode('impulse');showTab('impulse');$('setup-params').classList.add('hidden');$('setup-panel').classList.remove('hidden');$('impulse-controls').classList.remove('hidden');$('trajectoryEditActions').classList.remove('hidden');$('applyImpulseBtn').textContent='Запустить КА';$('impulseHeading').textContent='Начальная траектория — время остановлено';$('flight-panel').classList.remove('hidden');$('launchBtn').disabled=true;
    const action=$('hudAction');if(action){action.disabled=false;action.textContent='ЗАПУСК';}
    window.uiManager?.refreshContractBrief?.();snapCameraToFocus();updateHud();updatePrediction();updateThrustArrow();
  });
  window.__solarModuleLaunchBound=true;
  $('restartBtn').addEventListener('click',()=>{
    document.body.classList.remove('mission-ended','cockpit-view');cameraView='iso';controls.enabled=true;camera.up.set(0,1,0);document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view==='ship'));for(const o of missionObjects)o.mesh.visible=false;document.body.classList.remove('correction-mode','radiation-active','radiation-critical');document.body.style.setProperty('--radiation-intensity','0');
    state.correctionChargePaid=false;state.bulletTime=false;state.dragging=false;state.markerPlacementActive=false;state.pilot.initialized=false;state.pilot.keys.clear();state.pilot.main=false;state.pilot.micro=false;document.body.classList.remove('manual-pilot-active','navigation-aiming','impulse-edit-active','marker-placement');controls.enabled=true;tilt.hidden=true;thrustArrow.visible=false;maneuverMarker.visible=false;maneuverMarkerLine.visible=false;state.navigationMode='impulse';state.phase='setup';setNavigationMode('impulse');state.time=0;state.totalDv=0;state.fuel=+$('fuel').value;state.maxCharges=state.mode==='challenge'&&state.contract?state.contract.charges:(window.uiManager?.getMaxCharges?.()||3);state.charges=state.maxCharges;state.paused=false;state.captureArmed={};state.trail=[];state.epochDay=+$('startDay').value;state.waypointReached=false;state.damage=0;state.scoreMultiplier=1;state.radiation=0;state.ship=initialShip();
    $('impulse').max=state.fuel.toFixed(2);$('setup-panel').classList.remove('hidden');$('flight-panel').classList.add('hidden');$('result-panel').classList.add('hidden');$('launchBtn').disabled=false;
    const action=$('hudAction');if(action){action.disabled=false;action.textContent='ЗАПУСК';}$('trajectoryEditActions').classList.add('hidden');$('applyImpulseBtn').textContent='Запустить КА';$('impulseHeading').textContent='Начальная траектория — время остановлено';state.cameraFocus='ship';snapCameraToFocus();updateHud();updatePrediction();updateRadiation();
  });
  document.querySelectorAll('.tsBtn').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('.tsBtn').forEach(b=>b.classList.remove('active'));btn.classList.add('active');state.timeScale=+btn.dataset.ts;}));window.__solarSetTimeScale=value=>{state.timeScale=Math.max(1,Number(value)||1);};
  function updateLabels(){const angle=+$('trajectory').value,elevation=+$('elevation').value,dv=+$('impulse').value;$('trajectoryVal').textContent=angle+'°';$('elevationVal').textContent=elevation+'°';$('impulseVal').textContent=dv.toFixed(2);$('fuelPreview').textContent=dv.toFixed(2)+' ΔV';window.uiManager?.updateFuel?.(Math.max(0,state.fuel-state.totalDv),state.fuel,(state.phase==='aiming'||state.phase==='editing')?dv:0);if(state.phase==='setup'||state.phase==='editing'||state.phase==='aiming')updatePrediction();updateThrustArrow();}
  ['startDay','orbitAlt','trajectory','elevation','impulse'].forEach(id=>$(id).addEventListener('input',()=>{const label=$(id+'Val');if(label&&id==='startDay')label.textContent=$('startDay').value;if(label&&id==='orbitAlt')label.textContent=$('orbitAlt').value;if(id==='trajectory')state.markerAzimuth=+$('trajectory').value;updateLabels();}));
  $('fuel').addEventListener('input',()=>{$('fuelVal').textContent=(+$('fuel').value).toFixed(2);state.fuel=+$('fuel').value;updateHud();});
  $('timeLimit').addEventListener('input',()=>$('timeLimitVal').textContent=$('timeLimit').value);
  $('targetPlanet').addEventListener('change',()=>{const target=planets.find(p=>p.key===$('targetPlanet').value);if(target)$('missionTarget').textContent='ЦЕЛЬ · '+target.name.toUpperCase();updatePrediction();});
  $('applyImpulseBtn').addEventListener('click',()=>{if(state.radiation>=.97){$('impulseHint').textContent='ПЕРЕГРЕВ / ПОМЕХИ ЭЛЕКТРОНИКИ. Коррекция заблокирована до удаления от Солнца.';return;}const dv=+$('impulse').value;if(state.phase==='editing'&&state.charges<=0){$('impulseHint').textContent='Нет зарядов коррекции. Вернитесь в ангар для улучшения двигателей.';return;}if(state.totalDv+dv>state.fuel+1e-8){$('impulseHint').textContent='Недостаточно топлива для коррекции.';return;}if(state.phase!=='aiming'&&state.phase!=='editing')return;const direction=aimVector(state.ship,+$('trajectory').value,+$('elevation').value);state.ship.vx+=direction.x*dv;state.ship.vy+=direction.y*dv;state.ship.vz+=direction.z*dv;state.totalDv+=dv;if(state.phase==='editing'&&!state.correctionChargePaid)state.charges=Math.max(0,state.charges-1);state.correctionChargePaid=false;state.bulletTime=false;document.body.classList.remove('correction-mode');state.trail=[{...state.ship,day:state.epochDay+state.time}];state.phase='flying';setMarkerPlacement(false);setNavigationMode('impulse');window.uiManager?.setScreen?.('game');const hudAction=document.getElementById('hudAction');if(hudAction)hudAction.textContent='КОРРЕКЦИЯ';state.captureArmed=Object.fromEntries(planets.map(p=>{const b=orbitalPosition(p,p.phase+meanMotion(p)*state.epochDay),dist=Math.hypot(state.ship.x-b.x,state.ship.y-b.y,state.ship.z-b.z);return [p.key,dist>captureRadius(p)];}));$('applyImpulseBtn').textContent='Применить импульс';$('impulseHeading').textContent='Коррекция траектории';$('trajectoryEditActions').classList.add('hidden');$('setup-panel').classList.add('hidden');$('impulseHint').textContent='Импульс применён. Можно продолжить полёт или задать новую коррекцию.';updateHud();updatePrediction();});
  $('cancelImpulseBtn').addEventListener('click',()=>{if(state.phase==='aiming'){state.phase='setup';document.body.classList.remove('navigation-aiming','manual-pilot-active','impulse-edit-active');$('flight-panel').classList.add('hidden');$('setup-params').classList.remove('hidden');$('impulse-controls').classList.add('hidden');$('launchBtn').disabled=false;$('applyImpulseBtn').textContent='Запустить КА';window.uiManager?.setScreen?.('mission');snapCameraToFocus();updatePrediction();return;}if(state.phase==='editing')state.phase='flying';document.body.classList.remove('correction-mode','impulse-edit-active');state.correctionChargePaid=false;state.bulletTime=false;$('impulse').max='20.00';$('trajectoryEditActions').classList.add('hidden');$('setup-panel').classList.add('hidden');setNavigationMode(state.previousNavigationMode==='manual'?'manual':'impulse');updatePrediction();});
  state.fuel=+$('fuel').value;state.epochDay=+$('startDay').value;try{window.__solarSetSensitivity?.((Number(localStorage.getItem('solarVoyageSensitivity'))||100)/100);}catch(_){}updateMissionOptions();
  if(window.uiManager?.gameMode==='challenge'){state.mode='challenge';generateChallenge();}else configureSandbox();
  state.fuel=+$('fuel').value;state.ship=initialShip();state.cameraFocus='ship';updatePlanetPositions(state.epochDay);snapCameraToFocus();updateLabels();updateHud();updatePrediction();window.__solarModuleReady=true;loop();
})();
