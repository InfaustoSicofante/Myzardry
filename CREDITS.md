# Crediti

## Grafica di とり夫 (Torio)

Texture di muri, pavimenti, soffitti, porte e immagini dei mostri provengono dai materiali gratuiti per Javardry
di とり夫: https://www.pixiv.net/en/users/5887541

Condizioni dichiarate dall'autore sul suo profilo (verificate il 5 dicembre 2026): materiale completamente libero,
uso commerciale consentito, modifica e ridistribuzione consentite, nessun obbligo di citazione o avviso;
la responsabilità d'uso resta a chi lo utilizza.

L'autore segnala che alcuni mostri del pacchetto riproducono quelli di Wizardry e non vanno usati:
Arch Demon, Air Giant, Lesser Demon (quattro braccia), Greater Demon (rettile), Sidelle, Murphy's Ghost,
Raver Lord, TDN, Orc rosso, Kobold giallo, Flack verde. Nessuno di questi è incluso nel gioco.
Tutti i mostri usati hanno nomi originali di questo gioco.

| File nel gioco | Origine |
| --- | --- |
| public/assets/tex/wall.jpg | Dungeon用画像 ver08 / wall30 |
| public/assets/tex/floor.jpg | Dungeon用画像 ver08 / floor10-a |
| public/assets/tex/ceiling.jpg | Dungeon用画像 ver08 / floor07-a |
| public/assets/tex/door.jpg | Dungeon用画像 ver08 / door01-a |
| public/assets/mon/guscio.png | Monster basic v21 / Rune Beetle (ricolorato) |
| public/assets/mon/minatore.png | Monster basic v21 / Ghoul (ricolorato) |
| public/assets/mon/falena.png | Monster basic v21 / Dream Flutter |
| public/assets/mon/mastino.png | Monster basic v21 / Hell Hound (ricolorato) |
| public/assets/mon/custode.png | Monster basic v21 / Iron Golem (ricolorato) |

Le immagini sono state ridimensionate con `tools/prep_assets.py`; gli originali dei mostri su fondo nero sono in
`art/mostri` con lo stesso nome, e le sagome sono fatte con l'editor dei mostri (`npm run mostri`). Chi aggiunge un mostro
con un'immagine nuova aggiunge qui la sua riga.

## Effetti sonori

Forniti dal proprietario del progetto. I nomi dei file (`autore-titolo-numero.mp3`) sono quelli dei download di
Pixabay, quindi valgono le condizioni della Pixabay Content License (https://pixabay.com/service/license/):
uso gratuito anche commerciale, modifica consentita, citazione non obbligatoria; non è consentito rivendere o
ridistribuire i suoni da soli, separati dal gioco.

I file sono stati tagliati, normalizzati e convertiti in mono OGG con `tools/make_sfx.py`.

| File nel gioco | Sorgente (autore Pixabay – titolo) | Uso |
| --- | --- | --- |
| step1-4, stairs | freesound_community – stone steps | passi, scale |
| bump | u_xjrmmgxfru – hit rock 02 | urto contro un muro |
| door | dragon-studio – opening door | porta che si apre |
| chest | edr – fence lock rattle | scrigno |
| gold / coin | freesound_gamestudio – drop coin / freesound_community – coin flip | oro trovato / pagamenti |
| trap, boulder | freesound_community – stone block drag / dragon-studio – boulder impact | trappola |
| descend | soundreality – match cave | discesa negli Abissi |
| encounter | creatorshome – draw a sword | inizio scontro |
| roar | the-vampires – monster weretiger roar | Custode, Mastino |
| swing1-3 | jofae – swing whoosh / sword slash / chromascension – slash | fendenti |
| hit1-5 | weapon blow / universfield – punch 04 / u_xjrmmgxfru – flesh impact, hit flesh 02 / ragecore29 – flesh impact | colpi a segno |
| crit1-2 | universfield – sword blade slicing flesh / freesound_community – strong blow | critici |
| miss1-3 | voicebosch – sword block, sword deflection / metalcrow – metal blade on stone | colpi mancati, parate |
| phit1-2 | dragon-studio – armor impact from sword / yodguard – shield impact 3 | party colpito |
| mdie | dragon-studio – bone breaking | mostro abbattuto |
| ko / asleep | dragon-studio – female sigh / soundreality – exhale | personaggio a terra / addormentato |
| fire, sleep, lightning | yodguard – dark magic 1, 5, 6 | Scintilla, Sonno, lampo verde |
| heal | yodguard – healing magic 2 | Cura, Velo, Tempio |
| whisper1-3 | dragon-studio – ghost whisper, creepy ghost whisper, creepy whisper | sussurri nel buio |
| victory / levelup | freesound_community – medieval fanfare / alexis_gaming_cam – riser paper | vittoria / livello |
| map / menu | freesound_community – paper rustle / makigai_maimai – paper | mappa / aiuto |
| amb_dungeon / amb_boss / amb_town | joelfazhari – old mine ambience / coghezzi – temple horror ambience / soundreality – fire crackling | ambienze |
| heartbeat | tomas_herudek – heartbeat slow | party in pericolo |
