"""Renders real modelled needles, leaves and leaflets to RGBA card textures.
Usage: blender -b --python make_scenery_foliage.py -- needles leaves palm shrub"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_scenery_lib import *


class Tri:
    """Fast triangle soup with per-triangle colour."""

    def __init__(self):
        self.v, self.c = [], []

    def add(self, tri, col):
        """tri: (n,3,3), col: (n,3)"""
        self.v.append(np.asarray(tri, np.float32)); self.c.append(np.asarray(col, np.float32))

    def obj(self):
        v = np.concatenate(self.v); c = np.clip(np.concatenate(self.c), 0, 1); n = len(v)
        me = bpy.data.meshes.new('soup')
        me.vertices.add(n * 3); me.vertices.foreach_set('co', v.reshape(-1))
        me.loops.add(n * 3); me.loops.foreach_set('vertex_index', np.arange(n * 3, dtype=np.int32))
        me.polygons.add(n)
        me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype=np.int32))
        me.polygons.foreach_set('loop_total', np.full(n, 3, dtype=np.int32))
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.concatenate([c.repeat(3, 0), np.ones((n * 3, 1), np.float32)], 1).reshape(-1))
        me.update(); me.validate()

        def su(nt):
            t = nt.nodes.new('ShaderNodeVertexColor'); t.layer_name = 'Col'
            return dict(color=t.outputs[0])
        me.materials.append(bake_mat('soup', setup=su))
        o = bpy.data.objects.new('soup', me); bpy.context.scene.collection.objects.link(o)
        print('soup', n)
        return o


def norm(a):
    return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)


def polyline(p, r, col, T, rng, sides=5):
    """thin branch"""
    p = np.asarray(p, np.float32)
    for i in range(len(p) - 1):
        d = norm(p[i + 1] - p[i]); x = norm(np.cross(d, [0.1, 0.2, 1.])); y = np.cross(d, x)
        th = np.arange(sides) * 2 * pi / sides; t2 = th + 2 * pi / sides
        r0, r1 = r[i], r[i + 1]
        a = p[i] + r0 * (np.cos(th)[:, None] * x + np.sin(th)[:, None] * y)
        b = p[i] + r0 * (np.cos(t2)[:, None] * x + np.sin(t2)[:, None] * y)
        c = p[i + 1] + r1 * (np.cos(t2)[:, None] * x + np.sin(t2)[:, None] * y)
        e = p[i + 1] + r1 * (np.cos(th)[:, None] * x + np.sin(th)[:, None] * y)
        k = np.tile(col, (sides, 1)) * rng.uniform(.7, 1.2, (sides, 1))
        T.add(np.stack([a, b, c], 1), k); T.add(np.stack([a, c, e], 1), k)


def finish(b, ao_mix, gain=1.):
    """albedo with soft internal shading, dilated; returns rgba display encoded"""
    ao = b['ao']
    c = b['alb'] * (1 - ao_mix + ao_mix * np.clip(ao * 1.15, 0, 1))[..., None] * gain
    a = b['alpha']
    for lo in (.2, .45, .7, .97):
        k = (a > lo) & (a <= lo + .27)
        print('edge', lo, b['alb'][k].mean(), b['ao'][k].mean())
    c = dilate(c, a, 40)
    return np.concatenate([srgb(c), a[..., None]], -1).astype(np.float32)


# ---------------------------------------------------------------- conifer branch
def needles():
    base, tipc, old = map(np.array, (hexl('3f5a35'), hexl('7f9a55'), hexl('5d5a35')))
    wood = np.array(hexl('5b4636'))

    def branch(L, W, seed, res):
        reset(); rng = np.random.default_rng(seed); T = Tri()
        axis = lambda t: np.stack([t * L, .05 * L * np.sin(t * 2.2 + seed), -.05 * t * t * L], -1)
        tt = np.linspace(0, 1, 14)
        polyline(axis(tt), .016 * (1 - tt) + .003, wood, T, rng)
        twigs = []
        n = int(L / .075)
        for i in range(n):
            t = (i + .6 * rng.random()) / n
            for s in (-1, 1):
                if rng.random() < .06:
                    continue
                prof = min(1, .3 + t * 3.) * (1 - t) ** .55
                l = W * .58 * prof * rng.choice([.45, .7, .9, 1.05]) * rng.uniform(.85, 1.1) + .05
                an = s * math.radians(rng.uniform(42, 62) - 14 * t)
                twigs.append((axis(np.array(t)), an, l, 0, t))
        twigs.append((axis(np.array(.97)), 0, .13, 0, 1.))
        allt = []
        for p, an, l, dep, t in twigs:
            k = np.linspace(0, 1, 6)
            bend = -.35 * np.sign(an)
            d = np.stack([np.cos(an + bend * k), np.sin(an + bend * k), -.12 - .35 * k + rng.uniform(-.15, .15)], -1)
            pts = p + np.concatenate([[[0, 0, 0]], np.cumsum(d[:-1] * l / 5, 0)])
            allt.append((pts, l, t)); polyline(pts, .0045 * (1 - k) + .0018, wood * .9, T, rng, 3)
            m = int(l / .075)
            for i in range(m):
                q = (i + 1) / (m + 1)
                for s in (-1, 1):
                    if rng.random() < .25:
                        continue
                    b = np.array([np.interp(q, k, pts[:, a]) for a in range(3)])
                    a2 = an + bend * q + s * rng.uniform(.6, 1.)
                    l2 = min(.17, l * .42) * (1 - .6 * q) * rng.uniform(.6, 1.15)
                    kk = np.linspace(0, 1, 3)
                    pp = b + kk[:, None] * l2 * np.array([math.cos(a2), math.sin(a2), rng.uniform(-.5, .1)])
                    allt.append((pp, l2, t)); polyline(pp, np.full(3, .0018), wood * .9, T, rng, 3)
        allt.append((axis(np.linspace(.15, 1, 20)), L * .85, .5))
        for pts, l, t in allt:
            m = max(6, int(l / .0029))
            q = np.sort(rng.random(m)); kk = np.linspace(0, 1, len(pts))
            o = np.stack([np.interp(q, kk, pts[:, a]) for a in range(3)], -1)
            i = np.minimum((q * (len(pts) - 1)).astype(int), len(pts) - 2)
            ax = norm(pts[i + 1] - pts[i])
            r = norm(np.cross(ax, rng.standard_normal((m, 3))))
            r[:, 2] = r[:, 2] * .7 + .12
            d = norm(ax * rng.uniform(.45, 1.1, (m, 1)) + r)
            ln = rng.uniform(.028, .052, (m, 1)) * np.clip(1.2 - .35 * q[:, None], .5, 1)
            e = o + d * ln
            w = norm(np.cross(d, [0, 0, 1.]) + rng.standard_normal((m, 3)) * .25) * .0021
            mid = o + d * ln * .45
            tip = np.clip(q ** 3 * .75 + rng.uniform(-.15, .2, m), 0, 1)[:, None]
            c = base * (1 - tip) + tipc * tip
            dry = (rng.random((m, 1)) < .035)
            c = np.where(dry, old, c) * rng.uniform(.72, 1.25, (m, 1))
            T.add(np.stack([o, mid + w, mid - w], 1), c * .85); T.add(np.stack([mid - w, mid + w, e], 1), c)
        T.obj()
        h = L * res[1] / res[0]
        return finish(ortho_bake((L / 2, 0, 0), (0, 0, -1), (0, 1, 0), L * 1.0, h, res, 24, .12), .55, 1.12)
    at = np.zeros((1024, 1024, 4), np.float32)
    A = branch(2.5, 1.12, 3, (1024, 480))
    B = branch(1.75, 1.12, 8, (704, 480))
    at[:480] = A; at[480:960, :704] = B
    at[..., :3][at[..., 3] == 0] = np.median(A[A[..., 3] > .5][:, :3], 0)
    np.save(os.path.join(TEX, 'needles.npy'), at); write_png(os.path.join(TEX, 'needles.png'), at)


# ---------------------------------------------------------------- broad leaves
def leaf_blade(T, o, d, up, ln, wd, col, rng, fold=.35, pts=((0, .0), (.18, .62), (.42, 1.), (.7, .72), (.88, .3), (1, 0))):
    d = norm(d); s = norm(np.cross(d, up)); n = np.cross(s, d)
    curl = rng.uniform(-.1, .35)
    cen = [o + d * ln * t - n * curl * ln * t * t for t, _ in pts]
    for sg in (-1, 1):
        ed = [cen[i] + s * sg * wd / 2 * w + n * fold * wd / 2 * w for i, (t, w) in enumerate(pts)]
        c = np.array(col) * (1.07 if sg > 0 else .93)
        tr = []
        for i in range(len(pts) - 1):
            tr += [[cen[i], cen[i + 1], ed[i + 1]], [cen[i], ed[i + 1], ed[i]]]
        T.add(np.array(tr), np.tile(c, (len(tr), 1)))
    # pale midrib
    m = np.array([[cen[i] - s * .0014 + n * .001, cen[i] + s * .0014 + n * .001, cen[i + 1] + n * .001] for i in range(len(pts) - 1)])
    T.add(m, np.tile(np.array(col) * 1.5 + .03, (len(m), 1)))


def leaves():
    g0, g1, g2 = map(np.array, (hexl('4c6b2c'), hexl('7f9a45'), hexl('a0a04c')))
    wood = np.array(hexl('5a4a3a'))

    def cluster(seed):
        reset(); rng = np.random.default_rng(seed); T = Tri()
        S = 1.2
        tw = []
        for i in range(26):   # main twigs fan out from the middle, side twigs fill the gaps between them
            side = i >= 11
            an = i / (15 if side else 11) * 2 * pi + rng.uniform(-.25, .25)
            l = rng.uniform(.2, .32) if side else rng.uniform(.38, .58)
            st = np.array([math.cos(an), math.sin(an), 0]) * (rng.uniform(.12, .34) if side else 0)
            st[2] = rng.uniform(-.1, .1)
            an += rng.uniform(-.9, .9) if side else 0
            k = np.linspace(0, 1, 6)
            bend = rng.uniform(-.7, .7)
            d = np.stack([np.cos(an + bend * k), np.sin(an + bend * k), rng.uniform(-.3, .3) + 0 * k], -1)
            p = st + np.concatenate([[[0, 0, 0]], np.cumsum(d[:-1] * l / 5, 0)])
            polyline(p, .006 * (1 - k) + .002, wood, T, rng, 4); tw.append((p, l, an, bend))
        for p, l, an, bend in tw:
            m = int(l / .026)
            for i in range(m):
                q = .12 + .88 * (i + rng.random()) / m
                k = np.linspace(0, 1, 6)
                o = np.array([np.interp(q, k, p[:, a]) for a in range(3)])
                s = 1 if i % 2 else -1
                a2 = an + bend * q + s * rng.uniform(.5, 1.25) * (1 - .5 * q)
                d = np.array([math.cos(a2), math.sin(a2), rng.uniform(-.55, .45)])
                up = norm(np.array([0, 0, 1.]) + rng.standard_normal(3) * .38)
                ln = rng.uniform(.07, .11)
                t = np.clip(rng.normal(.35, .3), 0, 1)
                c = g0 * (1 - t) + g1 * t
                if rng.random() < .05:
                    c = g2
                c = c * rng.uniform(.75, 1.15)
                leaf_blade(T, o + np.array([0, 0, rng.uniform(-.05, .05)]), d, up, ln, ln * rng.uniform(.5, .64), c, rng)
        T.obj()
        return finish(ortho_bake((0, 0, 0), (0, 0, -1), (0, 1, 0), S, S, (512, 512), 24, .15), .6, 1.05)
    at = np.zeros((1024, 1024, 4), np.float32)
    A, B, C = cluster(1), cluster(2), cluster(5)
    at[:512, :512] = A; at[:512, 512:] = B; at[512:, :512] = C
    at[..., :3][at[..., 3] == 0] = np.median(A[A[..., 3] > .5][:, :3], 0)
    np.save(os.path.join(TEX, 'leaves.npy'), at); write_png(os.path.join(TEX, 'leaves.png'), at)


# ---------------------------------------------------------------- palm frond
def palm():
    reset(); rng = np.random.default_rng(4); T = Tri()
    L, W = 3.4, 3.4 * 352 / 1024
    g0, g1, st, yl = map(np.array, (hexl('55702f'), hexl('8a9c4a'), hexl('a49a5a'), hexl('b09a58')))
    ax = lambda t: np.array([.02 + t * (L - .2), .04 * math.sin(t * 3), 0])
    k = np.linspace(0, 1, 24)
    polyline([ax(t) for t in k], .026 * (1 - k) ** 1.2 + .004, st, T, rng, 6)
    n = 96
    for i in range(n):
        t = .1 + .9 * i / n
        for s in (-1, 1):
            if rng.random() < .03:
                continue
            ln = .6 * min(1, .35 + (t - .1) * 3.2) * (1 - .62 * max(0, t - .45) / .55) * rng.uniform(.88, 1.06)
            an = s * math.radians(66 - 42 * t + rng.uniform(-6, 6))
            o = ax(t); d = np.array([math.cos(an), math.sin(an), rng.uniform(-.1, .3)])
            c = g0 * (1 - t * .6) + g1 * t * .6
            if rng.random() < .06:
                c = yl
            c = c * rng.uniform(.75, 1.2)
            up = norm(np.array([0, -s * .4, 1.]) + rng.standard_normal(3) * .18)
            leaf_blade(T, o, d, up, ln, .034, c, rng, .5, ((0, .4), (.15, .9), (.4, 1.), (.7, .75), (.9, .35), (1, 0)))
    T.obj()
    A = finish(ortho_bake((L / 2, 0, 0), (0, 0, -1), (0, 1, 0), L, W, (1024, 352), 32, .12), .45, 1.05)
    at = np.zeros((1024, 1024, 4), np.float32); at[:352] = A
    at[..., :3][at[..., 3] == 0] = np.median(A[A[..., 3] > .5][:, :3], 0)
    np.save(os.path.join(TEX, 'palm.npy'), at); write_png(os.path.join(TEX, 'palm.png'), at)


# ---------------------------------------------------------------- shrub (real scanned sprigs from Poly Haven shrub_04)
def shrub():
    reset()
    d = os.path.join(RAW, 'model/shrub_04')
    bpy.ops.import_scene.gltf(filepath=os.path.join(d, 'shrub_04.gltf'))
    src = next(o for o in bpy.data.objects if o.type == 'MESH')
    diff = os.path.join(d, 'textures/shrub_04_diff_1k.jpg')

    def su(nt):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(diff)
        return dict(color=t.outputs[0])
    me = src.data; me.materials.clear(); me.materials.append(bake_mat('sprig', setup=su))
    src.hide_render = True
    out = []
    for seed in (2, 7):
        r = rnd(seed)
        obs = []
        for i in range(60):
            o = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(o); obs.append(o)
            an = pi / 2 + r.gauss(0, .55)
            h = r.random()
            b = V((r.gauss(0, .12), h * .4, r.uniform(-.2, .2)))
            o.matrix_world = Matrix.Translation(b) @ Matrix.Rotation(an, 4, 'Z') @ Matrix.Rotation(r.uniform(-.5, .5), 4, 'Y') @ \
                Matrix.Rotation(r.uniform(0, 6.28), 4, 'X') @ Matrix.Scale(r.uniform(.8, 1.15), 4)
        bk = ortho_bake((0, .41, 0), (0, 0, -1), (0, 1, 0), 1.0, .833, (614, 512), 24, .15)
        a = finish(bk, .5, 1.05)[:, 51:563]
        a[-3:, :, 3] = 0
        out.append(a)
        for o in obs:
            bpy.data.objects.remove(o)
    at = np.zeros((512, 1536, 4), np.float32)
    at[:, :512], at[:, 512:1024] = out
    at[..., :3][at[..., 3] == 0] = np.median(out[0][out[0][..., 3] > .5][:, :3], 0)
    np.save(os.path.join(TEX, 'shrub.npy'), at); write_png(os.path.join(TEX, 'shrub.png'), at)


for a in args():
    globals()[a]()
