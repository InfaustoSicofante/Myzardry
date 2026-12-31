# Prepara la grafica di とり夫 per il gioco: texture JPEG e originali dei mostri.
import sys, os
from PIL import Image, ImageOps
SRC = sys.argv[1]; OUT = sys.argv[2]
ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art', 'mostri')
D = os.path.join(SRC, 'Dungeonùpëµæ£ ver08')
M = os.path.join(SRC, '01 Monster basic v21/01 Monster basic v21/Identified Monster Ver.21')
os.makedirs(OUT + '/tex', exist_ok=True); os.makedirs(ART, exist_ok=True)

def tex(path, name, size=512):
    im = Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)
    im.save(f'{OUT}/tex/{name}.jpg', quality=86)

tex(f'{D}/WallâOâë/wall30.png', 'wall')
tex(f'{D}/FloorâOâë/floor10-a É╬Å░.png', 'floor')
tex(f'{D}/FloorâOâë/floor07-a Ænû╩.png', 'ceiling')
# porta: ritaglia sull'area opaca
door = Image.open(f'{D}/DoorâOâë/door01-a.png').convert('RGBA')
door = door.crop(door.getchannel('A').getbbox())
door.convert('RGB').resize((256, 512), Image.LANCZOS).save(f'{OUT}/tex/door.jpg', quality=88)

# Mostri: qui si prepara solo l'originale su fondo nero in art/mostri. La sagoma si ricava nell'editor dei mostri
# (npm run mostri), che riempie il corpo: togliere il nero dai bordi lasciava i mostri bucati e semitrasparenti.
def sprite(file, name, hue=None, tint=None):
    im = Image.open(f'{M}/{file}').convert('RGB')
    im = im.resize((512, 512), Image.LANCZOS)
    if hue is not None:
        h, s, v = im.convert('HSV').split()
        h = h.point(lambda x: (x + hue) % 256)
        im = Image.merge('HSV', (h, s, v)).convert('RGB')
    if tint is not None:
        g = ImageOps.grayscale(im)
        im = Image.blend(im, ImageOps.colorize(g, (0, 0, 0), tint), 0.65)
    box = im.convert('L').point(lambda v: 255 if v > 20 else 0).getbbox()
    im.crop(box).save(f'{ART}/{name}.jpg', quality=93, subsampling=0)

sprite('Rune Beetle.jpg', 'guscio', hue=72)      # carapace da viola a brace
sprite('Ghoul.jpg', 'minatore', tint=(170, 190, 140))
sprite('Dream Flutter.jpg', 'falena')
sprite('Hell Hound.jpg', 'mastino', tint=(170, 165, 155))
sprite('Iron Golem.jpg', 'custode', tint=(230, 180, 90))
print('ok')
