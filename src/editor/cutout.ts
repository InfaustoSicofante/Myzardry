// Scontorno dei mostri: dall'illustrazione su fondo nero ricava una sagoma PIENA.
// Le ombre dell'illustrazione sono nere come lo sfondo, quindi non basta togliere il nero raggiungibile dal bordo:
// attraverso le interruzioni del contorno si entrerebbe nel corpo, che resterebbe bucato e semitrasparente.
// Qui le interruzioni fino a `gap` pixel vengono chiuse prima di cercare lo sfondo.

export interface CutParams {
  /** Luminosita' (0-255) sotto cui un pixel puo' essere sfondo. */
  threshold: number;
  /** Raggio in pixel: le interruzioni del contorno larghe fino al doppio vengono chiuse. */
  gap: number;
  /** Fori interni piu' grandi di tanti pixel restano aperti (0 = tutti pieni). */
  hole: number;
  /** Macchie staccate piu' piccole di tanti pixel vengono tolte (scintille, polvere). */
  speck: number;
  /** Colore dello sfondo dell'originale (manca = nero). */
  bg?: [number, number, number];
  /** Correzione del colore scritta nell'immagine: rotazione della tonalita' in gradi, saturazione in %. */
  hue?: number;
  sat?: number;
}
export const DEFAULT_CUT: CutParams = { threshold: 18, gap: 10, hole: 0, speck: 40 };

const INF = 1e12;
/** Distanza al quadrato dal pixel acceso piu' vicino (Felzenszwalb, una riga alla volta). */
function dist2(on: Uint8Array, w: number, h: number): Float64Array {
  const d = new Float64Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = on[i] ? 0 : INF;
  const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = (start: number, step: number, len: number) => {
    for (let i = 0; i < len; i++) f[i] = d[start + i * step];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s: number;
      do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0);
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[start + q * step] = (q - p) * (q - p) + f[p]; }
  };
  for (let x = 0; x < w; x++) line(x, w, h);
  for (let y = 0; y < h; y++) line(y * w, 1, w);
  return d;
}

/** Zone connesse (4 vicini) dei pixel con valore `val`: chiama `fn` con gli indici di ciascuna. */
function regions(m: Uint8Array, w: number, h: number, val: number, fn: (px: number[], border: boolean) => void) {
  const seen = new Uint8Array(m.length);
  for (let s = 0; s < m.length; s++) {
    if (seen[s] || m[s] !== val) continue;
    const px = [s]; seen[s] = 1; let border = false;
    for (let i = 0; i < px.length; i++) {
      const p = px[i], x = p % w, y = (p / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) border = true;
      if (x > 0 && !seen[p - 1] && m[p - 1] === val) { seen[p - 1] = 1; px.push(p - 1); }
      if (x < w - 1 && !seen[p + 1] && m[p + 1] === val) { seen[p + 1] = 1; px.push(p + 1); }
      if (y > 0 && !seen[p - w] && m[p - w] === val) { seen[p - w] = 1; px.push(p - w); }
      if (y < h - 1 && !seen[p + w] && m[p + w] === val) { seen[p + w] = 1; px.push(p + w); }
    }
    fn(px, border);
  }
}

/** Sagoma piena (1 = mostro, 0 = sfondo) di un'immagine RGBA su fondo uniforme. */
export function cutout(rgba: Uint8ClampedArray, w: number, h: number, p: CutParams): Uint8Array {
  // margine attorno, cosi' le parti che toccano il bordo dell'immagine si chiudono come le altre
  const r = Math.max(0, Math.round(p.gap)), pad = r + 2, W = w + pad * 2, H = h + pad * 2;
  const ink = new Uint8Array(W * H);
  const [br, bg, bb] = p.bg ?? [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const lum = (Math.abs(rgba[i] - br) * 0.299 + Math.abs(rgba[i + 1] - bg) * 0.587 + Math.abs(rgba[i + 2] - bb) * 0.114) * rgba[i + 3] / 255;
    if (lum >= p.threshold) ink[(y + pad) * W + x + pad] = 1;
  }
  if (p.speck > 0) regions(ink, W, H, 1, px => { if (px.length < p.speck) for (const i of px) ink[i] = 0; });
  // allarga il disegno di r, prende come sfondo solo cio' che si raggiunge da fuori, poi restringe di r
  const near = dist2(ink, W, H);
  const fat = new Uint8Array(W * H);
  for (let i = 0; i < fat.length; i++) fat[i] = near[i] <= r * r ? 1 : 0;
  const out = new Uint8Array(W * H);
  regions(fat, W, H, 0, (px, border) => { if (border || (p.hole > 0 && px.length > p.hole)) for (const i of px) out[i] = 1; });
  const far = dist2(out, W, H);
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y + pad) * W + x + pad;
    mask[y * w + x] = ink[i] || far[i] > r * r + 1e-6 ? 1 : 0;
  }
  return mask;
}

/** Trasparenza 0-255: piena dentro la sagoma, un solo pixel sfumato fuori dal bordo. */
export function maskAlpha(mask: Uint8Array, w: number, h: number): Uint8ClampedArray {
  const a = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (mask[i]) { a[i] = 255; continue; }
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h) s += mask[Y * w + X];
    }
    a[i] = s * 28;
  }
  return a;
}

/** Quanta parte della sagoma e' semitrasparente o bucata: 0 = tutta piena. Il bordo sfumato non conta.
 *  `gap` e' quello usato per il taglio: gli incavi piu' larghi (tra le zampe, per esempio) sono sfondo vero. */
export function transparency(alpha: ArrayLike<number>, w: number, h: number, gap: number): number {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = alpha[i] > 127 ? 255 : 0; px[i * 4 + 3] = 255; }
  const full = cutout(px, w, h, { threshold: 128, gap, hole: 0, speck: 0 });
  let tot = 0, bad = 0;
  for (let i = 0; i < full.length; i++) if (full[i]) { tot++; if (alpha[i] < 250) bad++; }
  return tot ? bad / tot : 0;
}

/** Ruota la tonalita' e cambia la saturazione dei colori (stessa matrice dei filtri CSS). */
export function recolor(rgba: Uint8ClampedArray, hue = 0, sat = 100) {
  if (!hue && sat === 100) return;
  const a = hue * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = sat / 100;
  const L = [0.213, 0.715, 0.072];
  const H = [
    [L[0] + c * 0.787 - s * 0.213, L[1] - c * 0.715 - s * 0.715, L[2] - c * 0.072 + s * 0.928],
    [L[0] - c * 0.213 + s * 0.143, L[1] + c * 0.285 + s * 0.14, L[2] - c * 0.072 - s * 0.283],
    [L[0] - c * 0.213 - s * 0.787, L[1] - c * 0.715 + s * 0.715, L[2] + c * 0.928 + s * 0.072],
  ];
  for (let i = 0; i < rgba.length; i += 4) {
    const o = H.map(m => m[0] * rgba[i] + m[1] * rgba[i + 1] + m[2] * rgba[i + 2]);
    const g = L[0] * o[0] + L[1] * o[1] + L[2] * o[2];
    for (let j = 0; j < 3; j++) rgba[i + j] = g + (o[j] - g) * k;
  }
}
