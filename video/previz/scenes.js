// Greybox previz kit + three shot definitions (three.js r170).
import * as THREE from 'three';

const C = {
  grey: 0xd9d3ca, greyDark: 0xb9b1a6, ground: 0xcfc8bc, sidewalk: 0xe4ded4,
  door: 0x5a5048, warm: 0xffc46b, awning: 0x2f5d3a, coat: 0xd4a22a,
  cap: 0x8c8c8c, darkCoat: 0x3b3f4a, skin: 0xd8b892, kraft: 0xa8794a,
  crate: 0x9c7a55, table: 0xcfc6b8, shelf: 0xbfae94, item1: 0x8fa3b8, item2: 0xc98b6b, item3: 0xa9b98a,
};
const mat = (c, e) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, emissive: e ? c : 0x000000, emissiveIntensity: e ? 0.9 : 0 });

export function box(w, h, d, color, x, y, z, emissive) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, emissive));
  m.position.set(x, y, z); m.castShadow = !emissive; m.receiveShadow = true; return m;
}
function cyl(r, h, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}

// Capsule figure, faces +z. pose: {armsForward (rad), armsUp extra, coat, cap}
export function figure({ coat = C.darkCoat, cap = false, arms = 0, armL, armR, elbowOut = 0 } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.62, 6, 16), mat(coat));
  body.position.y = 1.15; body.castShadow = true; g.add(body);
  for (const sx of [-0.1, 0.1]) { const l = box(0.14, 0.75, 0.16, C.darkCoat === coat ? 0x2a2d35 : 0x4a4038, sx, 0.375, 0); g.add(l); }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), mat(C.skin));
  head.position.y = 1.78; head.castShadow = true; g.add(head);
  if (cap) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(C.cap));
    c.position.y = 1.80; g.add(c);
  }
  for (const [sx, a] of [[-0.28, armL ?? arms], [0.28, armR ?? arms]]) {
    const pivot = new THREE.Group(); pivot.position.set(sx, 1.5, 0);
    const arm = box(0.11, 0.6, 0.11, coat, 0, -0.3, 0); pivot.add(arm);
    pivot.rotation.x = -a; pivot.rotation.z = (sx < 0 ? -1 : 1) * elbowOut; g.add(pivot);
  }
  return g;
}
export function bag(x, y, z) {
  const g = new THREE.Group();
  g.add(box(0.32, 0.38, 0.2, C.kraft, 0, 0.19, 0));
  g.add(box(0.06, 0.08, 0.05, C.item3, -0.07, 0.42, 0));
  g.add(cyl(0.04, 0.12, C.item2, 0.07, 0.44, 0));
  g.position.set(x, y, z); return g;
}
export function crate(x, y, z) {
  const g = new THREE.Group();
  g.add(box(0.55, 0.3, 0.38, C.crate, 0, 0.15, 0));
  g.add(box(0.14, 0.14, 0.14, C.item2, -0.14, 0.36, 0));
  g.add(cyl(0.06, 0.18, C.item1, 0.05, 0.39, 0.05));
  g.add(box(0.12, 0.2, 0.1, C.item3, 0.18, 0.38, -0.05));
  g.position.set(x, y, z); return g;
}
export function table(len, x, z, rotY = 0) {
  const g = new THREE.Group();
  g.add(box(len, 0.05, 0.7, C.table, 0, 0.75, 0));
  for (const sx of [-len / 2 + 0.1, len / 2 - 0.1]) for (const sz of [-0.28, 0.28]) g.add(box(0.04, 0.75, 0.04, 0x7a7266, sx, 0.375, sz));
  g.position.set(x, 0, z); g.rotation.y = rotY; return g;
}
function shelfUnit(w, rows, x, z, fill = 0.7, seed = 1) {
  const g = new THREE.Group(); let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let r = 0; r < rows; r++) {
    const y = 0.15 + r * 0.42;
    g.add(box(w, 0.04, 0.4, C.shelf, 0, y, 0));
    let cx = -w / 2 + 0.08;
    while (cx < w / 2 - 0.15) {
      const iw = 0.12 + rnd() * 0.12;
      if (rnd() < fill) {
        const col = [C.item1, C.item2, C.item3, C.kraft][Math.floor(rnd() * 4)];
        if (rnd() < 0.4) g.add(cyl(iw / 2.2, 0.22, col, cx + iw / 2, y + 0.13, 0));
        else g.add(box(iw, 0.18 + rnd() * 0.12, 0.24, col, cx + iw / 2, y + 0.12, 0));
      }
      cx += iw + 0.04;
    }
  }
  for (const sx of [-w / 2, w / 2]) g.add(box(0.04, rows * 0.42 + 0.1, 0.4, C.shelf, sx, (rows * 0.42 + 0.1) / 2, 0));
  g.position.set(x, 0, z); return g;
}

// Street block: facades at z=0, sidewalk z 0..4, street beyond. Pantry door at x=doorX.
function street(scene, { doorX = 0, stoop = true }) {
  scene.add(box(80, 0.1, 60, C.ground, 0, -0.05, 10));
  scene.add(box(80, 0.15, 4.2, C.sidewalk, 0, 0.075, 2.1));
  scene.add(box(80, 0.18, 0.2, C.greyDark, 0, 0.09, 4.2));
  const tints = [0xd9cfc2, 0xcdbfae, 0xddd6cc, 0xc9b8a4, 0xd6cbbd];
  for (let i = -4; i <= 4; i++) {
    const bx = doorX + i * 6;
    scene.add(box(5.9, 13, 10, tints[(i + 8) % 5], bx, 6.5, -5));
    for (let f = 1; f < 4; f++) for (const wx of [-1.7, 0, 1.7]) scene.add(box(0.9, 1.4, 0.06, 0x9aa3ab, bx + wx, 3.6 + (f - 1) * 3.1, 0.02));
    scene.add(box(5.9, 0.3, 0.3, C.greyDark, bx, 13, 0.1));
    if (i !== 0) { scene.add(box(1.2, 2.3, 0.08, 0x8a7f72, bx - 1.4, 1.15 + (stoop ? 0.6 : 0.15), 0.04)); }
  }
  // pantry doorway (open, warm interior with shelves)
  const base = stoop ? 0.6 : 0.15;
  scene.add(box(1.7, 2.6, 0.1, C.door, doorX, base + 1.3, 0.03));
  scene.add(box(1.4, 2.35, 0.05, C.warm, doorX, base + 1.18, 0.09, true));
  const sh = shelfUnit(1.25, 5, doorX, 0.2, 0.75, 7); sh.position.y = base; sh.scale.set(1, 0.95, 0.3); scene.add(sh);
  // awning
  const aw = box(2.4, 0.08, 1.3, C.awning, doorX, base + 2.9, 0.65); aw.rotation.x = 0.28; scene.add(aw);
  scene.add(box(2.4, 0.3, 0.05, C.awning, doorX, base + 2.65, 1.28));
  if (stoop) for (let k = 0; k < 3; k++) scene.add(box(2.0, 0.2, 0.4 * (3 - k), C.greyDark, doorX, 0.15 + 0.1 + k * 0.2 - 0.0, 0.2 * (3 - k)));
}

function lights(scene, interior = false) {
  scene.add(new THREE.HemisphereLight(0xfff3e0, 0xb8a890, interior ? 1.4 : 1.1));
  const sun = new THREE.DirectionalLight(0xffe2b0, interior ? 1.4 : 2.6);
  sun.position.set(-18, 10, 14); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera;
  sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 80; sun.shadow.bias = -0.0005;
  scene.add(sun);
}

export const SHOTS = {
  carry_in: {
    mm: 38, cam: [-6.2, 1.7, 8.6], target: [-1.7, 1.3, 0.9],
    build(scene) {
      street(scene, { doorX: 1.2, stoop: true });
      // woman on second step, walking toward door (-z), carrying crate
      const w = figure({ coat: C.coat, cap: true, arms: 1.35, elbowOut: 0.08 });
      w.position.set(0.55, 0.35, 1.05); w.rotation.y = Math.PI + 0.45; scene.add(w);
      const cr = crate(0, 1.05, 0.55); w.add(cr);
      lights(scene);
    },
  },
  hand_bag: {
    mm: 38, cam: [5.0, 1.6, 7.0], target: [0.1, 1.05, 1.7],
    build(scene) {
      street(scene, { doorX: 0, stoop: false });
      // pass axis: camera-left direction in the ground plane
      const cam = new THREE.Vector3(4.4, 0, 6.2), tgt = new THREE.Vector3(0.1, 0, 1.7);
      const f = tgt.clone().sub(cam).normalize();
      const left = new THREE.Vector3(f.z, 0, -f.x); // up x f
      const yaw = Math.atan2(left.x, left.z);
      const at = (k) => new THREE.Vector3(0.2, 0, 1.6).addScaledVector(left, k);
      const tp = at(0);
      scene.add(table(2.0, tp.x, tp.z, yaw));
      const w = figure({ coat: C.coat, cap: true, armL: 0.3, armR: 1.45 });
      const wp = at(-0.75); w.position.set(wp.x, 0.15, wp.z); w.rotation.y = yaw; scene.add(w);
      const n1 = figure({ coat: C.darkCoat, armL: 1.35, armR: 0.2 });
      const np = at(0.75); n1.position.set(np.x, 0.15, np.z); n1.rotation.y = yaw + Math.PI; scene.add(n1);
      const b = bag(0, 0, 0); const bp = at(0.05); b.position.set(bp.x, 1.08, bp.z); b.rotation.y = yaw; scene.add(b);
      const n2 = figure({ coat: 0x6b5a4e, arms: 0.1 });
      const n2p = at(1.75).addScaledVector(f, -0.1).add(new THREE.Vector3(0.55, 0, 0.3)); n2.position.set(n2p.x, 0.15, n2p.z); n2.rotation.y = yaw + Math.PI - 0.3; scene.add(n2);
      for (const k of [-0.6, -0.3]) { const p = at(0).add(new THREE.Vector3(0, 0, 0)); const bb = bag(0, 0, 0); bb.position.set(p.x + k * f.x + 0.5, 0.78, p.z + k * f.z - 0.2); scene.add(bb); }
      lights(scene);
    },
  },
  stock_shelf: {
    mm: 26, cam: [0.4, 1.6, 7.4], target: [0, 1.25, 0],
    build(scene) {
      const room = new THREE.Group(); scene.add(room);
      room.add(box(9, 0.1, 10, 0xc7b9a3, 0, -0.05, 4));            // floor
      room.add(box(9, 3.4, 0.2, 0xe8e0d2, 0, 1.7, -0.3));          // back wall
      room.add(box(0.2, 3.4, 10, 0xe1d8c9, -4.4, 1.7, 4));         // left wall
      room.add(box(0.2, 3.4, 10, 0xe1d8c9, 4.4, 1.7, 4));          // right wall
      room.add(box(9, 0.1, 10, 0xefe8dc, 0, 3.4, 4));              // ceiling
      room.add(box(0.06, 1.6, 1.8, C.warm, 4.28, 1.75, 2.4, true));// window warm light
      room.add(box(0.1, 0.1, 2.0, 0xa89e90, 4.25, 0.95, 2.4));
      room.add(shelfUnit(6.4, 5, -0.2, 0.0, 0.82, 3));
      room.add(table(2.2, 0.2, 2.6));
      for (const [x, z] of [[-0.5, 2.6], [0.0, 2.55], [0.55, 2.65], [0.9, 2.5]]) room.add(bag(x, 0.78, z));
      const w = figure({ coat: C.coat, cap: true, arms: 2.2 }); w.position.set(-1.5, 0, 1.05); w.rotation.y = Math.PI + 0.25; room.add(w);
      room.add(bag(-1.4, 1.85, 0.6));
      const d = figure({ coat: C.darkCoat, arms: 1.3 }); d.position.set(1.6, 0, 1.5); d.rotation.y = Math.PI - 0.5; room.add(d);
      room.add(bag(1.35, 1.15, 1.05));
      const p = new THREE.PointLight(0xffc98a, 6, 9); p.position.set(3.6, 2, 2.4); room.add(p);
      lights(scene, true);
    },
  },
};
