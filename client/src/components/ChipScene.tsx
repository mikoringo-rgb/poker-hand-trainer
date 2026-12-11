import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type Denomination = 500000 | 100000 | 25000 | 5000;
type Props = { counts: Record<Denomination, number>; enabled: number[] };
type Denom = { value: Denomination; label: string; face: number; side: number; plaque?: boolean };
const DENOMS: Denom[] = [
  { value: 500000, label: '500K', face: 0x4a1740, side: 0xb7964d, plaque: true },
  { value: 100000, label: '100K', face: 0x17191d, side: 0x292b30 },
  { value: 25000, label: '25K', face: 0xc51f32, side: 0x941824 },
  { value: 5000, label: '5K', face: 0x2585b5, side: 0x174d70 },
];
type Stack = { denom: Denom; size: 20 | 10 | 4 };
type Layout = { denom: Denom; stacks: Stack[]; spread: number };

export function decomposeDenomination(denom: Denom, rawCount: number): Layout {
  let left = Math.max(0, Math.floor(rawCount));
  const stacks: Stack[] = [];
  const take = (size: 20 | 10 | 4) => {
    while (left >= size) { stacks.push({ denom, size }); left -= size; }
  };
  if (denom.plaque) take(4);
  else {
    take(20);
    if (denom.value === 100000) take(10);
    else take(4);
  }
  const represented = stacks.reduce((n, s) => n + s.size, 0) + left;
  if (represented !== Math.floor(rawCount)) throw new Error('Chip decomposition lost chips');
  return { denom, stacks, spread: left };
}

export function verifyChipLayouts(): true {
  for (const d of DENOMS) for (let n = 0; n <= 80; n++) {
    const x = decomposeDenomination(d, n);
    if (x.stacks.reduce((s, v) => s + v.size, 0) + x.spread !== n) throw new Error(`Count mismatch ${d.label} ${n}`);
    const allowed = d.plaque ? [4] : d.value === 100000 ? [20, 10] : [20, 4];
    if (x.stacks.some(v => !allowed.includes(v.size))) throw new Error(`Invalid stack size ${d.label}`);
    if (x.spread >= (d.plaque ? 4 : d.value === 100000 ? 10 : 4)) throw new Error(`Invalid loose remainder ${d.label}`);
  }
  return true;
}

type Factory = { make: (d: Denom) => THREE.Group; dispose: () => void };
function makeFactory(): Factory {
  const geometries: THREE.BufferGeometry[] = [];
  const materials = new Map<string, THREE.Material>();
  const textures = new Map<number, THREE.CanvasTexture>();
  const mat = (key: string, create: () => THREE.Material) => {
    if (!materials.has(key)) materials.set(key, create());
    return materials.get(key)!;
  };
  const texture = (d: Denom) => {
    if (textures.has(d.value)) return textures.get(d.value)!;
    const c = document.createElement('canvas'); c.width = 768; c.height = 768;
    const g = c.getContext('2d')!;
    if (d.plaque) {
      g.fillStyle = '#4a1740'; g.fillRect(0,0,768,768);
      g.strokeStyle = '#e0c477'; g.lineWidth = 26; g.strokeRect(12,12,744,744);
      g.strokeStyle = '#f6e4ad'; g.lineWidth = 7; g.strokeRect(42,42,684,684);
      g.textAlign = 'center'; g.fillStyle = '#f3d88b';
      g.font = 'bold 88px Georgia'; g.fillText('♠',384,270);
      g.font = 'bold 150px Georgia'; g.fillText('500K',384,490);
    } else {
      const color = '#' + d.face.toString(16).padStart(6,'0');
      g.fillStyle = '#f3e8c7'; g.beginPath(); g.arc(384,384,378,0,Math.PI*2); g.fill();
      g.fillStyle = '#c7a957'; g.beginPath(); g.arc(384,384,352,0,Math.PI*2); g.fill();
      g.fillStyle = color; g.beginPath(); g.arc(384,384,326,0,Math.PI*2); g.fill();
      g.strokeStyle = '#f8e5a5'; g.lineWidth = 12; g.beginPath(); g.arc(384,384,286,0,Math.PI*2); g.stroke();
      g.strokeStyle = '#fff4d3'; g.lineWidth = 5; g.beginPath(); g.arc(384,384,260,0,Math.PI*2); g.stroke();
      g.fillStyle = '#fff8e9'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 112px Arial'; g.fillText(d.label,384,390);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    textures.set(d.value,t); return t;
  };

  const make = (d: Denom) => {
    const group = new THREE.Group();
    if (d.plaque) {
      const bodyGeo = new THREE.BoxGeometry(1.42,.105,.91); geometries.push(bodyGeo);
      const bodyMat = mat('plaque-gold',() => new THREE.MeshStandardMaterial({color:d.side,metalness:.72,roughness:.27}));
      const body = new THREE.Mesh(bodyGeo,bodyMat); body.castShadow = true; group.add(body);
      const faceGeo = new THREE.PlaneGeometry(1.30,.79); geometries.push(faceGeo);
      const face = new THREE.Mesh(faceGeo,mat('plaque-face',() => new THREE.MeshStandardMaterial({map:texture(d),roughness:.34,metalness:.18})));
      face.rotation.x = -Math.PI/2; face.position.y=.054; group.add(face);
      const rimGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.36,.012,.85)); geometries.push(rimGeo);
      const rim = new THREE.LineSegments(rimGeo,new THREE.LineBasicMaterial({color:0xf0d58a})); rim.position.y=.06; group.add(rim);
    } else {
      const bodyGeo = new THREE.CylinderGeometry(.64,.64,.115,96,1,false); geometries.push(bodyGeo);
      const bodyMat = mat(`body-${d.value}`,() => new THREE.MeshStandardMaterial({color:d.side,roughness:.34,metalness:.2}));
      const faceMat = mat(`face-${d.value}`,() => new THREE.MeshStandardMaterial({map:texture(d),roughness:.38,metalness:.12}));
      const body = new THREE.Mesh(bodyGeo,[bodyMat,faceMat,bodyMat]); body.castShadow = true; group.add(body);
      // Individual edge inserts are spaced around the circumference, with a visible sidewall between them.
      const insertGeo = new THREE.BoxGeometry(.105,.105,.045); geometries.push(insertGeo);
      const insertMat = mat(`insert-${d.value}`,() => new THREE.MeshStandardMaterial({color:0xf5ead0,roughness:.38}));
      for (let i=0;i<16;i++) {
        const a = i*Math.PI*2/16; const mark = new THREE.Mesh(insertGeo,insertMat);
        mark.position.set(Math.sin(a)*.644,0,Math.cos(a)*.644); mark.rotation.y=a; group.add(mark);
      }
      const ringGeo = new THREE.TorusGeometry(.575,.014,8,96); geometries.push(ringGeo);
      const ringMat = mat('gold-ring',() => new THREE.MeshStandardMaterial({color:0xe4c477,metalness:.68,roughness:.25}));
      const ring = new THREE.Mesh(ringGeo,ringMat); ring.rotation.x=-Math.PI/2; ring.position.y=.059; group.add(ring);
    }
    return group;
  };
  return { make, dispose: () => {
    geometries.forEach(g=>g.dispose()); materials.forEach(m=>m.dispose()); textures.forEach(t=>t.dispose());
  }};
}

function addStack(scene: THREE.Scene, factory: Factory, stack: Stack, x: number, z: number) {
  const g = new THREE.Group(); const plaque = !!stack.denom.plaque;
  const thickness = plaque ? .105 : .115;
  for (let i=0;i<stack.size;i++) {
    const chip = factory.make(stack.denom);
    chip.position.y = thickness/2 + i*(thickness+.009);
    if (!plaque) chip.rotation.y = (i%2)*Math.PI/16;
    g.add(chip);
  }
  g.position.set(x,-.105,z); scene.add(g);
}

function addSpread(scene: THREE.Scene, factory: Factory, d: Denom, count: number, z0: number) {
  // Loose chips are arranged in visual packets of four: offset, half-overlapped,
  // with alternating small elevation so the side inserts remain visible.
  const packetSize = 4, maxPerRow = 5, pitch = .72, rowPitch = 1.02;
  const packets = Math.ceil(count/packetSize);
  const packetPositions: {x:number;z:number;members:number}[] = [];
  for (let p=0;p<packets;p++) {
    const row = Math.floor(p/maxPerRow), col = p%maxPerRow;
    const rowCount = Math.min(maxPerRow,packets-row*maxPerRow);
    packetPositions.push({x:(col-(rowCount-1)/2)*2.65+(row%2?1.15:0),z:z0+row*rowPitch,members:Math.min(4,count-p*4)});
  }
  packetPositions.forEach(packet => {
    for (let i=0;i<packet.members;i++) {
      const chip = factory.make(d);
      // Each successive chip shifts by half a diameter, like a real loose spread.
      chip.position.set(packet.x+(i-1.5)*pitch,-.045+i*.018,packet.z+(i%2)*.15);
      chip.rotation.set((i%2?-.025:.018),(i%2?-.035:.025),(i%2?-.055:.035));
      scene.add(chip);
    }
  });
  const rows = Math.ceil(packets/maxPerRow);
  return {rows,depth:Math.max(0,rows-1)*rowPitch+1.05};
}

function stackRows(layouts: Layout[], mobile: boolean) {
  const maxWidth = mobile?7.4:12.5;
  const rows: {items:{stack:Stack;width:number;gap:number}[];width:number}[]=[];
  let items:{stack:Stack;width:number;gap:number}[]=[]; let width=0; let previous:Denomination|null=null;
  for (const l of layouts) for (const stack of l.stacks) {
    const w = stack.denom.plaque?1.52:1.38;
    let gap = items.length?(previous===stack.denom.value?.18:.48):0;
    if(items.length && width+gap+w>maxWidth){rows.push({items,width});items=[];width=0;gap=0;}
    items.push({stack,width:w,gap});width+=gap+w;previous=stack.denom.value;
  }
  if(items.length) rows.push({items,width});
  return rows;
}

export default function ChipScene({counts,enabled}:Props) {
  const host=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=host.current;if(!root)return;
    const layouts=DENOMS.filter(d=>enabled.includes(d.value)).map(d=>decomposeDenomination(d,counts[d.value]||0));
    layouts.forEach(l=>{
      const actual=l.stacks.reduce((s,v)=>s+v.size,0)+l.spread;
      if(actual!==(counts[l.denom.value]||0)) throw new Error(`Displayed chip count mismatch: ${l.denom.label}`);
    });
    if(import.meta.env.DEV) verifyChipLayouts();

    const scene=new THREE.Scene();scene.background=new THREE.Color('#eeeae3');
    const camera=new THREE.OrthographicCamera(-5,5,3,-3,.1,150);
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
    renderer.domElement.style.cssText='display:block;width:100%;height:100%';root.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xfff8ed,0x81745f,2.1));
    const key=new THREE.DirectionalLight(0xfff2d9,3.1);key.position.set(-5,12,8);key.castShadow=true;
    key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=-18;key.shadow.camera.right=18;
    key.shadow.camera.top=18;key.shadow.camera.bottom=-18;key.shadow.bias=-.0002;scene.add(key);
    const fill=new THREE.DirectionalLight(0xffffff,1.25);fill.position.set(7,7,-6);scene.add(fill);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(80,80),new THREE.MeshStandardMaterial({color:'#eeeae3',roughness:.97}));
    ground.rotation.x=-Math.PI/2;ground.position.y=-.105;ground.receiveShadow=true;scene.add(ground);
    const factory=makeFactory();const mobile=root.clientWidth<560;
    // All large and small stacks share the upper stack zone, grouped by denomination.
    const rows=stackRows(layouts,mobile), stackRowGap=1.68;
    rows.forEach((r,ri)=>{let x=-r.width/2;const z=-1.65-ri*stackRowGap;r.items.forEach(it=>{x+=it.gap;addStack(scene,factory,it.stack,x+it.width/2,z);x+=it.width;});});
    // Loose packets always occupy the lower zone, in separate denomination bands.
    let spreadZ=1.2,totalSpreadRows=0;
    layouts.forEach(l=>{if(!l.spread)return;const r=addSpread(scene,factory,l.denom,l.spread,spreadZ);totalSpreadRows+=r.rows;spreadZ+=r.depth+.42;});
    const stackDepth=rows.length?2.4+(rows.length-1)*stackRowGap:0;
    const spreadDepth=totalSpreadRows?1.8+totalSpreadRows*1.02+Math.max(0,layouts.filter(l=>l.spread>0).length-1)*.42:0;
    const worldDepth=stackDepth+spreadDepth;
    const height=Math.max(390,Math.min(1000,360+Math.max(0,worldDepth-5)*48));
    root.style.height=`${Math.round(height)}px`;root.style.minHeight='0';

    const resize=()=>{
      const w=Math.max(root.clientWidth,320),h=Math.max(root.clientHeight,280);renderer.setSize(w,h,false);
      const aspect=w/h;scene.updateMatrixWorld(true);const bounds=new THREE.Box3();
      scene.traverse(o=>{if(o instanceof THREE.Mesh&&o!==ground)bounds.expandByObject(o);});
      if(bounds.isEmpty())return;
      const center=bounds.getCenter(new THREE.Vector3());const direction=new THREE.Vector3(.14,.88,1).normalize();
      camera.position.copy(center).addScaledVector(direction,38);camera.lookAt(center);camera.updateMatrixWorld(true);
      const min=new THREE.Vector2(Infinity,Infinity),max=new THREE.Vector2(-Infinity,-Infinity);
      for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++){
        const p=new THREE.Vector3(x?bounds.max.x:bounds.min.x,y?bounds.max.y:bounds.min.y,z?bounds.max.z:bounds.min.z).applyMatrix4(camera.matrixWorldInverse);
        min.x=Math.min(min.x,p.x);max.x=Math.max(max.x,p.x);min.y=Math.min(min.y,p.y);max.y=Math.max(max.y,p.y);
      }
      const contentW=Math.max(.1,max.x-min.x),contentH=Math.max(.1,max.y-min.y);
      const viewH=Math.max(contentH,contentW/aspect)/.88;
      camera.left=-viewH*aspect/2;camera.right=viewH*aspect/2;camera.top=viewH/2;camera.bottom=-viewH/2;
      camera.updateProjectionMatrix();renderer.render(scene,camera);
    };
    const observer=new ResizeObserver(resize);observer.observe(root);resize();
    let frame=0;const animate=()=>{renderer.render(scene,camera);frame=requestAnimationFrame(animate);};frame=requestAnimationFrame(animate);
    return()=>{cancelAnimationFrame(frame);observer.disconnect();scene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
      factory.dispose();renderer.dispose();renderer.domElement.remove();root.style.height='';};
  },[counts,enabled]);
  return <div ref={host} className="dealer-three-scene" role="img" aria-label="依照面額、堆疊與攤開規則排列的立體籌碼" />;
}
