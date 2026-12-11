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

type DisplayUnit = { d: Denom; stack: number; looseCount: number };

/** Deterministic denomination breakdown. Stacks are always rendered above loose chips. */
export function decomposeDenomination(d: Denom, count: number): DisplayUnit[] {
  let remaining = Math.max(0, Math.floor(count));
  const units: DisplayUnit[] = [];
  const addStacks = (size: number) => {
    while (remaining >= size) {
      units.push({ d, stack: size, looseCount: 0 });
      remaining -= size;
    }
  };

  if (d.plaque) {
    // 500K plaques are physically arranged in four-plaque stacks.
    addStacks(4);
  } else {
    addStacks(20);                 // big stack
    if (d.value === 100000) addStacks(10); // medium stack, 100K only
    addStacks(4);                  // small stack
  }

  if (remaining > 0) units.push({ d, stack: 0, looseCount: remaining });
  return units;
}

function makeFaceTexture(d: Denom) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  if (d.plaque) {
    ctx.fillStyle = '#4a1740'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#d9bd70'; ctx.lineWidth = 22; ctx.strokeRect(12, 12, 488, 488);
    ctx.strokeStyle = '#f3df9c'; ctx.lineWidth = 5; ctx.strokeRect(36, 36, 440, 440);
    ctx.fillStyle = '#f3d77e'; ctx.textAlign = 'center';
    ctx.font = 'bold 74px Georgia'; ctx.fillText('♠', 256, 174);
    ctx.font = 'bold 112px Georgia'; ctx.fillText('500K', 256, 326);
  } else {
    ctx.fillStyle = '#f4efe3'; ctx.beginPath(); ctx.arc(256, 256, 250, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d7b95f'; ctx.beginPath(); ctx.arc(256, 256, 226, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#' + d.face.toString(16).padStart(6, '0'); ctx.beginPath(); ctx.arc(256, 256, 207, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f0d98d'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(256, 256, 177, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 86px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(d.label, 256, 260);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeChip(d: Denom) {
  const group = new THREE.Group();
  const faceTexture = makeFaceTexture(d);
  if (d.plaque) {
    const side = new THREE.MeshStandardMaterial({ color: d.side, metalness: .62, roughness: .27 });
    const top = new THREE.MeshStandardMaterial({ map: faceTexture, metalness: .18, roughness: .4 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.48, .105, .934), [side, side, top, side, side, side]);
    body.castShadow = true; body.receiveShadow = true; group.add(body);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.43, .012, .884), new THREE.MeshStandardMaterial({ color: 0xe1c16c, metalness: .7, roughness: .25 }));
    trim.position.y = .055; group.add(trim);
    const inset = new THREE.Mesh(new THREE.BoxGeometry(1.34, .009, .794), top);
    inset.position.y = .061; group.add(inset);
  } else {
    const radius = .66, height = .12;
    const side = new THREE.MeshStandardMaterial({ color: d.side, metalness: .22, roughness: .32 });
    const top = new THREE.MeshStandardMaterial({ map: faceTexture, metalness: .12, roughness: .42 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 96), [side, top, side]);
    body.castShadow = true; body.receiveShadow = true; group.add(body);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const insert = new THREE.Mesh(new THREE.BoxGeometry(.17, .102, .052), new THREE.MeshStandardMaterial({ color: d.edge, roughness: .42 }));
      insert.position.set(Math.sin(a) * (radius + .008), 0, Math.cos(a) * (radius + .008));
      insert.rotation.y = a; insert.castShadow = true; group.add(insert);
    }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * .91, .018, 8, 96), new THREE.MeshStandardMaterial({ color: 0xd9bd70, metalness: .62, roughness: .28 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = height / 2 + .006; group.add(rim);
  }
  return group;
}

function addStack(scene: THREE.Scene, unit: DisplayUnit, x: number, z: number) {
  const group = new THREE.Group();
  const plaque = !!unit.d.plaque;
  const height = plaque ? .105 : .12;
  const gap = plaque ? .012 : .008;
  for (let i = 0; i < unit.stack; i++) {
    const object = makeChip(unit.d);
    object.position.y = height / 2 + i * (height + gap);
    if (!plaque) object.rotation.y = (i % 2) * Math.PI / 12;
    group.add(object);
  }
  group.position.set(x, 0, z);
  scene.add(group);
}

export default function ChipScene({ counts, enabled }: Props) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e9dfce');
    const camera = new THREE.OrthographicCamera(-5, 5, 3, -3, .1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    root.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfff8eb, 0x8d7960, 2));
    const key = new THREE.DirectionalLight(0xfff2d8, 3.2);
    key.position.set(-5, 11, 8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -18; key.shadow.camera.right = 18; key.shadow.camera.top = 18; key.shadow.camera.bottom = -18;
    key.shadow.bias = -.00025; scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 1.25); fill.position.set(7, 7, -6); scene.add(fill);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: '#e9dfce', roughness: .96 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.105; ground.receiveShadow = true; scene.add(ground);

    const allUnits = DENOMS.filter(d => enabled.includes(d.value))
      .flatMap(d => decomposeDenomination(d, counts[d.value] || 0));

    // ZONES ARE INTENTIONAL: every stack is placed in the upper band first.
    // Loose chips are placed only after all stacks, in the lower band.
    const stacks = allUnits.filter(unit => unit.stack > 0);
    const loose = allUnits.filter(unit => unit.looseCount > 0);
    const stackCells: { unit: DisplayUnit; x: number; z: number }[] = [];
    const stackCellWidth = 1.62;
    const stackRowDepth = 1.55;
    const maxStacksPerRow = 5;
    stacks.forEach((unit, index) => {
      const row = Math.floor(index / maxStacksPerRow);
      const col = index % maxStacksPerRow;
      const rowItems = stacks.slice(row * maxStacksPerRow, row * maxStacksPerRow + maxStacksPerRow);
      const rowWidth = rowItems.length * stackCellWidth;
      stackCells.push({ unit, x: -rowWidth / 2 + stackCellWidth / 2 + col * stackCellWidth, z: -2.5 - row * stackRowDepth });
    });
    stackCells.forEach(cell => addStack(scene, cell.unit, cell.x, cell.z));

    // Loose area: one denomination per zone; each row has at most five chips.
    // Four-chip groups use the same staggered, half-overlap "spread" arrangement.
    let looseBandZ = 1.2;
    loose.forEach(unit => {
      const d = unit.d;
      const n = unit.looseCount;
      const rowCount = Math.ceil(n / 5);
      const pitch = 0.68;       // about half a chip diameter
      const rowPitch = 0.82;
      for (let row = 0; row < rowCount; row++) {
        const inRow = Math.min(5, n - row * 5);
        const xOffset = row % 2 ? pitch * .5 : 0;
        const startX = -((inRow - 1) * pitch) / 2 - xOffset / 2;
        for (let col = 0; col < inRow; col++) {
          const ordinal = row * 5 + col;
          const chip = makeChip(d);
          chip.position.set(startX + col * pitch + xOffset, .075 + (ordinal % 4) * .014, looseBandZ + row * rowPitch);
          chip.rotation.set((ordinal % 2 ? 1 : -1) * .045, (ordinal % 3 - 1) * .018, (ordinal % 2 ? -1 : 1) * .055);
          scene.add(chip);
        }
      }
      // Reserve a separate lower strip for the next denomination.
      looseBandZ += Math.max(1, rowCount) * rowPitch + .85;
    });

    const resize = () => {
      const width = Math.max(root.clientWidth, 320), height = Math.max(root.clientHeight, 260);
      renderer.setSize(width, height, false);
      const aspect = width / height;
      const bounds = new THREE.Box3();
      scene.updateMatrixWorld(true);
      scene.traverse(object => {
        if (object instanceof THREE.Mesh && object !== ground) bounds.expandByObject(object);
      });
      if (bounds.isEmpty()) return;
      const center = bounds.getCenter(new THREE.Vector3());
      const direction = new THREE.Vector3(.22, .62, 1).normalize();
      camera.position.copy(center).addScaledVector(direction, 30);
      camera.lookAt(center);
      camera.updateMatrixWorld(true);
      const min = new THREE.Vector2(Infinity, Infinity), max = new THREE.Vector2(-Infinity, -Infinity);
      for (let xi = 0; xi < 2; xi++) for (let yi = 0; yi < 2; yi++) for (let zi = 0; zi < 2; zi++) {
        const corner = new THREE.Vector3(
          xi ? bounds.max.x : bounds.min.x,
          yi ? bounds.max.y : bounds.min.y,
          zi ? bounds.max.z : bounds.min.z
        ).applyMatrix4(camera.matrixWorldInverse);
        min.x = Math.min(min.x, corner.x); max.x = Math.max(max.x, corner.x);
        min.y = Math.min(min.y, corner.y); max.y = Math.max(max.y, corner.y);
      }
      const contentW = Math.max(.1, max.x - min.x), contentH = Math.max(.1, max.y - min.y);
      const fillRatio = .947;
      const viewH = Math.max(contentH, contentW / aspect) / fillRatio;
      camera.left = -viewH * aspect / 2; camera.right = viewH * aspect / 2;
      camera.top = viewH / 2; camera.bottom = -viewH / 2;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(root); resize();
    let frame = 0;
    const animate = () => { renderer.render(scene, camera); frame = requestAnimationFrame(animate); };
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) material.forEach(item => { item.map?.dispose(); item.dispose(); });
          else { material.map?.dispose(); material.dispose(); }
        }
      });
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [counts, enabled]);
  return <div ref={host} className="dealer-three-scene" role="img" aria-label="立體籌碼配置"/>;
}
