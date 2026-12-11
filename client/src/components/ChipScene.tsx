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

type StackUnit = { denomination: Denom; size: number };
type DenominationLayout = { denomination: Denom; stacks: StackUnit[]; spread: number };

export function decomposeDenomination(d: Denom, count: number): DenominationLayout {
  let remaining = Math.max(0, Math.floor(count));
  const stacks: StackUnit[] = [];
  const take = (size: number) => {
    while (remaining >= size) {
      stacks.push({ denomination: d, size });
      remaining -= size;
    }
  };

  if (d.plaque) {
    take(4); // 500K plaque stack: 4 pieces
    return { denomination: d, stacks, spread: remaining };
  }

  take(20);                         // 大疊：20 顆
  if (d.value === 100000) take(10); // 中疊：100K 專用

  // Split each remaining block of four between a physical small stack and
  // a four-chip spread group. This deliberately preserves both techniques
  // in practice instead of converting every group of four into a stack.
  let groupIndex = 0;
  while (remaining >= 4) {
    if (groupIndex % 2 === 0) {
      stacks.push({ denomination: d, size: 4 }); // 小疊：4 顆
    } else {
      // Spread group: four separate chips, staggered and half-overlapped.
      // Store its count in the same spread pool as any final 1–3 chips.
      // Each group remains visually identifiable by the four-chip layout.
      stacks.push({ denomination: d, size: 0 });
    }
    remaining -= 4;
    groupIndex += 1;
  }
  return { denomination: d, stacks: stacks.filter((unit) => unit.size > 0), spread: (groupIndex - Math.floor((groupIndex + 1) / 2)) * 4 + remaining };
}

function makeFaceTexture(d: Denom) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  if (d.plaque) {
    ctx.fillStyle = '#4a1740';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#d9bd70';
    ctx.lineWidth = 22;
    ctx.strokeRect(12, 12, 488, 488);
    ctx.strokeStyle = '#f3df9c';
    ctx.lineWidth = 5;
    ctx.strokeRect(36, 36, 440, 440);
    ctx.fillStyle = '#f3d77e';
    ctx.textAlign = 'center';
    ctx.font = 'bold 74px Georgia';
    ctx.fillText('♠', 256, 174);
    ctx.font = 'bold 112px Georgia';
    ctx.fillText('500K', 256, 326);
  } else {
    ctx.fillStyle = '#f4efe3';
    ctx.beginPath();
    ctx.arc(256, 256, 250, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d7b95f';
    ctx.beginPath();
    ctx.arc(256, 256, 226, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#' + d.face.toString(16).padStart(6, '0');
    ctx.beginPath();
    ctx.arc(256, 256, 207, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f0d98d';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(256, 256, 177, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 86px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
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
    const side = new THREE.MeshStandardMaterial({ color: d.side, metalness: .55, roughness: .3 });
    const top = new THREE.MeshStandardMaterial({ map: faceTexture, metalness: .12, roughness: .42 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.48, .105, .934), [side, side, top, side, side, side]);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(1.43, .012, .884),
      new THREE.MeshStandardMaterial({ color: 0xe1c16c, metalness: .65, roughness: .28 })
    );
    trim.position.y = .055;
    group.add(trim);
    const inset = new THREE.Mesh(new THREE.BoxGeometry(1.34, .009, .794), top);
    inset.position.y = .061;
    group.add(inset);
  } else {
    const radius = .66;
    const height = .12;
    const side = new THREE.MeshStandardMaterial({ color: d.side, metalness: .18, roughness: .36 });
    const top = new THREE.MeshStandardMaterial({ map: faceTexture, metalness: .08, roughness: .45 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 96), [side, top, side]);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Alternating edge inserts remain visible around the entire chip circumference.
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const insert = new THREE.Mesh(
        new THREE.BoxGeometry(.16, .105, .055),
        new THREE.MeshStandardMaterial({ color: d.edge, roughness: .42 })
      );
      insert.position.set(Math.sin(angle) * (radius + .008), 0, Math.cos(angle) * (radius + .008));
      insert.rotation.y = angle;
      insert.castShadow = true;
      group.add(insert);
    }
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius * .91, .018, 8, 96),
      new THREE.MeshStandardMaterial({ color: 0xd9bd70, metalness: .55, roughness: .32 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = height / 2 + .006;
    group.add(rim);
  }
  return group;
}

function addStack(scene: THREE.Scene, unit: StackUnit, x: number, z: number) {
  const group = new THREE.Group();
  const plaque = !!unit.denomination.plaque;
  const height = plaque ? .105 : .12;
  const gap = plaque ? .012 : .008;
  for (let i = 0; i < unit.size; i++) {
    const object = makeChip(unit.denomination);
    object.position.y = height / 2 + i * (height + gap);
    if (!plaque) object.rotation.y = (i % 2) * Math.PI / 24;
    group.add(object);
  }
  group.position.set(x, 0, z);
  scene.add(group);
}

function addSpread(scene: THREE.Scene, d: Denom, count: number, centerX: number, startZ: number) {
  if (count <= 0) return;
  const maxPerRow = 5;
  const pitch = d.plaque ? 1.0 : .69; // about half a chip diameter for round chips
  const rowPitch = d.plaque ? .78 : .83;
  const rows = Math.ceil(count / maxPerRow);

  for (let row = 0; row < rows; row++) {
    const inRow = Math.min(maxPerRow, count - row * maxPerRow);
    const stagger = row % 2 ? pitch * .5 : 0;
    const rowWidth = (inRow - 1) * pitch;
    const startX = centerX - rowWidth / 2 - stagger / 2;
    for (let col = 0; col < inRow; col++) {
      const index = row * maxPerRow + col;
      const object = makeChip(d);
      const heightVariation = (index % 4) * .014;
      object.position.set(startX + stagger + col * pitch, .07 + heightVariation, startZ + row * rowPitch);
      object.rotation.set(
        (index % 2 ? 1 : -1) * .035,
        (index % 3 - 1) * .018,
        (index % 2 ? -1 : 1) * .045
      );
      scene.add(object);
    }
  }
}

function addDenominationZone(scene: THREE.Scene, layout: DenominationLayout, centerX: number, centerZ: number) {
  const { denomination, stacks, spread } = layout;
  const stackPitch = denomination.plaque ? 1.58 : 1.38;
  const stackRowPitch = denomination.plaque ? 1.08 : 1.0;
  const stackRows = Math.max(1, Math.ceil(stacks.length / 4));

  // Stack zone is always above the spread zone for this denomination.
  stacks.forEach((unit, index) => {
    const row = Math.floor(index / 4);
    const inRow = Math.min(4, stacks.length - row * 4);
    const col = index % 4;
    const x = centerX - ((inRow - 1) * stackPitch) / 2 + col * stackPitch;
    const z = centerZ - .95 - row * stackRowPitch;
    addStack(scene, unit, x, z);
  });

  // Spread chips are always placed below this denomination's stack area.
  const spreadStartZ = centerZ + stackRows * stackRowPitch * .42 + .35;
  addSpread(scene, denomination, spread, centerX, spreadStartZ);
}

export default function ChipScene({ counts, enabled }: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = host.current;
    if (!root) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e9dfce');
    const camera = new THREE.OrthographicCamera(-5, 5, 3, -3, .1, 100);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    root.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfff8eb, 0x8d7960, 2));
    const key = new THREE.DirectionalLight(0xfff2d8, 3.0);
    key.position.set(-5, 11, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -18;
    key.shadow.camera.right = 18;
    key.shadow.camera.top = 18;
    key.shadow.camera.bottom = -18;
    key.shadow.bias = -.00025;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 1.2);
    fill.position.set(7, 7, -6);
    scene.add(fill);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: '#e9dfce', roughness: .96 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -.105;
    ground.receiveShadow = true;
    scene.add(ground);

    const layouts = DENOMS
      .filter((d) => enabled.includes(d.value))
      .map((d) => decomposeDenomination(d, counts[d.value] || 0));

    // Keep each denomination in its own lane. Each lane has stacks above and
    // the staggered loose remainder below; no denomination can drift upward
    // into another denomination's stack area.
    const laneGap = 3.15;
    const laneStart = -((layouts.length - 1) * laneGap) / 2;
    layouts.forEach((layout, index) => {
      addDenominationZone(scene, layout, laneStart + index * laneGap, 0);
    });

    const resize = () => {
      const width = Math.max(root.clientWidth, 320);
      const height = Math.max(root.clientHeight, 260);
      renderer.setSize(width, height, false);
      const aspect = width / height;
      scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh && object !== ground) bounds.expandByObject(object);
      });
      if (bounds.isEmpty()) return;

      const center = bounds.getCenter(new THREE.Vector3());
      const direction = new THREE.Vector3(.18, .62, 1).normalize();
      camera.position.copy(center).addScaledVector(direction, 30);
      camera.lookAt(center);
      camera.updateMatrixWorld(true);

      const min = new THREE.Vector2(Infinity, Infinity);
      const max = new THREE.Vector2(-Infinity, -Infinity);
      for (let xi = 0; xi < 2; xi++) {
        for (let yi = 0; yi < 2; yi++) {
          for (let zi = 0; zi < 2; zi++) {
            const corner = new THREE.Vector3(
              xi ? bounds.max.x : bounds.min.x,
              yi ? bounds.max.y : bounds.min.y,
              zi ? bounds.max.z : bounds.min.z
            ).applyMatrix4(camera.matrixWorldInverse);
            min.x = Math.min(min.x, corner.x);
            max.x = Math.max(max.x, corner.x);
            min.y = Math.min(min.y, corner.y);
            max.y = Math.max(max.y, corner.y);
          }
        }
      }

      const contentW = Math.max(.1, max.x - min.x);
      const contentH = Math.max(.1, max.y - min.y);
      const fillRatio = .91;
      const viewH = Math.max(contentH, contentW / aspect) / fillRatio;
      camera.left = -viewH * aspect / 2;
      camera.right = viewH * aspect / 2;
      camera.top = viewH / 2;
      camera.bottom = -viewH / 2;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();
    let frame = 0;
    const animate = () => {
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) {
            material.forEach((item) => {
              item.map?.dispose();
              item.dispose();
            });
          } else {
            material.map?.dispose();
            material.dispose();
          }
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [counts, enabled]);

  return <div ref={host} className="dealer-three-scene" role="img" aria-label="立體籌碼配置" />;
}
