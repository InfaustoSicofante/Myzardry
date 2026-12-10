// Plugin di Vite attivo solo con `npm run dev`: permette all'editor (editor.html) di leggere le mappe
// dai sorgenti in src/ e di riscriverle con "Salva nel gioco". Nella build e nell'artifact non esiste.
import type { Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { findMaps, replaceMap, setLevelPositions } from '../src/editor/format';

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'editor' ? [] : sourceFiles(p);
    return /\.ts$/.test(e.name) ? [p] : [];
  });
}

export function mapsPlugin(): Plugin {
  return {
    name: 'morvane-maps',
    apply: 'serve',
    configureServer(server) {
      const srcDir = path.resolve(server.config.root, 'src');
      server.middlewares.use('/__maps', (req, res) => {
        const send = (code: number, body: unknown) => {
          res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body));
        };
        try {
          if (req.method === 'GET') {
            const maps = sourceFiles(srcDir).flatMap(f => {
              const file = path.relative(server.config.root, f).split(path.sep).join('/');
              return findMaps(fs.readFileSync(f, 'utf8')).map(m => ({ file, label: m.label, index: m.index, rows: m.rows }));
            });
            return send(200, maps);
          }
          if (req.method === 'POST') {
            let body = '';
            req.on('data', c => (body += c));
            req.on('end', () => {
              try {
                type Pos = { x: number; y: number; dir: number } | null;
                const { file, index, label, rows, start, arrive } = JSON.parse(body) as { file: string; index: number; label: string; rows: string[]; start?: Pos; arrive?: Pos };
                const abs = path.resolve(server.config.root, file);
                if (!abs.startsWith(srcDir + path.sep) || !abs.endsWith('.ts')) return send(400, { error: 'file non valido' });
                if (!Array.isArray(rows) || !rows.every(r => typeof r === 'string' && r.length === rows[0].length)) return send(400, { error: 'righe non valide' });
                const next = replaceMap(fs.readFileSync(abs, 'utf8'), index, label, rows);
                // partenza e arrivo stanno nel LevelDef che usa la mappa (`map: LABEL`), anche in un altro file
                const writes = new Map<string, string>([[abs, next]]);
                if (start || arrive) for (const f of sourceFiles(srcDir)) {
                  const src = writes.get(f) ?? fs.readFileSync(f, 'utf8');
                  const upd = setLevelPositions(src, label, start ?? null, arrive ?? null);
                  if (upd !== src) writes.set(f, upd);
                }
                for (const [f, text] of writes) if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== text) fs.writeFileSync(f, text);
                send(200, { ok: true });
              } catch (e) { send(409, { error: String((e as Error).message) }); }
            });
            return;
          }
          send(405, { error: 'metodo non supportato' });
        } catch (e) { send(500, { error: String((e as Error).message) }); }
      });
    },
  };
}
