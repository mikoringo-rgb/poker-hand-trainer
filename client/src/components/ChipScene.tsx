import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type Denomination = 500000 | 100000 | 25000 | 5000;
type Props = { counts: Record<Denomination, number>; enabled: number[] };
type Denom = { value: Denomination; label: string; face: number; edge: number; plaque?: boolean };
type Stack = { size: 20 | 10 | 4 };
type Layout = { denom: Denom; stacks: Stack[]; loose: number };
const DENOMS: Denom[] = [
  { value: 500000, label: '500K', face: 0x4b1740, edge: 0xc5a65b, plaque: true },
  { value: 100000, label: '100K', face: 0x17191d, edge: 0xe2c77d },
  { value: 25000, label: '25K', face: 0xc92335, edge: 0xf3e9d7 },
  { value: 5000, label: '5K', face: 0x278bb9, edge: 0xe8f0f2 },
];

export function decomposeDenomination(denom: Denom, raw: number): Layout {
  let left = Math.max(0, Math.floor(raw));
  const stacks: Stack[] = [];
  const take = (size: 20 | 10 | 4) => {
    while (left >= size) { stacks.push({ size }); left -= size; }
  };
  if (denom.plaque) take(4);
  else {
    take(20);
    if (denom.value === 100000) take(10);
    else take(4);
  }
  if (stacks.reduce((n, s) => n + s.size, 0) + left !== Math.floor(raw)) {
    throw new Error('Chip model count mismatch');
  }
  return { denom, stacks, loose: left };
}

export function verifyChipLayouts(): true {
  for (const d of DENOMS) for (let n = 0; n <= 80; n++) {
    const x = decomposeDenomination(d, n);
    if (x.stacks.reduce((s, v) => s + v.size, 0) + x.loose !== n) throw new Error(`Count mismatch ${d.label} ${n}`);
    const allowed = d.plaque ? [4] : d.value === 100000 ? [20, 10] : [20, 4];
    if (x.stacks.some(s => !allowed.includes(s.size))) throw new Error(`Invalid stack size ${d.label}`);
  }
  return true;
}

function makeLabelTexture(d: Denom) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.clearRect(0, 0, 512, 512);
  c.fillStyle = '#' + d.face.toString(16).padStart(6, '0');
  if (d.plaque) {
    c.fillRect(18, 18, 476, 476);
    c.strokeStyle = '#e5ca7b'; c.lineWidth = 16; c.strokeRect(30, 30, 452, 452);
    c.strokeStyle = '#f8e8b7'; c.lineWidth = 5; c.strokeRect(53, 53, 406, 406);
  } else {
    c.beginPath(); c.arc(256, 256, 246, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#e7cb7c'; c.lineWidth = 13; c.beginPath(); c.arc(256,256,218,0,Math.PI*2); c.stroke();
    c.strokeStyle = '#fff0c8'; c.lineWidth = 5; c.beginPath(); c.arc(256,256,194,0,Math.PI*2); c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = 12;
    for (let i=0;i<12;i++) { const a=i*Math.PI/6; c.beginPath(); c.moveTo(256+Math.cos(a)*225,256+Math.sin(a)*225); c.lineTo(256+Math.cos(a)*242,256+Math.sin(a)*242); c.stroke(); }
  }
  c.fillStyle = d.plaque ? '#f3d987' : '#fffaf0';
  c.textAlign='center'; c.textBaseline='middle';
  c.font = d.plaque ? 'bold 82px Georgia' : 'bold 76px Arial';
  c.fillText(d.label, 256, 267);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

function createFactory() {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures = new Map<number, THREE.CanvasTexture>();
  const getTexture = (d: Denom) => {
    if (!textures.has(d.value)) textures.set(d.value, makeLabelTexture(d));
    return textures.get(d.value)!;
  };
  const make = (d: Denom) => {
    const group = new THREE.Group();
    if (d.plaque) {
      const w=1.02, h=.075, depth=.68;
      const bodyGeo = new THREE.BoxGeometry(w,h,depth); geometries.push(bodyGeo);
      const bodyMat = new THREE.MeshStandardMaterial({ color: d.edge, metalness:.58, roughness:.3 }); materials.push(bodyMat);
      const body = new THREE.Mesh(bodyGeo, bodyMat); body.castShadow=true; group.add(body);
      const faceGeo = new THREE.PlaneGeometry(w-.09,depth-.09); geometries.push(faceGeo);
      const faceMat = new THREE.MeshStandardMaterial({ map:getTexture(d), roughness:.35, metalness:.12, side:THREE.DoubleSide }); materials.push(faceMat);
      const face = new THREE.Mesh(faceGeo,faceMat); face.rotation.x=-Math.PI/2; face.position.y=h/2+.001; group.add(face);
      const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(w-.04,.012,.018), new THREE.MeshStandardMaterial({color:0xf8e3a5,metalness:.65,roughness:.25}));
      geometries.push(edgeLine.geometry); materials.push(edgeLine.material as THREE.Material);
      edgeLine.position.set(0,h/2+.004,depth/2-.035); group.add(edgeLine);
    } else {
      const radius=.37, thick=.105;
      const bodyGeo=new THREE.CylinderGeometry(radius,radius,thick,96,1,false); geometries.push(bodyGeo);
      const bodyMat=new THREE.MeshStandardMaterial({color:d.edge,metalness:.25,roughness:.38}); materials.push(bodyMat);
      const body=new THREE.Mesh(bodyGeo,bodyMat); body.castShadow=true; group.add(body);
      const faceGeo=new THREE.CircleGeometry(radius-.018,96); geometries.push(faceGeo);
      const faceMat=new THREE.MeshStandardMaterial({map:getTexture(d),roughness:.4,side:THREE.DoubleSide}); materials.push(faceMat);
      const face=new THREE.Mesh(faceGeo,faceMat); face.rotation.x=-Math.PI/2; face.position.y=thick/2+.001; group.add(face);
      // Raised, alternating edge inserts create a readable casino-chip sidewall.
      const insertGeo=new THREE.BoxGeometry(.075,.075,.035); geometries.push(insertGeo);
      const insertMat=new THREE.MeshStandardMaterial({color:d.value===100000?0xf5f1e8:d.edge,roughness:.42}); materials.push(insertMat);
      for(let i=0;i<20;i++){
        const a=i*Math.PI*2/20, mark=new THREE.Mesh(insertGeo,insertMat);
        mark.position.set(Math.sin(a)*(radius+.002),0,Math.cos(a)*(radius+.002));
        mark.rotation.y=a; group.add(mark);
      }
      const ringGeo=new THREE.TorusGeometry(radius-.055,.009,8,96); geometries.push(ringGeo);
      const ringMat=new THREE.MeshStandardMaterial({color:0xf0d487,metalness:.7,roughness:.22}); materials.push(ringMat);
      const ring=new THREE.Mesh(ringGeo,ringMat); ring.rotation.x=-Math.PI/2; ring.position.y=thick/2+.003; group.add(ring);
    }
    return group;
  };
  return { make, dispose:()=>{ geometries.forEach(g=>g.dispose()); materials.forEach(m=>m.dispose()); textures.forEach(t=>t.dispose()); } };
}

function addStack(scene: THREE.Scene, make: (d:Denom)=>THREE.Group, d:Denom, stack:Stack, x:number, z:number) {
  const group=new THREE.Group();
  const thickness=d.plaque?.075:.105;
  for(let i=0;i<stack.size;i++){
    const item=make(d);
    item.position.y=thickness/2+i*(thickness+.008);
    if(!d.plaque) item.rotation.y=(i%2)*.025;
    group.add(item);
  }
  group.position.set(x,0,z); scene.add(group);
}

function addLoose(scene:THREE.Scene, make:(d:Denom)=>THREE.Group, d:Denom, count:number, z:number) {
  // Loose pieces sit below every stack row. Four-chip packets are staggered
  // diagonally with half overlap and a slight height/tilt difference.
  const perPacket=4, perRow=5, pitch=d.plaque?.48:.34, rowPitch=.72;
  const packets=Math.ceil(count/perPacket);
  for(let p=0;p<packets;p++){
    const n=Math.min(perPacket,count-p*perPacket);
    const packetRow=Math.floor(p/Math.max(1,Math.ceil(perRow/perPacket)));
    const packetCol=p%Math.max(1,Math.ceil(perRow/perPacket));
    const baseX=(packetCol-(Math.ceil(perRow/perPacket)-1)/2)*2.15;
    for(let i=0;i<n;i++){
      const item=make(d);
      const x=baseX+(i-(n-1)/2)*pitch;
      const zz=z+packetRow*rowPitch+(i%2)*.12;
      item.position.set(x,.012+i*.014,zz);
      item.rotation.set((i%2?-.035:.02), (i%2?-.06:.035), (i%2?-.055:.04));
      scene.add(item);
    }
  }
  return Math.max(1,Math.ceil(packets/2));
}

export default function ChipScene({counts,enabled}:Props) {
  const host=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=host.current; if(!root)return;
    const layouts=DENOMS.filter(d=>enabled.includes(d.value)).map(d=>decomposeDenomination(d,counts[d.value]||0));
    layouts.forEach(l=>{
      const shown=l.stacks.reduce((s,v)=>s+v.size,0)+l.loose;
      if(shown!==(counts[l.denom.value]||0)) throw new Error(`Displayed count mismatch: ${l.denom.label}`);
    });
    if(import.meta.env.DEV) verifyChipLayouts();

    const scene=new THREE.Scene(); scene.background=new THREE.Color('#eeeae3');
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.7));
    renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.2; renderer.domElement.style.cssText='display:block;width:100%;height:100%';
    root.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xfff8ed,0x786b59,2.25));
    const key=new THREE.DirectionalLight(0xfff0d7,3.2); key.position.set(-4,9,7); key.castShadow=true;
    key.shadow.mapSize.set(1024,1024); key.shadow.camera.left=-12; key.shadow.camera.right=12;
    key.shadow.camera.top=12; key.shadow.camera.bottom=-12; scene.add(key);
    const fill=new THREE.DirectionalLight(0xffffff,1.15); fill.position.set(6,6,-5); scene.add(fill);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.MeshStandardMaterial({color:'#eeeae3',roughness:.96}));
    ground.rotation.x=-Math.PI/2; ground.position.y=-.012; ground.receiveShadow=true; scene.add(ground);
    const factory=createFactory();
    const denominationOrder:Denomination[]=[500000,100000,25000,5000];
    const stackLayouts=layouts.filter(l=>l.stacks.length);
    let stackZ=-1.8;
    // One dedicated row per denomination: high values always appear above lower values.
    stackLayouts.forEach(l=>{
      const d=l.denom, n=l.stacks.length;
      const gap=d.plaque?1.18:0.94;
      const start=-(n-1)*gap/2;
      l.stacks.forEach((s,i)=>addStack(scene,factory.make,d,s,start+i*gap,stackZ));
      stackZ+=1.02;
    });
    // All loose chips/plaques are placed in their own lower bands, same denomination order.
    let looseZ=stackZ+.45;
    layouts.filter(l=>l.loose>0).forEach(l=>{
      const rows=addLoose(scene,factory.make,l.denom,l.loose,looseZ);
      looseZ+=rows*.76+.18;
    });

    const camera=new THREE.OrthographicCamera(-4,4,2.4,-2.4,.1,100);
    const resize=()=>{
      const w=Math.max(300,root.clientWidth),h=Math.max(240,root.clientHeight);
      renderer.setSize(w,h,false);
      const aspect=w/h;
      const bounds=new THREE.Box3();
      scene.traverse(o=>{if(o instanceof THREE.Mesh && o!==ground) bounds.expandByObject(o);});
      if(bounds.isEmpty())return;
      const center=bounds.getCenter(new THREE.Vector3());
      const viewDir=new THREE.Vector3(.12,.9,1).normalize();
      camera.position.copy(center).addScaledVector(viewDir,30); camera.lookAt(center); camera.updateMatrixWorld(true);
      const min=new THREE.Vector2(Infinity,Infinity),max=new THREE.Vector2(-Infinity,-Infinity);
      for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++){
        const p=new THREE.Vector3(x?bounds.max.x:bounds.min.x,y?bounds.max.y:bounds.min.y,z?bounds.max.z:bounds.min.z).applyMatrix4(camera.matrixWorldInverse);
        min.x=Math.min(min.x,p.x);max.x=Math.max(max.x,p.x);min.y=Math.min(min.y,p.y);max.y=Math.max(max.y,p.y);
      }
      const contentW=Math.max(.1,max.x-min.x),contentH=Math.max(.1,max.y-min.y);
      const viewH=Math.max(contentH,contentW/aspect)/.82;
      camera.left=-viewH*aspect/2;camera.right=viewH*aspect/2;camera.top=viewH/2;camera.bottom=-viewH/2;
      camera.updateProjectionMatrix(); renderer.render(scene,camera);
    };
    const observer=new ResizeObserver(resize); observer.observe(root); resize();
    let frame=0; const animate=()=>{renderer.render(scene,camera);frame=requestAnimationFrame(animate);}; frame=requestAnimationFrame(animate);
    return()=>{
      cancelAnimationFrame(frame);observer.disconnect();
      scene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
      factory.dispose();renderer.dispose();renderer.domElement.remove();
    };
  },[counts,enabled]);
  return <div ref={host} className="dealer-three-scene" role="img" aria-label="依照面額順序、堆疊與半重疊攤開規則排列的立體籌碼"/>;
}
