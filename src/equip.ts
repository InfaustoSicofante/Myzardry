// Schermate di equipaggiamento/abilita' e bottega.
import { ABILITIES, Character, GESSO, HEARTS, ITEMS, ITEM_SLOT_NAMES, SLOTS, SLOT_NAMES, SYNERGIES, Slot, itemDef, itemSlotOf, relicBase, relicContents } from './data';
import { available, hasVestigia, charAtk, equipBlockIn, insertHeart, wornHearts, charDef, enforceGear, maxCharges, maxHp, synergies, toggleTrait, vigor, vigorUsed, weapon } from './rules';
import { sfx } from './audio';

interface PartyState { party: Character[]; inv: string[]; gold: number; gesso?: number }

const $ = (id: string) => document.getElementById(id)!;
let keyHandler: ((e: KeyboardEvent) => void) | null = null;

function overlay() {
  let el = document.getElementById('equip');
  if (!el) {
    el = document.createElement('div');
    el.id = 'equip';
    el.className = 'screen hidden';
    document.getElementById('app')!.appendChild(el);
  }
  return el;
}

function close(onClose: () => void) {
  overlay().classList.add('hidden');
  if (keyHandler) window.removeEventListener('keydown', keyHandler, true);
  keyHandler = null;
  onClose();
}

function listen(onClose: () => void, extra?: (k: string) => void) {
  if (keyHandler) window.removeEventListener('keydown', keyHandler, true);
  keyHandler = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k === 'escape' || k === 'i') { e.stopPropagation(); e.preventDefault(); sfx('menu', 0.6); close(onClose); return; }
    if (k === 'h' || k === 'n') return; // aiuto e audio restano attivi
    e.stopPropagation();
    extra?.(k);
  };
  window.addEventListener('keydown', keyHandler, true);
}

const dice = (d: [number, number, number]) => `${d[0]}d${d[1]}${d[2] ? `+${d[2]}` : ''}`;
function itemLine(id: string) {
  const it = itemDef(id);
  const bits: string[] = [];
  if (it.dmg) bits.push(`${dice(it.dmg)}${it.ranged ? ', a distanza' : ''}`);
  if (it.def) bits.push(`Dif +${it.def}`);
  if (it.atk) bits.push(`Att +${it.atk}`);
  if (it.req) { const med = ITEMS[`medaglia_${it.req}`]; bits.push(`serve ${HEARTS[it.req].name}${med?.grants?.includes(id) ? ` o ${med.name}` : ''}`); }
  if (it.grants) bits.push(`permette di indossare ${it.grants.map(g => itemDef(g).name).join(', ')}`);
  if (it.limitDesc) bits.push(`limite: ${it.limitDesc.toLowerCase()}`);
  if (it.device) bits.push(`${it.device.charges} cariche proprie: ${it.device.spells.map(a => ABILITIES[a].name).join(' e ')}, anche senza Vestigia; si ricarica ai bracieri votivi`);
  if (it.reliquary) bits.push(`${relicContents(id).length}/${it.reliquary.sockets} Vestigia, pieno: ${it.reliquary.fullDesc}`);
  const h = id.startsWith('cuore_') ? HEARTS[it.abilities[0]] : null;
  if (h) bits.push('Vestigia', `limite: ${h.limitDesc.toLowerCase()}${h.needs ? `; richiede ${HEARTS[h.needs[0]].name} e ${HEARTS[h.needs[1]].name} imparati` : ''}`);
  return `${it.name}${bits.length ? ` <span class="dim">(${bits.join(', ')})</span>` : ''}`;
}
/** Le Vestigia non si vendono, e nemmeno un reliquiario che ne contiene: sarebbero perse per sempre. */
export const sellable = (id: string) => !itemDef(id).unsellable && relicContents(id).length === 0;
const unsellableWhy = (id: string) => (itemDef(id).unsellable ? 'Vestigia: non si vende' : 'contiene Vestigia: non si vende');
const teaches = (id: string) => itemDef(id).abilities.map(a => ABILITIES[a].name).join(', ') || '—';

// ---- Equipaggiamento -----------------------------------------------------------
export function openEquip(st: PartyState, onClose: () => void) {
  let who = 0;
  let picking: Slot | null = null;
  let notes: string[] = [];
  let arming: string | null = null; // incastonatura in attesa di conferma: "rif|vestigia"
  const el = overlay();
  // tutti i reliquiari del party: nello zaino o indossati
  const allRelics = () => [
    ...st.inv.map((id, n) => ({ id, ref: `inv:${n}`, where: 'zaino' })),
    ...st.party.flatMap((p, i) => (['v1', 'v2'] as Slot[]).map(sl => ({ id: p.equip[sl] ?? '', ref: `eq:${i}:${sl}`, where: p.name }))),
  ].filter(r => r.id && itemDef(r.id).reliquary);
  const relics = () => {
    const hearts = st.inv.map((id, n) => ({ id, n })).filter(e => itemDef(e.id).slot === 'vestigia');
    const rows = allRelics().map(r => {
      const d = itemDef(r.id), inside = relicContents(r.id), free = d.reliquary!.sockets - inside.length;
      const full = free === 0;
      const opts = free > 0 ? hearts.map(h => {
        const key = `${r.ref}|${h.id}`;
        return `<button class="tog${arming === key ? ' on' : ''}" data-arm="${key}">${arming === key ? `Conferma: ${itemDef(h.id).name} resterà dentro per sempre` : `Incastona ${itemDef(h.id).name}`}</button>`;
      }).join(' ') : '';
      return `<div class="ab"><b>${itemDef(relicBase(r.id)).name}</b> <span class="dim small">· ${r.where}</span>
        <div class="small">${inside.length ? inside.map(h => itemDef(h).name).join(', ') : '<span class="dim">vuoto</span>'} · posti ${inside.length}/${d.reliquary!.sockets}</div>
        <div class="small ${full ? 'good' : 'dim'}">Pieno: ${d.reliquary!.fullDesc}${full ? ' (attivo)' : ''}</div>
        ${opts ? `<div class="abrow" style="flex-wrap:wrap;justify-content:flex-start">${opts}</div>` : ''}</div>`;
    }).join('');
    const loose = hearts.length ? `<div class="small" style="margin-top:6px">Vestigia da incastonare: ${hearts.map(h => itemDef(h.id).name).join(', ')}</div>` : '';
    return (rows || '<div class="dim small">Nessun reliquiario.</div>') + loose +
      '<div class="dim small" style="margin-top:6px">Le Vestigia non si indossano da sole: si incastonano in un reliquiario e non si tolgono più. Il reliquiario si porta come accessorio.</div>';
  };
  el.classList.remove('hidden');

  const render = () => {
    const c = st.party[who];
    const av = available(c);
    // abilita' mostrate: quelle disponibili piu' quelle in corso di apprendimento
    const shown = [...new Set([...av, ...Object.keys(c.pr)])];
    const syn = synergies(c);
    const tabs = st.party.map((p, i) => `<button class="tab${i === who ? ' on' : ''}" data-who="${i}"><kbd>${i + 1}</kbd>${p.name}</button>`).join('');
    const slots = SLOTS.map(sl => {
      const id = c.equip[sl];
      const pick = picking === sl ? `<div class="pick">
          ${st.inv.map((x, n) => ({ x, n })).filter(e => itemDef(e.x).slot === itemSlotOf(sl)).map(e => { const why = equipBlockIn(c, e.x, sl); return `<button data-take="${e.n}" ${why ? 'disabled' : ''}>${itemLine(e.x)}<div class="dim small">insegna: ${teaches(e.x)}${why ? ` · <span class="bad">${why}</span>` : ''}</div></button>`; }).join('') || '<div class="dim small">Nessun oggetto adatto nello zaino.</div>'}
          ${id ? '<button data-take="-1">Togli (metti nello zaino)</button>' : ''}
        </div>` : '';
      return `<div class="slot"><button data-slot="${sl}"><span class="dim">${SLOT_NAMES[sl]}:</span> ${id ? itemLine(id) : '<span class="dim">niente</span>'}</button>${pick}</div>`;
    }).join('');
    const w = weapon(c);
    const abil = shown.map(a => {
      const d = ABILITIES[a];
      const learned = c.mastered.includes(a);
      const usable = av.includes(a);
      const prog = learned ? '<span class="good">imparata</span>'
        : `<span class="prbar"><span style="width:${Math.min(100, (100 * (c.pr[a] ?? 0)) / d.pr)}%"></span></span> ${c.pr[a] ?? 0}/${d.pr} PR`;
      const on = d.kind === 'tratto' && c.traits.includes(a) && usable;
      const ctl = d.kind === 'tratto'
        ? `<button class="tog${on ? ' on' : ''}" data-trait="${a}" ${usable ? '' : 'disabled'}>${on ? 'attivo' : 'spento'} · ${d.cost} Vig</button>`
        : `<span class="dim small">abilità · ${d.cost} carica</span>`;
      return `<div class="ab${usable ? '' : ' off'}"><div><b>${d.name}</b> <span class="dim small">${d.desc}</span></div>
        <div class="abrow">${prog}${ctl}</div>${usable ? '' : d.kind === 'arte' && !hasVestigia(c) ? '<div class="dim small">Serve una Vestigia in un reliquiario indossato per usarla e impararla.</div>' : '<div class="dim small">Indossa di nuovo l\'oggetto per continuare a impararla.</div>'}</div>`;
    }).join('') || '<div class="dim">Nessuna abilità né tratto.</div>';
    const syns = Object.entries(SYNERGIES).map(([id, sy]) => `<div class="syn${syn.includes(id) ? ' on' : ''}"><b>${sy.name}</b>
      <span class="small">${ABILITIES[sy.needs[0]].name} + ${ABILITIES[sy.needs[1]].name}</span><div class="small dim">${sy.desc}</div></div>`).join('');
    el.innerHTML = `<div class="equipbox">
      <div class="ehead"><h2>Equipaggiamento, abilità e tratti</h2><span class="gold">Oro: ${st.gold}</span><button id="eq-close"><kbd>Esc</kbd>Chiudi</button></div>
      <div class="tabs">${tabs}</div>
      ${notes.length ? `<div class="msg">${notes.join('<br>')}</div>` : ''}
      <div class="ecols">
        <div class="card">
          <div class="sub2">${c.name} · ${c.race} Avventuriero · Liv ${c.level}</div>
          ${slots}
          ${wornHearts(c).map(h => `<div class="small bad">Limite del ${HEARTS[h].name}: ${HEARTS[h].limitDesc}</div>`).join('')}
          ${Object.values(c.equip).filter(e => e && itemDef(e).limitDesc).map(e => `<div class="small bad">Limite della ${itemDef(e!).name}: ${itemDef(e!).limitDesc}</div>`).join('')}
          <div class="statline">Attacco ${charAtk(c)} · Difesa ${charDef(c)} · Danno ${dice(w.dmg!)}${w.ranged ? ' (distanza)' : ''}<br>
            PV ${c.hp}/${maxHp(c)} · Cariche ${c.charges}/${maxCharges(c)} · Vigore <b>${vigorUsed(c)}/${vigor(c)}</b></div>
          <div class="sub2" style="margin-top:10px">Zaino del party</div>
          <div class="small">${st.inv.map(x => `${itemDef(x).name} <span class="dim">(${teaches(x)})</span>`).join('<br>') || '<span class="dim">vuoto</span>'}</div>
        </div>
        <div class="card"><div class="sub2">Abilità e tratti</div>${abil}
          <div class="dim small" style="margin-top:6px">Gli oggetti insegnano abilità (azioni in combattimento, costano cariche) e tratti (effetti passivi). Dopo ogni vittoria guadagnano Punti Risonanza (PR);
          a pieno valore l'abilità è imparata per sempre e resta anche togliendo l'oggetto. I tratti vanno accesi e costano Vigore (3 + livello).</div></div>
        <div class="card"><div class="sub2">Reliquiari e Vestigia</div>${relics()}
          <div class="sub2" style="margin-top:10px">Sinergie</div>${syns}</div>
      </div></div>`;

    el.querySelectorAll<HTMLElement>('[data-who]').forEach(b => (b.onclick = () => { who = +b.dataset.who!; picking = null; notes = []; sfx('menu', 0.5); render(); }));
    el.querySelectorAll<HTMLElement>('[data-slot]').forEach(b => (b.onclick = () => { const sl = b.dataset.slot as Slot; picking = picking === sl ? null : sl; render(); }));
    el.querySelectorAll<HTMLElement>('[data-take]').forEach(b => (b.onclick = () => {
      const n = +b.dataset.take!;
      const sl = picking!;
      const old = c.equip[sl];
      if (n >= 0) { c.equip[sl] = st.inv[n]; st.inv.splice(n, 1); } else c.equip[sl] = null;
      if (old) st.inv.push(old);
      notes = enforceGear(c, st.inv);
      picking = null; sfx(sl === 'arma' ? 'swing' : 'chest', 0.7);
      c.hp = Math.min(c.hp, maxHp(c));
      render();
    }));
    el.querySelectorAll<HTMLElement>('[data-trait]').forEach(b => (b.onclick = () => {
      if (!toggleTrait(c, b.dataset.trait!)) { b.textContent = 'Vigore insufficiente'; sfx('bump', 0.6); return; }
      notes = enforceGear(c, st.inv);
      c.hp = Math.min(c.hp, maxHp(c));
      sfx('menu', 0.6); render();
    }));
    el.querySelectorAll<HTMLElement>('[data-arm]').forEach(b => (b.onclick = () => {
      const key = b.dataset.arm!;
      if (arming !== key) { arming = key; sfx('menu', 0.5); render(); return; }
      arming = null;
      const [ref, heart] = key.split('|').length > 2 ? [key.slice(0, key.lastIndexOf('|')), key.slice(key.lastIndexOf('|') + 1)] : key.split('|');
      const parts = ref.split(':');
      const relic = parts[0] === 'inv' ? st.inv[+parts[1]] : st.party[+parts[1]].equip[parts[2] as Slot]!;
      const res = insertHeart(relic, heart);
      if (!res.id) { notes = [res.error!]; render(); return; }
      if (parts[0] === 'inv') st.inv[+parts[1]] = res.id;
      else {
        const p = st.party[+parts[1]];
        p.equip[parts[2] as Slot] = res.id;
        notes = enforceGear(p, st.inv);
      }
      st.inv.splice(st.inv.indexOf(heart), 1);
      notes = [`${itemDef(heart).name} incastonata nel ${itemDef(relicBase(res.id)).name}.`, ...notes];
      sfx('heal', 0.8); render();
    }));
    $('eq-close').onclick = () => close(onClose);
  };
  listen(onClose, k => { if (k >= '1' && k <= '6') { who = +k - 1; picking = null; sfx('menu', 0.5); render(); } });
  render();
}

// ---- Bottega -------------------------------------------------------------------
// ordine in bottega: oggetti comuni, poi per ogni classe la sua Medaglia e i pezzi che sblocca
const CLS_ORDER = Object.keys(HEARTS), SLOT_ORDER = ['arma', 'corpo', 'testa', 'acc'];
const shopKey = (id: string, it: { req?: string; slot: string }) =>
  id.startsWith('cuore_') ? 9000 : id.startsWith('medaglia_') ? 1000 + CLS_ORDER.indexOf(id.slice(9)) * 10 - 1 : it.req ? 1000 + CLS_ORDER.indexOf(it.req) * 10 + SLOT_ORDER.indexOf(it.slot) : 0;
export function openShop(st: PartyState, onClose: () => void) {
  const el = overlay();
  el.classList.remove('hidden');
  let msg = '';
  const render = () => {
    const stock = Object.entries(ITEMS).filter(([, it]) => it.shop)
      .sort(([ia, a], [ib, b]) => shopKey(ia, a) - shopKey(ib, b));
    const knownBy = (id: string) => {
      const names = st.party.filter(c => itemDef(id).abilities.length && itemDef(id).abilities.every(a => c.mastered.includes(a))).map(c => c.name);
      return names.length ? `<div class="small good">già imparato da: ${names.join(', ')}</div>` : '';
    };
    el.innerHTML = `<div class="equipbox">
      <div class="ehead"><h2>Bottega di Orzabal</h2><span class="gold">Oro: ${st.gold}</span><button id="eq-close"><kbd>Esc</kbd>Chiudi</button></div>
      <div class="msg">${msg}</div>
      <div class="ecols two">
        <div class="card"><div class="sub2">In vendita</div>
          <div class="shoprow"><div>${GESSO.name} <span class="dim small">· consumabile · ne avete ${st.gesso ?? 0}</span>
            <div class="small">nel dungeon, G: ciò che l'automappa mostra resta per sempre sulla mappa generale</div></div>
            <button data-gesso="1" ${st.gold < GESSO.price ? 'disabled' : ''}>Compra ${GESSO.price}</button></div>
          ${stock.map(([id, it]) => `<div class="shoprow"><div>${itemLine(id)} <span class="dim small">· ${ITEM_SLOT_NAMES[it.slot]}</span>
            <div class="small">insegna: ${it.abilities.map(a => `${ABILITIES[a].name}${ABILITIES[a].kind === 'tratto' ? ' (tratto)' : ''}`).join(', ') || '—'}</div>${knownBy(id)}</div>
            <button data-buy="${id}" ${st.gold < it.price ? 'disabled' : ''}>Compra ${it.price}</button></div>`).join('')}
        </div>
        <div class="card"><div class="sub2">Zaino (si rivende a metà prezzo)</div>
          ${st.inv.map((id, n) => `<div class="shoprow"><div>${itemLine(id)}<div class="small">insegna: ${teaches(id)}</div></div>
            ${sellable(id) ? `<button data-sell="${n}">Vendi ${Math.floor(itemDef(id).price / 2)}</button>` : `<span class="dim small">${unsellableWhy(id)}</span>`}</div>`).join('') || '<div class="dim">Lo zaino è vuoto. Per vendere un oggetto indossato, prima toglilo nella schermata Equipaggiamento.</div>'}
        </div>
      </div></div>`;
    el.querySelectorAll<HTMLElement>('[data-buy]').forEach(b => (b.onclick = () => {
      const id = b.dataset.buy!;
      if (st.gold < ITEMS[id].price) return;
      st.gold -= ITEMS[id].price; st.inv.push(id); sfx('coin');
      msg = `Comprato: ${ITEMS[id].name}. È nello zaino.`; render();
    }));
    el.querySelectorAll<HTMLElement>('[data-gesso]').forEach(b => (b.onclick = () => {
      if (st.gold < GESSO.price) return;
      st.gold -= GESSO.price; st.gesso = (st.gesso ?? 0) + 1; sfx('coin');
      msg = `Comprato: ${GESSO.name} (ne avete ${st.gesso}).`; render();
    }));
    el.querySelectorAll<HTMLElement>('[data-sell]').forEach(b => (b.onclick = () => {
      const n = +b.dataset.sell!; const id = st.inv[n];
      if (!sellable(id)) return;
      st.gold += Math.floor(itemDef(id).price / 2); st.inv.splice(n, 1); sfx('gold');
      msg = `Venduto: ${itemDef(id).name}.`; render();
    }));
    $('eq-close').onclick = () => close(onClose);
  };
  listen(onClose);
  render();
}

