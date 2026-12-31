// Prova rapida di un mostro: il party di partenza, portato al livello scelto e senza abilita', lo affronta molte volte
// con le regole vere del combattimento. Serve a confrontare i mostri tra loro, non a prevedere una partita.
import { Combat, type Action } from '../combat';
import { makeParty, MONSTERS, xpForLevel, type MonsterDef } from '../data';
import { canAct, canStrike, levelUp, maxHp } from '../rules';

export interface SimResult { win: number; rounds: number; hpLost: number; dead: number }

export async function simulate(def: MonsterDef, level: number, groups: number, runs = 300): Promise<SimResult> {
  const key = '__prova';
  const tot = { win: 0, rounds: 0, hpLost: 0, dead: 0 };
  MONSTERS[key] = def; // Combat cerca i mostri per id
  try {
    for (let r = 0; r < runs; r++) {
      const party = makeParty();
      for (const c of party) { c.xp = xpForLevel(level); levelUp(c); c.hp = maxHp(c); }
      const full = party.reduce((t, c) => t + c.hp, 0);
      const fight = new Combat(party, Array(groups).fill(key), new Set(), {
        log() {}, update() {}, flashMonster() {}, partyHit() {}, wait: async () => {},
        device: { left: () => 0, use() {}, name: '', max: 0 },
      });
      let state: 'win' | 'lose' | 'continue' = 'continue';
      while (state === 'continue' && fight.round <= 60) {
        const target = fight.liveGroups()[0]?.i ?? 0;
        state = await fight.resolve(party.map((c, i): Action | null => !canAct(c) ? null : canStrike(party, i) ? { kind: 'attack', group: target } : { kind: 'parry' }));
      }
      if (state === 'win') tot.win++;
      tot.rounds += fight.round - 1;
      tot.hpLost += 1 - party.reduce((t, c) => t + Math.max(0, c.hp), 0) / full;
      tot.dead += party.filter(c => c.status === 'dead').length;
    }
  } finally { delete MONSTERS[key]; }
  return { win: tot.win / runs, rounds: tot.rounds / runs, hpLost: tot.hpLost / runs, dead: tot.dead / runs };
}
