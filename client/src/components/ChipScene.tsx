import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type Denomination = 500000 | 100000 | 25000 | 5000;
type Props = { counts: Record<Denomination, number>; enabled: number[] };
type Denom = {
  value: Denomination;
  label: string;
  face: number;
  side: number;
  edge: number;
  plaque?: boolean;
};

const DENOMS: Denom[] = [
  { value: 500000, label: '500K', face: 0x4a1740, side: 0xb7964d, edge: 0xe7cf8b, plaque: true },
  { value: 100000, label: '100K', face: 0x17191d, side: 0x292b30, edge: 0xf2eee5 },
  { value: 25000, label: '25K', face: 0xb91f2c, side: 0x941824, edge: 0xf2eee5 },
  { value: 5000, label: '5K', face: 0x24658e, side: 0x194d70, edge: 0xf2eee5 },
];

type StackUnit = { denomination: Denom; size: 20 | 10 | 4 };
export type DenominationLayout = {
  denomination: Denom;
  stacks: StackUnit[];
  spread: number;
};

/**
 * Dealer counting breakdown:
 * - 500K / 25K / 5K: 20-chip big stack, then 4-chip small stacks, then spread.
 * - 100K: 20-chip big stack, then 10-chip medium stacks, then spread.
 */
export function decomposeDenomination(d: Denom, count: number): DenominationLayout {
  let remaining = Math.max(0, Math.floor(count));
  const stacks: StackUnit[] = [];
  const take = (size: 20 | 10 | 4) => {
    while (remaining >= size) {
      stacks.push({ denomination: d, size });
      remaining -= size;
    }
  };

  take(20);
  if (d.value === 100000) {
    take(10);
  } else {
    take(4);
  }

  const layout = { denomination: d, stacks, spread: remaining };
  const represented = stacks.reduce((sum, unit) => sum + unit.size, 0) + layout.spread;
  if (represented !== Math.max(0, Math.floor(count))) {
    throw new Error(`Chip layout mismatch for ${d.label}: expected ${count}, represented ${represented}`);
  }
  return layout;
}

/** Checks every supported amount so a layout regression cannot silently lose chips. */
export function verifyChipLayouts(): true {
  for (const denomination of DENOMS) {
    for (let count = 0; count <= 80; count++) {
      const layout = decomposeDenomination(denomination, count);
      const represented = layout.stacks.reduce((sum, unit) => sum + unit.size, 0) + layout.spread;
      if (represented !== count) {
        throw new Error(`Count conservation failed: ${denomination.label} ${count}`);
      }
      const allowed = denomination.value === 100000 ? [20, 10] : [20, 4];
      if (layout.stacks.some((unit) => !allowed.includes(unit.size))) {
        throw new Error(`Invalid stack size: ${denomination.label} ${count}`);
      }
      if (denomination.value === 100000 && layout.spread >= 10) {
        throw new Error(`100K spread must remain below 10 chips: ${count}`);
      }
      if (denomination.value !== 100000 && layout.spread >= 4) {
        throw new Error(`Small-stack denomination spread must remain below 4 chips: ${count}`);
      }
    }
  }
  return true;
}

type ChipFactory = {
  make: (denomination: Denom) => THREE.Group;
  dispose: () => void;
};

function createChipFactory(): ChipFactory {
  const textures = new Map<number, THREE.CanvasTexture>();
  const materials = new Map<string, THREE.Material>();
  const geometries: THREE.BufferGeometry[] = [];

  const material = (key: string, create: () => THREE.Material) => {
    let value = materials.get(key);
    if (!value) {
      value = create();
      materials.set(key, value);
    }
    return value;
  };

  const textureFor = (d: Denom) => {
    let texture = textures.get(d.value);
    if (texture) return texture;

    const canvas = document.createElement('canvas');
    canvas.width = d.plaque ? 800 : 512;
    canvas.height = d.plaque ? 500 : 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to create chip face texture');

    if (d.plaque) {
      ctx.fillStyle = '#4a1740';
      ctx.fillRect(0, 0, 800, 500);
      ctx.strokeStyle = '#d9bd70';
      ctx.lineWidth = 22;
      ctx.strokeRect(12, 12, 776, 476);
      ctx.strokeStyle = '#f3df9c';
      ctx.lineWidth = 5;
      ctx.strokeRect(36, 36, 728, 428);
      ctx.fillStyle = '#f3d77e';
      ctx.textAlign = 'center';
      ctx.font = 'bold 66px Georgia';
      ctx.fillText('♠', 400, 178);
      ctx.font = 'bold 112px Georgia';
      ctx.fillText('500K', 400, 335);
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

    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    textures.set(d.value, texture);
    return texture;
  };

  const roundBody = new THREE.CylinderGeometry(.66, .66, .12, 96);
  const edgeMark = new THREE.BoxGeometry(.15, .104, .052);
  const roundRim = new THREE.TorusGeometry(.66 * .91, .018, 8, 96);
  const plaqueBody = new THREE.BoxGeometry(1.48, .105, .934);
  const plaqueTrim = new THREE.BoxGeometry(1.43, .012, .884);
  const plaqueInset = new THREE.BoxGeometry(1.34, .009, .794);
  geometries.push(roundBody, edgeMark, roundRim, plaqueBody, plaqueTrim, plaqueInset);

  const make = (d: Denom) => {
    const group = new THREE.Group();
    const faceTexture = textureFor(d);

    if (d.plaque) {
      const side = material('plaque-side', () => new THREE.MeshStandardMaterial({
        color: d.side, metalness: .55, roughness: .3,
      }));
      const top = material('plaque-face', () => new THREE.MeshStandardMaterial({
        map: faceTexture, metalness: .12, roughness: .42,
      }));
      const body = new THREE.Mesh(plaqueBody, [side, side, top, side, side, side]);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const trim = new THREE.Mesh(plaqueTrim, material('plaque-trim', () =>
        new THREE.MeshStandardMaterial({ color: 0xe1c16c, metalness: .65, roughness: .28 })
      ));
      trim.position.y = .055;
      group.add(trim);

      const inset = new THREE.Mesh(plaqueInset, top);
      inset.position.y = .061;
      group.add(inset);
    } else {
      const side = material(`side-${d.value}`, () => new THREE.MeshStandardMaterial({
        color: d.side, metalness: .18, roughness: .36,
      }));
      const top = material(`face-${d.value}`, () => new THREE.MeshStandardMaterial({
        map: faceTexture, metalness: .08, roughness: .45,
      }));
      const body = new THREE.Mesh(roundBody, [side, top, side]);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const insertMaterial = material(`edge-${d.value}`, () =>
        new THREE.MeshStandardMaterial({ color: d.edge, roughness: .42 })
      );
      // Discrete edge spots are the visual count marks, not a continuous stripe.
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const insert = new THREE.Mesh(edgeMark, insertMaterial);
        insert.position.set(Math.sin(angle) * .668, 0, Math.cos(angle) * .668);
        insert.rotation.y = angle;
        insert.castShadow = true;
        group.add(insert);
      }

      const rim = new THREE.Mesh(roundRim, material(`rim-${d.value}`, () =>
        new THREE.MeshStandardMaterial({ color: 0xd9bd70, metalness: .55, roughness: .32 })
      ));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = .066;
      group.add(rim);
    }
    return group;
  };

  return {
    make,
    dispose: () => {
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((item) => {
        const map = (item as THREE.MeshStandardMaterial).map;
        map?.dispose();
        item.dispose();
      });
      textures.forEach((texture) => texture.dispose());
    },
  };
}

function addStack(
  scene: THREE.Scene,
  factory: ChipFactory,
  unit: StackUnit,
  x: number,
  z: number
) {
  const group = new THREE.Group();
  const isPlaque = !!unit.denomination.plaque;
  const thickness = isPlaque ? .105 : .12;
  const gap = isPlaque ? .012 : .008;

  for (let layer = 0; layer < unit.size; layer++) {
    const chip = factory.make(unit.denomination);
    chip.position.y = thickness / 2 + layer * (thickness + gap);
    if (!isPlaque) {
      // Alternate the edge inserts between layers so the chip count stays legible.
      chip.rotation.y = (layer % 2) * Math.PI / 12;
    }
    group.add(chip);
  }
  group.position.set(x, -.105, z);
  scene.add(group);
}

function addSpread(
  scene: THREE.Scene,
  factory: ChipFactory,
  denomination: Denom,
  count: number,
  startZ: number
) {
  if (count <= 0) return { rows: 0, depth: 0 };

  const isPlaque = !!denomination.plaque;
  const maxPerRow = 5;
  // The pitch leaves a real overlap but keeps the denomination centers visible.
  const pitch = isPlaque ? 1.12 : .86;
  const rowPitch = isPlaque ? .92 : .94;
  const rows = Math.ceil(count / maxPerRow);

  for (let row = 0; row < rows; row++) {
    const inRow = Math.min(maxPerRow, count - row * maxPerRow);
    const stagger = row % 2 ? pitch * .48 : 0;
    const rowWidth = (inRow - 1) * pitch;
    const startX = -rowWidth / 2 - stagger / 2;

    for (let column = 0; column < inRow; column++) {
      const ordinal = row * maxPerRow + column;
      const chip = factory.make(denomination);
      const heightStep = (ordinal % 4) * .012;
      const angle = ordinal % 3;
      chip.position.set(startX + stagger + column * pitch, -.045 + heightStep, startZ + row * rowPitch);
      chip.rotation.set(
        angle === 0 ? -.025 : angle === 1 ? .018 : .008,
        (ordinal % 2 ? -.018 : .018),
        ordinal % 2 ? -.035 : .035
      );
      scene.add(chip);
    }
  }

  return { rows, depth: (rows - 1) * rowPitch + (isPlaque ? .92 : 1.05) };
}

function buildStackRows(layouts: DenominationLayout[], mobile: boolean) {
  const maxRowWidth = mobile ? 7.25 : 12.5;
  const rows: { items: { unit: StackUnit; width: number; gapBefore: number }[]; width: number }[] = [];
  let row: { unit: StackUnit; width: number; gapBefore: number }[] = [];
  let rowWidth = 0;
  let previousDenomination: Denomination | null = null;

  for (const layout of layouts) {
    for (const unit of layout.stacks) {
      const width = unit.denomination.plaque ? 1.58 : 1.45;
      let gapBefore = row.length === 0
        ? 0
        : previousDenomination === unit.denomination.value ? .12 : .34;

      if (row.length && rowWidth + gapBefore + width > maxRowWidth) {
        rows.push({ items: row, width: rowWidth });
        row = [];
        rowWidth = 0;
        gapBefore = 0;
      }

      row.push({ unit, width, gapBefore });
      rowWidth += gapBefore + width;
      previousDenomination = unit.denomination.value;
    }
  }
  if (row.length) rows.push({ items: row, width: rowWidth });

  return rows;
}

export default function ChipScene({ counts, enabled }: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = host.current;
    if (!root) return;

    const layouts = DENOMS
      .filter((denomination) => enabled.includes(denomination.value))
      .map((denomination) => decomposeDenomination(denomination, counts[denomination.value] || 0));

    // Runtime guard: every visible stack + spread chip must equal the question count.
    layouts.forEach((layout) => {
      const represented = layout.stacks.reduce((sum, stack) => sum + stack.size, 0) + layout.spread;
      const expected = counts[layout.denomination.value] || 0;
      if (represented !== expected) {
        throw new Error(`Visible chip count mismatch for ${layout.denomination.label}: ${expected} vs ${represented}`);
      }
    });

    if (import.meta.env.DEV) verifyChipLayouts();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e9dfce');
    const camera = new THREE.OrthographicCamera(-5, 5, 3, -3, .1, 120);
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

    scene.add(new THREE.HemisphereLight(0xfff8eb, 0x8d7960, 2.0));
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

    const fillLight = new THREE.DirectionalLight(0xffffff, 1.2);
    fillLight.position.set(7, 7, -6);
    scene.add(fillLight);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: '#e9dfce', roughness: .96 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -.105;
    ground.receiveShadow = true;
    scene.add(ground);

    const factory = createChipFactory();

    // 1) ALL stacks are packed together in the upper area.
    const mobile = root.clientWidth < 560;
    const stackRows = buildStackRows(layouts, mobile);
    const stackRowDepth = 1.62;
    stackRows.forEach((stackRow, rowIndex) => {
      let x = -stackRow.width / 2;
      const z = -1.75 - rowIndex * stackRowDepth;
      stackRow.items.forEach((item) => {
        x += item.gapBefore;
        addStack(scene, factory, item.unit, x + item.width / 2, z);
        x += item.width;
      });
    });

    // 2) ALL spread chips are packed below the stack area, grouped by face value.
    let spreadZ = 1.15;
    let totalSpreadRows = 0;
    layouts.forEach((layout) => {
      if (layout.spread <= 0) return;
      const spread = addSpread(scene, factory, layout.denomination, layout.spread, spreadZ);
      totalSpreadRows += spread.rows;
      spreadZ += spread.depth + .38; // visible gap between denominations
    });

    // Let the table viewport grow with the number of occupied rows. This keeps
    // each chip large instead of shrinking the same fixed-height canvas.
    const depthEstimate =
      Math.max(0, stackRows.length - 1) * stackRowDepth +
      (stackRows.length ? 2.7 : 0) +
      (totalSpreadRows ? 1.8 + totalSpreadRows * .94 + Math.max(0, layouts.filter((item) => item.spread > 0).length - 1) * .38 : 0);
    const viewportHeight = Math.max(340, Math.min(680, 340 + Math.max(0, depthEstimate - 5.2) * 35));
    root.style.height = `${Math.round(viewportHeight)}px`;
    root.style.minHeight = '0';

    const resize = () => {
      const width = Math.max(root.clientWidth, 320);
      const height = Math.max(root.clientHeight, 280);
      renderer.setSize(width, height, false);
      const aspect = width / height;

      scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh && object !== ground) bounds.expandByObject(object);
      });
      if (bounds.isEmpty()) return;

      const center = bounds.getCenter(new THREE.Vector3());
      const direction = new THREE.Vector3(.18, .84, 1).normalize();
      camera.position.copy(center).addScaledVector(direction, 35);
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

      const contentWidth = Math.max(.1, max.x - min.x);
      const contentHeight = Math.max(.1, max.y - min.y);
      const paddingFactor = .94; // use as much of the table as possible, keep a safety margin
      const viewHeight = Math.max(contentHeight, contentWidth / aspect) / paddingFactor;
      camera.left = -viewHeight * aspect / 2;
      camera.right = viewHeight * aspect / 2;
      camera.top = viewHeight / 2;
      camera.bottom = -viewHeight / 2;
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
        if (object instanceof THREE.Mesh) object.geometry.dispose();
      });
      factory.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      root.style.height = '';
    };
  }, [counts, enabled]);

  return <div ref={host} className="dealer-three-scene" role="img" aria-label="立體籌碼配置" />;
}
