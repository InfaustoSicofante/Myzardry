// Controlli delle regole: abilita' solo con una Vestigia. npm run test:regole
import { makeParty } from '../src/data';
import { arts, gainPR, has, hasVestigia } from '../src/rules';

const ok = (cond: boolean, msg: string) => { if (!cond) throw new Error(msg); };
const [brann, , , odo] = makeParty();
// senza Vestigia: niente abilita' (azioni), i tratti funzionano e si imparano
ok(!hasVestigia(odo), 'Odo non dovrebbe avere Vestigia');
ok(arts(odo).length === 0, 'senza Vestigia non si usano abilità');
ok(has(odo, 'devozione'), 'i tratti funzionano anche senza Vestigia');
gainPR(odo, 10);
ok(!odo.pr.cura, 'senza Vestigia le abilità non guadagnano PR');
ok(odo.pr.devozione === 10, 'i tratti guadagnano PR anche senza Vestigia');
// con una Vestigia nel reliquiario: tutto torna
odo.equip.v2 = 'rel_legno|cuore_sacerdote';
ok(hasVestigia(odo) && arts(odo).includes('cura'), 'con una Vestigia Cura si usa');
gainPR(odo, 10);
ok(odo.pr.cura === 10, 'con una Vestigia le abilità guadagnano PR');
// un reliquiario vuoto non basta
brann.equip.v2 = 'rel_legno';
ok(!hasVestigia(brann) && arts(brann).length === 0, 'un reliquiario vuoto non basta');
console.log('regole ok');
