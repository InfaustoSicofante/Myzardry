// Vista 3D in prima persona del dungeon a griglia.
import * as THREE from 'three';
import * as T from './textures';
import { DIRS8, altAt, diagSegments, floorLevel, isBlocker, isDiag, stairUp, wallSegments } from './grid';

export const CELL = 2;
const WALL_H = 2.2;
const EYE = 1.0;
/** Altezza di un gradino del campo alt (quattro gradini = un muro). */
export const STEP_H = WALL_H / 4;
export const DIRS = DIRS8;

/** Rumore di valore 3D, deterministico, tra 0 e 1 (due ottave). */
function rockNoise(x: number, y: number, z: number) {
  const hash = (i: number, j: number, k: number) => {
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const oct = (x: number, y: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const fx = x - i, fy = y - j, fz = z - k;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    const c = (dj: number, dk: number) => l(hash(i, j + dj, k + dk), hash(i + 1, j + dj, k + dk), sx);
    return l(l(c(0, 0), c(1, 0), sy), l(c(0, 1), c(1, 1), sy), sz);
  };
  return oct(x * 1.3, y * 1.3, z * 1.3) * 0.65 + oct(x * 3.1 + 7, y * 3.1, z * 3.1 + 3) * 0.35;
}

/** Atmosfera di un piano: colore della nebbia e della luce ambiente, colore e frequenza delle torce a parete,
 *  pulviscolo nell'aria (0 = niente). */
export interface Look { fog: number; far: number; ambient: number; ambientI: number; torch: number; torches: number; dust: number; dustI: number }
export const DEFAULT_LOOK: Look = { fog: 0x050403, far: 13, ambient: 0x5a5a70, ambientI: 0.25, torch: 0xff9a4a, torches: 0.16, dust: 0xd8c8a0, dustI: 0.35 };
const LAMPS = 4; // luci vere condivise tra torce e bracieri: si accendono le piu' vicine al party

export class DungeonView {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  torch: THREE.PointLight;
  private doors = new Map<string, THREE.Object3D>();
  private chests = new Map<string, THREE.Object3D>();
  private traps = new Map<string, THREE.Mesh>();
  private bossSprites = new Map<string, THREE.Sprite>();
  private level = new THREE.Group();
  /** Boss sul posto: cella -> aspetto (sprite e tinta). */
  bossLook: (key: string) => { sprite: string; tint: number } = () => ({ sprite: 'custode', tint: 0xbbbbbb });
  private monsterSprites: THREE.Sprite[] = [];
  private anim?: { from: THREE.Vector3; to: THREE.Vector3; yaw0: number; yaw1: number; t: number; dur: number; done: () => void };
  private shake = 0;
  private yaw = 0;
  private clock = new THREE.Clock();
  private alt?: string[];
  /** Quanto le pareti sembrano roccia di caverna (0 = muri lisci). */
  rough = 0.8;
  private eyeY = EYE;
  look: Look = DEFAULT_LOOK;
  private ambient = new THREE.AmbientLight(0x5a5a70, 0.25);
  private lamps: THREE.PointLight[] = [];
  private sources: { pos: THREE.Vector3; color: THREE.Color; base: number; phase: number }[] = [];
  private glows: { s: THREE.Sprite; size: number; phase: number }[] = [];
  private dust?: THREE.Points;
  private lampTimer = 0;

  constructor(container: HTMLElement, private map: string[]) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 60);
    this.scene.background = new THREE.Color(0x050403);
    this.scene.fog = new THREE.Fog(0x050403, 2, 13);
    this.scene.add(this.ambient);
    for (let i = 0; i < LAMPS; i++) { const l = new THREE.PointLight(0xff9a4a, 0, 8, 1.5); this.lamps.push(l); this.scene.add(l); }
    this.makeDust();
    this.torch = new THREE.PointLight(0xffa860, 6, 14, 1.4);
    this.scene.add(this.torch);
    this.scene.add(this.level);
    this.build();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Cambia livello: ricostruisce la geometria con una nuova mappa. */
  setMap(map: string[], alt?: string[]) {
    this.map = map;
    this.alt = alt;
    this.scene.remove(this.level);
    this.level.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.level = new THREE.Group();
    this.scene.add(this.level);
    this.doors.clear(); this.chests.clear(); this.traps.clear(); this.bossSprites.clear();
    this.build();
  }

  /** Applica l'atmosfera del piano (va chiamata prima di setMap). */
  setLook(look?: Partial<Look>) {
    const L = this.look = { ...DEFAULT_LOOK, ...look };
    this.scene.background = new THREE.Color(L.fog);
    this.scene.fog = new THREE.Fog(L.fog, 2, L.far);
    this.ambient.color.set(L.ambient); this.ambient.intensity = L.ambientI;
    if (this.dust) {
      const m = this.dust.material as THREE.PointsMaterial;
      m.color.set(L.dust); m.opacity = L.dustI; this.dust.visible = L.dustI > 0;
    }
  }

  /** Pulviscolo che fluttua nell'aria attorno al party. */
  private makeDust() {
    const N = 260, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 12; pos[i * 3 + 1] = Math.random() * WALL_H; pos[i * 3 + 2] = (Math.random() - 0.5) * 12; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.035, map: T.glowTexture(), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xd8c8a0 });
    this.dust = new THREE.Points(geo, mat);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  /** Alone luminoso attorno a una fiamma. */
  private glow(parent: THREE.Object3D, x: number, y: number, z: number, size: number, color: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glowTexture(), color, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(x, y, z); s.scale.set(size, size, 1);
    parent.add(s);
    this.glows.push({ s, size, phase: Math.random() * 10 });
    return s;
  }
  /** Segna un punto come sorgente di luce (torcia o braciere): una delle luci condivise ci si posera' vicino. */
  private lightAt(parent: THREE.Object3D, x: number, y: number, z: number, color: number, base: number) {
    const m = new THREE.Object3D();
    m.position.set(x, y, z); m.userData.light = { color, base };
    parent.add(m);
  }

  resize() {
    const el = this.renderer.domElement.parentElement!;
    const w = el.clientWidth, h = el.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private build() {
    this.glows = []; this.sources = [];
    const ws = T.surface('wall', T.stoneWall), fs = T.surface('floor', T.floorTiles, 2), cs = T.surface('ceiling', T.ceilingRock, 2);
    const wallMat = new THREE.MeshLambertMaterial({ map: ws.map, normalMap: ws.normal, normalScale: new THREE.Vector2(1.4, 1.4), side: THREE.DoubleSide });
    const floorMat = new THREE.MeshLambertMaterial({ map: fs.map, normalMap: fs.normal, normalScale: new THREE.Vector2(1.1, 1.1) });
    const ceilMat = new THREE.MeshLambertMaterial({ map: cs.map, normalMap: cs.normal });
    const doorMat = new THREE.MeshLambertMaterial({ map: T.fileTexture('door', T.doorWood) });
    const trapMat = new THREE.MeshLambertMaterial({ map: T.trapTiles() });
    const chestMat = new THREE.MeshLambertMaterial({ map: T.chestTexture() });
    const flatGeo = new THREE.PlaneGeometry(CELL, CELL);
    const H = this.map.length, W = this.map[0].length;
    const solid = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || this.map[y][x] === '#';
    const h = CELL / 2;
    const alt = this.alt;
    const walk = (x: number, y: number) => { const c = this.map[y]?.[x] ?? '#'; return c !== '#' && !isBlocker(c); };
    const torchSpots: { x: number; y: number; d: number; fy: number }[] = [];
    let maxAlt = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (this.map[y][x] !== '#') maxAlt = Math.max(maxAlt, altAt(alt, x, y));
    const CEIL = WALL_H + maxAlt * STEP_H;
    // i muri si raccolgono e si costruiscono alla fine, per sapere dove un muro prosegue dritto nel successivo
    const walls: { x1: number; z1: number; x2: number; z2: number; cx: number; cz: number }[] = [];
    const addWall = (cx: number, cz: number, [ax, az, bx, bz]: number[]) => {
      // segmento in coordinate locali della cella (mezza cella = 1)
      walls.push({ x1: cx + ax * h, z1: cz + az * h, x2: cx + bx * h, z2: cz + bz * h, cx, cz });
    };
    const buildWalls = () => {
      const rough = this.rough;
      const pk = (x: number, z: number, dx: number, dz: number) => {
        if (dx < -1e-6 || (Math.abs(dx) < 1e-6 && dz < 0)) { dx = -dx; dz = -dz; } // direzione senza verso
        return `${Math.round(x * 100)},${Math.round(z * 100)},${Math.round(dx * 100)},${Math.round(dz * 100)}`;
      };
      const ends = new Map<string, number>();
      for (const w of walls) {
        const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1), dx = (w.x2 - w.x1) / len, dz = (w.z2 - w.z1) / len;
        for (const k of [pk(w.x1, w.z1, dx, dz), pk(w.x2, w.z2, dx, dz)]) ends.set(k, (ends.get(k) ?? 0) + 1);
      }
      for (const w of walls) {
        const { x1, z1, x2, z2 } = w;
        const len = Math.hypot(x2 - x1, z2 - z1), dx = (x2 - x1) / len, dz = (z2 - z1) / len;
        const segW = rough ? Math.max(1, Math.round(len / 0.22)) : 1, segH = rough ? Math.max(1, Math.round(CEIL / 0.22)) : 1;
        const geo = new THREE.PlaneGeometry(len, CEIL, segW, segH);
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) { uv.setX(i, uv.getX(i) * len / CELL); uv.setY(i, uv.getY(i) * CEIL / WALL_H); }
        geo.rotateY(Math.atan2(-(z2 - z1), x2 - x1));
        geo.translate((x1 + x2) / 2, CEIL / 2, (z1 + z2) / 2);
        if (rough) {
          // roccia irregolare: i vertici sporgono verso il corridoio secondo un rumore fisso nel mondo,
          // cosi' muri vicini combaciano e la forma resta uguale a ogni visita; la griglia non cambia
          let nx = dz, nz = -dx;
          if (nx * (w.cx - (x1 + x2) / 2) + nz * (w.cz - (z1 + z2) / 2) < 0) { nx = -nx; nz = -nz; }
          const open1 = (ends.get(pk(x1, z1, dx, dz)) ?? 0) < 2, open2 = (ends.get(pk(x2, z2, dx, dz)) ?? 0) < 2;
          const pos = geo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
            const u = ((px - x1) * dx + (pz - z1) * dz) / len; // 0..1 lungo il muro
            // agli spigoli liberi la roccia torna al filo del muro, per non aprire fessure
            const taper = Math.min(open1 ? Math.min(1, u * len / 0.5) : 1, open2 ? Math.min(1, (1 - u) * len / 0.5) : 1);
            const edgeY = Math.min(1, py / 0.25, (CEIL - py) / 0.25); // e al pavimento e al soffitto quasi
            const d = rough * 0.42 * rockNoise(px, py, pz) * taper * (0.35 + 0.65 * Math.max(0, edgeY));
            pos.setXYZ(i, px + nx * d, py, pz + nz * d);
          }
          geo.computeVertexNormals();
        }
        this.level.add(new THREE.Mesh(geo, wallMat));
      }
    };

    const floored = new Set<string>();
    const addFloor = (x: number, y: number) => {
      const k = `${x},${y}`;
      if (floored.has(k)) return;
      floored.add(k);
      const floor = new THREE.Mesh(flatGeo, floorMat);
      floor.rotation.x = -Math.PI / 2; floor.position.set(x * CELL, altAt(alt, x, y) * STEP_H, y * CELL);
      this.level.add(floor);
      const ceil = new THREE.Mesh(flatGeo, ceilMat);
      ceil.rotation.x = Math.PI / 2; ceil.position.set(x * CELL, CEIL, y * CELL);
      this.level.add(ceil);
    };

    const stoneMat = new THREE.MeshLambertMaterial({ map: T.fileTexture('wall', T.stoneWall) });
    const stepMat = new THREE.MeshLambertMaterial({ map: T.fileTexture('floor', T.floorTiles) });
    // altezza del bordo di una cella verso la direzione d (la scala arriva alla cima solo dal lato della cima)
    const edgeH = (x: number, y: number, d: number) => {
      const base = altAt(alt, x, y);
      if (this.map[y][x] !== 'S') return base;
      const u = stairUp(this.map, alt, x, y);
      return u === d ? altAt(alt, x + DIRS8[u].x, y + DIRS8[u].y) : base;
    };
    const addRiser = (x: number, y: number, d: number) => {
      // gradone tra la cella e il vicino a est (d=2) o a sud (d=4)
      const nx = x + DIRS8[d].x, ny = y + DIRS8[d].y;
      if (!walk(x, y) || !walk(nx, ny)) return;
      const a = edgeH(x, y, d), b = edgeH(nx, ny, (d + 4) % 8);
      if (a === b) return;
      const lo = Math.min(a, b) * STEP_H, hi = Math.max(a, b) * STEP_H;
      const geo = new THREE.PlaneGeometry(CELL, hi - lo);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (hi - lo) / WALL_H);
      const m = new THREE.Mesh(geo, wallMat);
      m.position.set((x + nx) / 2 * CELL, (lo + hi) / 2, (y + ny) / 2 * CELL);
      if (d === 2) m.rotation.y = Math.PI / 2;
      this.level.add(m);
    };
    const stone = (geo: THREE.BufferGeometry, x: number, y: number, z: number, g: THREE.Object3D, mat: THREE.Material = stoneMat) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m;
    };

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = this.map[y][x];
      if (ch === '#') continue;
      const cx = x * CELL, cz = y * CELL;
      addFloor(x, y);
      if (alt) { addRiser(x, y, 2); addRiser(x, y, 4); }
      if (isDiag(ch)) {
        // corridoio obliquo: il pavimento copre anche gli angoli delle celle di roccia attraversate
        for (const d of [0, 2, 4, 6]) addFloor(x + DIRS8[d].x, y + DIRS8[d].y);
        for (const seg of diagSegments(this.map, x, y)) addWall(cx, cz, seg);
        continue;
      }
      // muri solo sui lati che confinano con roccia
      for (const seg of wallSegments(this.map, x, y)) addWall(cx, cz, seg);
      const fy = floorLevel(this.map, alt, x, y) * STEP_H;
      if (ch === '.') for (const d of [0, 2, 4, 6]) if (solid(x + DIRS8[d].x, y + DIRS8[d].y)) torchSpots.push({ x, y, d, fy });
      const before = this.level.children.length;
      this.buildCell(ch, x, y, cx, cz, fy, CEIL, { solid, flatGeo, doorMat, trapMat, chestMat, stoneMat, stepMat, stone });
      // gli oggetti della cella poggiano sul suo pavimento
      for (let i = before; i < this.level.children.length; i++) {
        const o = this.level.children[i];
        if (o.userData.abs) continue;
        o.position.y += fy;
        o.userData.y0 = o.position.y;
      }
    }
    buildWalls();
    this.placeTorches(torchSpots);
    // sorgenti di luce: torce e bracieri, in coordinate del mondo
    this.level.updateMatrixWorld(true);
    this.level.traverse(o => {
      const L = o.userData.light;
      if (!L) return;
      this.sources.push({ pos: o.getWorldPosition(new THREE.Vector3()), color: new THREE.Color(L.color), base: L.base, phase: Math.random() * 10 });
    });
    this.lampTimer = 0;
  }

  /** Torce a parete: poche e distanziate, sempre negli stessi punti per una data mappa. */
  private placeTorches(spots: { x: number; y: number; d: number; fy: number }[]) {
    const density = this.look.torches;
    if (density <= 0) return;
    const hash = (x: number, y: number, d: number) => {
      let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(d + 1, 83492791);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };
    const taken: { x: number; y: number }[] = [];
    const iron = new THREE.MeshLambertMaterial({ color: 0x2e2a26 });
    const wood = new THREE.MeshLambertMaterial({ color: 0x4a3220 });
    const fire = new THREE.MeshBasicMaterial({ color: 0xffc070 });
    const h = CELL / 2;
    spots.sort((a, b) => hash(a.x, a.y, a.d) - hash(b.x, b.y, b.d));
    for (const s of spots) {
      if (hash(s.x, s.y, s.d) > density) break;
      if (taken.some(t => Math.abs(t.x - s.x) + Math.abs(t.y - s.y) < 3)) continue;
      taken.push(s);
      const dx = DIRS8[s.d].x, dz = DIRS8[s.d].y;
      const y = s.fy + 1.45;
      // la roccia sporge verso il corridoio: la torcia si appoggia dove la parete arriva davvero
      const wx = s.x * CELL + dx * h, wz = s.y * CELL + dz * h;
      const bump = this.rough * 0.42 * rockNoise(wx, y, wz) + 0.04;
      const g = new THREE.Group();
      g.position.set(wx - dx * bump, 0, wz - dz * bump);
      g.rotation.y = Math.atan2(-dx, -dz);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.04), iron); plate.position.set(0, y, 0.0); g.add(plate);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.22), iron); arm.position.set(0, y - 0.05, 0.11); g.add(arm);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.36, 6), wood);
      stick.position.set(0, y + 0.08, 0.2); stick.rotation.x = 0.25; g.add(stick);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 7), fire); flame.position.set(0, y + 0.33, 0.24); g.add(flame);
      this.glow(g, 0, y + 0.33, 0.25, 1.2, this.look.torch);
      this.lightAt(g, 0, y + 0.3, 0.45, this.look.torch, 3.6);
      this.level.add(g);
    }
  }

  private buildCell(ch: string, x: number, y: number, cx: number, cz: number, fy: number, CEIL: number, k: {
    solid: (x: number, y: number) => boolean; flatGeo: THREE.PlaneGeometry; doorMat: THREE.Material; trapMat: THREE.Material;
    chestMat: THREE.Material; stoneMat: THREE.Material; stepMat: THREE.Material;
    stone: (geo: THREE.BufferGeometry, x: number, y: number, z: number, g: THREE.Object3D, mat?: THREE.Material) => THREE.Mesh;
  }) {
    const { solid, flatGeo, doorMat, trapMat, chestMat, stone } = k;
    const alt = this.alt;
    {
      const key = `${x},${y}`;
      if (ch === 'D' || ch === 'K') {
        const ns = solid(x - 1, y) && solid(x + 1, y); // corridoio nord-sud
        const door = new THREE.Mesh(new THREE.BoxGeometry(CELL, WALL_H, 0.12), doorMat);
        door.position.set(cx, WALL_H / 2, cz);
        if (!ns) door.rotation.y = Math.PI / 2;
        this.level.add(door);
        this.doors.set(key, door);
      } else if (ch === 'T') {
        const t = new THREE.Mesh(flatGeo, trapMat);
        t.rotation.x = -Math.PI / 2; t.position.set(cx, 0.01, cz); t.visible = false;
        this.level.add(t); this.traps.set(key, t);
      } else if (ch === 'C') {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), chestMat);
        box.position.y = 0.25; g.add(box);
        g.position.set(cx, 0, cz - 0.3);
        this.level.add(g); this.chests.set(key, g);
      } else if (ch === '<') {
        this.addLadder(cx, cz, 0xcfe0ff);
      } else if (ch === '>') {
        this.addLadder(cx, cz, 0xff7040);
      } else if (ch === 'L') {
        // leva: base di ferro con un manico inclinato e un pomello
        const iron = new THREE.MeshLambertMaterial({ color: 0x55504a });
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.3), iron);
        base.position.y = 0.15; g.add(base);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), new THREE.MeshLambertMaterial({ color: 0x6a4a2a }));
        arm.position.set(0, 0.6, 0); arm.rotation.z = 0.5; g.add(arm);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshLambertMaterial({ color: 0xb03020 }));
        knob.position.set(-0.22, 1.02, 0); g.add(knob);
        g.position.set(cx, 0, cz);
        this.level.add(g);
      } else if (ch === 'R') {
        // braciere votivo: coppa di pietra con una fiamma che brilla da sola
        const g = new THREE.Group();
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.7, 8), new THREE.MeshLambertMaterial({ color: 0x6a645c }));
        foot.position.y = 0.35; g.add(foot);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.18, 10), new THREE.MeshLambertMaterial({ color: 0x4a443e }));
        bowl.position.y = 0.78; g.add(bowl);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 8), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
        flame.position.y = 1.05; g.add(flame);
        this.glow(g, 0, 1.08, 0, 1.0, 0xffa040);
        this.lightAt(g, 0, 1.3, 0, 0xffa050, 3.2);
        g.position.set(cx, 0, cz);
        this.level.add(g);
      } else if (ch === 'P') {
        const m = new THREE.Mesh(flatGeo, new THREE.MeshBasicMaterial({ color: 0x5aff6a, transparent: true, opacity: 0.18 }));
        m.rotation.x = -Math.PI / 2; m.position.set(cx, 0.02, cz);
        this.level.add(m);
      } else if (ch === 'B') {
        const look = this.bossLook(key);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.monsterTexture(look.sprite), color: look.tint }));
        s.scale.set(2.0, 2.0, 1); s.position.set(cx, 1.0, cz);
        this.level.add(s); this.bossSprites.set(key, s);
      } else if (ch === 'S') {
        // scala: gradini veri dal fondo fino alla quota della cima
        const u = stairUp(this.map, alt, x, y);
        if (u >= 0) {
          const rise = altAt(alt, x + DIRS8[u].x, y + DIRS8[u].y) - altAt(alt, x, y);
          const n = rise * 4, depth = CELL / n, dx = DIRS8[u].x, dz = DIRS8[u].y;
          const g = new THREE.Group(); g.userData.abs = true;
          for (let i = 0; i < n; i++) {
            const top = (i + 1) * rise * STEP_H / n;
            const geo = dx ? new THREE.BoxGeometry(depth, top, CELL) : new THREE.BoxGeometry(CELL, top, depth);
            const off = -CELL / 2 + depth * (i + 0.5);
            stone(geo, dx * off, top / 2, dz * off, g, k.stepMat);
          }
          g.position.set(cx, altAt(alt, x, y) * STEP_H, cz);
          this.level.add(g);
        }
      } else if (ch === 'O') {
        // colonna dal pavimento al soffitto, con base e capitello
        const g = new THREE.Group(); g.userData.abs = true;
        const hgt = CEIL - fy;
        stone(new THREE.BoxGeometry(0.95, 0.22, 0.95), 0, 0.11, 0, g);
        stone(new THREE.CylinderGeometry(0.34, 0.38, hgt - 0.44, 14), 0, hgt / 2, 0, g);
        stone(new THREE.BoxGeometry(0.95, 0.22, 0.95), 0, hgt - 0.11, 0, g);
        g.position.set(cx, fy, cz);
        this.level.add(g);
      } else if (ch === 'M') {
        // statua su piedistallo: figura incappucciata con un braccio alzato
        const mat = new THREE.MeshLambertMaterial({ color: 0x8c877d });
        const g = new THREE.Group();
        stone(new THREE.BoxGeometry(1.0, 0.45, 1.0), 0, 0.225, 0, g);
        stone(new THREE.CylinderGeometry(0.2, 0.36, 1.05, 10), 0, 0.975, 0, g, mat);
        stone(new THREE.SphereGeometry(0.17, 10, 8), 0, 1.62, 0, g, mat);
        stone(new THREE.ConeGeometry(0.21, 0.3, 10), 0, 1.74, 0, g, mat);
        const arm = stone(new THREE.BoxGeometry(0.1, 0.6, 0.1), 0.26, 1.55, 0, g, mat); arm.rotation.z = -0.35;
        stone(new THREE.BoxGeometry(0.1, 0.5, 0.1), -0.24, 1.1, 0.05, g, mat);
        g.position.set(cx, 0, cz);
        this.level.add(g);
      } else if (ch === 'H') {
        // altare: lastra su due blocchi, con due ceri accesi
        const g = new THREE.Group();
        stone(new THREE.BoxGeometry(0.3, 0.75, 0.7), -0.5, 0.375, 0, g);
        stone(new THREE.BoxGeometry(0.3, 0.75, 0.7), 0.5, 0.375, 0, g);
        stone(new THREE.BoxGeometry(1.5, 0.16, 0.9), 0, 0.83, 0, g);
        const wax = new THREE.MeshLambertMaterial({ color: 0xe8dcc0 }), fire = new THREE.MeshBasicMaterial({ color: 0xffc060 });
        for (const sx of [-0.5, 0.5]) {
          stone(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 8), sx, 1.035, 0, g, wax);
          stone(new THREE.ConeGeometry(0.035, 0.09, 6), sx, 1.2, 0, g, fire);
          this.glow(g, sx, 1.21, 0, 0.32, 0xffc060);
        }
        this.lightAt(g, 0, 1.4, 0, 0xffc070, 1.6);
        g.position.set(cx, 0, cz);
        this.level.add(g);
      }
      if ((ch === 'D' || ch === 'K') && CEIL > fy + WALL_H + 0.01) {
        // architrave sopra la porta quando il soffitto e' piu' alto della porta
        const ns = solid(x - 1, y) && solid(x + 1, y);
        const lh = CEIL - fy - WALL_H;
        const m = new THREE.Mesh(new THREE.BoxGeometry(CELL, lh, 0.3), k.stoneMat);
        m.position.set(cx, WALL_H + lh / 2, cz);
        if (!ns) m.rotation.y = Math.PI / 2;
        this.level.add(m);
      }
    }
  }

  private addLadder(cx: number, cz: number, light: number) {
    const wood = new THREE.MeshLambertMaterial({ color: 0x5a3c22 });
    const g = new THREE.Group();
    for (const s of [-0.3, 0.3]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, WALL_H, 0.06), wood);
      post.position.set(s, WALL_H / 2, 0); g.add(post);
    }
    for (let i = 0; i < 7; i++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.04), wood);
      rung.position.set(0, 0.2 + i * 0.3, 0); g.add(rung);
    }
    g.position.set(cx, 0, cz - 0.75);
    this.level.add(g);
    // luce del giorno che filtra dall'alto
    const day = new THREE.PointLight(light, 4, 5, 1.2);
    day.position.set(cx, WALL_H - 0.2, cz);
    this.level.add(day);
  }

  setState(opened: Set<string>, chests: Set<string>, traps: Set<string>, bossAlive: (key: string) => boolean) {
    this.doors.forEach((d, k) => (d.visible = !opened.has(k)));
    this.chests.forEach((c, k) => (c.visible = !chests.has(k)));
    this.traps.forEach((t, k) => (t.visible = traps.has(k)));
    this.bossSprites.forEach((b, k) => (b.visible = bossAlive(k)));
  }

  place(x: number, y: number, dir: number) {
    this.anim = undefined;
    this.eyeY = this.floorY(x, y) + EYE;
    this.camera.position.set(x * CELL, this.eyeY, y * CELL);
    this.yaw = -dir * Math.PI / 4;
  }

  moveTo(x: number, y: number, dir: number, dur = 0.16): Promise<void> {
    return new Promise(res => {
      let yaw1 = -dir * Math.PI / 4;
      while (yaw1 - this.yaw > Math.PI) yaw1 -= Math.PI * 2;
      while (yaw1 - this.yaw < -Math.PI) yaw1 += Math.PI * 2;
      this.anim = {
        from: new THREE.Vector3(this.camera.position.x, this.eyeY, this.camera.position.z), to: new THREE.Vector3(x * CELL, this.floorY(x, y) + EYE, y * CELL),
        yaw0: this.yaw, yaw1, t: 0, dur, done: res,
      };
    });
  }

  /** Quota del pavimento sotto il party (a meta' sulle scale). */
  floorY(x: number, y: number) { return floorLevel(this.map, this.alt, x, y) * STEP_H; }

  bump() { this.shake = 0.12; }
  hit() { this.shake = 0.3; }

  showMonsters(groups: { id: string; alive: number; boss?: boolean; sprite?: string; tint?: number }[]) {
    this.monsterSprites.forEach(s => this.scene.remove(s));
    this.monsterSprites = [];
    const n = groups.length;
    groups.forEach((g, i) => {
      if (g.alive <= 0) return;
      const boss = !!g.boss;
      const mat = new THREE.SpriteMaterial({ map: T.monsterTexture(g.sprite ?? g.id), depthTest: false, transparent: true });
      const s = new THREE.Sprite(mat);
      const size = boss ? 0.95 : 0.5 + Math.min(g.alive, 4) * 0.03;
      s.scale.set(size, size, 1);
      s.renderOrder = 10;
      s.userData = { slot: (i - (n - 1) / 2) * 0.62, base: boss ? 0.92 : 0.88, flash: 0, size, tint: new THREE.Color(g.tint ?? 0xffffff) };
      this.scene.add(s);
      this.monsterSprites.push(s);
    });
    if (groups.some(g => g.boss)) this.bossSprites.forEach(b => (b.visible = false));
  }

  flashMonster(i: number) {
    const s = this.monsterSprites[i];
    if (s) s.userData.flash = 0.25;
  }

  private frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const time = this.clock.elapsedTime;
    if (this.anim) {
      const a = this.anim;
      a.t += dt / a.dur;
      const k = Math.min(a.t, 1), e = k * k * (3 - 2 * k);
      this.camera.position.lerpVectors(a.from, a.to, e);
      this.eyeY = this.camera.position.y;
      this.yaw = a.yaw0 + (a.yaw1 - a.yaw0) * e;
      if (k >= 1) { this.anim = undefined; this.yaw = a.yaw1; a.done(); }
    }
    // piccolo scarto: con alcuni driver software una vista esattamente a 45° campiona male le texture
    this.camera.rotation.set(0, this.yaw + 1e-4, 0);
    const bob = this.anim ? Math.sin(this.anim.t * Math.PI) * 0.03 : 0;
    this.camera.position.y = this.eyeY + bob;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.15;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.15;
    }
    // torcia tremolante, leggermente davanti agli occhi
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.torch.position.copy(this.camera.position).addScaledVector(fwd, 0.3);
    this.torch.position.y += 0.15;
    this.torch.intensity = 4.2 + Math.sin(time * 13) * 0.35 + Math.sin(time * 7.3) * 0.5;
    // luci condivise sulle sorgenti piu' vicine (ricalcolate ogni tanto), con un tremolio ciascuna
    const cam = this.camera.position;
    this.lampTimer -= dt;
    if (this.lampTimer <= 0) {
      this.lampTimer = 0.25;
      const near = this.sources.map(s => ({ s, d: s.pos.distanceToSquared(cam) })).filter(e => e.d < 15 * 15).sort((a, b) => a.d - b.d).slice(0, LAMPS);
      this.lamps.forEach((l, i) => { l.userData.src = near[i]?.s; if (near[i]) { l.position.copy(near[i].s.pos); l.color.copy(near[i].s.color); } });
    }
    for (const l of this.lamps) {
      const s = l.userData.src as typeof this.sources[number] | undefined;
      l.intensity = s ? s.base * (0.85 + Math.sin(time * 9 + s.phase) * 0.08 + Math.sin(time * 23 + s.phase * 2) * 0.06) : 0;
    }
    for (const g of this.glows) {
      const k = 1 + Math.sin(time * 11 + g.phase) * 0.07 + Math.sin(time * 27 + g.phase) * 0.05;
      g.s.scale.set(g.size * k, g.size * k, 1);
    }
    if (this.dust?.visible) {
      // il pulviscolo resta attorno al party e scende piano, girando su se stesso
      const p = this.dust.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i) + Math.sin(time * 0.3 + i) * 0.002, y = p.getY(i) - dt * 0.03, z = p.getZ(i) + Math.cos(time * 0.27 + i * 1.7) * 0.002;
        if (x - cam.x > 6) x -= 12; else if (x - cam.x < -6) x += 12;
        if (z - cam.z > 6) z -= 12; else if (z - cam.z < -6) z += 12;
        if (y < this.eyeY - EYE) y += WALL_H;
        p.setXYZ(i, x, y, z);
      }
      p.needsUpdate = true;
    }
    // mostri in combattimento davanti al party
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.monsterSprites.forEach((s, i) => {
      const u = s.userData;
      s.position.copy(this.camera.position).addScaledVector(fwd, 0.85).addScaledVector(right, u.slot * 0.85);
      const asp = (s.material as THREE.SpriteMaterial).map?.userData.aspect ?? 1;
      s.scale.set(u.size * Math.min(asp, 1.4), u.size * Math.min(1, 1.4 / asp), 1);
      s.position.y = this.eyeY - EYE + u.base + Math.sin(time * 2 + i) * 0.015;
      if (u.flash > 0) { u.flash -= dt; (s.material as THREE.SpriteMaterial).color.setRGB(1, 0.3, 0.3); }
      else (s.material as THREE.SpriteMaterial).color.copy(u.tint);
    });
    this.bossSprites.forEach(b => {
      if (!b.visible) return;
      const asp = (b.material as THREE.SpriteMaterial).map?.userData.aspect ?? 1;
      b.scale.set(2.0 * Math.min(asp, 1), 2.0 * Math.min(1, 1 / asp), 1);
      b.position.y = (b.userData.y0 ?? 1.0) + Math.sin(time * 1.5) * 0.04;
    });
    this.renderer.render(this.scene, this.camera);
  }
}
