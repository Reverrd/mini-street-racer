"""Buildings with banded texture atlases.  Usage: -- atlas warehouse villa-a villa-b roadhouse"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_scenery_lib import *
from make_scenery_props import std, light, darkglass, ship, T

# band: name -> (v0, v1 in atlas from the bottom, metres per u tile, metres of band height)
VILLA = {'tile': (.5, 1., 4., 2.4), 'plaster': (0, .5, 4., 3.)}
SHED = {'corr': (.5, 1., 4., 3.), 'conc': (.25, .5, 4., 2.), 'plas': (0, .25, 4., 2.)}
IRON, TRIM = (.07, .075, .08), (.95, .93, .9)


def atlas():
    def band(names, out):
        for k in 'cno':
            rows = []
            for n, h in names:
                a = np.load(os.path.join(TEX, n + '.npz'))[k]
                if a.shape[1] < 1024:
                    a = np.tile(a, (1, 1024 // a.shape[1], 1))
                rows.append(resize(a[:, :1024], 1024, h))
            a = np.concatenate(rows, 0)
            if k == 'n' and out == 'villa':
                a = resize(a, 512, 512)
            save_webp(T(out, k), srgb(np.clip(a, 0, 1)) if k == 'c' else a, {'c': 80, 'n': 80, 'o': 72}[k])
            print(out, k, os.path.getsize(T(out, k)) // 1024)
    band((('rooftile', 512), ('plaster', 512)), 'villa')
    band((('corrugated', 512), ('concrete', 256), ('plaster', 256)), 'shed')


class Bld(MB):
    """Material 0 is the band atlas, 1 glass, 2 light."""

    def __init__(self, bands, first, lod):
        super().__init__()
        self.bands, self.band, self.lod = bands, first, lod
        self.noao = {1, 2}

    def face(self, pts, mat=0, col=(1, 1, 1), uv=None, nrm=None):
        if mat:
            uv = uv or [(0, 0)] * len(pts)
        elif uv is None:
            pts = [V(q) for q in pts]
            n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
            if abs(n.z) > .995:
                g = [(q.x, q.y) for q in pts]
            else:
                u = V((0, 0, 1)).cross(n).normalized(); w = n.cross(u)
                g = [(q.dot(u), q.dot(w)) for q in pts]
            uv = self.buv(g)
        super().face(pts, mat=mat, col=col, uv=uv, nrm=nrm)

    def buv(self, g):
        b0, b1, mu, mv = self.bands[self.band]; pad = .004
        lo, hi = min(q[1] for q in g), max(q[1] for q in g)
        base = math.floor(lo / mv + 1e-4) * mv
        if hi - base > mv * 1.001:
            base = lo
        k = 1 / max(mv, hi - base)
        return [(q[0] / mu, b0 + pad + (b1 - b0 - 2 * pad) * min(1, max(0, (q[1] - base) * k))) for q in g]

    def reuv(self, i):
        for f in range(i, len(self.p)):
            self.uv[f] = self.buv([(p.x + p.y, p.z) for p in self.p[f]])

    def lathe(self, *a, **k):
        i = len(self.p); super().lathe(*a, **k); self.reuv(i)

    def tube(self, *a, **k):
        i = len(self.p); super().tube(*a, **k); self.reuv(i)

    # ---- walls in a local frame: x right, z up, outside = -y
    def at(self, x, y, z, side):
        self.M = Matrix.Translation((x, y, z)) @ Matrix.Rotation({'S': 0, 'E': pi / 2, 'N': pi, 'W': -pi / 2}[side], 4, 'Z')

    def pane(self, o, y, mat=1, col=(1, 1, 1)):
        x0, z0, x1, z1 = o
        self.quad((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), mat=mat, col=col)

    def bx(self, x0, x1, z0, z1, y0, y1, col, skip='Y'):
        self.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), 0, col, skip)

    def wall(self, w, h, holes=(), col=(1, 1, 1), base=0.):
        mv = self.bands[self.band][3]
        zs = {base, h} | {q for o in holes for q in (o[1], o[3]) if q > base} | {mv * i for i in range(1, 9) if base < mv * i < h}
        zs = sorted(zs)
        for z0, z1 in zip(zs, zs[1:]):
            x = 0
            for a, b in sorted((o[0], o[2]) for o in holes if o[1] < z1 - 1e-4 and o[3] > z0 + 1e-4) + [(w, w)]:
                n = max(1, round((a - x) / 6)) if a - x > 1e-3 else 0
                for i in range(n):
                    self.pane((x + (a - x) * i / n, z0, x + (a - x) * (i + 1) / n, z1), 0, 0, col)
                x = b

    def reveal(self, o, d, col):
        x0, z0, x1, z1 = o
        for a, b in (((x0, z0), (x0, z1)), ((x1, z1), (x1, z0)), ((x0, z1), (x1, z1)), ((x1, z0), (x0, z0))):
            self.quad((a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], d, b[1]), (a[0], d, a[1]), col=col)

    def window(self, o, wallc, col=(.85, .84, .8), d=.2, cols=2, lit=False, sill=True, shut=None, t=.065):
        x0, z0, x1, z1 = o
        self.reveal(o, d, wallc); self.pane(o, d, 2 if lit else 1)
        for a in ((x0, z0, x0 + t, z1), (x1 - t, z0, x1, z1), (x0 + t, z0, x1 - t, z0 + t), (x0 + t, z1 - t, x1 - t, z1)):
            self.pane(a, d - .035, 0, col)
        for i in range(1, cols):
            x = x0 + (x1 - x0) * i / cols
            self.bx(x - t / 2, x + t / 2, z0 + t, z1 - t, d - .045, d, col, 'YzZ')
        if sill:
            self.bx(x0 - .1, x1 + .1, z0 - .08, z0, -.09, .12, (.9, .88, .84))
        if shut:
            w = (x1 - x0) / 2 * .98
            for a in (x0 - w - .03, x1 + .03):
                self.bx(a, a + w, z0, z1, -.065, 0, shut)
                for i in range(5):                                  # louvre groups
                    zz = z0 + .09 + (z1 - z0 - .18) * i / 5; hh = (z1 - z0 - .18) / 5 * .84
                    self.quad((a + .06, -.07, zz), (a + w - .06, -.07, zz), (a + w - .06, -.09, zz + hh), (a + .06, -.09, zz + hh),
                              col=tuple(q * .78 for q in shut), nrm=V((0, -1, -.4)).normalized())

    def block(self, x0, x1, y0, y1, h, opens, col=(1, 1, 1), z=0.):
        """Four walls; opens = {side: [(x, z, w, h, options)]}, x from the left end seen from outside."""
        for s, ox, oy, w in (('S', x0, y0, x1 - x0), ('E', x1, y0, y1 - y0), ('N', x1, y1, x1 - x0), ('W', x0, y1, y1 - y0)):
            self.at(ox, oy, z, s); q = opens.get(s, ())
            hs = [(o[0], o[1], o[0] + o[2], o[1] + o[3]) for o in q]
            self.wall(w, h, () if self.lod else hs, col)
            for o, k in zip(hs, q):
                if self.lod:
                    self.pane(o, -.03, 2 if k[4].get('lit') else 1)
                else:
                    self.window(o, col, **k[4])
        self.M = Matrix()

    # ---- roofs
    def slope(self, a, b, c, d, th=.12):
        """Tiled plane: a-b eave left to right seen from outside, d-c ridge."""
        a, b, c, d = map(V, (a, b, c, d)); u = (b - a).normalized()
        n = (b - a).cross((c + d) / 2 - a).normalized(); w = n.cross(u)
        L = (c - a).dot(w); mv = self.bands['tile'][3]; k = 1 if self.lod else max(1, math.ceil(L / mv - .05))
        b0, b1, mu, _ = self.bands['tile']; pad = .004
        for i in range(k):
            t0, t1 = i / k, (i + 1) / k
            q = [a.lerp(d, t0), b.lerp(c, t0), b.lerp(c, t1), a.lerp(d, t1)]
            hh = min(1., L / k / mv)
            uv = [(p.dot(u) / mu, b0 + pad + (b1 - b0 - 2 * pad) * (hh if j > 1 else 0)) for j, p in enumerate(q)]
            if (q[2] - q[3]).length < .01:
                q, uv = q[:3], uv[:3]
            self.face(q, 0, uv=uv)
        if not self.lod:
            z = V((0, 0, th)); self.quad(a - z, b - z, b, a, col=(.55, .3, .2))
            q = [b - z, a - z, d - z, c - z]
            self.face(q if (c - d).length > .01 else q[:3], 0, (.62, .5, .4))

    def ridge(self, a, b):
        if not self.lod:
            self.tube([a, b], .13, 6, col=(.72, .4, .28), cap0=True, cap1=True)

    def hip(self, x0, x1, y0, y1, z, rise, over=.45):
        x0 -= over; x1 += over; y0 -= over; y1 += over; h = min(x1 - x0, y1 - y0) / 2
        A, B, C, D = V((x0, y0, z)), V((x1, y0, z)), V((x1, y1, z)), V((x0, y1, z))
        if x1 - x0 >= y1 - y0:
            p, q = V((x0 + h, y0 + h, z + rise)), V((x1 - h, y0 + h, z + rise)); E = ((A, B, q, p), (B, C, q, q), (C, D, p, q), (D, A, p, p)); R = ((A, p), (D, p), (B, q), (C, q))
        else:
            p, q = V((x0 + h, y0 + h, z + rise)), V((x0 + h, y1 - h, z + rise)); E = ((A, B, p, p), (B, C, q, p), (C, D, q, q), (D, A, p, q)); R = ((A, p), (B, p), (C, q), (D, q))
        for e in E:
            self.slope(*e)
        for a, b in R:
            self.ridge(a, b)
        if (p - q).length > .05:
            self.ridge(p, q)

    def gable(self, x0, x1, y0, y1, z, rise, wallc, over=.4):
        ym = (y0 + y1) / 2; k = rise / ((y1 - y0) / 2); X0, X1 = x0 - .25, x1 + .25; zo, zr = z - over * k + .1, z + rise + .1
        self.slope((X0, y0 - over, zo), (X1, y0 - over, zo), (X1, ym, zr), (X0, ym, zr))
        self.slope((X1, y1 + over, zo), (X0, y1 + over, zo), (X0, ym, zr), (X1, ym, zr))
        self.ridge((X0, ym, zr), (X1, ym, zr))
        self.face([(x1, y0, z), (x1, y1, z), (x1, ym, z + rise)], 0, wallc)
        self.face([(x0, y1, z), (x0, y0, z), (x0, ym, z + rise)], 0, wallc)

    def rail(self, pts, z, h=.95, gap=.26, solid=None):
        for a, b in zip(pts, pts[1:]):
            a, b = V((*a, z)), V((*b, z)); up = lambda t: V((0, 0, t))
            if solid:
                self.beam(a + up(h / 2), b + up(h / 2), .14, h, col=solid); self.beam(a + up(h + .03), b + up(h + .03), .22, .07, col=(.86, .8, .72)); continue
            self.beam(a + up(h), b + up(h), .05, .05, col=IRON, caps=False); self.beam(a + up(.1), b + up(.1), .03, .03, col=IRON, caps=False)
            n = max(1, round((b - a).length / gap)); d = (b - a).normalized() * .013
            for i in range(n + 1):
                p = a.lerp(b, i / n)
                self.quad(p - d, p + d, p + d + up(h), p - d + up(h), col=IRON); self.quad(p + d, p - d, p - d + up(h), p + d + up(h), col=IRON)

    def plant(self, x, y, z, s, ph=0.):
        s *= 2
        self.lathe([(.17 * s, 0), (.23 * s, .42 * s), (0, .4 * s)], 6, (x, y, z), col=hexl('a65f40'), sharp=20)
        self.lathe([(0, .38 * s), (.34 * s, .62 * s), (.3 * s, .95 * s), (0, 1.2 * s)], 6, (x, y, z), col=hexl('46602f'), sharp=80, phase=ph)


def mats(name, emit=(1, .74, .45), base=(.09, .11, .12)):
    return {0: std('walls', name), 1: darkglass(), 2: light(emit=emit, base=base)}


def f(x, z, w, h, **k):
    return (x, z, w, h, k)


def villa_a():
    """Two storey block with a single storey wing, balcony, hipped terracotta roofs."""
    reset(); L = []; wc = (1, 1, 1); sh = hexl('35607a'); st = (.74, .66, .56)
    for lod in (0, 1):
        b = Bld(VILLA, 'plaster', lod); K = dict(shut=sh)
        S = [f(1.2, .95, 1.1, 1.35, **K), f(7.7, .95, 1.1, 1.35, lit=1, **K), f(3.9, .12, 2.1, 2.3, cols=3, sill=False),
             f(1.2, 4., 1.1, 1.35, lit=1, **K), f(4.1, 3.12, 1.7, 2.25, sill=False, **K), f(7.7, 4., 1.1, 1.35, **K)]
        E = [f(1.3, .95, 1.1, 1.35, **K), f(5.2, .95, 1.1, 1.35, **K), f(1.3, 4., 1.1, 1.35, lit=1, **K), f(5.2, 4., 1.1, 1.35, **K)]
        N = [f(1.4, 1., 1.1, 1.2), f(4.6, .1, 1., 2.15, cols=1, sill=False), f(7.4, 1., 1.1, 1.2, lit=1), f(1.4, 4., 1.1, 1.3), f(4.4, 4., 1.1, 1.3), f(7.4, 4., 1.1, 1.3)]
        b.block(-2, 8, -4, 4, 6., dict(S=S, E=E, N=N, W=[f(3.2, 4.4, 1., 1.1)]), wc)
        b.block(-8, -2, -2.4, 3.4, 3.1, dict(S=[f(1.2, .95, 1.4, 1.35, lit=1, **K), f(4.2, .95, 1., 1.35)], W=[f(2.2, 1., 1.2, 1.25, **K)], N=[f(2.4, 1.1, 1.2, 1.1)]), wc)
        b.hip(-2, 8, -4, 4, 6.12, 1.75); b.hip(-8, -2.45, -2.4, 3.4, 3.2, 1.25)
        if lod:
            b.box((3, -4.75, 2.95), (5.6, 1.5, .2), 0, wc, 'Y'); b.box((3, -5.45, 3.5), (5.6, .06, .9), 0, (.4, .4, .4), 'zxX')
        else:
            b.box((3, 0, 6.02), (10.5, 8.5, .16), 0, TRIM, 'Z'); b.box((-5.1, .5, 3.12), (6.3, 6.3, .14), 0, TRIM, 'Z')
            for x0, x1, y in ((-2, 1.9, -4), (4, 8, -4), (-8, -2, -2.4)):
                b.box(((x0 + x1) / 2, y - .03, .2), (x1 - x0, .06, .4), 0, (.62, .57, .5), 'Yz')
            b.box((3, -4.8, 2.98), (5.6, 1.6, .18), 0, TRIM, 'Y'); b.rail([(.28, -4), (.28, -5.52), (5.72, -5.52), (5.72, -4)], 3.07)
            for x in (.5, 5.5):
                b.box((x, -5.35, 1.45), (.3, .3, 2.9), 0, wc, 'zZ'); b.box((x, -5.35, .12), (.42, .42, .24), 0, (.8, .75, .68), 'z'); b.box((x, -5.35, 2.82), (.42, .42, .14), 0, TRIM)
            b.box((3, -4.9, .05), (6.4, 1.8, .1), 0, st, 'z'); b.box((3, -5.95, .03), (2.6, .4, .06), 0, st, 'z')
            b.box((5.8, 1.6, 7.6), (.8, .8, 1.8), 0, wc, 'z'); b.box((5.8, 1.6, 8.55), (1., 1., .12), 0, (.72, .42, .3)); b.box((5.8, 1.6, 8.72), (.6, .6, .25), 0, (.3, .2, .16), 'z')
            for x in (1.55, 4.35):
                b.box((x, -4.1, 2.2), (.14, .2, .28), 2)
            b.beam((7.85, -4.07, 0), (7.85, -4.07, 5.95), .09, .09, col=(.5, .42, .36), caps=False)
            for x, y, z, s in ((-.1, -4.6, .1, .5), (6.1, -4.5, .1, .5), (-6.9, -2.9, 0, .45), (7.4, -4.45, 0, .4)):
                b.plant(x, y, z, s, x)
        print('villa-a', lod, b.tris()); L.append(('lod%d' % lod, b))
    ship('villa-a', L, mats('villa'), BLD, ao=1.6, floor=.4)


def loggia(b, x0, x1, yf, H, wc):
    """Arcade wall in front of a facade, two round arches."""
    n, seg, ow, ph, th = 2, 8, 2.1, 1.55, .35; w = x1 - x0; pw = (w - n * ow) / (n + 1); R = ow / 2
    b.at(x0, yf, 0, 'S')
    for back in (0, 1):
        def q4(*p):
            p = [V((u, th * back, z)) for u, z in p]; b.face(p[::-1] if back else p, 0, wc)
        for i in range(n + 1):
            a = i * (pw + ow); q4((a, 0), (a + pw, 0), (a + pw, H), (a, H))
        for i in range(n):
            a = pw + i * (pw + ow); c = a + R
            for j in range(seg):
                t0, t1 = pi - pi * j / seg, pi - pi * (j + 1) / seg
                u0, u1, z0, z1 = c + R * math.cos(t0), c + R * math.cos(t1), ph + R * .95 * math.sin(t0), ph + R * .95 * math.sin(t1)
                q4((u0, z0), (u1, z1), (u1, H), (u0, H))
                if not back:
                    b.quad((u0, 0, z0), (u0, th, z0), (u1, th, z1), (u1, 0, z1), col=wc)
            if not back:
                b.quad((a, 0, 0), (a, th, 0), (a, th, ph), (a, 0, ph), col=wc); b.quad((a + ow, th, 0), (a + ow, 0, 0), (a + ow, 0, ph), (a + ow, th, ph), col=wc)
    b.quad((w, 0, 0), (w, th, 0), (w, th, H), (w, 0, H), col=wc); b.quad((0, th, 0), (0, 0, 0), (0, 0, H), (0, th, H), col=wc)
    b.M = Matrix()


def villa_b():
    """Stepped coastal house: tower room, arched loggia, roof terrace with pergola, outside stair."""
    reset(); L = []; wc = (1., .985, .955); sh = hexl('55735c'); st = (.8, .73, .63); wd = hexl('8a6848'); K = dict(shut=sh)
    for lod in (0, 1):
        b = Bld(VILLA, 'plaster', lod); d1 = dict(cols=1, sill=False)
        b.block(-6.5, 5.5, -3.5, 4.5, 3.2, dict(
            S=[f(.9, .95, 1.1, 1.3, **K), f(3.9, .12, 1.0, 2.2, **d1), f(7., .3, 1.7, 2.2, lit=1, sill=False), f(9.7, .3, 1.7, 2.2, sill=False)],
            E=[f(5.6, .95, 1.1, 1.3, lit=1, **K)], N=[f(1.5, 1.2, 1.2, 1.1), f(5, 1.2, 1.2, 1.1), f(9, .1, 1., 2.1, **d1)],
            W=[f(1.6, 1., 1., 1.25, **K), f(5., 1., 1., 1.25, **K)]), wc)
        b.block(-6.5, -.2, -3.5, 4.5, 3., dict(
            S=[f(1., .9, 1.1, 1.35, lit=1, **K), f(4., .9, 1.1, 1.35, **K)], E=[f(1.7, .1, 1.7, 2.2, sill=False), f(5.4, .95, 1.1, 1.3, lit=1, **K)],
            N=[f(1.6, .95, 1.1, 1.3), f(4, .95, 1.1, 1.3)], W=[f(1.6, .95, 1., 1.3, **K), f(5., .95, 1., 1.3, **K)]), wc, z=3.2)
        w1 = dict(cols=1)
        b.block(-6.35, -3.3, 1.35, 4.35, 2.4, dict(S=[f(1.05, 1.05, .9, 1., **w1)], E=[f(1.05, 1.05, .9, 1., lit=1, **w1)], W=[f(1.05, 1.05, .9, 1., **w1)]), wc, z=6.2)
        b.gable(-6.5, -.2, -3.5, 4.5, 6.2, 1.35, wc); b.hip(-6.35, -3.3, 1.35, 4.35, 8.6, 1.1, .32)
        b.quad((-.2, -3.5, 3.22), (5.5, -3.5, 3.22), (5.5, 4.5, 3.22), (-.2, 4.5, 3.22), col=(.66, .42, .32))
        if lod:
            b.box((2.65, -3.43, 3.7), (5.7, .14, 1.), 0, wc, 'zxX'); b.box((5.43, .5, 3.7), (.14, 8, 1.), 0, wc, 'zyY')
            b.box((2.58, -5.4, 2.7), (5.85, .35, .6), 0, wc, ''); b.slope((-.55, -5.95, 2.92), (5.75, -5.95, 2.92), (5.75, -3.45, 3.62), (-.55, -3.45, 3.62))
            for x in (.3, 2.57, 4.9):
                b.box((x, -5.4, 1.2), (.6, .35, 2.4), 0, wc, 'zZY')
        else:
            b.rail([(-.2, -3.43), (5.43, -3.43), (5.43, 1.), ], 3.2, 1.0, solid=wc); b.rail([(5.43, 2.3), (5.43, 4.43), (-.2, 4.43)], 3.2, 1., solid=wc)
            loggia(b, -.35, 5.5, -5.6, 3.05, wc)
            b.slope((-.55, -5.95, 2.92), (5.75, -5.95, 2.92), (5.75, -3.45, 3.62), (-.55, -3.45, 3.62)); b.box((2.575, -4.6, .06), (5.85, 2.2, .12), 0, st, 'z')
            for x in (1.1, 5.0):
                for y in (.6, 3.9):
                    b.box((x, y, 4.45), (.13, .13, 2.5), 0, wd, 'zZ')
            for y in (.6, 3.9):
                b.box((3.05, y, 5.75), (4.7, .1, .16), 0, wd)
            for i in range(8):
                b.box((1. + i * .585, 2.25, 5.88), (.07, 4.1, .12), 0, wd)
            for i in range(11):                                    # stair up the east side to the terrace
                h = 3.2 * (i + 1) / 12; b.box((6.05, -2.35 + .3 * i, h / 2), (1.1, .3, h), 0, wc, 'zYx')
            b.box((6.05, 1.65, 1.6), (1.1, 1.4, 3.2), 0, wc, 'zx')
            P = [(6.56, -2.45, .3), (6.56, .8, 3.2), (6.56, 2.3, 3.2)]
            for p, q in zip(P, P[1:]):
                b.beam((p[0], p[1], p[2] + .9), (q[0], q[1], q[2] + .9), .05, .05, col=IRON)
            for y in (-2.45, -1.35, -.25, .8, 1.55, 2.3):
                z = .3 + min(2.9, max(0, (y + 2.45) / 3.25 * 2.9)); b.box((6.56, y, z + .45), (.04, .04, .9), 0, IRON, 'zZ')
            b.box((-1.8, 2.9, 7.6), (.7, .7, 1.7), 0, wc, 'z'); b.box((-1.8, 2.9, 8.5), (.9, .9, .12), 0, (.72, .42, .3))
            b.box((-3.1, -3.57, 2.1), (.14, .16, .28), 2); b.box((-2.1, -3.85, .06), (1.8, .7, .12), 0, st, 'z')
            for x, y, z, s in ((-3.3, -3.95, 0, .42), (-.9, -3.95, 0, .42), (1.6, -2.7, 3.22, .4), (4.6, -2.7, 3.22, .45), (6.2, -4.4, 0, .5)):
                b.plant(x, y, z, s, x)
        print('villa-b', lod, b.tris()); L.append(('lod%d' % lod, b))
    ship('villa-b', L, mats('villa'), BLD, ao=1.6, floor=.4)


def warehouse():
    """26 x 14 m plan, 9 m to the ridge; the long side with the doors faces the front."""
    reset(); L = []; X, Y, H, RZ = 13, 7, 7., 8.7; c = (.62, .74, .8); tr = (.3, .36, .4); gy = (.5, .5, .5); base = 1.1; yel = hexl('d9a514')
    for lod in (0, 1):
        b = Bld(SHED, 'corr', lod)
        for s, ox, oy, w in (('S', -X, -Y, 2 * X), ('E', X, -Y, 2 * Y), ('N', X, Y, 2 * X), ('W', -X, Y, 2 * Y)):
            b.at(ox, oy, 0, s); n = 6 if w > 20 else 3
            st = [(w / n * i + .5, 5.5, w / n * (i + 1) - .5, 6.3) for i in range(n)]
            dr = {'S': [(3.2, 0, 7.8, 4.9), (11.9, 0, 13., 2.2), (18.2, 0, 22.8, 4.9)], 'E': [(5, 0, 9, 4.4)]}.get(s, [])
            b.band = 'corr'
            b.face([(0, 0, H), (w, 0, H), (w / 2, 0, RZ)], 0, c) if s in 'EW' else None
            if lod:
                b.wall(w, H, (), c)
                for q in st:
                    b.pane(q, -.04, 1)
                b.band = 'plas'
                for q in dr:
                    b.pane(q, -.04, 0, (.8, .8, .78))
                continue
            b.wall(w, H, st + dr, c, base); b.band = 'conc'; x = 0
            for d in dr + [(w, 0, w, 0)]:
                if d[0] - x > .05:
                    b.bx(x, d[0], 0, base, -.09, 0, (.85, .84, .82), 'Yz')
                x = d[2]
            b.band = 'plas'
            for q in st:
                b.window(q, tr, col=(.75, .77, .78), d=.12, cols=3, sill=False, t=.07)
                b.bx(q[0] - .1, q[2] + .1, q[3], q[3] + .1, -.13, 0, tr); b.bx(q[0] - .1, q[2] + .1, q[1] - .08, q[1], -.1, 0, tr)
            for q in dr:
                b.reveal(q, .3, gy); m = (q[0] + q[2]) / 2
                if q[2] - q[0] > 2:
                    hh = q[3] / 14                                 # roller shutter slats
                    for i in range(14):
                        zz = [(.3, 0), (.25, hh * .3), (.25, hh * .7), (.3, hh)]; z = hh * i
                        for (ya, za), (yb, zb) in zip(zz, zz[1:]):
                            b.quad((q[0], ya, z + za), (q[2], ya, z + za), (q[2], yb, z + zb), (q[0], yb, z + zb), col=(.86, .86, .83))
                    b.bx(q[0] - .28, q[0], 0, q[3], -.16, .04, tr, 'Yz'); b.bx(q[2], q[2] + .28, 0, q[3], -.16, .04, tr, 'Yz')
                    b.bx(q[0] - .28, q[2] + .28, q[3], q[3] + .5, -.32, .04, tr)
                    for x in (q[0] - .55, q[2] + .55):
                        b.box((x, -.5, .5), (.18, .18, 1.), 0, yel, 'z')
                    b.bx(m - .25, m + .25, q[3] + .87, q[3] + 1.03, -.57, 0, (.12,) * 3); z = q[3] + .86
                    b.quad((m - .22, -.54, z), (m - .22, -.3, z), (m + .22, -.3, z), (m + .22, -.54, z), mat=2)
                else:
                    b.pane(q, .15, 0, hexl('3d5a52')); b.bx(q[2] - .18, q[2] - .13, .97, 1.13, .08, .15, (.7,) * 3)
                    b.bx(q[0] - .4, q[2] + .4, q[3] + .18, q[3] + .26, -.95, 0, tr); z = q[3] + .17
                    b.quad((q[0] + .3, -.7, z), (q[0] + .3, -.4, z), (q[2] - .3, -.4, z), (q[2] - .3, -.7, z), mat=2)
            for x in [.12, w - .12] + ([10.4, 15.] if w > 20 else []):
                b.bx(x - .06, x + .06, 0, H, -.13, -.01, tr, 'YzZ')
        b.M = Matrix(); b.band = 'corr'; ey, ez, er = Y + .35, H - .35 * (RZ - H) / Y + .08, RZ + .08; n, m = (1, 2) if lod else (4, 3)
        g = lambda sg, t, h=0.: (sg * ey * (1 - t), ez + (er - ez) * t + h)
        for sg in (-1, 1):
            for i in range(n):
                xa, xb = [-X - .25 + (2 * X + .5) * (i + e) / n for e in (0, 1)]
                for j in range(m):
                    q = [(xa, *g(sg, j / m)), (xb, *g(sg, j / m)), (xb, *g(sg, (j + 1) / m)), (xa, *g(sg, (j + 1) / m))]
                    b.face(q if sg < 0 else q[::-1], 0, (.78, .8, .8))
            if not lod:
                b.band = 'plas'; b.box((0, sg * (ey - .02), ez - .06), (2 * X + .5, .18, .2), 0, tr)
                for x in (-X - .25, X + .25):
                    b.beam((x, sg * ey, ez - .06), (x, 0, RZ), .06, .26, col=tr)
                for i in range(4):
                    x = -9.6 + 6.4 * i; q = [(x - .6, *g(sg, .32, .05)), (x + .6, *g(sg, .32, .05)), (x + .6, *g(sg, .72, .05)), (x - .6, *g(sg, .72, .05))]
                    b.face(q if sg < 0 else q[::-1], 1)
                b.band = 'corr'
        if not lod:
            b.band = 'plas'; b.box((0, 0, RZ + .1), (2 * X + .5, .5, .1), 0, tr)
            for x in (-9, -3, 3, 9):
                b.lathe([(.3, RZ - .1), (.3, RZ + .42), (.44, RZ + .5), (.52, RZ + .72), (.44, RZ + .95), (0, RZ + 1.05)], 10, (x, 0, 0), col=(.72, .73, .73), sharp=30)
            b.box((3.4, -Y - .2, 1.7), (.9, .4, .75), 0, (.7, .7, .68), 'Y'); b.box((-X - .2, 3, 1.5), (.4, 1.2, 1.9), 0, (.55, .56, .55), 'X')
        print('warehouse', lod, b.tris()); L.append(('lod%d' % lod, b))
    ship('warehouse', L, mats('shed', (1, .9, .7)), BLD, ao=2., floor=.42)


def roadhouse():
    """Desert diner, fuel canopy with two islands, blank lit sign boards."""
    reset(); L = []; wc = (.98, .86, .7); red = hexl('a8402c'); teal = hexl('3f7a78'); al = (.62, .64, .65); yel = hexl('d9a514'); dk = (.05,) * 3
    x0, x1, y0, y1, H, zr = -9.5, 5.5, .5, 8., 3.9, 3.5; cx, cw, cy, cd, cz = 2., 11., -7.15, 6.7, 4.7
    for lod in (0, 1):
        b = Bld(SHED, 'plas', lod); fr = dict(col=al, sill=False, t=.07, d=.16)
        b.block(x0, x1, y0, y1, H, dict(
            S=[f(.7, .75, 2.5, 1.75, lit=1, **fr), f(3.5, .75, 2.5, 1.75, **fr), f(6.3, .75, 2.5, 1.75, lit=1, **fr), f(9.3, .05, 1.8, 2.45, **fr), f(11.6, .75, 2.6, 1.75, **fr)],
            W=[f(4.4, .75, 2.4, 1.75, lit=1, **fr), f(1.2, .75, 2.4, 1.75, **fr)], E=[f(1., 1.2, 1.2, 1.1, **fr), f(4.2, .05, 1., 2.15, cols=1, **fr)],
            N=[f(2, 1.6, 1.2, .8, **fr), f(6, 1.6, 1.2, .8, **fr), f(11, .05, 1., 2.15, cols=1, **fr)]), wc)
        b.band = 'corr'; b.quad((x0, y0, zr), (x1, y0, zr), (x1, y1, zr), (x0, y1, zr), col=(.6, .58, .55)); b.band = 'plas'
        b.box((cx, cy, cz + .35), (cw, cd, .7), 0, (.92, .9, .86)); px, py = 8.9, -9.6
        for s in (-.9, .9):
            b.box((px + s, py, 3.6), (.2, .24, 7.2), 0, (.8, .78, .74), 'zZ')
        b.box((px, py, 6.6), (3.6, .4, 1.9), 0, red)
        for s in (-1, 1):
            xa, xb = px + 1.65 * s, px - 1.65 * s; y = py + s * .21
            b.quad((xa, y, 5.8), (xb, y, 5.8), (xb, y, 7.4), (xa, y, 7.4), mat=2)
        for x in (0, 4):
            b.box((x, cy, cz / 2), (.42, .42, cz), 0, (.85, .84, .8), 'zZ')
            if lod:
                b.box((x, cy, 1.), (.7, 4., 1.8), 0, red, 'z')
        if lod:
            b.box((-2, y0 + .5, 5.05), (8.2, .32, 1.7), 0, teal); b.pane((-5.95, 4.35, 1.95, 5.75), y0 + .3, 2); b.box((-2, y0 - .9, 2.75), (15.4, 1.8, .2), 0, (.6, .45, .38), 'Y')
        else:
            for x in (-1.2, 2., 5.2):
                for y in (-9., -5.4):
                    b.box((x, y, cz - .02), (.9, .6, .05), 0, al, 'Z'); z = cz - .05
                    b.quad((x - .38, y + .24, z), (x + .38, y + .24, z), (x + .38, y - .24, z), (x - .38, y - .24, z), mat=2)
            b.box((cx, cy, cz + .3), (cw + .06, cd + .06, .22), 0, red, 'zZ'); b.box((cx, cy, cz + .1), (cw + .06, cd + .06, .06), 0, teal, 'zZ')
            for x in (0, 4):
                b.band = 'conc'; b.box((x, cy, .09), (1.3, 5.2, .18), 0, (.95, .94, .92), 'z'); b.band = 'plas'; b.box((x, cy, .1), (1.34, 5.24, .1), 0, yel, 'zZ')
                for y in (-8.75, -5.55):
                    b.box((x, y, .98), (.62, .95, 1.6), 0, (.9, .9, .88), 'z'); b.box((x, y, .5), (.65, .98, .6), 0, red, 'zZ'); b.box((x, y, 1.86), (.7, 1.02, .2), 0, red)
                    for s in (-1, 1):
                        X = x + s * .325; b.face([(X, y - s * .3, 1.32), (X, y + s * .3, 1.32), (X, y + s * .3, 1.62), (X, y - s * .3, 1.62)], 1)
                        b.box((x + s * .36, y + s * .34, 1.12), (.1, .08, .3), 0, dk)
                        b.beam((x + s * .37, y + s * .34, 1.), (x + s * .42, y + s * .1, .42), .035, .035, col=dk, caps=False); b.beam((x + s * .42, y + s * .1, .42), (x + s * .36, y - s * .2, .95), .035, .035, col=dk, caps=False)
                for y in (-9.95, -4.35):
                    b.box((x, y, .55), (.14, .14, .8), 0, yel, 'z')
            xm, ym = (x0 + x1) / 2, (y0 + y1) / 2
            for y in (y0, y1):
                b.box((xm, y, H), (x1 - x0 + .3, .3, .16), 0, red)
            for x in (x0, x1):
                b.box((x, ym, H), (.3, y1 - y0, .16), 0, red)
            b.band = 'conc'; br = (.85, .62, .5)                       # stone wainscot, walkway
            b.box((x0 + 4.6, y0 - .05, .34), (9.2, .1, .68), 0, br, 'Yz'); b.box((x0 + 13.1, y0 - .05, .34), (3.8, .1, .68), 0, br, 'Yz'); b.box((x0 - .05, ym, .34), (.1, y1 - y0, .68), 0, br, 'Xz')
            b.box((xm, y0 - .95, .07), (x1 - x0 + .4, 1.9, .14), 0, (.9, .88, .84), 'z'); b.band = 'corr'; qa, qb, yf = x0 - .2, x1 + .2, y0 - 1.75
            b.quad((qa, yf, 2.62), (qb, yf, 2.62), (qb, y0, 3.), (qa, y0, 3.), col=(.72, .5, .42)); b.quad((qa, y0, 2.95), (qb, y0, 2.95), (qb, yf, 2.57), (qa, yf, 2.57), col=(.5, .48, .46)); b.band = 'plas'
            b.box((xm, yf, 2.58), (qb - qa, .1, .14), 0, red)
            for i in range(6):
                b.box((x0 + .1 + (x1 - x0 - .2) * i / 5, y0 - 1.65, 1.35), (.11, .11, 2.45), 0, (.86, .84, .8), 'zZ')
            b.box((-2, y0 + .5, 5.05), (8.2, .32, 1.7), 0, teal); b.pane((-5.95, 4.35, 1.95, 5.75), y0 + .33, 2)
            for x in (-5, -2, 1):
                b.beam((x, y0 + .7, 5.5), (x, y0 + 2.1, zr), .08, .08, col=(.25,) * 3, caps=False); b.box((x, y0 + .55, 3.9), (.12, .12, .9), 0, (.25,) * 3, 'zZ')
            b.box((-6.5, 5, 4.1), (1.8, 1.3, 1.1), 0, al, 'z'); b.box((2.5, 5.6, 3.95), (1.3, 1.1, .85), 0, al, 'z'); b.lathe([(.22, 3.5), (.22, 4.9), (.34, 4.95), (.3, 5.15), (0, 5.2)], 8, (-.5, 6, 0), col=(.5, .5, .5))
            for x in (-7.5, -4.7):
                b.box((x, y0 - .5, .55), (1.7, .4, .06), 0, hexl('7d5a3c')); b.box((x, y0 - .3, .85), (1.7, .05, .3), 0, hexl('7d5a3c'))
                for s in (-.7, .7):
                    b.box((x + s, y0 - .45, .33), (.06, .36, .4), 0, IRON, 'z')
            b.box((4.95, y0 - .5, 1.05), (.85, .75, 1.82), 0, teal, 'z'); b.pane((4.62, .8, 5.1, 1.8), y0 - .885, 2)
            b.box((px, py, 4.7), (2.6, .3, 1.1), 0, teal)
            for s in (-1, 1):
                b.quad((px + 1.2 * s, py + s * .16, 4.28), (px - 1.2 * s, py + s * .16, 4.28), (px - 1.2 * s, py + s * .16, 5.12), (px + 1.2 * s, py + s * .16, 5.12), mat=2)
        print('roadhouse', lod, b.tris()); L.append(('lod%d' % lod, b))
    ship('roadhouse', L, mats('shed', (1, .84, .6), (.5, .48, .43)), BLD, ao=2., floor=.4)


for a in (args() if __name__ == '__main__' else []):
    try:
        globals()[a.replace('-', '_')]()
    except Exception:
        import traceback; print('FAILED', a); traceback.print_exc()
