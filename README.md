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

- **Disegno:** matita, linea (a 45° col pavimento scava un corridoio diagonale valido), rettangolo, stanza, riempimento, preleva; tutte le caselle del gioco, compresi bracieri, porte a chiave, PNG, scale con dislivello, colonne, statue e altari.
- **Altezza:** alza il pavimento da 0 a 4 gradini (campo `alt`); i gradoni si vedono in arancione e le scale `S` vengono controllate.
- **Selezione:** copia, taglia, incolla, ruota e specchia pezzi di mappa insieme ad altezze e dati delle caselle.
- **Ispeziona:** su una casella sceglie il boss e il nome della prova, i gruppi dello scontro fisso, il contenuto dello scrigno, il personaggio, il consiglio del tutorial e il quadrato della sezione rotante di una leva.
- **Piano:** nome, piano sopra e sotto, incontri casuali; anteprima delle sezioni rotanti; passeggiata in prima persona con il motore del gioco.
- **Controllo:** diagonali, caselle irraggiungibili, porte sospese, scale, sezioni rotanti, mostri e oggetti inesistenti, voci rimaste su caselle sbagliate.
- **Salva nel gioco** riscrive solo la mappa e i campi cambiati del `LevelDef` in `src/levels.ts` (commenti e campi scritti a mano restano); **Crea nel gioco** aggiunge un piano nuovo. Funzionano solo con `npm run editor`.

`npm run build:editor` produce una versione autonoma in `dist-editor/`, senza salvataggio nei file.

## Editor dei mostri

```
npm run mostri   # apre l'editor nel browser (http://localhost:5173/mostri.html)
```

- **Scheda:** nomi, tinta, punti vita, attacco, difesa, danno, quantità, comportamento, mossa speciale e ricompense di `MONSTERS` in `src/data.ts`.
- **Immagine:** carica un'illustrazione su fondo uniforme (o già scontornata) e ne ricava una sagoma piena. «Chiudi fessure» chiude le interruzioni del contorno, «Soglia sfondo» toglie aloni e polvere, «Riempi» e «Cancella» ritoccano a mano. Tonalità e saturazione cambiano i colori.
- **Sfondi:** colori, scacchiera, sola sagoma; «Guarda nel dungeon» usa il motore del gioco su un piano a scelta.
- **Scontro di prova:** 300 combattimenti con le regole vere e il party di partenza al livello scelto, senza abilità né cure.
- **Salva nel gioco** riscrive solo i campi cambiati in `src/data.ts`, l'immagine in `public/assets/mon`, l'originale e i valori del taglio in `art/mostri`. **Elimina** si rifiuta se il mostro è ancora usato. Per mettere un mostro in un piano si usa l'editor delle mappe.

`npm run build:mostri` produce la versione autonoma in `dist-mostri/`, che esporta un file `.json` da importare qui. `npm run test:mostri` controlla dati, immagini opache e riscrittura del sorgente.

## Comandi di gioco

W/S avanti e indietro, A/D passo laterale, Q/E ruota, M mappa, I equipaggiamento e abilità, P salva, Invio sulle scale, 1-4 azioni in combattimento, R ripeti round, V velocità, N audio, H aiuto.

## Avventurieri e abilità

Tutti i personaggi sono Avventurieri. Le abilità vengono dagli oggetti (`src/data.ts`, ITEMS e ABILITIES): si usano finché l'oggetto è indossato e si imparano per sempre accumulando Punti Risonanza dopo le vittorie. Le abilità (azioni in combattimento, nel codice `kind: 'arte'`) costano cariche, i tratti costano Vigore (3 + livello). Coppie di abilità attive insieme danno sinergie (SYNERGIES). Senza almeno una Vestigia in un reliquiario indossato le abilità non si usano né si imparano (`hasVestigia` in `src/rules.ts`); tratti e Medaglie funzionano comunque. Il Lume votivo (`lume`) è l'eccezione: oggetto unico del party, donato dalla guida del tutorial, accessorio con 4 cariche proprie (`s.lume`) che lancia Cura e Scintilla anche senza Vestigia; si ricarica sui bracieri votivi (`R` nelle mappe), ognuno una volta finché il party non riposa alla locanda (`s.springs`). I salvataggi senza Lume lo ricevono nello zaino. `npm run test:regole` controlla queste regole.

Equipaggiamento: arma, corpo, testa e due accessori. Le Vestigia di classe non si indossano: si incastonano per sempre in un reliquiario (`rel_*`, id composto `rel_ottone|cuore_guerriero,cuore_mago`), che si porta come accessorio e da pieno dà un effetto extra. Le otto Vestigia di classe (HEARTS, id `cuore_*`) danno accesso all'equipaggiamento riservato a quella classe (campo `req` degli oggetti) e insegnano l'abilità omonima (200 PR, 4 Vigore), che imparata dà lo stesso accesso anche senza la Vestigia. Finché è portata, ogni Vestigia impone limiti (`limits`: magie vietate, armature, armi); Saggio, Samurai, Paladino e Ombra richiedono due abilità base imparate (`needs`). Le Vestigia non si comprano e non si vendono, e nemmeno un reliquiario che ne contiene (`unsellable`).

## Download per Windows

Ogni push su `main` produce lo zip nella scheda Actions; ogni tag `v*` lo pubblica anche nelle Releases.

## Piani

`src/levels.ts` definisce i piani. La prima discesa porta nella Galleria dei Novizi (`TUTORIAL = -1`, nome provvisorio): consigli sulle celle (`tips`), una guida (`N`, campo `npcs`) che dona una Medaglia a testa scelta dal giocatore e il Lume votivo, poi scontro facile, scrigno, braciere e scale per l'Atrio; fatto il tutorial (`flags: 'tutorial'`) la città porta direttamente nell'Atrio. Nell'Atrio le scale del Sacrario stanno dietro una porta chiusa a chiave (`K`), che si apre con la Chiave del Sacrario consegnata alla locanda dopo il tutorial (`flags: 'chiave'`); i salvataggi di prima hanno già entrambe. Il tempio ha due piani, 0 = Atrio delle Vestigia (4 boss che lasciano le Vestigia delle classi base) e 1 = Sacrario delle Vestigia (4 Vestigia Antiche che lasciano le Vestigia avanzate); sotto, 2 = Piano 1. I salvataggi senza `layout: 2` vengono convertiti (vecchio piano 1 → 2). Caratteri di mappa: `#` muro, `.` pavimento, `<` su, `>` giù, `D` porta, `T` trappola, `C` scrigno, `B` boss (quale: `bosses`), `F` scontro fisso (`fights`), `P` miasma, `R` braciere votivo, `K` porta chiusa a chiave, `N` personaggio non giocante, `\` `/` diagonali, `L` leva. Rilievo 3D: il campo `alt` del livello (una cifra 0-4 per cella, funzione `alza`) dà l'altezza del pavimento in gradini da un quarto di muro; due celle vicine ad altezza diversa non si collegano (gradone), tranne con una scala `S`, che sale verso l'unico vicino ortogonale più alto (1 o 2 gradini) e scende dal lato opposto. `O` colonna, `M` statua, `H` altare sono oggetti in rilievo che occupano la cella. Le sezioni rotanti devono restare piatte. Le pareti sembrano roccia di caverna: il campo `rough` del livello (0 lisce, 1 roccia viva, predefinito 0.8) sposta i vertici dei muri verso il corridoio con un rumore fisso nel mondo; la griglia e le collisioni non cambiano. L'automappa (minimappa e M) mostra solo le celle esplorate entro `MAP_RADIUS` (4) caselle dal party; il Gesso del cartografo (`GESSO`, `s.gesso`, si compra da Orzabal, si parte con 2) si usa con G e fissa per sempre ciò che l'automappa mostra in quel momento (`marked` nello stato del piano). I piani esplorati nei salvataggi di prima restano segnati.

Medaglie di classe (`medaglia_<classe>`: al Valore, del Sapere, Sacra, Annerita; solo per le 4 classi base, accessori economici in bottega, 50 oro, pensati per l'inizio quando non si hanno ancora Vestigia): permettono un'arma e un'armatura della loro classe (campo `grants`) e finché sono portate impongono limiti all'equipaggiamento (campo `limits`); non danno abilità.

Bottega di Orzabal, il fabbro di Morvane: vende gli oggetti comuni (senza `req`), i reliquiari, le quattro Medaglie e gli otto pezzi che le Medaglie sbloccano; gli altri 35 oggetti di classe non si comprano: cadono dai nemici a fine scontro (`CLASS_DROP` in `src/data.ts`, valori provvisori: 5% + 2% × livello del mostro più forte per vittoria, mai dai boss; quelli delle classi d'élite solo dal Sacrario in giù; si preferiscono gli oggetti che il party non ha). `npm run test:bottino` controlla gli oggetti e simula quanti scontri servono.

Sezioni rotanti: `rotors: [{ lever: "x,y", x, y, size }]` nel LevelDef. Il quadrato size×size con angolo in alto a sinistra (x, y) ruota di 90° in senso orario ogni volta che si preme Invio sulla leva; dentro il quadrato vanno solo `#`, `.`, `\` e `/` (le diagonali si scambiano ruotando). I quarti di giro si salvano per piano (`floors[n].rot`). Esempi: Piano 1 leva in (10,4), Sacrario leva in (13,9).
