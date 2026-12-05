// Effetti sonori e ambienze con Web Audio (loop senza stacchi).
// I file sono in public/assets/sfx, preparati da tools/make_sfx.py.

const VARIANTS: Record<string, string[]> = {
  step: ['step1', 'step2', 'step3', 'step4'],
  swing: ['swing1', 'swing2', 'swing3'],
  hit: ['hit1', 'hit2', 'hit3', 'hit4', 'hit5'],
  crit: ['crit1', 'crit2'],
  miss: ['miss1', 'miss2', 'miss3'],
  phit: ['phit1', 'phit2'],
  whisper: ['whisper1', 'whisper2', 'whisper3'],
};
const SINGLE = ['stairs', 'bump', 'door', 'chest', 'gold', 'coin', 'trap', 'boulder', 'descend', 'encounter', 'roar',
  'mdie', 'ko', 'asleep', 'fire', 'sleep', 'lightning', 'heal', 'victory', 'levelup', 'map', 'menu'];
const LOOPS = ['amb_dungeon', 'amb_boss', 'amb_town', 'heartbeat'];
const VOL: Record<string, number> = { step: 0.35, whisper: 0.35, swing: 0.6, amb_dungeon: 0.8, amb_town: 0.7, amb_boss: 0.8, heartbeat: 0.8 };

let ctx: AudioContext | null = null;
let master: GainNode;
const buffers = new Map<string, AudioBuffer>();
let muted = localStorage.getItem('morvane-mute') === '1';
const last: Record<string, string> = {};
const loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode }>();
let wantedAmb: string | null = null;
let wantHeart = false;

async function load(name: string) {
  try {
    const r = await fetch(`./assets/sfx/${name}.ogg`);
    buffers.set(name, await ctx!.decodeAudioData(await r.arrayBuffer()));
  } catch { /* suono mancante: si gioca in silenzio */ }
}

/** Avvia l'audio al primo tasto o clic (i browser lo richiedono). */
export function initAudio() {
  const start = () => {
    if (ctx) { void ctx.resume(); return; }
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);
    const all = [...Object.values(VARIANTS).flat(), ...SINGLE, ...LOOPS];
    void Promise.all(all.map(load)).then(() => { applyLoops(); });
  };
  window.addEventListener('keydown', start, true);
  window.addEventListener('pointerdown', start, true);
}

/** Suona un effetto. Per i gruppi (step, hit, ...) sceglie una variante diversa dall'ultima. */
export function sfx(name: string, vol = 1, delay = 0) {
  if (!ctx || muted) return;
  let id = name;
  const v = VARIANTS[name];
  if (v) {
    const pool = v.filter(x => x !== last[name] && buffers.has(x));
    id = pool.length ? pool[Math.floor(Math.random() * pool.length)] : v[0];
    last[name] = id;
  }
  const b = buffers.get(id);
  if (!b) return;
  const src = ctx.createBufferSource();
  src.buffer = b;
  if (VARIANTS[name]) src.playbackRate.value = 0.94 + Math.random() * 0.12;
  const g = ctx.createGain();
  g.gain.value = vol * (VOL[name] ?? 1);
  src.connect(g).connect(master);
  src.start(ctx.currentTime + delay);
}

function setLoop(name: string, on: boolean) {
  if (!ctx) return;
  const cur = loops.get(name);
  const t = ctx.currentTime;
  if (on && !cur) {
    const b = buffers.get(name);
    if (!b) return;
    const src = ctx.createBufferSource();
    src.buffer = b; src.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(VOL[name] ?? 1, t + 2);
    src.connect(gain).connect(master);
    src.start();
    loops.set(name, { src, gain });
  } else if (!on && cur) {
    cur.gain.gain.cancelScheduledValues(t);
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
    cur.gain.gain.linearRampToValueAtTime(0, t + 1.5);
    cur.src.stop(t + 1.6);
    loops.delete(name);
  }
}

function applyLoops() {
  for (const a of ['amb_dungeon', 'amb_boss', 'amb_town']) setLoop(a, a === wantedAmb);
  setLoop('heartbeat', wantHeart);
}

/** Ambienza di sottofondo: 'dungeon', 'boss', 'town' o null. */
export function ambience(which: 'dungeon' | 'boss' | 'town' | null) {
  wantedAmb = which ? `amb_${which}` : null;
  applyLoops();
}

/** Battito cardiaco quando il party è in pericolo. */
export function heartbeat(on: boolean) {
  if (wantHeart === on) return;
  wantHeart = on;
  applyLoops();
}

export function toggleMute() {
  muted = !muted;
  localStorage.setItem('morvane-mute', muted ? '1' : '0');
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05);
  return muted;
}
export const isMuted = () => muted;
