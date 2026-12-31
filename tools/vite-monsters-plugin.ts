// Plugin di Vite attivo solo con `npm run dev`: salva nei file del gioco cio' che si fa nell'editor dei mostri
// (mostri.html): voce di MONSTERS in src/data.ts, immagine in public/assets/mon, originale e taglio in art/mostri.
import type { Plugin } from 'vite';
import type { IncomingMessage } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ID_RE, removeMonster, writeMonster } from '../src/editor/monster-format';

const readBody = (req: IncomingMessage) => new Promise<string>((res, rej) => {
  const parts: Buffer[] = [];
  req.on('data', c => parts.push(c));
  req.on('end', () => res(Buffer.concat(parts).toString('utf8')));
  req.on('error', rej);
});
/** Decodifica un data: URL controllando che sia davvero del formato atteso. */
function image(url: string, type: 'png' | 'jpeg'): Buffer {
  const head = `data:image/${type};base64,`;
  if (typeof url !== 'string' || !url.startsWith(head)) throw new Error(`immagine ${type} non valida`);
  const b = Buffer.from(url.slice(head.length), 'base64');
  if (b.readUInt16BE(0) !== (type === 'png' ? 0x8950 : 0xffd8)) throw new Error(`immagine ${type} non valida`);
  return b;
}

export function monstersPlugin(): Plugin {
  return {
    name: 'morvane-monsters',
    apply: 'serve',
    configureServer(server) {
      const at = (...p: string[]) => path.resolve(server.config.root, ...p);
      const data = at('src/data.ts'), cuts = at('art/mostri/tagli.json');
      const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
        e.isDirectory() ? (e.name === 'editor' ? [] : files(path.join(dir, e.name))) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : []);
      const writeCuts = (fn: (c: Record<string, unknown>) => void) => {
        const c = JSON.parse(fs.readFileSync(cuts, 'utf8')); fn(c);
        fs.writeFileSync(cuts, `{\n${Object.entries(c).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
      };

      server.middlewares.use('/__mostri', async (req, res) => {
        const send = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        try {
          if (req.method === 'GET') return send(200, { ok: true });
          if (req.method !== 'POST') return send(405, { error: 'metodo non supportato' });
          const b = JSON.parse(await readBody(req));
          const src = fs.readFileSync(data, 'utf8');
          const id: string = b.def?.id ?? b.id;
          if (!ID_RE.test(id)) return send(400, { error: 'identificativo non valido' });
          if (req.url === '/delete') {
            // il gioco non deve restare con riferimenti a un mostro che non c'e' piu'
            const next = removeMonster(src, id);
            const used = files(at('src')).filter(f => new RegExp(`['"]${id}['"]`).test(f === data ? next : fs.readFileSync(f, 'utf8')));
            if (used.length) return send(409, { error: `"${id}" è ancora usato in ${used.map(f => path.basename(f)).join(', ')}` });
            fs.writeFileSync(data, next);
            for (const f of [at('public/assets/mon', `${id}.png`), at('art/mostri', `${id}.jpg`)]) fs.rmSync(f, { force: true });
            writeCuts(c => { delete c[id]; });
            return send(200, { ok: true });
          }
          // prima si prepara tutto, poi si scrive: un errore non lascia il lavoro a meta'
          const next = b.def ? writeMonster(src, b.def, b.before ?? undefined) : src;
          const im = b.image as { id: string; png: string; jpg?: string; cut: unknown } | undefined;
          if (im) {
            if (!ID_RE.test(im.id)) return send(400, { error: 'identificativo dell\'immagine non valido' });
            const png = image(im.png, 'png'), jpg = im.jpg ? image(im.jpg, 'jpeg') : null; // l'originale arriva solo se e' nuovo
            fs.writeFileSync(at('public/assets/mon', `${im.id}.png`), png);
            if (jpg) fs.writeFileSync(at('art/mostri', `${im.id}.jpg`), jpg);
            writeCuts(c => { c[im.id] = im.cut; });
          }
          if (next !== src) fs.writeFileSync(data, next);
          send(200, { ok: true });
        } catch (e) { send(409, { error: String((e as Error).message) }); }
      });
    },
  };
}
