# Prompt per le immagini delle location

Archivio dei prompt per generare le illustrazioni dei luoghi di *Abissi di Morvane*, nello stesso stile delle
immagini dei mostri già nel gioco (`public/assets/mon/`). I prompt sono in inglese perché i generatori di immagini
lo capiscono meglio; ogni voce ha prima una descrizione in italiano di cosa deve mostrare l'immagine.

Nessuna immagine è stata generata: questo file serve solo da archivio. Quando un'immagine entra nel gioco va
registrata in `CREDITS.md` con lo strumento usato e il prompt (o il rimando a questo file).

> Nota: i prompt descrivono lo stile a parole e non citano il nome dell'autore delle immagini dei mostri né altri
> giochi. Così il risultato resta nostro e non dipende dal fatto che il generatore conosca un artista preciso.

## 1. Lo stile da imitare

Cosa si vede guardando i cinque mostri del gioco (Custode, Falena, Mastino, Minatore, Guscio):

- **Tecnica**: illustrazione disegnata a mano, inchiostro nero e pennello secco. I contorni sono spessi ma
  spezzati, con interruzioni e sfilacciature; le ombre sono macchie piatte d'inchiostro, non sfumature morbide.
- **Luce**: le luci non sono dipinte, sono il bianco della carta lasciato vuoto. Molto contrasto, quasi una
  stampa serigrafica a 3–4 livelli di tono (bianco, colore medio, colore scuro, nero).
- **Colore**: pochi colori per soggetto, terrosi e un po' spenti: ocra e bronzo (Custode), seppia e marrone
  bruciato (Mastino), oliva e verde bile con rosso ruggine (Minatore), rosso rame e verde muschio (Guscio).
  Un solo colore acceso fa da accento (il verde acqua e il giallo degli occhi della Falena, le braci del Mastino).
- **Texture**: schizzi, puntinatura e polvere d'inchiostro ai bordi; pennellate a tratteggio che seguono la forma;
  aspetto di carta stampata, leggermente sporco.
- **Bordi**: il soggetto non ha uno sfondo, si sfalda nel vuoto con schizzi e macchie. Per i luoghi traduciamo
  questo con una **vignettatura**: l'immagine sfuma verso i bordi in nero quasi puro (`#0b0907`, il colore di
  fondo dell'interfaccia) con schizzi d'inchiostro, così si fonde con i pannelli scuri del gioco.
- **Tono**: cupo, malinconico, un po' grottesco; fantasy medievale sporco, non eroico e non lucido.
- **Muri del dungeon** (`public/assets/tex/wall.jpg`): pietra a lastre irregolari, marrone e grigio ardesia,
  quasi nera nelle fughe. I luoghi sotterranei devono avere questa pietra.

### Blocco di stile da incollare in ogni prompt

```
hand-drawn ink illustration, thick broken black ink outlines, dry-brush strokes and hatching that follow the forms,
flat posterized shading in 3-4 tones like a gritty screenprint, highlights left as bare white paper,
limited muted earthy palette (ochre, sepia, burnt umber, olive, slate grey) with a single vivid accent color,
ink splatter and speckled grain, slightly grimy printed-paper texture, dark melancholic medieval fantasy,
edges dissolving into near-black vignette (#0b0907) with ink spatters, no text, no logo, no characters in focus
```

### Prompt negativo (per i generatori che lo accettano)

```
photorealistic, 3d render, smooth gradients, glossy, anime, chibi, cute, bright saturated colors, clean vector,
pixel art, watercolor wash, lens flare, text, letters, watermark, signature, frame, border, modern objects
```

### Formato consigliato

- **16:9**, almeno 1536 × 864, per le schermate dei luoghi (la città e i suoi servizi sono menu a tutto schermo:
  l'immagine andrebbe dietro o sopra il pannello).
- Nessuna persona in primo piano, salvo dove indicato (Orzabal): i personaggi del giocatore restano senza volto.
- Inquadratura a **livello degli occhi**, come se il party entrasse nel luogo: coerente con la prima persona del
  dungeon.
- Se il generatore lo permette, tenere lo stesso *seed* per tutte le immagini della città per avere luce e
  colori omogenei.

## 2. La città di Morvane (superficie)

### 2.1 Città di Morvane — veduta

Morvane è una città mineraria costruita sopra un osservatorio sepolto. Veduta dalla strada principale al
crepuscolo: case di pietra e legno annerite dal fumo, tetti spioventi di ardesia, impalcature e argani delle
miniere, una grande ruota di sollevamento. Sullo sfondo, mezza sepolta nella collina, la cupola spaccata di un
antico osservatorio di bronzo, verde di ossido. Lanterne gialle alle finestre. Accento: il verde rame della cupola.
Uso: sfondo del menu della città.

```
Eye-level view down the main street of a grim medieval mining town at dusk, soot-blackened stone and timber houses
with steep slate roofs, wooden scaffolds, mine winches and a huge hoisting wheel, slag heaps, muddy cobbles with
cart ruts, a few yellow lantern-lit windows; in the background a colossal cracked bronze observatory dome half
buried in the hillside, streaked with verdigris, its broken ribs open to the sky; smoke and a few early stars.
Palette: sepia, burnt umber, slate grey, dirty ochre, accent of oxidized copper green.
[BLOCCO DI STILE], 16:9
```

### 2.2 Locanda della Lanterna Spenta

La locanda dove il party riposa e sale di livello (tasto 1 in città). Sala comune bassa con travi annerite,
camino acceso, tavoli consumati, brande e pagliericci in un angolo per i minatori. Sopra la porta pende
l'insegna: una lanterna di ferro spenta e ammaccata. Luce calda del fuoco contro il freddo della strada.
Accento: arancio delle braci.

```
Interior of a low, cramped tavern common room in a mining town, heavy soot-blackened ceiling beams, a crackling
hearth as the only strong light, worn plank tables with tin mugs and candle stubs, straw pallets and rough bunks
along one wall for tired miners, pickaxes and coats hung on pegs; above the door hangs a dented, unlit iron lantern
used as the inn's sign. Warm firelight against cold blue shadows, quiet and weary mood.
Palette: burnt umber, sepia, dark olive, accent of glowing ember orange.
[BLOCCO DI STILE], 16:9
```

### 2.3 Tempio di Morvane

Il tempio della città, dove si pagano i riti per resuscitare i caduti (tasto 2). Piccola chiesa di pietra
scavata in parte nella roccia, colonne tozze, un altare di pietra con una lastra su cui si stende il corpo,
candele a centinaia, ex voto di minatori (lanterne, picconi, stivali) appesi alle pareti. Una vetrata rotonda
lascia entrare una luce fredda. Accento: bianco-azzurro della luce sulla lastra.

```
Interior of a small, half rock-hewn stone chapel in a mining town, squat pillars, a plain stone altar with a bare
slab for laying out the dead, hundreds of melting candles on ledges, votive offerings of miners hung on the walls
(battered lanterns, broken pickaxes, worn boots, tin tags on strings), a round window throwing a cold shaft of
light onto the empty slab, incense haze. Solemn, hushed, grieving but hopeful.
Palette: slate grey, ochre candlelight, sepia, accent of pale blue-white holy light.
[BLOCCO DI STILE], 16:9
```

### 2.4 Bottega di Orzabal, il fabbro — negozio

La bottega dove si compra e vende equipaggiamento (tasto 4). Stanza ingombra davanti alla forgia: banco di legno
segnato, armi appese a rastrelliere, maglie di ferro su manichini, elmi su pioli, scudi appoggiati al muro, una
bilancia per le monete. Dalla porta sul retro si vede il bagliore rosso della forgia. Nessun personaggio (Orzabal
ha un prompt suo, sotto). Accento: rosso della forgia dal retro.

```
Interior of a cluttered blacksmith's shop front, a scarred wooden counter with a coin scale and a ledger, racks of
spears, axes and short swords on the walls, chain mail draped on wooden mannequins, dented helmets on pegs, round
shields leaning against the stone wall, crates of nails and ingots on the floor; through an open doorway at the back
the red glow and sparks of a forge. Busy, practical, smoky. No people.
Palette: iron grey, sepia, burnt umber, dull bronze, accent of forge red-orange light from the back.
[BLOCCO DI STILE], 16:9
```

### 2.5 Orzabal, il fabbro — ritratto (facoltativo)

Se vogliamo un volto per la bottega. Orzabal come lo descriverei (proposta, da confermare): fabbro anziano e
massiccio, barba grigia bruciacchiata, grembiule di cuoio, avambracci pieni di vecchie cicatrici da scintille,
occhi stretti dal riverbero. Ritratto a mezzo busto **su sfondo vuoto**, come i mostri: così si può scontornare
e usare con la stessa tecnica (`tools/prep_assets.py`).

```
Half-length portrait of a massive old blacksmith, broad shoulders, singed grey beard, heavy leather apron, forearms
covered in old spark burns and scars, squinting eyes, holding a hammer resting on his shoulder, gruff but honest.
Isolated subject on a plain white background, the figure dissolving at the edges into ink spatters and dry-brush
fragments, no background scene.
hand-drawn ink illustration, thick broken black ink outlines, dry-brush strokes and hatching, flat posterized
shading in 3-4 tones like a gritty screenprint, highlights left as bare white paper, palette of sepia, burnt umber
and iron grey with ember orange accents, ink splatter and speckled grain, 3:4 portrait
```

### 2.6 La forgia (retro della bottega) — per il sistema dei progetti

La forgia dove in futuro si porteranno i progetti e i materiali per costruire le armi con poteri (sistema in
discussione, non ancora nel gioco). Ho supposto che sia il retro della bottega di Orzabal: dimmi se la vuoi come
luogo separato. Fucina di pietra con mantice di cuoio, incudine al centro, secchio per la tempra con vapore,
pinze e martelli appesi; su un tavolo pergamene di progetti e lingotti di metalli lavorati in modo diverso.
Accento: metallo incandescente.

```
Interior of a dark stone forge room, a large brick furnace with a roaring fire and a big leather bellows, a heavy
anvil in the center with a glowing blade on it, a quenching trough sending up steam, tongs and hammers hanging on
the wall; on a side table, unrolled parchment weapon blueprints pinned by ingots of different finishes (tempered,
engraved, patterned damask steel). Heat haze, sparks, deep shadows. No people.
Palette: soot black, burnt umber, iron grey, accent of white-hot yellow and molten orange.
[BLOCCO DI STILE], 16:9
```

### 2.7 Pozzo di discesa — ingresso al sottosuolo

Il punto da cui il party scende nell'Atrio delle Vestigia (tasto 3). Ho supposto un vecchio pozzo di miniera
puntellato: castello di legno, argano, scala a pioli che sparisce nel buio; ai lati, blocchi di pietra lavorata
con incisioni astronomiche che non appartengono alla miniera, primo segno dell'osservatorio sotto.
Accento: verde rame delle incisioni.

```
A deep old mine shaft at the edge of town, timber headframe with a rope winch, a wooden ladder descending into
total darkness, a single lantern hanging on a hook; around the mouth, ancient carved stone blocks with faint
astronomical engravings (star charts, orbit rings) that clearly predate the mine, cold draft rising from below.
View from the rim looking down. Ominous, inviting.
Palette: slate grey, sepia wood, black depths, accent of dull verdigris on the engravings.
[BLOCCO DI STILE], 16:9
```

### 2.8 Altare del Labirinto Mutevole (in città)

L'altare dove si offrono gli Idoli e si entra nel Labirinto Mutevole (tasto 7, ramo del labirinto). Proposta:
una piccola cappella scavata, al centro un altare circolare con nicchie vuote per gli idoli, sul pavimento un
mosaico di corridoi che sembra spostarsi; dietro l'altare un arco di pietra che dà su un passaggio buio.
Accento: viola pallido della luce che filtra dalle fughe del mosaico.

```
A small underground shrine, a circular stone altar with empty carved niches for small idols, three squat stone
idols placed in some niches, a floor mosaic depicting a labyrinth whose lines seem to shift and blur, faint light
leaking from the cracks between the tiles; behind the altar a narrow stone archway opening onto a pitch-black
corridor. Mysterious, uneasy, ritual mood.
Palette: slate grey, sepia, black, accent of pale violet light from the mosaic cracks.
[BLOCCO DI STILE], 16:9
```

## 3. Il sottosuolo

Per tutti i luoghi sotto la città: pietra a lastre irregolari come la texture dei muri del gioco, soffitti bassi,
nessuna fonte di luce lontana. Possono servire come immagine di arrivo sul piano (al cambio di livello) o come
sfondo del caricamento.

### 3.1 Atrio delle Vestigia

Il primo piano sotto la città: un atrio circolare dell'osservatorio sepolto, quattro ali con le loro prove.
Sala a pianta tonda, pavimento con una rosa dei venti incisa, quattro archi verso le quattro ali; sopra, la
volta crollata lascia vedere ingranaggi di bronzo dell'osservatorio. Al centro un piedistallo vuoto per le
Vestigia. Accento: bronzo ossidato verde.

```
A circular underground hall of a buried ancient observatory, walls of irregular stacked dark slate and brown stone
slabs, a compass rose carved into the floor, four tall arches leading to four dark wings, an empty pedestal in the
center, the collapsed vaulted ceiling revealing huge corroded bronze gears and armillary rings; dust in the air,
torchlight. Eye-level view from the entrance stairs.
Palette: slate grey, burnt umber, black, accent of oxidized verdigris bronze.
[BLOCCO DI STILE], 16:9
```

#### Le quattro ali (facoltative, un'immagine per prova)

Stessa pietra e stesso accento dell'Atrio, cambia il simbolo in fondo al corridoio:

| Ala | Descrizione | Aggiunta al prompt |
| --- | --- | --- |
| Prova della Forza | corridoio con armi spezzate infisse nel muro, un'enorme porta di bronzo ammaccata | `a corridor with broken weapons driven into the walls, ending at a huge dented bronze door` |
| Prova dell'Astuzia | corridoio pieno di nicchie e serrature, pavimento a placche sospette | `a narrow corridor full of niches, keyholes and suspicious pressure plates, a hidden door barely visible` |
| Prova del Sapere | corridoio con lastre incise di formule e mappe stellari, lenti di bronzo | `a corridor lined with stone tablets of formulas and star maps, cracked bronze lenses on brackets` |
| Prova della Fede | corridoio con candele consumate e statue velate in ginocchio | `a corridor of burnt-down candles and veiled kneeling statues, a faint glow at the end` |

Per ognuna: `[aggiunta], underground ruins of a buried observatory, irregular dark stone slab walls, [BLOCCO DI STILE], 16:9`

### 3.2 Sacrario delle Vestigia

Il secondo piano del tempio, più antico e più profondo, dove stanno le Vestigia Antiche. Navata lunga con
sarcofagi aperti lungo i lati, nicchie con reliquiari di ottone e ossidiana, una sezione del pavimento che è
chiaramente una piattaforma girevole (la leva che ruota le sezioni). Più buio dell'Atrio.
Accento: oro spento dei reliquiari.

```
A long, deeper crypt-like nave beneath an ancient observatory, open stone sarcophagi lining both sides, wall niches
holding small brass and obsidian reliquary boxes, a square section of the floor that is clearly a rotating stone
platform with a heavy iron lever beside it, cobwebs and dust, darker and older than the halls above.
Walls of irregular stacked dark slate and brown stone slabs.
Palette: black, slate grey, sepia, accent of dull tarnished gold on the reliquaries.
[BLOCCO DI STILE], 16:9
```

### 3.3 Piano 1 — l'osservatorio sepolto

Il primo piano vero del dungeon, dove si incontra il Custode. Corridoi della miniera abbandonata che sfondano
nelle sale dell'osservatorio: puntelli di legno marciti accanto a pareti di pietra lavorata, binari dei carrelli
interrotti, strumenti astronomici rovesciati. Accento: verde acqua pallido dei funghi luminosi (lo stesso tono
della Falena).

```
An abandoned mine tunnel breaking through into the halls of a buried observatory, rotten timber props next to
finely cut ancient stone walls, broken mine-cart rails ending at a collapsed wall, toppled astronomical instruments
and a fallen brass telescope, puddles on the floor, clusters of faintly glowing fungi. Eye-level first-person
view down the corridor. Walls of irregular stacked dark slate and brown stone slabs.
Palette: slate grey, burnt umber, black, accent of pale aqua-green fungal glow.
[BLOCCO DI STILE], 16:9
```

### 3.4 Labirinto Mutevole

Il piano a parte che cambia a ogni ingresso. Corridoi di pietra che sembrano spostarsi: muri con fughe che
brillano, blocchi sospesi a metà di uno scorrimento, una prospettiva che non torna. Accento: lo stesso viola
pallido dell'altare, per legare i due luoghi.

```
A shifting stone labyrinth deep underground, corridors of irregular dark slate blocks, some wall blocks frozen
halfway through sliding out of place, faint violet light leaking through the seams, a corridor that bends in an
impossible way, dust trickling from moving stones. Eye-level first-person view at a junction. Unsettling.
Palette: black, slate grey, sepia, accent of pale violet glow.
[BLOCCO DI STILE], 16:9
```

## 4. Come usare questi prompt

1. Sostituisci `[BLOCCO DI STILE]` con il blocco della sezione 1.
2. Aggiungi il prompt negativo se il generatore lo accetta.
3. Genera prima la **veduta della città** (2.1): se lo stile convince, usala come immagine di riferimento
   (*image prompt* / *style reference*) per tutte le altre, così restano omogenee.
4. Per Orzabal (2.5) chiedi lo sfondo bianco: lo scontorniamo come i mostri.
5. Ogni immagine usata va in `CREDITS.md` con lo strumento e il riferimento alla voce di questo file.

## 5. Cosa è provvisorio

Le descrizioni dei luoghi sono mie proposte dove il gioco non dice ancora com'è fatto un posto: aspetto della
locanda, del tempio e dell'altare; il pozzo di discesa; la forgia come retro della bottega; l'aspetto di Orzabal;
il simbolo di ogni ala dell'Atrio. Il colore di accento scelto per ogni luogo è pure una mia proposta.
