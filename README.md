# Abissi di Morvane

Dungeon crawler originale in prima persona su griglia, con party di sei avventurieri e combattimento a turni.
TypeScript + Three.js, impacchettato per Windows con Electron.

## Sviluppo

```
npm install
npm run dev      # gioca nel browser con ricarica automatica
npm run build    # build web in dist/
./scripts-pack.sh && npx @electron/packager release/app "Abissi di Morvane" --platform=win32 --arch=x64 --out=release/out
```

## Editor delle mappe

```
npm run editor   # apre l'editor nel browser (http://localhost:5173/editor.html)
```

Disegna i piani di `src/levels.ts` con matita, linee, rettangoli, stanze e riempimento; la linea a 45° col pavimento scava un corridoio diagonale già valido. Mostra la mappa come la vede il gioco (stessi muri e diagonali di `grid.ts`), i nomi di boss, scontri e scrigni presi da `LEVELS`, e controlla gli errori (diagonali senza roccia ai lati, caselle irraggiungibili, porte sospese, `B`/`F` senza voce in `levels.ts`). Con `npm run editor` il pulsante **Salva nel gioco** riscrive la mappa nel file sorgente (con partenza e arrivo) e il gioco aperto si ricarica. Le mappe nuove si copiano come TypeScript. Boss, scontri, scrigni e leve si scrivono ancora a mano in `levels.ts`.

`npm run build:editor` produce una versione autonoma in `dist-editor/`, senza salvataggio nei file.

## Comandi di gioco

W/S avanti e indietro, A/D passo laterale, Q/E ruota, M mappa, I equipaggiamento e abilità, P salva, Invio sulle scale, 1-4 azioni in combattimento, R ripeti round, V velocità, N audio, H aiuto.

## Avventurieri e abilità

Tutti i personaggi sono Avventurieri. Le abilità vengono dagli oggetti (`src/data.ts`, ITEMS e ABILITIES): si usano finché l'oggetto è indossato e si imparano per sempre accumulando Punti Risonanza dopo le vittorie. Le arti costano cariche, i tratti costano Vigore (3 + livello). Coppie di abilità attive insieme danno sinergie (SYNERGIES).

Equipaggiamento: arma, corpo, testa e due accessori. Le Vestigia (i Cuori) non si indossano: si incastonano per sempre in un reliquiario (`rel_*`, id composto `rel_ottone|cuore_guerriero,cuore_mago`), che si porta come accessorio e da pieno dà un effetto extra. Gli otto Cuori di classe (HEARTS) danno accesso all'equipaggiamento riservato a quella classe (campo `req` degli oggetti) e insegnano l'abilità omonima (200 PR, 4 Vigore), che imparata dà lo stesso accesso anche senza il Cuore. Finché è indossato, ogni Cuore impone limiti (`limits`: magie vietate, armature, armi); Saggio, Samurai, Paladino e Ombra richiedono due abilità base imparate (`needs`).

## Download per Windows

Ogni push su `main` produce lo zip nella scheda Actions; ogni tag `v*` lo pubblica anche nelle Releases.

## Piani

`src/levels.ts` definisce i piani: il tempio ha due piani, 0 = Atrio delle Vestigia (4 boss che lasciano i Cuori delle classi base) e 1 = Sacrario delle Vestigia (4 Vestigia Antiche che lasciano i Cuori avanzati); sotto, 2 = Piano 1. I salvataggi senza `layout: 2` vengono convertiti (vecchio piano 1 → 2). Caratteri di mappa: `#` muro, `.` pavimento, `<` su, `>` giù, `D` porta, `T` trappola, `C` scrigno, `B` boss (quale: `bosses`), `F` scontro fisso (`fights`), `P` miasma, `\` `/` diagonali, `L` leva.

Sezioni rotanti: `rotors: [{ lever: "x,y", x, y, size }]` nel LevelDef. Il quadrato size×size con angolo in alto a sinistra (x, y) ruota di 90° in senso orario ogni volta che si preme Invio sulla leva; dentro il quadrato vanno solo `#`, `.`, `\` e `/` (le diagonali si scambiano ruotando). I quarti di giro si salvano per piano (`floors[n].rot`). Esempi: Piano 1 leva in (10,4), Sacrario leva in (13,9).
