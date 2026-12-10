import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type ChipCounts = Record<500000 | 100000 | 25000 | 5000, number>;
type Props = { counts: ChipCounts; enabled: number[] };
type Denom = { value: 500000 | 100000 | 25000 | 5000; label: string; color: number; side: number; stackSize: number; plaque?: boolean };

const DENOMS: Denom[] = [
  { value: 500000, label: '500K', color: 0x4a1740, side: 0xb7964d, stackSize: 4, plaque: true },
  { value: 100000, label: '100K', color: 0x17191d, side: 0xeeeeea, stackSize: 10 },
  { value: 25000, label: '25K', color: 0xb91f2c, side: 0xf2eee5, stackSize: 4 },
  { value: 5000, label: '5K', color: 0x24658e, side: 0xe9f0f3, stackSize: 4 },
];

function labelTexture(label: string, plaque: boolean, color: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  if (plaque) {
    ctx.fillStyle = '#4a1740'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#e6c978'; ctx.lineWidth = 20; ctx.strokeRect(20, 20, 472, 472);
    ctx.strokeStyle = '#f5e4ae'; ctx.lineWidth = 5; ctx.strokeRect(42, 42, 428, 428);
    ctx.fillStyle = '#f3d77e'; ctx.font = 'bold 62px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('♠', 256, 170); ctx.font = 'bold 112px Georgia'; ctx.fillText(label, 256, 320);
  } else {
    ctx.fillStyle = '#d8bd70'; ctx.beginPath(); ctx.arc(256,256,238,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#f5f1e8'; ctx.beginPath(); ctx.arc(256,256,218,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#'+color.toString(16).padStart(6,'0'); ctx.beginPath(); ctx.arc(256,256,192,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle = '#d8bd70'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(256,256,165,0,Math.PI*2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 88px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label,256,258);
    ctx.fillStyle = '#f4f0e7';
    for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.save();ctx.translate(256+205*Math.cos(a),256+205*Math.sin(a));ctx.rotate(a);ctx.fillRect(-18,-24,36,48);ctx.restore();}
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeChip(d: Denom) {
  const group = new THREE.Group();
  if (d.plaque) {
    const body = new THREE.BoxGeometry(1.42, 0.16, 0.92);
    const mat = new THREE.MeshStandardMaterial({ color: 0xb6954d, metalness: .62, roughness: .3 });
    const base = new THREE.Mesh(body, mat); base.castShadow = true; base.receiveShadow = true; group.add(base);
    const face = new THREE.Mesh(new THREE.BoxGeometry(1.34, .018, .84), new THREE.MeshStandardMaterial({ map: labelTexture(d.label, true, d.color), roughness: .45 }));
    face.position.y = .09; face.castShadow = true; group.add(face);
  } else {
    const radius = .48, height = .16;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 64), new THREE.MeshStandardMaterial({ color: d.side, metalness: .15, roughness: .38 }));
    body.castShadow = true; body.receiveShadow = true; group.add(body);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(radius*.94, radius*.94, .018, 64), new THREE.MeshStandardMaterial({ map: labelTexture(d.label, false, d.color), roughness: .5 }));
    face.position.y = height/2 + .009; face.castShadow = true; group.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius*.83,.018,8,64),new THREE.MeshStandardMaterial({color:0xe2c56f,metalness:.55,roughness:.3}));
    ring.rotation.x=Math.PI/2; ring.position.y=height/2+.021; group.add(ring);
  }
  return group;
}

export default function ChipScene({ counts, enabled }: Props) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e9dfce');
    const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
    camera.position.set(0, 12.5, 18); camera.lookAt(0,0,0);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.domElement.style.width='100%'; renderer.domElement.style.height='100%'; renderer.domElement.style.display='block';
    root.appendChild(renderer.domElement);
    const ambient = new THREE.AmbientLight(0xffffff, 1.5); scene.add(ambient);
    const key = new THREE.DirectionalLight(0xfff2d8, 3.1); key.position.set(-5,12,8); key.castShadow=true; scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff,1.2); fill.position.set(7,8,-6); scene.add(fill);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(30,16),new THREE.MeshStandardMaterial({color:'#e9dfce',roughness:.94}));
    ground.rotation.x=-Math.PI/2; ground.position.y=0; ground.receiveShadow=true; scene.add(ground);
    const objects: THREE.Object3D[]=[];
    const active=DENOMS.filter(d=>enabled.includes(d.value));
    const maxStacks=Math.max(1,...active.map(d=>Math.ceil((counts[d.value]||0)/d.stackSize)));
    const columns=Math.min(8,Math.max(3,Math.ceil(Math.sqrt(maxStacks*active.length))));
    const spacingX=1.55, spacingZ=1.32;
    active.forEach((d,di)=>{
      const n=counts[d.value]||0, stacks=Math.floor(n/d.stackSize), loose=n%d.stackSize;
      const total=stacks+loose;
      for(let i=0;i<total;i++){
        const isStack=i<stacks, pieces=isStack?d.stackSize:1;
        const group=new THREE.Group();
        for(let j=0;j<pieces;j++){
          const chip=makeChip(d);
          chip.position.y=.085+j*(d.plaque?.105:.135);
          chip.rotation.y=(i%3)*.07;
          group.add(chip);
        }
        const global=di*maxStacks+i;
        const col=global%columns, row=Math.floor(global/columns);
        const rows=Math.ceil(active.length*maxStacks/columns);
        const x=(col-(columns-1)/2)*spacingX;
        const z=(row-(rows-1)/2)*spacingZ + (di%2)*.18;
        group.position.set(x,0,z);
        group.rotation.y=((i+di)%2?.12:-.1);
        group.rotation.x=(i%3-1)*.035;
        scene.add(group); objects.push(group);
      }
    });
    const resize=()=>{
      const w=root.clientWidth||320, h=root.clientHeight||220;
      renderer.setSize(w,h,false);
      camera.aspect=w/h; camera.fov=34; camera.position.set(0,Math.max(11, w/h*4.4),18); camera.lookAt(0,.1,0);
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    };
    const observer=new ResizeObserver(resize); observer.observe(root); resize();
    let frame=0;
    const animate=()=>{renderer.render(scene,camera);frame=requestAnimationFrame(animate);};
    frame=requestAnimationFrame(animate);
    return ()=>{cancelAnimationFrame(frame);observer.disconnect();objects.forEach(o=>{scene.remove(o);o.traverse(v=>{if(v instanceof THREE.Mesh){v.geometry.dispose();const m=v.material;if(Array.isArray(m))m.forEach(x=>x.dispose());else m.dispose();}})});renderer.dispose();renderer.domElement.remove();};
  },[counts,enabled]);
  return <div ref={host} className="dealer-three-scene" role="img" aria-label="立體籌碼配置" />;
}
