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
  // Preserve the dealer counting rules:
  // 100K: 20-chip big stacks, then 10-chip middle stacks, then loose chips.
  // 500K plaques: stacks of 4. 25K/5K: stacks of 20 where possible,
  // otherwise 4-chip small stacks; only the remainder is spread loose.
  let remaining = Math.max(0, Math.floor(count));
  const stacks: number[] = [];
  if (d.value === 100000) {
    while (remaining >= 20) { stacks.push(20); remaining -= 20; }
    if (remaining >= 10) { stacks.push(10); remaining -= 10; }
  } else if (d.value === 25000 || d.value === 5000) {
    while (remaining >= 20) { stacks.push(20); remaining -= 20; }
    while (remaining >= 4) { stacks.push(4); remaining -= 4; }
  } else {
    while (remaining >= 4) { stacks.push(4); remaining -= 4; }
  }
  if (stacks.reduce((a, b) => a + b, remaining) !== Math.floor(count)) {
    throw new Error(`Chip count decomposition failed: ${d.label}`);
  }
  return { denom: d, stacks, loose: remaining };
}

export function verifyChipLayouts(): true {
  for (const d of DENOMS) for (let n = 0; n <= 80; n++) {
    const l = decompose(d, n);
    const valid = l.stacks.every(size =>
      d.value === 100000 ? size === 20 || size === 10 :
      d.value === 25000 || d.value === 5000 ? size === 20 || size === 4 :
      size === 4
    );
    if (!valid || l.stacks.reduce((a,b)=>a+b, l.loose) !== n ||
        (d.value === 100000 && l.loose >= 10) ||
        ((d.value === 25000 || d.value === 5000) && l.loose >= 4) ||
        (d.plaque && l.loose >= 4)) {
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

function stackPitch(d:Denom){return d.plaque?1.72:1.28;}
function loosePitch(d:Denom){return d.plaque?1.02:.76;}
function objectDepth(d:Denom){return d.plaque?.94:1.06;}

function centeredRow(count:number,pitch:number,z:number):Point[]{
  const width=(count-1)*pitch;
  return Array.from({length:count},(_,i)=>({x:-width/2+i*pitch,z}));
}

function addStack(
  scene:THREE.Scene,
  make:(d:Denom)=>THREE.Group,
  d:Denom,
  size:number,
  x:number,
  z:number
){
  const stack=new THREE.Group();
  const thickness=d.plaque?.18:.17;
  for(let i=0;i<size;i++){
    const item=make(d);
    item.position.y=thickness/2+i*(thickness+.012);
    stack.add(item);
  }
  stack.position.set(x,0,z);
  scene.add(stack);
}

function placeStackRows(
  scene:THREE.Scene,
  make:(d:Denom)=>THREE.Group,
  entries:Array<{denom:Denom;size:number}>,
  originZ:number,
  maxRowWidth:number
):number{
  let z=originZ;
  // Sort by denomination, highest first; each stack is a discrete object.
  const ordered=[...entries].sort((a,b)=>b.denom.value-a.denom.value);
  let row:Array<{denom:Denom;size:number}>=[];
  let rowWidth=0;
  const flush=()=>{
    if(!row.length)return;
    const points=centeredRow(row.length,Math.max(...row.map(e=>stackPitch(e.denom))),z);
    row.forEach((entry,i)=>addStack(scene,make,entry.denom,entry.size,points[i].x,z));
    const depth=Math.max(...row.map(e=>objectDepth(e.denom)));
    z+=depth+.32;
    row=[];rowWidth=0;
  };
  for(const entry of ordered){
    const pitch=stackPitch(entry.denom);
    if(row.length && rowWidth+pitch>maxRowWidth)flush();
    row.push(entry);rowWidth+=pitch;
  }
  flush();
  return z;
}

function placeLooseRows(
  scene:THREE.Scene,
  make:(d:Denom)=>THREE.Group,
  layouts:Layout[],
  originZ:number,
  maxRowWidth:number
):number{
  let z=originZ;
  // Keep the original hard rule: no more than five loose pieces in one row.
  // Each denomination has its own lane and visible gap before the next denomination.
  for(const layout of [...layouts].sort((a,b)=>b.denom.value-a.denom.value)){
    if(!layout.loose)continue;
    const d=layout.denom;
    const pitch=loosePitch(d);
    const rowCapacity=Math.min(5,Math.max(1,Math.floor((maxRowWidth+pitch*.25)/pitch)));
    let remaining=layout.loose;
    while(remaining>0){
      const inRow=Math.min(rowCapacity,remaining);
      const points=centeredRow(inRow,pitch,z);
      points.forEach(p=>{
        const piece=make(d);
        piece.position.set(p.x,.012,p.z);
        piece.rotation.y=0;
        scene.add(piece);
      });
      remaining-=inRow;
      z+=objectDepth(d)*.78+.12;
    }
    // Deliberate separation between different denominations' loose groups.
    z+=.62;
  }
  return z;
}

function arrangeChipField(scene:THREE.Scene,make:(d:Denom)=>THREE.Group,layouts:Layout[],aspect:number){
  const maxRowWidth=Math.max(4.8,Math.min(8.8,7.2*Math.max(.78,Math.min(1.25,aspect))));
  const big:Array<{denom:Denom;size:number}>=[];
  const middle:Array<{denom:Denom;size:number}>=[];
  for(const l of layouts){
    for(const size of l.stacks){
      (size===20?big:middle).push({denom:l.denom,size});
    }
  }
  // Three independent zones. Their contents never overlap; the camera frames
  // the final combined bounds, so the available left/right space is used.
  let z=-1.6;
  if(big.length)z=placeStackRows(scene,make,big,z,maxRowWidth)+.18;
  if(middle.length)z=placeStackRows(scene,make,middle,z,maxRowWidth)+.28;
  if(layouts.some(l=>l.loose>0))placeLooseRows(scene,make,layouts,z,maxRowWidth);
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

    // New deterministic packing engine: stack classes occupy separate bands,
    // loose rows remain capped at five, and denomination lanes never collide.
    const camera=new THREE.OrthographicCamera(-4,4,2.5,-2.5,.1,100);
    arrangeChipField(scene,factory.make,layouts,root.clientWidth/Math.max(1,root.clientHeight));
    const resize=()=>{
      const w=Math.max(280,root.clientWidth),h=Math.max(240,root.clientHeight);
      renderer.setSize(w,h,false);
      const aspect=w/h;
      // Update every nested group/mesh transform before measuring bounds.
      // Without this, Box3 can read stale world matrices and omit translated
      // stacks/loose chips, causing them to be clipped on narrow phone viewports.
      scene.updateMatrixWorld(true);
      const bounds=new THREE.Box3();
      scene.traverse(o=>{if(o instanceof THREE.Mesh&&o!==ground)bounds.expandByObject(o);});
      if(bounds.isEmpty())return;
      const center=bounds.getCenter(new THREE.Vector3());
      const direction=new THREE.Vector3(.08,1.2,1.35).normalize();
      camera.position.copy(center).addScaledVector(direction,35);
      camera.lookAt(center);
      camera.updateMatrixWorld(true);
      const projected:THREE.Vector3[]=[];
      for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++){
        projected.push(new THREE.Vector3(
          x?bounds.max.x:bounds.min.x,
          y?bounds.max.y:bounds.min.y,
          z?bounds.max.z:bounds.min.z
        ).applyMatrix4(camera.matrixWorldInverse));
      }
      const xs=projected.map(p=>p.x),ys=projected.map(p=>p.y);
      const cw=Math.max(.1,Math.max(...xs)-Math.min(...xs));
      const ch=Math.max(.1,Math.max(...ys)-Math.min(...ys));
      // Leave a 24% safety margin for plaque/chip edges, shadows and mobile
      // browser rounding; fit to both axes so no denomination is cut off.
      const viewH=Math.max(ch,cw/aspect)/.80;
      camera.left=-viewH*aspect/2;
      camera.right=viewH*aspect/2;
      camera.top=viewH/2;
      camera.bottom=-viewH/2;
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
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
