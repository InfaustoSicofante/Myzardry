// Texture e sprite generati via codice: nessun asset esterno nel prototipo.
import * as THREE from 'three';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!] as const;
}

function noise(ctx: CanvasRenderingContext2D, size: number, amount: number, r: () => number) {
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * amount;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function toTexture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function stoneWall() {
  const S = 128, [c, g] = canvas(S), r = rng(7);
  g.fillStyle = '#2a2622'; g.fillRect(0, 0, S, S);
  const rows = 6, h = S / rows;
  for (let y = 0; y < rows; y++) {
    const off = (y % 2) * 20;
    for (let x = -1; x < 4; x++) {
      const w = 42;
      const bx = x * w + off, by = y * h;
      const v = 70 + r() * 35;
      g.fillStyle = `rgb(${v},${v * 0.92},${v * 0.82})`;
      g.fillRect(bx + 2, by + 2, w - 3, h - 3);
      g.fillStyle = 'rgba(255,240,220,0.10)'; g.fillRect(bx + 2, by + 2, w - 3, 2);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(bx + 2, by + h - 3, w - 3, 2);
    }
  }
  noise(g, S, 28, r);
  // venature di muschio verdastro: la "luce che non scalda" del sottosuolo
  for (let i = 0; i < 18; i++) {
    g.fillStyle = `rgba(80,140,70,${0.08 + r() * 0.1})`;
    g.fillRect(r() * S, r() * S, 2 + r() * 6, 2 + r() * 3);
  }
  return toTexture(c);
}

export function floorTiles() {
  const S = 128, [c, g] = canvas(S), r = rng(11);
  g.fillStyle = '#1b1916'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    const v = 50 + r() * 20;
    g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.88})`;
    g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
  }
  noise(g, S, 30, r);
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    let x = r() * S, y = r() * S; g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); }
    g.stroke();
  }
  return toTexture(c);
}

export function ceilingRock() {
  const S = 128, [c, g] = canvas(S), r = rng(23);
  g.fillStyle = '#211d1a'; g.fillRect(0, 0, S, S);
  noise(g, S, 40, r);
  g.fillStyle = '#3b2a1b'; g.fillRect(0, 54, S, 20); // trave di legno
  g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 72, S, 3);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = 'rgba(20,12,6,0.5)'; g.fillRect(r() * S, 56 + r() * 16, 10 + r() * 20, 1);
  }
  return toTexture(c);
}

export function doorWood() {
  const S = 128, [c, g] = canvas(S), r = rng(5);
  g.fillStyle = '#1a120b'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 6; i++) {
    const v = 80 + r() * 30;
    g.fillStyle = `rgb(${v},${v * 0.6},${v * 0.35})`;
    g.fillRect(8 + i * 19, 4, 17, S - 8);
    for (let k = 0; k < 12; k++) {
      g.fillStyle = 'rgba(30,15,5,0.5)'; g.fillRect(10 + i * 19 + r() * 12, 4 + r() * S, 1, 10 + r() * 20);
    }
  }
  g.fillStyle = '#4a4a50';
  g.fillRect(4, 24, S - 8, 9); g.fillRect(4, S - 34, S - 8, 9);
  g.fillStyle = '#8a8a90';
  for (const y of [28, S - 30]) for (let x = 12; x < S; x += 24) g.fillRect(x, y - 1, 3, 3);
  g.fillStyle = '#9c8a4a'; g.beginPath(); g.arc(96, 68, 5, 0, Math.PI * 2); g.fill();
  noise(g, S, 14, r);
  return toTexture(c);
}

export function trapTiles() {
  const t = floorTiles();
  const c = t.image as HTMLCanvasElement, g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(200,40,30,0.9)'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(24, 24); g.lineTo(104, 104); g.moveTo(104, 24); g.lineTo(24, 104); g.stroke();
  t.needsUpdate = true;
  return t;
}

export function chestTexture() {
  const S = 64, [c, g] = canvas(S), r = rng(3);
  g.fillStyle = '#5a3a1c'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#b8962e'; g.fillRect(0, 0, S, 5); g.fillRect(0, S - 5, S, 5); g.fillRect(28, 0, 8, S);
  g.fillStyle = '#222'; g.fillRect(30, 26, 4, 8);
  noise(g, S, 20, r);
  return toTexture(c);
}

// ---- Sprite dei mostri -------------------------------------------------

export type MonsterArt = (g: CanvasRenderingContext2D, S: number) => void;

const ART: Record<string, MonsterArt> = {
  guida(g, S) {
    // figura incappucciata con una lanterna accesa
    const grd = g.createRadialGradient(S * 0.7, S * 0.5, 2, S * 0.7, S * 0.5, S * 0.35);
    grd.addColorStop(0, 'rgba(255,190,90,0.55)'); grd.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    g.fillStyle = '#3a3346';
    g.beginPath(); g.moveTo(S * 0.5, S * 0.12); g.lineTo(S * 0.72, S * 0.95); g.lineTo(S * 0.28, S * 0.95); g.closePath(); g.fill(); // veste
    g.fillStyle = '#2a2433'; g.beginPath(); g.arc(S * 0.5, S * 0.24, S * 0.11, 0, 7); g.fill(); // cappuccio
    g.fillStyle = '#d8c7a8'; g.beginPath(); g.arc(S * 0.5, S * 0.27, S * 0.06, 0, 7); g.fill(); // volto
    g.strokeStyle = '#6b5a3e'; g.lineWidth = 3; g.beginPath(); g.moveTo(S * 0.6, S * 0.45); g.lineTo(S * 0.7, S * 0.47); g.stroke();
    g.fillStyle = '#ffcf6a'; g.fillRect(S * 0.66, S * 0.48, S * 0.08, S * 0.1); // lanterna
    g.strokeStyle = '#4a3a22'; g.strokeRect(S * 0.66, S * 0.48, S * 0.08, S * 0.1);
  },
  guscio(g, S) {
    // carapace segmentato con crepe incandescenti
    g.fillStyle = '#2c2420';
    g.beginPath(); g.ellipse(S / 2, S * 0.62, S * 0.4, S * 0.26, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ff7a1a'; g.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      g.beginPath(); g.moveTo(S / 2 + i * S * 0.12, S * 0.4); g.lineTo(S / 2 + i * S * 0.14, S * 0.85); g.stroke();
    }
    g.fillStyle = '#ffd34a';
    g.beginPath(); g.arc(S * 0.36, S * 0.5, 4, 0, 7); g.arc(S * 0.64, S * 0.5, 4, 0, 7); g.fill();
    g.strokeStyle = '#2c2420'; g.lineWidth = 4;
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      g.beginPath(); g.moveTo(S / 2 + s * S * 0.3, S * (0.65 + k * 0.07));
      g.lineTo(S / 2 + s * S * 0.47, S * (0.8 + k * 0.06)); g.stroke();
    }
  },
  minatore(g, S) {
    g.fillStyle = '#4b4f3e';
    g.fillRect(S * 0.36, S * 0.32, S * 0.28, S * 0.42); // busto
    g.fillRect(S * 0.37, S * 0.74, S * 0.09, S * 0.22); g.fillRect(S * 0.54, S * 0.74, S * 0.09, S * 0.22);
    g.fillStyle = '#c9c3a8'; g.beginPath(); g.arc(S / 2, S * 0.25, S * 0.1, 0, 7); g.fill(); // testa
    g.fillStyle = '#7c6a2a'; g.fillRect(S * 0.37, S * 0.12, S * 0.26, S * 0.07); // elmetto
    g.fillStyle = '#9dff8a'; g.fillRect(S * 0.46, S * 0.13, S * 0.08, S * 0.04); // lampada verde
    g.fillStyle = '#111'; g.fillRect(S * 0.44, S * 0.24, 4, 4); g.fillRect(S * 0.53, S * 0.24, 4, 4);
    g.strokeStyle = '#6b5a3e'; g.lineWidth = 4; // piccone
    g.beginPath(); g.moveTo(S * 0.66, S * 0.36); g.lineTo(S * 0.82, S * 0.72); g.stroke();
    g.strokeStyle = '#999'; g.beginPath(); g.moveTo(S * 0.58, S * 0.3); g.quadraticCurveTo(S * 0.68, S * 0.28, S * 0.76, S * 0.4); g.stroke();
  },
  falena(g, S) {
    const grd = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S * 0.45);
    grd.addColorStop(0, 'rgba(170,255,140,0.9)'); grd.addColorStop(1, 'rgba(60,140,60,0)');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(120,200,110,0.85)';
    for (const s of [-1, 1]) {
      g.beginPath(); g.ellipse(S / 2 + s * S * 0.2, S * 0.42, S * 0.2, S * 0.13, s * 0.5, 0, 7); g.fill();
      g.beginPath(); g.ellipse(S / 2 + s * S * 0.15, S * 0.62, S * 0.12, S * 0.09, -s * 0.4, 0, 7); g.fill();
    }
    g.fillStyle = '#2b3a22'; g.fillRect(S * 0.48, S * 0.35, S * 0.04, S * 0.35);
    g.fillStyle = '#eaffd0'; g.beginPath(); g.arc(S * 0.47, S * 0.36, 2, 0, 7); g.arc(S * 0.53, S * 0.36, 2, 0, 7); g.fill();
  },
  mastino(g, S) {
    g.fillStyle = '#5d5a55';
    g.beginPath(); g.ellipse(S * 0.5, S * 0.6, S * 0.3, S * 0.15, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(S * 0.2, S * 0.55); g.lineTo(S * 0.12, S * 0.38); g.lineTo(S * 0.3, S * 0.42); g.fill();
    g.fillRect(S * 0.08, S * 0.38, S * 0.2, S * 0.16); // muso
    for (const x of [0.28, 0.38, 0.62, 0.72]) g.fillRect(S * x, S * 0.68, S * 0.06, S * 0.22);
    g.fillStyle = '#8c8880';
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(S * (0.35 + i * 0.08), S * 0.46); g.lineTo(S * (0.39 + i * 0.08), S * 0.36); g.lineTo(S * (0.43 + i * 0.08), S * 0.47); g.fill(); }
    g.fillStyle = '#ff3b1f'; g.fillRect(S * 0.13, S * 0.41, 4, 3);
    g.fillStyle = '#eee'; g.fillRect(S * 0.08, S * 0.51, S * 0.12, 3);
  },
  custode(g, S) {
    g.fillStyle = '#6e5a2a';
    g.fillRect(S * 0.3, S * 0.3, S * 0.4, S * 0.45);
    g.fillRect(S * 0.15, S * 0.32, S * 0.13, S * 0.36); g.fillRect(S * 0.72, S * 0.32, S * 0.13, S * 0.36);
    g.fillRect(S * 0.33, S * 0.75, S * 0.12, S * 0.22); g.fillRect(S * 0.55, S * 0.75, S * 0.12, S * 0.22);
    g.fillStyle = '#a88a3e'; g.beginPath(); g.arc(S / 2, S * 0.2, S * 0.12, 0, 7); g.fill();
    // astrolabio sul petto
    g.strokeStyle = '#d8c070'; g.lineWidth = 3;
    g.beginPath(); g.arc(S / 2, S * 0.5, S * 0.12, 0, 7); g.stroke();
    g.beginPath(); g.arc(S / 2, S * 0.5, S * 0.07, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(S * 0.38, S * 0.5); g.lineTo(S * 0.62, S * 0.5); g.moveTo(S / 2, S * 0.38); g.lineTo(S / 2, S * 0.62); g.stroke();
    g.fillStyle = '#7dff6a'; g.beginPath(); g.arc(S / 2, S * 0.5, 4, 0, 7); g.fill();
    g.fillStyle = '#7dff6a'; g.fillRect(S * 0.44, S * 0.18, 4, 4); g.fillRect(S * 0.54, S * 0.18, 4, 4);
  },
};

// ---- Grafica di とり夫 (vedi CREDITS.md) --------------------------------
const loader = new THREE.TextureLoader();

/** Texture da file in public/assets/tex, con ripiego su quella generata se il file manca. */
export function fileTexture(name: string, fallback: () => THREE.Texture, repeat = 1, onImage?: (img: CanvasImageSource & { width: number; height: number }) => void) {
  const fb = fallback();
  const t = loader.load(`./assets/tex/${name}.jpg`, () => { onImage?.(t.image as HTMLImageElement); fb.dispose(); }, undefined, () => {
    (t as THREE.Texture<unknown>).image = fb.image; t.needsUpdate = true; onImage?.(fb.image as HTMLCanvasElement);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}

const spriteCache = new Map<string, THREE.Texture>();
/** Sprite del mostro; userData.aspect = larghezza/altezza quando l'immagine e' caricata. */
export function monsterTexture(id: string) {
  let t = spriteCache.get(id);
  if (!t && id === 'guida') { // disegnata dal codice, senza immagine
    const S = 128, [c, g] = canvas(S); ART.guida(g, S);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData.aspect = 1;
    spriteCache.set(id, tex); t = tex;
  }
  if (!t) {
    const tex = loader.load(`./assets/mon/${id}.png`, img => {
      tex.userData.aspect = img.image.width / img.image.height;
    }, undefined, () => {
      const S = 128, [c, g] = canvas(S);
      ART[id]?.(g, S);
      (tex as THREE.Texture<unknown>).image = c; tex.needsUpdate = true; tex.userData.aspect = 1;
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.aspect = 1;
    t = tex;
    spriteCache.set(id, t);
  }
  return t;
}

/** Sostituisce l'immagine di un mostro (l'editor la usa per provare una bozza nel motore del gioco). */
export function setMonsterImage(id: string, c: HTMLCanvasElement) {
  spriteCache.get(id)?.dispose();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.userData.aspect = c.width / c.height;
  spriteCache.set(id, tex);
}

// ---- Rilievo e luci ----------------------------------------------------------------

const normalCache = new Map<string, { map: THREE.Texture; normal: THREE.CanvasTexture }>();
/** Texture di superficie con la sua normal map, ricavata dalla luminosita' dell'immagine (le parti scure
 *  sono fughe e crepe, quindi piu' in profondita'). strength regola quanto la luce fa risaltare il rilievo. */
export function surface(name: string, fallback: () => THREE.Texture, strength = 2.5) {
  const key = `${name}:${strength}`;
  const hit = normalCache.get(key);
  if (hit) return hit;
  const [nc, ng] = canvas(4);
  ng.fillStyle = 'rgb(128,128,255)'; ng.fillRect(0, 0, 4, 4);
  const normal = new THREE.CanvasTexture(nc);
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  normal.colorSpace = THREE.NoColorSpace;
  const map = fileTexture(name, fallback, 1, img => {
    const S = Math.min(512, img.width, img.height);
    const [c, g] = canvas(S);
    g.drawImage(img, 0, 0, S, S);
    const src = g.getImageData(0, 0, S, S).data;
    const lum = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) lum[i] = (src[i * 4] * 0.3 + src[i * 4 + 1] * 0.59 + src[i * 4 + 2] * 0.11) / 255;
    // leggera sfocatura: il rilievo segue le pietre, non la grana dell'immagine
    const blur = new Float32Array(S * S);
    const at = (a: Float32Array, x: number, y: number) => a[((y + S) % S) * S + ((x + S) % S)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += at(lum, x + i, y + j);
      blur[y * S + x] = s / 9;
    }
    const out = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = (at(blur, x + 1, y) - at(blur, x - 1, y)) * strength;
      const dy = (at(blur, x, y + 1) - at(blur, x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const o = (y * S + x) * 4;
      out.data[o] = (-dx / len * 0.5 + 0.5) * 255;
      out.data[o + 1] = (dy / len * 0.5 + 0.5) * 255;
      out.data[o + 2] = (1 / len * 0.5 + 0.5) * 255;
      out.data[o + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    normal.image = c; normal.needsUpdate = true;
  });
  const res = { map, normal };
  normalCache.set(key, res);
  return res;
}

let glowTex: THREE.CanvasTexture | null = null;
/** Alone morbido per fiamme e luci (si somma alla scena). */
export function glowTexture() {
  if (glowTex) return glowTex;
  const S = 64, [c, g] = canvas(S);
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
