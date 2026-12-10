import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type Denomination = 500000 | 100000 | 25000 | 5000;
type Props = { counts: Record<Denomination, number>; enabled: number[] };
type Denom = { value: Denomination; label: string; face: number; side: number; edge: number; stackSize: number; plaque?: boolean };

const DENOMS: Denom[] = [
  { value: 500000, label: '500K', face: 0x4a1740, side: 0xb7964d, edge: 0xe7cf8b, stackSize: 4, plaque: true },
  { value: 100000, label: '100K', face: 0x17191d, side: 0x292b30, edge: 0xf2eee5, stackSize: 10 },
  { value: 25000, label: '25K', face: 0xb91f2c, side: 0x941824, edge: 0xf2eee5, stackSize: 4 },
  { value: 5000, label: '5K', face: 0x24658e, side: 0x194d70, edge: 0xf2eee5, stackSize: 4 },
];

function makeFaceTexture(d: Denom) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  if (d.plaque) {
    ctx.fillStyle = '#4a1740'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#d9bd70'; ctx.lineWidth = 22; ctx.strokeRect(12, 12, 488, 488);
    ctx.strokeStyle = '#f3df9c'; ctx.lineWidth = 5; ctx.strokeRect(36, 36, 440, 440);
    ctx.fillStyle = '#f3d77e'; ctx.textAlign = 'center';
    ctx.font = 'bold 74px Georgia'; ctx.fillText('♠', 256, 174);
    ctx.font = 'bold 112px Georgia'; ctx.fillText('500K', 256, 326);
  } else {
    ctx.fillStyle = '#f4efe3'; ctx.beginPath(); ctx.arc(256,256,250,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#d7b95f'; ctx.beginPath(); ctx.arc(256,256,226,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#'+d.face.toString(16).padStart(6,'0'); ctx.beginPath(); ctx.arc(256,256,207,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle = '#f0d98d'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(256,256,177,0,Math.PI*2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 86px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(d.label,256,260);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeChip(d: Denom) {
  const group = new THREE.Group();
  const faceTexture = makeFaceTexture(d);
  const gold = new THREE.MeshStandardMaterial({ color: d.side, metalness: .42, roughness: .3 });
  if (d.plaque) {
    const side = new THREE.MeshStandardMaterial({ color: d.side, metalness: .62, roughness: .27 });
    const top = new THREE.MeshStandardMaterial({ map: faceTexture, metalness: .18, roughness: .4 });
    const materials = [side, side, top, side, side, side];
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.62, .19, 1.08), materials);
    body.castShadow = true; body.receiveShadow = true; group.add(body);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.55,.018,1.01), new THREE.MeshStandardMaterial({color:0xe1c16c,metalness:.7,roughness:.25}));
    trim.position.y=.099; group.add(trim);
    const inset = new THREE.Mesh(new THREE.BoxGeometry(1.43,.012,.89), top);
    inset.position.y=.11; group.add(inset);
  } else {
    const radius=.66, height=.19;
    const side = new THREE.MeshStandardMaterial({color:d.side,metalness:.22,roughness:.32});
    const top = new THREE.MeshStandardMaterial({map:faceTexture,metalness:.12,roughness:.42});
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,96),[side,top,side]);
    body.castShadow=true; body.receiveShadow=true; group.add(body);
    // Real edge inserts around the chip circumference.
    for(let i=0;i<12;i++){
      const a=(i/12)*Math.PI*2;
      const insert=new THREE.Mesh(new THREE.BoxGeometry(.15,.105,.045),new THREE.MeshStandardMaterial({color:d.edge,roughness:.42}));
      insert.position.set(Math.sin(a)*(radius+.008),0,Math.cos(a)*(radius+.008));
      insert.rotation.y=a;
      insert.castShadow=true; group.add(insert);
    }
    const rim=new THREE.Mesh(new THREE.TorusGeometry(radius*.91,.018,8,96),new THREE.MeshStandardMaterial({color:0xd9bd70,metalness:.62,roughness:.28}));
    rim.rotation.x=Math.PI/2; rim.position.y=height/2+.006; group.add(rim);
  }
  return group;
}

export default function ChipScene({ counts, enabled }: Props) {
  const host=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=host.current;
    if(!root)return;
    const scene=new THREE.Scene();
    scene.background=new THREE.Color('#e9dfce');
    const camera=new THREE.OrthographicCamera(-5,5,3,-3,.1,100);
    camera.position.set(0,12,17); camera.lookAt(0,0,0);
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.35;
    renderer.domElement.style.cssText='display:block;width:100%;height:100%';
    root.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfff8eb,0x8d7960,2.0));
    const key=new THREE.DirectionalLight(0xfff2d8,3.2);
    key.position.set(-5,11,8); key.castShadow=true; key.shadow.mapSize.set(2048,2048);
    key.shadow.camera.left=-18; key.shadow.camera.right=18; key.shadow.camera.top=18; key.shadow.camera.bottom=-18;
    key.shadow.bias=-.00025; scene.add(key);
    const fill=new THREE.DirectionalLight(0xffffff,1.25); fill.position.set(7,7,-6); scene.add(fill);

    const ground=new THREE.Mesh(new THREE.PlaneGeometry(80,80),new THREE.MeshStandardMaterial({color:'#e9dfce',roughness:.96}));
    ground.rotation.x=-Math.PI/2; ground.position.y=-.105; ground.receiveShadow=true; scene.add(ground);

    const items:{d:Denom;stack:number;loose:boolean;seed:number}[]=[];
    DENOMS.filter(d=>enabled.includes(d.value)).forEach((d,di)=>{
      const n=counts[d.value]||0;
      const full=Math.floor(n/d.stackSize), loose=n%d.stackSize;
      for(let i=0;i<full;i++)items.push({d,stack:d.stackSize,loose:false,seed:di*97+i});
      for(let i=0;i<loose;i++)items.push({d,stack:1,loose:true,seed:di*97+full+i+31});
    });

    // Pack objects into a compact, mixed tabletop layout instead of four denomination rows.
    const columns=Math.min(6,Math.max(3,Math.ceil(Math.sqrt(items.length*1.35))));
    const rows=Math.ceil(items.length/columns);
    const cellX=1.92, cellZ=1.72;
    const offset=(items.length%2)*.11;
    items.forEach((item,index)=>{
      const group=new THREE.Group();
      for(let j=0;j<item.stack;j++){
        const chip=makeChip(item.d);
        chip.position.y=(item.d.plaque?.105:.105)+j*(item.d.plaque?.145:.19);
        chip.rotation.y=(item.seed%5)*.045;
        group.add(chip);
      }
      const col=index%columns, row=Math.floor(index/columns);
      const x=(col-(columns-1)/2)*cellX + (row%2)*.22;
      const z=(row-(rows-1)/2)*cellZ+offset;
      group.position.set(x,0,z);
      group.rotation.y=((item.seed%3)-1)*.12;
      group.rotation.x=((item.seed%3)-1)*.025;
      scene.add(group);
    });

    const resize=()=>{
      const w=Math.max(root.clientWidth,320), h=Math.max(root.clientHeight,260);
      renderer.setSize(w,h,false);
      const aspect=w/h;
      const contentW=Math.max(columns*cellX+1.8,6.4);
      const contentH=Math.max(rows*cellZ+1.8,4.0);
      const viewH=Math.max(contentH,contentW/aspect)*1.12;
      camera.left=-viewH*aspect/2; camera.right=viewH*aspect/2;
      camera.top=viewH/2; camera.bottom=-viewH/2;
      camera.position.set(0,Math.max(10,viewH*1.35),Math.max(12,viewH*1.55));
      camera.lookAt(0,.15,0); camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    };
    const observer=new ResizeObserver(resize); observer.observe(root); resize();
    let frame=0;
    const animate=()=>{renderer.render(scene,camera);frame=requestAnimationFrame(animate);};
    frame=requestAnimationFrame(animate);
    return ()=>{
      cancelAnimationFrame(frame); observer.disconnect();
      scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const m=o.material;if(Array.isArray(m))m.forEach(x=>{x.map?.dispose();x.dispose()});else{m.map?.dispose();m.dispose()}}});
      renderer.dispose(); renderer.domElement.remove();
    };
  },[counts,enabled]);
  return <div ref={host} className="dealer-three-scene" role="img" aria-label="立體籌碼配置"/>;
}
