// Vista 3D in prima persona del dungeon a griglia.
import * as THREE from 'three';
import * as T from './textures';
import { DIRS8, diagSegments, isDiag, wallSegments } from './grid';

export const CELL = 2;
const WALL_H = 2.2;
const EYE = 1.0;
export const DIRS = DIRS8;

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

  constructor(container: HTMLElement, private map: string[]) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 60);
    this.scene.background = new THREE.Color(0x050403);
    this.scene.fog = new THREE.Fog(0x050403, 2, 13);
    this.scene.add(new THREE.AmbientLight(0x5a5a70, 0.25));
    this.torch = new THREE.PointLight(0xffa860, 6, 14, 1.4);
    this.scene.add(this.torch);
    this.scene.add(this.level);
    this.build();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Cambia livello: ricostruisce la geometria con una nuova mappa. */
  setMap(map: string[]) {
    this.map = map;
    this.scene.remove(this.level);
    this.level.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.level = new THREE.Group();
    this.scene.add(this.level);
    this.doors.clear(); this.chests.clear(); this.traps.clear(); this.bossSprites.clear();
    this.build();
  }

  resize() {
    const el = this.renderer.domElement.parentElement!;
    const w = el.clientWidth, h = el.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private build() {
    const wallMat = new THREE.MeshLambertMaterial({ map: T.fileTexture('wall', T.stoneWall), side: THREE.DoubleSide });
    const floorMat = new THREE.MeshLambertMaterial({ map: T.fileTexture('floor', T.floorTiles) });
    const ceilMat = new THREE.MeshLambertMaterial({ map: T.fileTexture('ceiling', T.ceilingRock) });
    const doorMat = new THREE.MeshLambertMaterial({ map: T.fileTexture('door', T.doorWood) });
    const trapMat = new THREE.MeshLambertMaterial({ map: T.trapTiles() });
    const chestMat = new THREE.MeshLambertMaterial({ map: T.chestTexture() });
    const flatGeo = new THREE.PlaneGeometry(CELL, CELL);
    const H = this.map.length, W = this.map[0].length;
    const solid = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || this.map[y][x] === '#';
    const h = CELL / 2;
    const addWall = (cx: number, cz: number, [ax, az, bx, bz]: number[]) => {
      // segmento in coordinate locali della cella (mezza cella = 1)
      const x1 = cx + ax * h, z1 = cz + az * h, x2 = cx + bx * h, z2 = cz + bz * h;
      const len = Math.hypot(x2 - x1, z2 - z1);
      const geo = new THREE.PlaneGeometry(len, WALL_H);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / CELL);
      const m = new THREE.Mesh(geo, wallMat);
      m.position.set((x1 + x2) / 2, WALL_H / 2, (z1 + z2) / 2);
      m.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
      this.level.add(m);
    };
    const floored = new Set<string>();
    const addFloor = (x: number, y: number) => {
      const k = `${x},${y}`;
      if (floored.has(k)) return;
      floored.add(k);
      const floor = new THREE.Mesh(flatGeo, floorMat);
      floor.rotation.x = -Math.PI / 2; floor.position.set(x * CELL, 0, y * CELL);
      this.level.add(floor);
      const ceil = new THREE.Mesh(flatGeo, ceilMat);
      ceil.rotation.x = Math.PI / 2; ceil.position.set(x * CELL, WALL_H, y * CELL);
      this.level.add(ceil);
    };

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = this.map[y][x];
      if (ch === '#') continue;
      const cx = x * CELL, cz = y * CELL;
      addFloor(x, y);
      if (isDiag(ch)) {
        // corridoio obliquo: il pavimento copre anche gli angoli delle celle di roccia attraversate
        for (const d of [0, 2, 4, 6]) addFloor(x + DIRS8[d].x, y + DIRS8[d].y);
        for (const seg of diagSegments(this.map, x, y)) addWall(cx, cz, seg);
        continue;
      }
      // muri solo sui lati che confinano con roccia
      for (const seg of wallSegments(this.map, x, y)) addWall(cx, cz, seg);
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
    this.camera.position.set(x * CELL, EYE, y * CELL);
    this.yaw = -dir * Math.PI / 4;
  }

  moveTo(x: number, y: number, dir: number, dur = 0.16): Promise<void> {
    return new Promise(res => {
      let yaw1 = -dir * Math.PI / 4;
      while (yaw1 - this.yaw > Math.PI) yaw1 -= Math.PI * 2;
      while (yaw1 - this.yaw < -Math.PI) yaw1 += Math.PI * 2;
      this.anim = {
        from: this.camera.position.clone(), to: new THREE.Vector3(x * CELL, EYE, y * CELL),
        yaw0: this.yaw, yaw1, t: 0, dur, done: res,
      };
    });
  }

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
      this.yaw = a.yaw0 + (a.yaw1 - a.yaw0) * e;
      if (k >= 1) { this.anim = undefined; this.yaw = a.yaw1; a.done(); }
    }
    // piccolo scarto: con alcuni driver software una vista esattamente a 45° campiona male le texture
    this.camera.rotation.set(0, this.yaw + 1e-4, 0);
    const bob = this.anim ? Math.sin(this.anim.t * Math.PI) * 0.03 : 0;
    this.camera.position.y = EYE + bob;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.15;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.15;
    }
    // torcia tremolante, leggermente davanti agli occhi
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.torch.position.copy(this.camera.position).addScaledVector(fwd, 0.3);
    this.torch.position.y += 0.15;
    this.torch.intensity = 6 + Math.sin(time * 13) * 0.5 + Math.sin(time * 7.3) * 0.7;
    // mostri in combattimento davanti al party
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.monsterSprites.forEach((s, i) => {
      const u = s.userData;
      s.position.copy(this.camera.position).addScaledVector(fwd, 0.85).addScaledVector(right, u.slot * 0.85);
      const asp = (s.material as THREE.SpriteMaterial).map?.userData.aspect ?? 1;
      s.scale.set(u.size * Math.min(asp, 1.4), u.size * Math.min(1, 1.4 / asp), 1);
      s.position.y = u.base + Math.sin(time * 2 + i) * 0.015;
      if (u.flash > 0) { u.flash -= dt; (s.material as THREE.SpriteMaterial).color.setRGB(1, 0.3, 0.3); }
      else (s.material as THREE.SpriteMaterial).color.copy(u.tint);
    });
    this.bossSprites.forEach(b => {
      if (!b.visible) return;
      const asp = (b.material as THREE.SpriteMaterial).map?.userData.aspect ?? 1;
      b.scale.set(2.0 * Math.min(asp, 1), 2.0 * Math.min(1, 1 / asp), 1);
      b.position.y = 1.0 + Math.sin(time * 1.5) * 0.04;
    });
    this.renderer.render(this.scene, this.camera);
  }
}
