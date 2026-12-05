# Prepara la grafica di とり夫 per il gioco: texture JPEG e sprite PNG con sfondo trasparente.
import sys, os
from PIL import Image, ImageFilter, ImageOps, ImageChops
SRC = sys.argv[1]; OUT = sys.argv[2]
D = os.path.join(SRC, 'Dungeonùpëµæ£ ver08')
M = os.path.join(SRC, '01 Monster basic v21/01 Monster basic v21/Identified Monster Ver.21')
os.makedirs(OUT + '/tex', exist_ok=True); os.makedirs(OUT + '/mon', exist_ok=True)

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

def sprite(file, name, hue=None, tint=None):
    im = Image.open(f'{M}/{file}').convert('RGB')
    im = im.resize((512, 512), Image.LANCZOS)
    # sfondo nero -> trasparente: riempimento dai bordi sui pixel quasi neri
    gray = im.convert('L')
    mask = gray.point(lambda v: 255 if v < 18 else 0)
    bg = Image.new('L', im.size, 0)
    from PIL import ImageDraw
    seed = mask.copy()
    ImageDraw.floodfill(seed, (0, 0), 128, thresh=0)
    for p in [(511, 0), (0, 511), (511, 511)]:
        ImageDraw.floodfill(seed, p, 128, thresh=0)
    outside = seed.point(lambda v: 255 if v == 128 else 0)
    alpha = ImageOps.invert(outside).filter(ImageFilter.GaussianBlur(1.2))
    # bordo morbido: i pixel scuri vicino allo sfondo sfumano
    soft = gray.point(lambda v: min(255, v * 6))
    alpha = ImageChops.lighter(ImageChops.multiply(alpha, soft), ImageChops.subtract(alpha, outside.filter(ImageFilter.MaxFilter(9))))
    if hue is not None:
        h, s, v = im.convert('HSV').split()
        h = h.point(lambda x: (x + hue) % 256)
        im = Image.merge('HSV', (h, s, v)).convert('RGB')
    if tint is not None:
        g = ImageOps.grayscale(im)
        im = Image.blend(im, ImageOps.colorize(g, (0, 0, 0), tint), 0.65)
    rgba = im.convert('RGBA'); rgba.putalpha(alpha)
    rgba.crop(alpha.point(lambda v: 255 if v > 20 else 0).getbbox()).save(f'{OUT}/mon/{name}.png', optimize=True)

sprite('Rune Beetle.jpg', 'guscio', hue=72)      # carapace da viola a brace
sprite('Ghoul.jpg', 'minatore', tint=(170, 190, 140))
sprite('Dream Flutter.jpg', 'falena')
sprite('Hell Hound.jpg', 'mastino', tint=(170, 165, 155))
sprite('Iron Golem.jpg', 'custode', tint=(230, 180, 90))
print('ok')
