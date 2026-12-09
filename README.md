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

## Comandi di gioco

W/S avanti e indietro, A/D passo laterale, Q/E ruota, M mappa, I equipaggiamento e abilità, P salva, Invio sulle scale, 1-4 azioni in combattimento, R ripeti round, V velocità, N audio, H aiuto.

## Avventurieri e abilità

Tutti i personaggi sono Avventurieri. Le abilità vengono dagli oggetti (`src/data.ts`, ITEMS e ABILITIES): si usano finché l'oggetto è indossato e si imparano per sempre accumulando Punti Risonanza dopo le vittorie. Le arti costano cariche, i tratti costano Vigore (3 + livello). Coppie di abilità attive insieme danno sinergie (SYNERGIES).

Equipaggiamento: arma, corpo, testa e due Vestigia (accessori o Cuori). Gli otto Cuori di classe (HEARTS) danno accesso all'equipaggiamento riservato a quella classe (campo `req` degli oggetti) e insegnano l'abilità omonima (200 PR, 4 Vigore), che imparata dà lo stesso accesso anche senza il Cuore. Finché è indossato, ogni Cuore impone limiti (`limits`: magie vietate, armature, armi); Saggio, Samurai, Paladino e Ombra richiedono due abilità base imparate (`needs`).

## Download per Windows

Ogni push su `main` produce lo zip nella scheda Actions; ogni tag `v*` lo pubblica anche nelle Releases.
