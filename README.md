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

W/S avanti e indietro, A/D passo laterale, Q/E ruota, M mappa, P salva, Invio sulle scale, 1-4 azioni in combattimento, R ripeti round, V velocità, H aiuto.

## Download per Windows

Ogni push su `main` produce lo zip nella scheda Actions; ogni tag `v*` lo pubblica anche nelle Releases.
