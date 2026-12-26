"""Tileable material textures (numpy + CC0 Poly Haven concrete/rock).  -> $SCENERY_TMP/tex/<name>_{c,n,o}.webp"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_scenery_lib import *


def out(name, col, h=None, strength=1., rough=.7, metal=0., ao=None, size=512, nrm=None, q=80):
    n, m = col.shape[1], col.shape[0]
    f = lambda a: np.broadcast_to(np.asarray(a, np.float32), (m, n)).copy()
    orm = np.stack([f(1 if ao is None else ao), f(rough), f(metal)], -1)
    nn = normal_from_height(h, strength) if nrm is None else nrm
    np.savez(os.path.join(TEX, name + '.npz'), c=col.astype(np.float32), n=nn.astype(np.float32), o=orm)
    k = max(1, n // size)
    for s, a, qq in (('c', srgb(col) if k == 1 else srgb(resize(col, n // k, m // k)), q),
                     ('n', nn if k == 1 else resize(nn, n // k, m // k), q + 2), ('o', orm if k == 1 else resize(orm, n // k, m // k), q - 5)):
        save_webp(os.path.join(TEX, '%s_%s.webp' % (name, s)), a, qq)


def grid(n, m):
    return np.meshgrid((np.arange(n) + .5) / n, 1 - (np.arange(m) + .5) / m)   # u right, v up


def metal():   # white-ish paint: faint dirt, runs, tiny chips. 2 m tile
    n = 512
    a, b = fnoise(n, 2.2, 2, seed=1), fnoise(n, 1., 30, seed=2)
    run = fnoise(n, 1.6, 3, seed=3, sx=1, sy=9)
    chips = smooth(fnoise(n, 1.2, 10, seed=4), .8, .84) * smooth(a, .5, .6)
    d = .1 * smooth(a, .45, .8) + .16 * smooth(run, .55, .9)
    c = mix(np.array([.9, .9, .9]), np.array([.55, .47, .38]), d) * (.96 + .08 * b)[..., None]
    c = mix(c, np.array(hexl('7a5236')), chips * .8)
    out('metal', c, a * 3 + b * 1.2 - chips, 1.2, .42 + .25 * d * 3 + .2 * chips + .08 * (b - .5), 0., size=512, q=72)


def plaster():
    n = 512
    a, b, g = fnoise(n, 2.4, 2, seed=11), fnoise(n, 1.2, 20, seed=12), fnoise(n, .2, 60, seed=13)
    run = fnoise(n, 1.8, 2, seed=14, sx=1, sy=8)
    c = np.array([.86, .845, .81]) * (.93 + .1 * a + .05 * b)[..., None]
    c = mix(c, np.array([.55, .5, .42]), .3 * smooth(run, .55, .95))
    out('plaster', c, b * 5 + g * 2.5 + a * 4, 1., .86 + .08 * (b - .5), 0)


def ph(name, src, size=512, bright=1., desat=0., q=78):
    r = lambda s: read_img(os.path.join(RAW, 'tex/%s_%s.jpg' % (src, s)))[..., :3]
    c = lin(r('color')) * bright
    c = c * (1 - desat) + c.mean(-1, keepdims=True) * desat
    np.savez(os.path.join(TEX, name + '.npz'), c=c, n=r('normal'), o=r('arm'))
    for s, a in (('c', srgb(resize(np.clip(c, 0, 1), size, size))), ('n', resize(r('normal'), size, size)), ('o', resize(r('arm'), size, size))):
        save_webp(os.path.join(TEX, '%s_%s.webp' % (name, s)), a, q)


def concrete():
    ph('concrete', 'concrete_wall_003', desat=.3)


def rock():
    ph('rock', 'rock_face_03')


def rooftile():    # 4 m x 2.4 m, barrel tiles .25 x .4
    n, m = 1024, 614
    u, v = grid(n, m); nu, nv = 16, 6
    x = u * nu; y = v * nv
    ix = np.floor(x).astype(int); fy = y - np.floor(y); iy = np.floor(y).astype(int)
    fx = x - ix
    cover = np.abs(fx - .5) < .3                      # upper barrel
    bar = np.where(cover, np.sqrt(np.clip(1 - ((fx - .5) / .3) ** 2, 0, 1)) * .9 + .35,
                   .35 - .3 * np.sqrt(np.clip(1 - ((np.abs(fx - .5) - .5) / .2) ** 2, 0, 1)))
    rng = np.random.default_rng(5)
    rr = rng.random((nv, nu, 4))
    k = rr[iy % nv, (ix + (~cover & (fx > .5))) % nu]
    k = np.where(cover[..., None], k, np.roll(rr, 3, 0)[iy % nv, (ix + (fx > .5)) % nu])
    step = 1 - fy                                     # lower edge is raised
    h = bar * 26 + step * 13 + (k[..., 0] - .5) * 3
    nz = fnoise(n, 1.6, 6, seed=21, m=m); mo = fnoise(n, 2.2, 3, seed=22, m=m)
    base = np.array([hexl('b5623f'), hexl('a85436'), hexl('c67a52'), hexl('9b5a42'), hexl('b9744f')])
    c = base[(k[..., 1] * 4.99).astype(int)] * (.8 + .4 * k[..., 2:3])
    c = mix(c, np.array(hexl('8d7a63')), .45 * smooth(mo, .5, .85)) * (.85 + .3 * nz)[..., None]
    ao = np.clip(.42 + bar * .55, 0, 1) * (.55 + .45 * smooth(1 - fy, 0., .16)) 
    c = c * (.55 + .45 * ao)[..., None]
    out('rooftile', c, h + nz * 3, .55, .82 + .1 * (nz - .5), 0, ao, size=1024)


def corrugated():   # trapezoid steel sheet, vertical ribs, 4 m x 3 m, 16 ribs
    n, m = 1024, 512
    u, v = grid(n, m); f = (u * 16) % 1
    h = smooth(np.abs(f - .5), .14, .24)
    a = fnoise(n, 2.2, 2, seed=31, m=m); run = fnoise(n, 1.7, 3, seed=32, sx=1, sy=10, m=m)
    screws = ((np.abs(f - .5) < .05) & (np.abs((v * 3) % 1 - .5) < .02))
    dirt = .3 * smooth(run, .5, .95) + .12 * a
    c = mix(np.array([.8, .82, .83]), np.array([.36, .28, .2]), dirt)
    ao = 1 - .28 * (1 - h) * 1.
    out('corrugated', c * (.8 + .2 * ao)[..., None], h * 9 + a, .55, .45 + .3 * dirt, .1, ao, size=1024)


def wood():   # weathered timber, grain along V, 1 m x 2 m
    n = 256; m = 512
    a = fnoise(n, 1.4, 3, seed=41, sx=1, sy=14, m=m); b = fnoise(n, 2.2, 2, seed=42, m=m)
    crack = smooth(fnoise(n, 1.4, 5, seed=43, sx=1, sy=18, m=m), .72, .82)
    c = mix(np.array(hexl('6d5640')), np.array(hexl('a08c72')), smooth(a, .25, .8)) * (.75 + .5 * b)[..., None]
    c = mix(c, np.array(hexl('2c221a')), crack * .85)
    out('wood', c, a * 6 - crack * 7, 1., .85, 0, 1 - .5 * crack)


def bark():   # 1 m x 2 m furrowed bark
    n = 256; m = 512
    w = fnoise(n, 2., 2, seed=51, m=m)
    a = fnoise(n, 1.6, 4, 60, seed=52, sx=1, sy=3.2, m=m)
    b = fnoise(n, 1.1, 14, seed=53, sx=1, sy=1.6, m=m)
    r = 1 - np.abs(a - .5) * 5.   # ridged
    cr = smooth(r, .45, .95)
    c = mix(np.array(hexl('8b7a68')), np.array(hexl('3a2d24')), cr * .85) * (.65 + .7 * b)[..., None]
    c = mix(c, np.array(hexl('7d8060')), .35 * smooth(w, .55, .85))
    out('bark', c, -cr * 9 + b * 5, 1., .92, 0, 1 - .55 * cr)


def palmbark():    # stacked leaf-scar rings, 1 m x 1 m
    n = 256; m = 256
    u, v = grid(n, m); wob = fnoise(n, 2.2, 1, seed=61, m=m)
    y = v * 8 + (wob - .5) * .9; f = y - np.floor(y)
    fib = fnoise(n, 1.2, 4, seed=62, sx=1, sy=7, m=m)
    edge = smooth(f, .0, .18) * (1 - smooth(f, .78, 1.) * .8)
    c = mix(np.array(hexl('4c4034')), np.array(hexl('a3937c')), edge) * (.65 + .7 * fib)[..., None]
    out('palmbark', c, edge * 7 + f * 5 + fib * 4, 1., .92, 0, .55 + .45 * edge)


def cactus():    # u: 4 ribs, v 1 m ; skin, areoles with spines on the crests
    n = 512; m = 512
    u, v = grid(n, m); f = (u * 4) % 1; d = np.abs(f - .5) * 2   # 0 crest, 1 groove
    a = fnoise(n, 2., 3, seed=71); b = fnoise(n, 1., 24, seed=72)
    c = mix(np.array(hexl('6f8a4e')), np.array(hexl('3f5c36')), smooth(d, .1, .95)) * (.82 + .36 * a)[..., None]
    c = mix(c, np.array(hexl('a39a6a')), .35 * smooth(a, .62, .85) + .12 * (b > .6))
    y = v * 18; g = np.abs(y - np.floor(y) - .5) * 2
    spot = smooth(np.hypot(d * 4.2, (g) * 1.5), .85, .4)
    rng = np.random.default_rng(7); sp = np.zeros((m, n), np.float32)
    for i in range(4):
        for j in range(18):
            for s in range(13):
                an = rng.uniform(0, 2 * pi); L = rng.uniform(12, 24)
                for t in np.linspace(0, 1, 30):
                    sp[int((j + .5) / 18 * m + math.sin(an) * L * t * .8) % m, int((i + .5) / 4 * n + math.cos(an) * L * t) % n] = 1
    sp = np.clip(sp + .35 * (np.roll(sp, 1, 1) + np.roll(sp, 1, 0)), 0, 1)
    c = mix(c, np.array(hexl('b9a98a')), spot * .8); c = mix(c, np.array(hexl('e2d6b6')), sp * .75)
    out('cactus', c, spot * 5 + sp * 4 + b * 2, 1., .72 + .1 * a, 0, 1 - .25 * smooth(d, .4, 1))


def rubber():
    n = 256
    a, b = fnoise(n, 1.8, 2, seed=81), fnoise(n, .8, 16, seed=82)
    c = mix(np.array([.026, .026, .028]), np.array([.12, .105, .085]), smooth(a, .45, .9) * .6) * (.8 + .4 * b)[..., None]
    out('rubber', c, b * .5, 1., .82, 0)


for a in (args() or ['metal', 'plaster', 'concrete', 'rock', 'rooftile', 'corrugated', 'wood', 'bark', 'palmbark', 'cactus', 'rubber']):
    globals()[a]()
