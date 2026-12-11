import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type Denomination = 500000 | 100000 | 25000 | 5000;
type Props = { counts: Record<Denomination, number>; enabled: number[] };
type Denom = { value: Denomination; label: string; face: number; edge: number; plaque?: boolean };
type Stack = { size: 10 | 4 };
type Layout = { denom: Denom; stacks: Stack[]; loose: number };

const DENOMS: Denom[] = [
  { value: 500000, label: '500K', face: 0x4b173d, edge: 0xc5a65b, plaque: true },
  { value: 100000, label: '100K', face: 0x17191d, edge: 0xe2c77d },
  { value: 25000, label: '25K', face: 0xc92335, edge: 0xf3e9d7 },
  { value: 5000, label: '5K', face: 0x278bb9, edge: 0xe8f0f2 },
];

// Physical stack rules: plaques 4, 100K chips 10, 25K/5K chips 4.
export function decomposeDenomination(denom: Denom, raw: number): Layout {
  let left = Math.max(0, Math.floor(raw));
  const unit = denom.plaque || denom.value !== 100000 ? 4 : 10;
  const stacks: Stack[] = [];
  while (left >= unit) { stacks.push({ size: unit as 4 | 10 }); left -= unit; }
  const rendered = stacks.reduce((n, stack) => n + stack.size, 0) + left;
  if (rendered !== Math.floor(raw)) throw new Error(`Chip count mismatch for ${denom.label}`);
  return { denom, stacks, loose: left };
}

export function verifyChipLayouts(): true {
  for (const d of DENOMS) for (let n = 0; n <= 80; n++) {
    const layout = decomposeDenomination(d, n);
    const expectedStack = d.plaque || d.value !== 100000 ? 4 : 10;
    if (layout.stacks.some(s => s.size !== expectedStack)) throw new Error(`Invalid stack size: ${d.label}`);
    if (layout.stacks.reduce((s, v) => s + v.size, 0) + layout.loose !== n) throw new Error(`Displayed count mismatch: ${d.label} ${n}`);
  }
  return true;
}

function labelTexture(d: Denom) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#' + d.face.toString(16).padStart(6, '0');
  if (d.plaque) {
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#e6ca7d'; ctx.lineWidth = 18; ctx.strokeRect(12, 12, 488, 488);
    ctx.strokeStyle = '#f8e8b7'; ctx.lineWidth = 5; ctx.strokeRect(38, 38, 436, 436);
  } else {
    ctx.beginPath(); ctx.arc(256, 256, 250, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e8cc7d'; ctx.lineWidth = 13; ctx.beginPath(); ctx.arc(256,256,222,0,Math.PI*2); ctx.stroke();
    ctx.strokeStyle = '#fff4d8'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(256,256,198,0,Math.PI*2); ctx.stroke();
    ctx.strokeStyle = d.value === 100000 ? '#f8f5ec' : '#fff7ed'; ctx.lineWidth = 18;
    for (let i=0;i<12;i++) { const a=i*Math.PI/6; ctx.beginPath(); ctx.moveTo(256+Math.cos(a)*226,256+Math.sin(a)*226); ctx.lineTo(256+Math.cos(a)*247,256+Math.sin(a)*247); ctx.stroke(); }
  }
  ctx.fillStyle = d.plaque ? '#f3d987' : '#fffaf0';
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font = d.plaque ? 'bold 82px Georgia' : 'bold 76px Arial';
  ctx.fillText(d.label, 256, 265);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}

function createChipFactory() {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures = new Map<number, THREE.CanvasTexture>();
  const mat = (m: THREE.Material) => { materials.push(m); return m; };
  const geo = <T extends THREE.BufferGeometry,>(g:T) => { geometries.push(g); return g; };
  const make = (d: Denom) => {
    const group = new THREE.Group();
    if (d.plaque) {
      const width=1.12, depth=.72, thickness=.075;
      const body = new THREE.Mesh(geo(new THREE.BoxGeometry(width,thickness,depth)),mat(new THREE.MeshStandardMaterial({color:d.edge,metalness:.5,roughness:.32})));
      body.castShadow=true; body.receiveShadow=true; group.add(body);
      const face = new THREE.Mesh(geo(new THREE.PlaneGeometry(width-.09,depth-.09)),mat(new THREE.MeshStandardMaterial({map:textures.get(d.value) ?? (()=>{const t=labelTexture(d);textures.set(d.value,t);return t;})(),roughness:.38,side:THREE.DoubleSide})));
      face.rotation.x=-Math.PI/2; face.position.y=thickness/2+.001; group.add(face);
      const rim = new THREE.Mesh(geo(new THREE.BoxGeometry(width-.05,.012,.018)),mat(new THREE.MeshStandardMaterial({color:0xf8e3a5,metalness:.55,roughness:.28})));
      rim.position.set(0,thickness/2+.004,depth/2-.025); group.add(rim);
    } else {
      const radius=.39, thickness=.115;
      const body = new THREE.Mesh(geo(new THREE.CylinderGeometry(radius,radius,thickness,96,1,false)),mat(new THREE.MeshStandardMaterial({color:d.edge,metalness:.2,roughness:.42})));
      body.castShadow=true; body.receiveShadow=true; group.add(body);
      const texture = textures.get(d.value) ?? (()=>{const t=labelTexture(d);textures.set(d.value,t);return t;})();
      const face = new THREE.Mesh(geo(new THREE.CircleGeometry(radius-.018,96)),mat(new THREE.MeshStandardMaterial({map:texture,roughness:.42,side:THREE.DoubleSide})));
      face.rotation.x=-Math.PI/2; face.position.y=thickness/2+.002; group.add(face);
      // Side inserts sit on the vertical cylinder wall, never across the top face.
      const insertGeo=geo(new THREE.BoxGeometry(.075,.078,.028));
      const insertMat=mat(new THREE.MeshStandardMaterial({color:d.value===100000?0xf6f1e6:d.edge,roughness:.5}));
      for(let i=0;i<24;i++){
        const a=i*Math.PI*2/24;
        const insert=new THREE.Mesh(insertGeo,insertMat);
        insert.position.set(Math.sin(a)*(radius-.006),0,Math.cos(a)*(radius-.006));
        insert.rotation.y=a;
        group.add(insert);
      }
      const ring=new THREE.Mesh(geo(new THREE.TorusGeometry(radius-.055,.009,8,96)),mat(new THREE.MeshStandardMaterial({color:0xf0d487,metalness:.65,roughness:.25})));
      ring.rotation.x=-Math.PI/2; ring.position.y=thickness/2+.004; group.add(ring);
    }
    return group;
  };
  return { make, dispose:()=>{geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());} };
}

function addStack(scene:THREE.Scene,make:(d:Denom)=>THREE.Group,d:Denom,size:number,x:number,z:number){
  const stack=new THREE.Group();
  const thickness=d.plaque?.075:.115;
  for(let i=0;i<size;i++){
    const piece=make(d);
    piece.position.y=thickness/2+i*(thickness+.009);
    stack.add(piece);
  }
  stack.position.set(x,0,z);
  scene.add(stack);
}

function addLooseBand(scene:THREE.Scene,make:(d:Denom)=>THREE.Group,d:Denom,count:number,z:number){
  // Groups of four form a compact fan: each chip is shifted diagonally by half
  // its diameter and lifted slightly, so its own sidewall remains visible.
  const pitch=d.plaque?.64:.43;
  const rowPitch=.72;
  const rowCount=Math.ceil(count/5);
  for(let i=0;i<count;i++){
    const row=Math.floor(i/5), col=i%5;
    const inRow=Math.min(5,count-row*5);
    const x=(col-(inRow-1)/2)*pitch;
    const packetOffset=(col%4)*.035;
    const chip=make(d);
    chip.position.set(x,.012+(col%4)*.012,z+row*rowPitch+packetOffset);
    chip.rotation.set(0,0,0); // plaques stay square and aligned; round chips remain face-up
    scene.add(chip);
  }
  return rowCount;
}

export default function ChipScene({counts,enabled}:Props){
  const host=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=host.current;if(!root)return;
    const layouts=DENOMS.filter(d=>enabled.includes(d.value)).map(d=>decomposeDenomination(d,counts[d.value]||0));
    layouts.forEach(l=>{
      const rendered=l.stacks.reduce((s,v)=>s+v.size,0)+l.loose;
      if(rendered!==(counts[l.denom.value]||0))throw new Error(`Displayed count mismatch: ${l.denom.label}`);
    });
    if(import.meta.env.DEV)verifyChipLayouts();

    const scene=new THREE.Scene();scene.background=new THREE.Color('#eeeae3');
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
    renderer.domElement.style.cssText='display:block;width:100%;height:100%';root.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xfff8ed,0x786b59,2.0));
    const key=new THREE.DirectionalLight(0xfff0d7,3.0);key.position.set(-4,9,7);key.castShadow=true;key.shadow.mapSize.set(1024,1024);scene.add(key);
    const fill=new THREE.DirectionalLight(0xffffff,1.1);fill.position.set(6,6,-5);scene.add(fill);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.MeshStandardMaterial({color:'#eeeae3',roughness:.96}));
    ground.rotation.x=-Math.PI/2;ground.position.y=-.012;ground.receiveShadow=true;scene.add(ground);
    const factory=createChipFactory();

    // Fixed denomination bands: every higher denomination is physically above
    // every lower denomination. Within a band, stacks sit behind the loose pieces.
    const bandGap=1.38;
    layouts.forEach((layout,index)=>{
      const z=-((layouts.length-1)*bandGap)/2+index*bandGap;
      const d=layout.denom;
      const stackCount=layout.stacks.length;
      const stackPitch=d.plaque?1.28:1.02;
      const maxStackWidth=Math.min(stackCount,5);
      for(let i=0;i<stackCount;i++){
        const row=Math.floor(i/5),col=i%5;
        const inRow=Math.min(5,stackCount-row*5);
        const x=(col-(inRow-1)/2)*stackPitch;
        addStack(scene,factory.make,d,layout.stacks[i].size,x,z-.34+row*.42);
      }
      if(layout.loose>0){
        const looseZ=z+.38+Math.ceil(stackCount/5)*.32;
        addLooseBand(scene,factory.make,d,layout.loose,looseZ);
      }
    });

    const camera=new THREE.OrthographicCamera(-4,4,2.5,-2.5,.1,100);
    const resize=()=>{
      const w=Math.max(280,root.clientWidth),h=Math.max(240,root.clientHeight);
      renderer.setSize(w,h,false);
      const aspect=w/h;
      const bounds=new THREE.Box3();
      scene.traverse(o=>{if(o instanceof THREE.Mesh&&o!==ground)bounds.expandByObject(o);});
      if(bounds.isEmpty())return;
      const center=bounds.getCenter(new THREE.Vector3());
      const viewDir=new THREE.Vector3(.08,1.15,1.35).normalize();
      camera.position.copy(center).addScaledVector(viewDir,35);camera.lookAt(center);camera.updateMatrixWorld(true);
      const projected:THREE.Vector3[]=[];
      for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++){
        projected.push(new THREE.Vector3(x?bounds.max.x:bounds.min.x,y?bounds.max.y:bounds.min.y,z?bounds.max.z:bounds.min.z).applyMatrix4(camera.matrixWorldInverse));
      }
      const xs=projected.map(p=>p.x),ys=projected.map(p=>p.y);
      const contentW=Math.max(.1,Math.max(...xs)-Math.min(...xs));
      const contentH=Math.max(.1,Math.max(...ys)-Math.min(...ys));
      // Fill almost the whole viewport while preserving a small safety margin.
      const viewH=Math.max(contentH,contentW/aspect)/.94;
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
  return <div ref={host} className="dealer-three-scene" role="img" aria-label="立體籌碼：高面額在上方，整疊與半重疊散碼分區排列，顆數與面額精確對應"/>;
}
