// Combattimento a round: il giocatore sceglie le azioni, poi tutti agiscono per iniziativa.
import { sfx } from './audio';
import { Character, MONSTERS, MonsterDef, SPELLS, statBonus } from './data';
import { alive, canAct, chance, charAtk, charDef, frontRow, hitChance, meleeDamage, rand, roll } from './rules';

export interface MonsterInst { hp: number; maxHp: number; asleep: boolean }
export interface Group { def: MonsterDef; mons: MonsterInst[] }
export type Action =
  | { kind: 'attack'; group: number }
  | { kind: 'parry' }
  | { kind: 'spell'; spell: string; target: number };

export interface CombatHooks {
  log(text: string, cls?: string): void;
  update(): void;
  flashMonster(group: number): void;
  partyHit(): void;
  wait(ms: number): Promise<void>;
}

export class Combat {
  groups: Group[];
  round = 1;
  veil = 0;
  lastActions: (Action | null)[] | null = null;
  private parrying = new Set<number>();
  private bossTurn = 0;

  constructor(public party: Character[], ids: string[], public known: Set<string>, private h: CombatHooks) {
    this.groups = ids.map(id => {
      const def = MONSTERS[id];
      const n = def.count[0] + rand(def.count[1] - def.count[0] + 1);
      return {
        def, mons: Array.from({ length: n }, () => {
          const hp = Math.max(1, roll(def.hp));
          return { hp, maxHp: hp, asleep: false };
        }),
      };
    });
  }

  aliveIn(g: Group) { return g.mons.filter(m => m.hp > 0).length; }
  liveGroups() { return this.groups.map((g, i) => ({ g, i })).filter(e => this.aliveIn(e.g) > 0); }

  groupName(g: Group, count = this.aliveIn(g)) {
    if (!this.known.has(g.def.id)) return count > 1 ? `${count} ${g.def.unknownName}` : g.def.unknownName;
    return count > 1 ? `${count} ${g.def.plural}` : g.def.name;
  }

  hitPctVs(c: Character, group: number) {
    const g = this.groups[group];
    return hitChance(charAtk(c), g.def.def);
  }

  private retarget(group: number) {
    if (this.groups[group] && this.aliveIn(this.groups[group]) > 0) return group;
    return this.liveGroups()[0]?.i ?? -1;
  }

  private outcome(): 'win' | 'lose' | 'continue' {
    if (this.liveGroups().length === 0) return 'win';
    if (!this.party.some(canAct) && !this.party.some(c => c.status === 'sleep')) return 'lose';
    if (!this.party.some(alive)) return 'lose';
    return 'continue';
  }

  /** Tentativo di fuga del party: se fallisce i mostri hanno un round gratis. */
  async tryFlee(): Promise<'fled' | 'win' | 'lose' | 'continue'> {
    const best = Math.max(...this.party.filter(canAct).map(c => statBonus(c.stats.des) + statBonus(c.stats.fort)));
    const boss = this.groups.some(g => g.def.ability === 'boss');
    if (!boss && chance(55 + best * 8)) { sfx('step', 1); sfx('step', 1, 0.25); sfx('step', 1, 0.5); this.h.log('Il party si dilegua nel buio.', 'good'); return 'fled'; }
    this.h.log(boss ? 'Il Custode sbarra ogni via di fuga!' : 'La fuga fallisce!', 'bad');
    await this.monstersAct();
    return this.endRound();
  }

  async resolve(actions: (Action | null)[]): Promise<'win' | 'lose' | 'continue'> {
    this.lastActions = actions;
    this.parrying.clear();
    actions.forEach((a, i) => { if (a?.kind === 'parry') this.parrying.add(i); });
    type Turn = { init: number; party?: number; group?: number; mon?: number };
    const turns: Turn[] = [];
    this.party.forEach((c, i) => {
      if (canAct(c) && actions[i]) turns.push({ init: c.stats.des + rand(10), party: i });
    });
    this.groups.forEach((g, gi) => g.mons.forEach((m, mi) => {
      if (m.hp > 0) turns.push({ init: 8 + g.def.level + rand(10), group: gi, mon: mi });
    }));
    turns.sort((a, b) => b.init - a.init);

    for (const t of turns) {
      if (this.outcome() !== 'continue') break;
      if (t.party !== undefined) {
        const c = this.party[t.party];
        if (!canAct(c)) continue;
        await this.partyAct(t.party, actions[t.party]!);
      } else {
        const m = this.groups[t.group!].mons[t.mon!];
        if (m.hp <= 0) continue;
        if (m.asleep) { if (chance(35)) m.asleep = false; continue; }
        await this.monsterAct(this.groups[t.group!]);
      }
      this.h.update();
      await this.h.wait(320);
    }
    return this.endRound();
  }

  private endRound(): 'win' | 'lose' | 'continue' {
    // chi dorme può svegliarsi a fine round
    for (const c of this.party) if (c.status === 'sleep' && chance(40)) { c.status = 'ok'; this.h.log(`${c.name} si sveglia.`); }
    this.round++;
    this.h.update();
    return this.outcome();
  }

  private async partyAct(i: number, a: Action) {
    const c = this.party[i];
    if (a.kind === 'parry') { this.h.log(`${c.name} si mette in guardia.`, 'dim'); return; }
    if (a.kind === 'attack') {
      if (!frontRow(this.party).includes(i)) { this.h.log(`${c.name} non raggiunge i nemici.`, 'dim'); return; }
      const gi = this.retarget(a.group);
      if (gi < 0) return;
      const g = this.groups[gi];
      const m = g.mons.find(x => x.hp > 0)!;
      const hits = 1 + (c.cls === 'guerriero' && c.level >= 4 ? 1 : 0);
      for (let k = 0; k < hits; k++) {
        if (m.hp <= 0) break;
        sfx('swing');
        if (m.asleep || chance(hitChance(charAtk(c), g.def.def))) {
          let dmg = meleeDamage(c);
          const crit = c.cls === 'ladro' && chance(10 + statBonus(c.stats.fort) * 3);
          if (crit) dmg *= 2;
          sfx(crit ? 'crit' : 'hit', 1, 0.08);
          m.hp -= dmg; m.asleep = false;
          this.h.flashMonster(gi);
          this.h.log(`${c.name} colpisce ${this.known.has(g.def.id) ? g.def.name : g.def.unknownName}${crit ? ' con un colpo critico' : ''}: ${dmg} ${dmg === 1 ? "danno" : "danni"}.`, crit ? 'good' : '');
          if (m.hp <= 0) { sfx('mdie', 1, 0.25); this.h.log(`${this.known.has(g.def.id) ? g.def.name : 'La creatura'} cade.`, 'good'); }
        } else { sfx('miss', 0.8, 0.08); this.h.log(`${c.name} manca il colpo.`, 'dim'); }
      }
      return;
    }
    // magia
    const sp = SPELLS[a.spell];
    if (c.charges <= 0) { this.h.log(`${c.name} non ha più cariche magiche.`, 'dim'); return; }
    c.charges--;
    this.h.log(`${c.name} lancia ${sp.name}!`, 'magic');
    if (a.spell === 'scintilla') {
      const gi = this.retarget(a.target); if (gi < 0) return;
      const g = this.groups[gi]; const m = g.mons.find(x => x.hp > 0)!;
      const dmg = roll([2, 6, Math.max(0, statBonus(c.stats.men))]);
      sfx('fire');
      m.hp -= dmg; m.asleep = false; this.h.flashMonster(gi);
      this.h.log(`Le fiamme bruciano per ${dmg} danni.`);
      if (m.hp <= 0) { sfx('mdie', 0.8, 0.5); this.h.log('Il bersaglio si riduce in cenere.', 'good'); }
    } else if (a.spell === 'sonno') {
      const gi = this.retarget(a.target); if (gi < 0) return;
      const g = this.groups[gi];
      sfx('sleep');
      let n = 0;
      for (const m of g.mons) if (m.hp > 0 && g.def.ability !== 'boss' && chance(75 - g.def.level * 8)) { m.asleep = true; n++; }
      this.h.log(n ? `${n} ${n > 1 ? 'nemici si addormentano' : 'nemico si addormenta'}.` : 'Nessuno cede al sonno.');
    } else if (a.spell === 'cura') {
      const t = this.party[a.target];
      if (!alive(t)) { this.h.log('Troppo tardi: la cura non riporta in vita.', 'dim'); return; }
      sfx('heal');
      const heal = roll([1, 8, 2 + Math.max(0, statBonus(c.stats.spi))]);
      t.hp = Math.min(t.maxHp, t.hp + heal);
      this.h.log(`${t.name} recupera ${heal} PV.`, 'good');
    } else if (a.spell === 'velo') {
      this.veil = 2; sfx('heal', 0.8);
      this.h.log('Un velo di luce avvolge il party (+2 Difesa).', 'good');
    }
  }

  private async monstersAct() {
    for (const g of this.groups) for (const m of g.mons) {
      if (m.hp <= 0 || m.asleep) continue;
      if (this.outcome() !== 'continue') return;
      await this.monsterAct(g);
      this.h.update();
      await this.h.wait(280);
    }
  }

  private async monsterAct(g: Group) {
    const name = this.known.has(g.def.id) ? g.def.name : g.def.unknownName;
    if (g.def.ability === 'boss' && ++this.bossTurn % 3 === 0) {
      sfx('lightning');
      this.h.log(`${name} scatena un lampo verde!`, 'bad');
      this.h.partyHit();
      for (const c of this.party) if (alive(c)) this.damage(c, roll([1, 6, 1]));
      return;
    }
    if (g.def.ability === 'sleep' && chance(25)) {
      const targets = this.party.filter(canAct);
      const t = targets[rand(targets.length)];
      if (t && chance(60 - statBonus(t.stats.spi) * 10)) { t.status = 'sleep'; sfx('asleep'); this.h.log(`${name} sparge polvere: ${t.name} si addormenta.`, 'bad'); }
      else if (t) this.h.log(`${name} sparge polvere, ma ${t.name} resiste.`, 'dim');
      return;
    }
    const front = frontRow(this.party);
    if (!front.length) return;
    for (let k = 0; k < g.def.attacks; k++) {
      const ti = front[rand(front.length)];
      const t = this.party[ti];
      if (!alive(t)) continue;
      const def = charDef(t, this.veil + (t.status === 'sleep' ? -4 : 0));
      sfx('swing', 0.8);
      if (chance(hitChance(g.def.atk, def))) {
        let dmg = roll(g.def.dmg);
        if (this.parrying.has(ti)) dmg = Math.ceil(dmg / 2);
        sfx(this.parrying.has(ti) ? 'miss' : 'phit', 1, 0.08);
        this.h.partyHit();
        this.h.log(`${name} colpisce ${t.name}: ${dmg} ${dmg === 1 ? "danno" : "danni"}.`, 'bad');
        this.damage(t, dmg);
      } else { sfx('miss', 0.7, 0.08); this.h.log(`${name} attacca ${t.name}, ma manca.`, 'dim'); }
    }
  }

  private damage(c: Character, dmg: number) {
    c.hp -= dmg;
    if (c.status === 'sleep') c.status = 'ok';
    if (c.hp <= 0) { c.hp = 0; c.status = 'dead'; sfx('ko', 1, 0.3); this.h.log(`${c.name} cade a terra!`, 'bad'); }
  }

  rewards() {
    let xp = 0, gold = 0;
    for (const g of this.groups) for (const _ of g.mons) { xp += g.def.xp; gold += roll(g.def.gold); }
    return { xp, gold };
  }
}
