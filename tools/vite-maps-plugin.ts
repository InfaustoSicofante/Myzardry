// Plugin di Vite attivo solo con `npm run dev`: permette all'editor (editor.html) di leggere le mappe
// dai sorgenti in src/, di riscriverle con "Salva nel gioco" e di aggiungere piani nuovi con "Crea nel gioco".
// Nella build e nell'artifact non esiste.
import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { findLevelObject, findMaps, insertLevel, replaceMap, setLevelFields } from '../src/editor/format';

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'editor' ? [] : sourceFiles(p);
    return /\.ts$/.test(e.name) ? [p] : [];
  });
}

/** Campi del LevelDef che l'editor puo' scrivere. */
const FIELDS = new Set(['name', 'start', 'arrive', 'up', 'down', 'bosses', 'fights', 'chests', 'random', 'rate', 'wings', 'rotors', 'tips', 'npcs', 'alt']);

const readBody = (req: IncomingMessage) => new Promise<string>((res, rej) => {
  let body = '';
  req.on('data', c => (body += c));
  req.on('end', () => res(body));
  req.on('error', rej);
});

export function mapsPlugin(): Plugin {
  return {
    name: 'morvane-maps',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      const srcDir = path.resolve(root, 'src');
      const rel = (f: string) => path.relative(root, f).split(path.sep).join('/');
      const send = (res: ServerResponse, code: number, body: unknown) => {
        res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body));
      };
      /** Scrive solo i file cambiati. */
      const flush = (writes: Map<string, string>) => {
        for (const [f, text] of writes) if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== text) fs.writeFileSync(f, text);
      };

      server.middlewares.use('/__maps', async (req, res) => {
        try {
          if (req.method === 'GET' && (req.url ?? '/') === '/') {
            const maps = sourceFiles(srcDir).flatMap(f => findMaps(fs.readFileSync(f, 'utf8')).map(m => ({ file: rel(f), label: m.label, index: m.index, rows: m.rows })));
            return send(res, 200, maps);
          }
          if (req.method !== 'POST') return send(res, 405, { error: 'metodo non supportato' });
          const body = JSON.parse(await readBody(req));
          const rowsOk = (rows: unknown): rows is string[] => Array.isArray(rows) && rows.length >= 3 && rows.every(r => typeof r === 'string' && r.length === (rows[0] as string).length);
          if (!rowsOk(body.rows)) return send(res, 400, { error: 'righe non valide' });

          if (req.url === '/new') {
            // piano nuovo: costante della mappa e voce di LEVELS nel file che definisce LEVELS
            const { label, key, rows, def } = body as { label: string; key: string; rows: string[]; def: Record<string, unknown> };
            if (!/^[A-Z_][A-Z0-9_]*$/.test(label) || !/^-?\d+$/.test(key)) return send(res, 400, { error: 'nome o numero non validi' });
            const file = sourceFiles(srcDir).find(f => /\n(export\s+)?const\s+LEVELS\b/.test(fs.readFileSync(f, 'utf8')));
            if (!file) return send(res, 404, { error: 'LEVELS non trovato in src/' });
            const clean = Object.fromEntries(Object.entries(def).filter(([k]) => k === 'map' || FIELDS.has(k)));
            flush(new Map([[file, insertLevel(fs.readFileSync(file, 'utf8'), label, key, rows, clean)]]));
            return send(res, 200, { ok: true, file: rel(file) });
          }

          const { file, index, label, rows, fields } = body as { file: string; index: number; label: string; rows: string[]; fields?: Record<string, unknown> };
          const abs = path.resolve(root, file);
          if (!abs.startsWith(srcDir + path.sep) || !abs.endsWith('.ts')) return send(res, 400, { error: 'file non valido' });
          const writes = new Map<string, string>([[abs, replaceMap(fs.readFileSync(abs, 'utf8'), index, label, rows)]]);
          // gli altri campi stanno nel LevelDef che usa la mappa (`map: LABEL`), anche in un altro file
          const changes = Object.fromEntries(Object.entries(fields ?? {}).filter(([k]) => FIELDS.has(k)).map(([k, v]) => [k, v ?? undefined]));
          if (Object.keys(changes).length) {
            const f = sourceFiles(srcDir).find(f => findLevelObject(writes.get(f) ?? fs.readFileSync(f, 'utf8'), label));
            if (!f) return send(res, 404, { error: `nessun livello usa map: ${label}` });
            writes.set(f, setLevelFields(writes.get(f) ?? fs.readFileSync(f, 'utf8'), label, changes));
          }
          flush(writes);
          send(res, 200, { ok: true });
        } catch (e) { send(res, 409, { error: String((e as Error).message) }); }
      });
    },
  };
}
