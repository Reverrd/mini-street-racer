# Shrinks the downloaded Poly Haven (CC0) skies and surfaces into the game's texture folders.
#   python3 tools/make_textures.py <folder with sky/*.hdr and tex/*.jpg>
import numpy as np, subprocess, sys, os
FF = os.environ.get('FFMPEG', 'ffmpeg')
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public/assets/textures')

def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); _, h, _, w = b[i:j].split(); h, w = int(h), int(w); d = np.frombuffer(b, np.uint8, offset=j + 1); o = 0
    img = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        assert d[o] == 2 and d[o+1] == 2; o += 4
        for c in range(4):
            x = 0; row = img[y, :, c]
            while x < w:
                n = int(d[o])
                if n > 128: n -= 128; row[x:x+n] = d[o+1]; o += 2
                else: row[x:x+n] = d[o+1:o+1+n]; o += 1 + n
                x += n
    return img[..., :3].astype(np.float32) * np.exp2(img[..., 3:].astype(np.float32) - 136)

# name: source, exposure so the middle of the sky sits where the scene wants it
SKIES = {'harbour': ('belfast_sunset_puresky', .20), 'city': ('qwantani_night_puresky', .022), 'pass': ('kloppenheim_02_puresky', .035), 'desert': ('qwantani_dusk_2_puresky', .17), 'coast': ('kloppenheim_06_puresky', .34)}
for name, (src, target) in SKIES.items():
    a = read_hdr(f'{SRC}/sky/{src}.hdr'); h, w, _ = a.shape; lum = a @ np.array([.2126, .7152, .0722], np.float32)
    s = lum.reshape(h // 8, 8, w // 8, 8).mean((1, 3)); s[h // 16 + 4:] = 0; y, x = np.unravel_index(s.argmax(), s.shape)
    az = ((x + .5) / (w / 8) - .5) * 360; el = (.5 - (y + .5) / (h / 8)) * 180
    up = lum[:h // 2]; e = target / np.percentile(up, 75); c = a * e; c = np.where(c > .35, .35 + .65 * (1 - np.exp(-(c - .35) / 2.2)), c)
    srgb = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055); raw = (np.clip(srgb, 0, 1) * 255 + .5).astype(np.uint8).tobytes()
    subprocess.run([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}', '-i', '-', '-c:v', 'libwebp', '-quality', '86', f'{OUT}/environment/sky-{name}.webp'], input=raw, check=True)
    print(name, src, 'brightest az %.0f el %.0f' % (az, el), 'peak/75pct %.0f' % (s.max() / np.percentile(up, 75)))

if '--skies' in sys.argv: sys.exit()
TEX = {'roads/asphalt': 'asphalt_02', 'environment/concrete': 'concrete_wall_003', 'environment/grass': 'leafy_grass', 'environment/forest': 'forrest_ground_01', 'environment/gravel': 'sandy_gravel_02', 'environment/rock': 'rock_face_03', 'environment/sand': 'coast_sand_01'}
for out, src in TEX.items():
    for k, q in (('color', 78), ('normal', 82), ('arm', 70)):
        subprocess.run([FF, '-v', 'error', '-y', '-i', f'{SRC}/tex/{src}_{k}.jpg', '-c:v', 'libwebp', '-quality', str(q), f'{OUT}/{out}-{"orm" if k == "arm" else k}.webp'], check=True)
