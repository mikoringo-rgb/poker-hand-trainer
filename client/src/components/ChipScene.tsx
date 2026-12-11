import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type Denomination = 500000 | 100000 | 25000 | 5000;
type Props = { counts: Record<Denomination, number>; enabled: number[] };
type Denom = { value: Denomination; label: string; face: number; side: number; edge: number; plaque?: boolean };

const DENOMS: Denom[] = [
  { value: 500000, label: '500K', face: 0x4a1740, side: 0xb7964d, edge: 0xe7cf8b, plaque: true },
  { value: 100000, label: '100K', face: 0x17191d, side: 0x292b30, edge: 0xf2eee5 },
  { value: 25000, label: '25K', face: 0xb91f2c, side: 0x941824, edge: 0xf2eee5 },
  { value: 5000, label: '5K', face: 0x24658e, side: 0x194d70, edge: 0xf2eee5 },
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
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.48, .105, .934), materials);
    body.castShadow = true; body.receiveShadow = true; group.add(body);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.43,.012,.884), new THREE.MeshStandardMaterial({color:0xe1c16c,metalness:.7,roughness:.25}));
    trim.position.y=.055; group.add(trim);
    const inset = new THREE.Mesh(new THREE.BoxGeometry(1.34,.009,.794), top);
    inset.position.y=.061; group.add(inset);
  } else {
    const radius=.66, height=.12;
    const side = new THREE.MeshStandardMaterial({color:d.side,metalness:.22,roughness:.32});
    const top = new THREE.MeshStandardMaterial({map:faceTexture,metalness:.12,roughness:.42});
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,96),[side,top,side]);
    body.castShadow=true; body.receiveShadow=true; group.add(body);
    // Real edge inserts around the chip circumference.
    for(let i=0;i<12;i++){
      const a=(i/12)*Math.PI*2;
      const insert=new THREE.Mesh(new THREE.BoxGeometry(.17,.102,.052),new THREE.MeshStandardMaterial({color:d.edge,roughness:.42}));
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

    type DisplayUnit = { d: Denom; stack: number; seed: number; looseCount: number };
    const items: DisplayUnit[] = [];
    DENOMS.filter(d => enabled.includes(d.value)).forEach((d, di) => {
      let remaining = counts[d.value] || 0;
      const fullStacks = Math.floor(remaining / 20);
      for (let i = 0; i < fullStacks; i++) items.push({ d, stack: 20, seed: di * 1000 + i, looseCount: 0 });
      remaining %= 20;
      const partialSize = d.value === 100000 ? 10 : 4;
      const partials = Math.floor(remaining / partialSize);
      for (let i = 0; i < partials; i++) items.push({ d, stack: partialSize, seed: di * 1000 + 100 + i, looseCount: 0 });
      remaining %= partialSize;
      // Any remainder is dealt face-up on the felt. For 100K, this naturally
      // includes the 5–9 chip half-row; it must not become a vertical stack.
      if (remaining > 0) items.push({ d, stack: 0, seed: di * 1000 + 500, looseCount: remaining });
    });

    // Upper zone: only the primary stacks/plaque stacks (500K and 100K).
    // 25K and 5K are always dealt flat on the felt, even when they form
    // groups of four; they must never appear above the larger denominations.
    const upperStacks = items
      .filter(item => item.stack > 0 && (item.d.value === 500000 || item.d.value === 100000))
      .sort((a,b)=>Number(!!b.d.plaque)-Number(!!a.d.plaque) || b.d.value-a.d.value);

    const lowerDenoms = DENOMS.filter(d => enabled.includes(d.value) && (counts[d.value] || 0) > 0 && (d.value === 25000 || d.value === 5000 || items.some(item => item.d.value === d.value && item.looseCount > 0)));
    const maxRowWidth = 8.7;
    const stackGap = .08, stackRowGap = 1.5;
    const stackRows: DisplayUnit[][] = [];
    let stackRow: DisplayUnit[] = [], stackUsed = 0;
    upperStacks.forEach(item => {
      const w = item.d.plaque ? 1.48 : 1.32;
      if (stackRow.length && stackUsed + stackGap + w > maxRowWidth) { stackRows.push(stackRow); stackRow=[]; stackUsed=0; }
      stackRow.push(item); stackUsed += (stackRow.length > 1 ? stackGap : 0) + w;
    });
    if (stackRow.length) stackRows.push(stackRow);
    stackRows.forEach((row,ri)=>{
      const rowWidth=row.reduce((sum,item,i)=>sum+(item.d.plaque?1.48:1.32)+(i?stackGap:0),0);
      let x=-rowWidth/2;
      row.forEach(item=>{
        const group=new THREE.Group();
        const plaque=!!item.d.plaque, h=plaque ? .105 : .12, gap=plaque ? .012 : .008;
        for(let j=0;j<item.stack;j++){
          const chip=makeChip(item.d);
          chip.position.y=h/2+j*(h+gap);
          if(!plaque) chip.rotation.y=(j%2)*Math.PI/12;
          group.add(chip);
        }
        const w=plaque?1.48:1.32;
        group.position.set(x+w/2,0,-1.0-ri*stackRowGap);
        scene.add(group);
        x+=w+stackGap;
      });
    });

    // Lower zone: denomination-separated small stacks and face-up loose chips.
    // 25K and 5K use four-chip small stacks until they reach a full 20-chip
    // stack; any remainder stays face-up on the felt in the loose-chip layout.
    const lowerOrder: Denomination[] = [500000, 100000, 25000, 5000];
    let lowerZ = 1.0;
    lowerOrder.forEach(value=>{
      const d = DENOMS.find(item=>item.value===value)!;
      if (!enabled.includes(value)) return;
      const denomItems = items.filter(item=>item.d.value===value);
      if (!denomItems.length) return;

      const smallStacks = denomItems.filter(item=>item.stack===4);
      const looseCount = denomItems.reduce((sum,item)=>sum+item.looseCount,0);
      const isSmallStackDenom = value===25000 || value===5000;
      const perRow=5;
      const stackPitch=1.42;
      const rowPitch=1.58;

      // Four-chip stacks: visible vertical stacks, arranged in their own
      // denomination zone, never mixed with another denomination.
      if (isSmallStackDenom && smallStacks.length) {
        const rows=Math.ceil(smallStacks.length/perRow);
        smallStacks.forEach((item,index)=>{
          const row=Math.floor(index/perRow);
          const col=index%perRow;
          const inRow=Math.min(perRow,smallStacks.length-row*perRow);
          const x=-((inRow-1)*stackPitch)/2+col*stackPitch;
          const group=new THREE.Group();
          const h=.12, gap=.008;
          for(let j=0;j<4;j++){
            const chip=makeChip(d);
            chip.position.y=h/2+j*(h+gap);
            chip.rotation.y=(j%2)*Math.PI/12;
            group.add(chip);
          }
          group.position.set(x,0,lowerZ+row*rowPitch);
          scene.add(group);
        });
        lowerZ += Math.max(1,rows)*rowPitch + .55;
      }

      // Loose chips are dealt face-up in a staggered, half-overlap pattern.
      // A small height and tilt variation exposes the chip thickness and edge
      // inserts, while each denomination remains in its own zone.
      if (looseCount>0) {
        const rows=Math.ceil(looseCount/perRow);
        const chipPitch=.98; // about 26% overlap: edges overlap, denomination labels stay legible
        const looseRowPitch=1.02;
        for(let row=0;row<rows;row++){
          const inRow=Math.min(perRow,looseCount-row*perRow);
          const rowOffset=row%2 ? chipPitch*.34 : 0;
          const startX=-((inRow-1)*chipPitch)/2-rowOffset/2;
          for(let col=0;col<inRow;col++){
            const chip=makeChip(d);
            const ordinal=row*perRow+col;
            chip.position.set(
              startX+col*chipPitch+rowOffset,
              .072+(ordinal%3)*.018,
              row*looseRowPitch
            );
            chip.rotation.set(
              (ordinal%2 ? 1 : -1)*.028,
              (ordinal%3-1)*.012,
              (ordinal%2 ? -1 : 1)*.035
            );
            scene.add(chip);
            chip.position.z += lowerZ;
          }
        }
        lowerZ += Math.max(1,rows-1)*looseRowPitch+1.35;
      }
    });

    const resize=()=>{
      const w=Math.max(root.clientWidth,320), h=Math.max(root.clientHeight,260);
      renderer.setSize(w,h,false);
      const aspect=w/h;

      // Frame the actual rendered chip arrangement instead of reserving a
      // fixed oversized virtual table. This makes small layouts zoom in and
      // dense layouts scale down only as much as necessary.
      const bounds=new THREE.Box3();
      scene.updateMatrixWorld(true);
      scene.traverse(object=>{
        if(object instanceof THREE.Mesh && object!==ground) {
          bounds.expandByObject(object);
        }
      });
      if(bounds.isEmpty()) return;
      const center=bounds.getCenter(new THREE.Vector3());
      const direction=new THREE.Vector3(.22,.62,1).normalize();

      // Keep the viewing angle fixed, then measure the arrangement in the
      // camera's actual screen plane. A bounding sphere wastes substantial
      // space for a wide, shallow chip layout, especially on portrait phones.
      camera.position.copy(center).addScaledVector(direction,30);
      camera.lookAt(center);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();
      const inverseCamera=camera.matrixWorldInverse;
      const min=new THREE.Vector2(Infinity,Infinity);
      const max=new THREE.Vector2(-Infinity,-Infinity);
      for(let xi=0;xi<2;xi++) for(let yi=0;yi<2;yi++) for(let zi=0;zi<2;zi++){
        const corner=new THREE.Vector3(
          xi ? bounds.max.x : bounds.min.x,
          yi ? bounds.max.y : bounds.min.y,
          zi ? bounds.max.z : bounds.min.z
        ).applyMatrix4(inverseCamera);
        min.x=Math.min(min.x,corner.x); max.x=Math.max(max.x,corner.x);
        min.y=Math.min(min.y,corner.y); max.y=Math.max(max.y,corner.y);
      }
      const contentW=Math.max(.1,max.x-min.x);
      const contentH=Math.max(.1,max.y-min.y);
      // Fill roughly 88% of the available viewport while preserving a
      // small safety margin for shadows and edge chips.
      const fill=0.947; // 50% larger than the previous 1.42 framing
      const viewH=Math.max(contentH,contentW/aspect)*fill;
      camera.left=-viewH*aspect/2;
      camera.right=viewH*aspect/2;
      camera.top=viewH/2;
      camera.bottom=-viewH/2;
      camera.updateProjectionMatrix();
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
