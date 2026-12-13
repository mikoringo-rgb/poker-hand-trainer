import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type Denomination = 500000 | 100000 | 25000 | 5000;
type Props = { counts: Record<Denomination, number>; enabled: number[] };
type Denom = { value: Denomination; label: string; face: string; edge: string; accent: string; plaque?: boolean };
type Layout = { denom: Denom; stacks: number[]; loose: number };

const DENOMS: Denom[] = [
  { value: 500000, label: '500K', face: '#481536', edge: '#b58a3e', accent: '#f4d77f', plaque: true },
  { value: 100000, label: '100K', face: '#17191e', edge: '#e9e3d4', accent: '#e9c66d' },
  { value: 25000, label: '25K', face: '#d9273a', edge: '#f2e9df', accent: '#ffe3a0' },
  { value: 5000, label: '5K', face: '#168bb7', edge: '#e7edf0', accent: '#f4d77f' },
];

function decompose(d: Denom, count: number): Layout {
  const unit = d.plaque || d.value !== 100000 ? 4 : 10;
  const stacks: number[] = [];
  let remaining = Math.max(0, Math.floor(count));
  while (remaining >= unit) { stacks.push(unit); remaining -= unit; }
  if (stacks.reduce((a, b) => a + b, remaining) !== Math.floor(count)) {
    throw new Error(`Chip count decomposition failed: ${d.label}`);
  }
  return { denom: d, stacks, loose: remaining };
}

export function verifyChipLayouts(): true {
  for (const d of DENOMS) for (let n = 0; n <= 80; n++) {
    const l = decompose(d, n);
    const expected = d.plaque || d.value !== 100000 ? 4 : 10;
    if (l.stacks.some(s => s !== expected) || l.stacks.reduce((a,b)=>a+b, l.loose) !== n) {
      throw new Error(`Invalid chip model count: ${d.label} / ${n}`);
    }
  }
  return true;
}

function makeFaceTexture(d: Denom): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  const cx = 512, cy = 512;
  c.clearRect(0, 0, 1024, 1024);
  c.fillStyle = d.face;
  c.fillRect(0, 0, 1024, 1024);

  if (d.plaque) {
    c.fillStyle = '#2b0d24'; c.fillRect(24, 24, 976, 976);
    c.strokeStyle = d.accent; c.lineWidth = 28; c.strokeRect(34, 34, 956, 956);
    c.strokeStyle = '#fff0bd'; c.lineWidth = 7; c.strokeRect(72, 72, 880, 880);
    c.strokeStyle = '#a77d36'; c.lineWidth = 10; c.strokeRect(105, 105, 814, 814);
    c.fillStyle = d.accent; c.font = 'bold 70px Georgia'; c.textAlign = 'center';
    c.fillText('♠', cx, 265);
    c.font = 'bold 205px Georgia'; c.textBaseline = 'middle'; c.fillText(d.label, cx, 535);
    c.font = 'bold 38px Georgia'; c.fillText('PREMIUM PLAQUE', cx, 735);
    c.fillStyle = '#fff0bd'; c.beginPath(); c.arc(cx, 130, 15, 0, Math.PI*2); c.fill();
  } else {
    const grad = c.createRadialGradient(390, 330, 35, cx, cy, 500);
    grad.addColorStop(0, d.face); grad.addColorStop(.72, d.face); grad.addColorStop(1, '#090a0c');
    c.fillStyle = grad; c.fillRect(0,0,1024,1024);
    c.strokeStyle = d.accent; c.lineWidth = 24; c.beginPath(); c.arc(cx,cy,472,0,Math.PI*2); c.stroke();
    c.strokeStyle = '#fff1c9'; c.lineWidth = 8; c.beginPath(); c.arc(cx,cy,438,0,Math.PI*2); c.stroke();
    c.strokeStyle = d.edge; c.lineWidth = 18; c.beginPath(); c.arc(cx,cy,385,0,Math.PI*2); c.stroke();
    // Radial denomination marks give each face a recognizable casino-chip pattern.
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      c.save(); c.translate(cx,cy); c.rotate(a);
      c.fillStyle = i%2 ? d.edge : d.accent;
      c.fillRect(-23,-493,46,76);
      c.restore();
    }
    c.fillStyle = d.accent; c.font = 'bold 54px Georgia'; c.textAlign='center'; c.textBaseline='middle';
    c.fillText('♠',cx,345);
    c.fillStyle = d.value === 5000 ? '#101820' : '#fffaf0'; c.font = 'bold 270px Arial'; c.fillText(d.label,cx,525);
    c.strokeStyle = d.accent; c.lineWidth = 7; c.beginPath(); c.arc(cx,cy,300,0,Math.PI*2); c.stroke();
    c.fillStyle = '#f7e8c3'; c.font = 'bold 27px Arial'; c.fillText('CASINO • DEALER SERIES • CASINO',cx,675);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 12;
  return texture;
}

function roundedPlaqueShape(width: number, depth: number, radius: number) {
  const s = new THREE.Shape();
  const x=-width/2, z=-depth/2;
  s.moveTo(x+radius,z);
  s.lineTo(x+width-radius,z); s.quadraticCurveTo(x+width,z,x+width,z+radius);
  s.lineTo(x+width,z+depth-radius); s.quadraticCurveTo(x+width,z+depth,x+width-radius,z+depth);
  s.lineTo(x+radius,z+depth); s.quadraticCurveTo(x,z+depth,x,z+depth-radius);
  s.lineTo(x,z+radius); s.quadraticCurveTo(x,z,x+radius,z);
  return s;
}

function createModelFactory() {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures = new Map<number, THREE.CanvasTexture>();
  const geometry = <T extends THREE.BufferGeometry>(g:T):T => { geometries.push(g); return g; };
  const material = <T extends THREE.Material>(m:T):T => { materials.push(m); return m; };
  const texture = (d:Denom) => {
    let t=textures.get(d.value);
    if(!t){t=makeFaceTexture(d);textures.set(d.value,t);}
    return t;
  };

  const make = (d:Denom) => {
    const piece = new THREE.Group();
    if (d.plaque) {
      // New plaque model: rounded, bevelled solid with a separate inset enamel face.
      const w=1.48, depth=.94, thick=.125;
      const shape=roundedPlaqueShape(w,depth,.12);
      const bodyGeo=geometry(new THREE.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.025,bevelThickness:.025,curveSegments:12}));
      bodyGeo.rotateX(-Math.PI/2);
      const body=new THREE.Mesh(bodyGeo,material(new THREE.MeshStandardMaterial({color:d.edge,metalness:.72,roughness:.24})));
      body.position.y=-thick/2; body.castShadow=true; body.receiveShadow=true; piece.add(body);
      const inset=new THREE.Mesh(geometry(new THREE.PlaneGeometry(w-.19,depth-.19)),material(new THREE.MeshStandardMaterial({map:texture(d),roughness:.34,metalness:.12})));
      inset.rotation.x=-Math.PI/2; inset.position.y=thick/2+.028; piece.add(inset);
      const sideLine=new THREE.Mesh(geometry(new THREE.BoxGeometry(w-.12,.018,.018)),material(new THREE.MeshStandardMaterial({color:'#f7df9c',metalness:.8,roughness:.2})));
      sideLine.position.set(0,-.015,depth/2-.025); piece.add(sideLine);
    } else {
      // New chip model: sculpted ceramic body, bevelled shoulders, inset face and metal pinstripes.
      const r=.53, h=.17;
      const bodyGeo=geometry(new THREE.CylinderGeometry(r,r,h,128,1,false));
      const body=new THREE.Mesh(bodyGeo,material(new THREE.MeshStandardMaterial({color:d.edge,metalness:.28,roughness:.34})));
      body.castShadow=true; body.receiveShadow=true; piece.add(body);
      const shoulder=new THREE.Mesh(geometry(new THREE.TorusGeometry(r-.012,.025,12,128)),material(new THREE.MeshStandardMaterial({color:d.accent,metalness:.78,roughness:.2})));
      shoulder.rotation.x=Math.PI/2; shoulder.position.y=h/2-.003; piece.add(shoulder);
      const faceBase=new THREE.Mesh(geometry(new THREE.CylinderGeometry(r-.035,r-.035,.012,128)),material(new THREE.MeshStandardMaterial({color:d.face,metalness:.22,roughness:.3})));
      faceBase.position.y=h/2+.006; piece.add(faceBase);
      const face=new THREE.Mesh(geometry(new THREE.CircleGeometry(r-.045,128)),material(new THREE.MeshStandardMaterial({map:texture(d),roughness:.32,metalness:.08})));
      face.rotation.x=-Math.PI/2; face.position.y=h/2+.013; piece.add(face);
      const innerRim=new THREE.Mesh(geometry(new THREE.TorusGeometry(r-.105,.012,10,128)),material(new THREE.MeshStandardMaterial({color:'#f5d98f',metalness:.8,roughness:.2})));
      innerRim.rotation.x=Math.PI/2; innerRim.position.y=h/2+.014; piece.add(innerRim);

      // Alternating raised edge inlays around the vertical circumference.
      const edgeMaterials=[
        material(new THREE.MeshStandardMaterial({color:d.value===100000?'#f9f4e7':d.face,metalness:.15,roughness:.38})),
        material(new THREE.MeshStandardMaterial({color:d.accent,metalness:.35,roughness:.3}))
      ];
      const insertGeo=geometry(new THREE.BoxGeometry(.082,.078,.025));
      for(let i=0;i<32;i++){
        const a=i*Math.PI*2/32;
        const insert=new THREE.Mesh(insertGeo,edgeMaterials[i%2]);
        insert.position.set(Math.sin(a)*(r-.003),0,Math.cos(a)*(r-.003));
        insert.rotation.y=a;
        piece.add(insert);
      }
      const lowerRing=new THREE.Mesh(geometry(new THREE.TorusGeometry(r-.012,.018,10,128)),material(new THREE.MeshStandardMaterial({color:d.accent,metalness:.72,roughness:.23})));
      lowerRing.rotation.x=Math.PI/2; lowerRing.position.y=-h/2+.004; piece.add(lowerRing);
    }
    return piece;
  };
  return {make,dispose:()=>{
    geometries.forEach(g=>g.dispose()); materials.forEach(m=>m.dispose()); textures.forEach(t=>t.dispose());
  }};
}

type Point={x:number;z:number};
function gridPoints(count:number,pitchX:number,pitchZ:number,maxCols=5):Point[]{
  const out:Point[]=[];
  for(let i=0;i<count;i++){
    const row=Math.floor(i/maxCols),col=i%maxCols;
    const inRow=Math.min(maxCols,count-row*maxCols);
    out.push({x:(col-(inRow-1)/2)*pitchX,z:row*pitchZ});
  }
  return out;
}

function addStack(scene:THREE.Scene,make:(d:Denom)=>THREE.Group,d:Denom,size:number,x:number,z:number){
  const stack=new THREE.Group();
  const thickness=d.plaque?.18:.17;
  for(let i=0;i<size;i++){
    const item=make(d);
    item.position.y=thickness/2+i*(thickness+.012);
    stack.add(item);
  }
  stack.position.set(x,0,z); scene.add(stack);
}

function addLoose(scene:THREE.Scene,make:(d:Denom)=>THREE.Group,d:Denom,count:number,origin:Point){
  // Use the full table width: same-denomination pieces form compact, countable rows.
  // Rows overlap only within their own denomination; other denominations get a clear lane.
  const pitchX=d.plaque ? .94 : .72;
  const pitchZ=d.plaque ? .82 : .76;
  const cols=Math.min(9,count);
  gridPoints(count,pitchX,pitchZ,cols).forEach((p,i)=>{
    const chip=make(d);
    chip.position.set(origin.x+p.x,.012,origin.z+p.z);
    // Keep every piece parallel: the half-overlap remains readable and countable.
    chip.rotation.y=0;
    scene.add(chip);
  });
}

function placeStackZone(scene:THREE.Scene,make:(d:Denom)=>THREE.Group,layouts:Layout[],origin:Point,large:boolean):number{
  // Each denomination receives its own compact lane. No lane is allowed to
  // overlap another, even when a question generates several rows of stacks.
  let z=origin.z;
  // More columns distribute stacks laterally instead of building a narrow vertical column.
  const cols=large?4:5;
  for(const l of layouts){
    if(!l.stacks.length)continue;
    const px=l.denom.plaque?1.62:1.24;
    const pz=l.denom.plaque?1.16:1.12;
    const rows=Math.ceil(l.stacks.length/cols);
    const pts=gridPoints(l.stacks.length,px,pz,cols);
    pts.forEach((p,i)=>addStack(scene,make,l.denom,l.stacks[i],origin.x+p.x,z+p.z));
    z+=rows*pz+.34;
  }
  return z;
}

function placeLooseZone(scene:THREE.Scene,make:(d:Denom)=>THREE.Group,layouts:Layout[],origin:Point){
  // Each denomination gets a wide horizontal lane, sorted 500K → 100K → 25K → 5K.
  // The lanes remain separate; only pieces of the same denomination may overlap.
  let z=origin.z;
  for(const l of layouts){
    if(!l.loose)continue;
    const pitchZ=l.denom.plaque?.82:.76;
    const rows=Math.ceil(l.loose/9);
    addLoose(scene,make,l.denom,l.loose,{x:origin.x,z});
    z+=rows*pitchZ+.78;
  }
}

export default function ChipScene({counts,enabled}:Props){
  const host=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=host.current;if(!root)return;
    const layouts=DENOMS.filter(d=>enabled.includes(d.value)).map(d=>decompose(d,counts[d.value]||0));
    for(const l of layouts){
      if(l.stacks.reduce((a,b)=>a+b,l.loose)!==(counts[l.denom.value]||0))throw new Error(`Rendered chip count mismatch: ${l.denom.label}`);
    }
    if(import.meta.env.DEV)verifyChipLayouts();

    const scene=new THREE.Scene();scene.background=new THREE.Color('#eeeae3');
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;
    renderer.domElement.style.cssText='display:block;width:100%;height:100%';root.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfff7e9,0x665747,2.2));
    const key=new THREE.DirectionalLight(0xffe7bd,3.6);key.position.set(-5,10,7);key.castShadow=true;
    key.shadow.mapSize.set(1536,1536);key.shadow.camera.left=-8;key.shadow.camera.right=8;key.shadow.camera.top=8;key.shadow.camera.bottom=-8;scene.add(key);
    const fill=new THREE.DirectionalLight(0xffffff,1.45);fill.position.set(6,7,-5);scene.add(fill);
    const rimLight=new THREE.DirectionalLight(0xd9e8ff,.65);rimLight.position.set(2,4,8);scene.add(rimLight);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.MeshStandardMaterial({color:'#eeeae3',roughness:.98}));
    ground.rotation.x=-Math.PI/2;ground.position.y=-.02;ground.receiveShadow=true;scene.add(ground);
    const factory=createModelFactory();

    // Preserve the agreed spatial grouping: tall large-denomination stacks,
    // medium stacks, then loose chips; denomination order remains 500K→100K→25K→5K.
    const large=layouts.filter(l=>l.denom.value===100000);
    const medium=layouts.filter(l=>l.denom.value!==100000);
    const hasLarge=large.some(l=>l.stacks.length),hasMedium=medium.some(l=>l.stacks.length);
    const hasLoose=layouts.some(l=>l.loose>0);
    const largeEnd=hasLarge?placeStackZone(scene,factory.make,large,{x:-2.35,z:-1.0},true):-1.0;
    const mediumEnd=hasMedium?placeStackZone(scene,factory.make,medium,{x:hasLarge ? 1.15 : -2.35,z:-1.0},false):-1.0;
    const stackEnd=Math.max(largeEnd,mediumEnd);
    if(hasLoose)placeLooseZone(scene,factory.make,layouts,{x:-3.0,z:stackEnd+.65});

    const camera=new THREE.OrthographicCamera(-4,4,2.5,-2.5,.1,100);
    const resize=()=>{
      const w=Math.max(280,root.clientWidth),h=Math.max(240,root.clientHeight);
      renderer.setSize(w,h,false);
      const aspect=w/h,bounds=new THREE.Box3();
      scene.traverse(o=>{if(o instanceof THREE.Mesh&&o!==ground)bounds.expandByObject(o);});
      if(bounds.isEmpty())return;
      const center=bounds.getCenter(new THREE.Vector3());
      const direction=new THREE.Vector3(.08,1.2,1.35).normalize();
      camera.position.copy(center).addScaledVector(direction,35);camera.lookAt(center);camera.updateMatrixWorld(true);
      const projected:THREE.Vector3[]=[];
      for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++){
        projected.push(new THREE.Vector3(x?bounds.max.x:bounds.min.x,y?bounds.max.y:bounds.min.y,z?bounds.max.z:bounds.min.z).applyMatrix4(camera.matrixWorldInverse));
      }
      const xs=projected.map(p=>p.x),ys=projected.map(p=>p.y);
      const cw=Math.max(.1,Math.max(...xs)-Math.min(...xs)),ch=Math.max(.1,Math.max(...ys)-Math.min(...ys));
      const viewH=Math.max(ch,cw/aspect)/1.16; // tighter camera framing: enlarge readable chip faces without changing chip counts
      camera.left=-viewH*aspect/2;camera.right=viewH*aspect/2;camera.top=viewH/2;camera.bottom=-viewH/2;
      camera.updateProjectionMatrix();renderer.render(scene,camera);
    };
    const observer=new ResizeObserver(resize);observer.observe(root);resize();
    let frame=0;const animate=()=>{renderer.render(scene,camera);frame=requestAnimationFrame(animate);};frame=requestAnimationFrame(animate);
    return()=>{
      cancelAnimationFrame(frame);observer.disconnect();
      scene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
      factory.dispose();renderer.dispose();renderer.domElement.remove();
    };
  },[counts,enabled]);
  return <div ref={host} className="dealer-three-scene" role="img" aria-label="全新立體籌碼模型：高面額整疊、中面額整疊與分區攤開籌碼，顆數精確對應"/>;
}
