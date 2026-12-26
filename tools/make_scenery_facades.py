"""Tileable facade texture sets baked from modelled facade modules.
Usage: -- glass concrete brick render shop"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_scenery_lib import *

TX = lambda n, k='c': os.path.join(TEX, '%s_%s.webp' % (n, k))
WALL, TRIM, GLASS, PAINT, METAL, DARK, BRICK = range(7)
ROOM, LAMP, BLIND = 10, 11, 12


def fm(name, tex=None, metres=3., tint=(1, 1, 1), rough=.8, metal=0., bump=0., wall=0., pane=0., brick=None):
    """Facade material: position mapped texture x tint x vertex colour, bump, id AOV."""
    def su(nt):
        N, L = nt.nodes, nt.links
        out = {}
        geo = N.new('ShaderNodeNewGeometry'); mp = N.new('ShaderNodeMapping')
        # x along the wall, z up ; faces that point sideways use depth too
        sep = N.new('ShaderNodeSeparateXYZ'); add = N.new('ShaderNodeMath'); add.operation = 'ADD'
        com = N.new('ShaderNodeCombineXYZ')
        L.new(geo.outputs['Position'], sep.inputs[0]); L.new(sep.outputs[0], add.inputs[0]); L.new(sep.outputs[1], add.inputs[1])
        L.new(add.outputs[0], com.inputs[0]); L.new(sep.outputs[2], com.inputs[1])
        L.new(com.outputs[0], mp.inputs[0]); mp.inputs['Scale'].default_value = (1 / metres, 1 / metres, 1)

        def mul(a, b):
            m = N.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = 'MULTIPLY'; m.inputs[0].default_value = 1
            for k, q in ((6, a), (7, b)):
                if isinstance(q, tuple):
                    m.inputs[k].default_value = (*q, 1)
                else:
                    L.new(q, m.inputs[k])
            return m.outputs[2]
        vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
        c = mul(vc.outputs[0], tuple(tint))
        hgt = None
        if tex:
            t = N.new('ShaderNodeTexImage'); t.image = load_img(TX(tex)); L.new(mp.outputs[0], t.inputs[0]); c = mul(c, t.outputs[0]); hgt = t.outputs[0]
        if brick:
            b = N.new('ShaderNodeTexBrick'); L.new(com.outputs[0], b.inputs['Vector'])
            b.inputs['Scale'].default_value = 1; b.inputs['Brick Width'].default_value = .25; b.inputs['Row Height'].default_value = .075
            b.inputs['Mortar Size'].default_value = .006; b.inputs['Mortar Smooth'].default_value = .25
            for k, q in zip(('Color1', 'Color2', 'Mortar'), brick):
                b.inputs[k].default_value = (*q, 1)
            c = mul(c, b.outputs[0]); inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1
            L.new(b.outputs['Fac'], inv.inputs[1]); hgt = inv.outputs[0]
        out['color'] = c
        if not pane and name != 'room':
            bv = N.new('ShaderNodeBevel'); bv.samples = 3; bv.inputs['Radius'].default_value = .028; out['normal'] = bv.outputs[0]
        if bump and hgt is not None:
            b = N.new('ShaderNodeBump'); b.inputs['Distance'].default_value = bump; b.inputs['Strength'].default_value = 1
            L.new(hgt, b.inputs['Height']); L.new(bv.outputs[0], b.inputs['Normal']); out['normal'] = b.outputs[0]
        a = N.new('ShaderNodeOutputAOV'); a.aov_name = 'id'; a.inputs['Color'].default_value = (wall, pane, 0, 1)
        return out
    return bake_mat(name, rough=rough, metal=metal, setup=su)


def emis(name, k=1.):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); v = nt.nodes.new('ShaderNodeVertexColor')
    v.layer_name = 'Color'; nt.links.new(v.outputs[0], e.inputs[0]); e.inputs[1].default_value = k; nt.links.new(e.outputs[0], o.inputs[0])
    a = nt.nodes.new('ShaderNodeOutputAOV'); a.aov_name = 'alb'
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
    nt.links.new(v.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (.7, .7, .7, 1); nt.links.new(mx.outputs[2], a.inputs[0])
    return m


def black():
    m = bpy.data.materials.new('black'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value = 0
    nt.links.new(e.outputs[0], o.inputs[0]); return m


class Bay(MB):
    def __init__(self):
        super().__init__()
        self.top = 50.

    def leafy(self, x, z, y, s, mat, col, r):
        a = r.uniform(0, pi); n = V((r.uniform(-.6, .6), -1, r.uniform(-.2, .9))).normalized()
        u = V((math.cos(a), 0, math.sin(a))) * s; w = V((-math.sin(a), 0, math.cos(a))) * s * .5
        c = V((x, y, z)); k = r.uniform(.6, 1.35)
        self.quad(c - u, c - w, c + u, c + w, mat=mat, col=tuple(q * k for q in col), nrm=n)

    """b(x0,x1,z0,z1,y0,y1): box by extents; y negative = in front of the wall plane."""

    def b(self, x0, x1, z0, z1, y0, y1, mat=WALL, col=(1, 1, 1), skip='Y'):
        self.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), mat, col, skip)

    def wall_with_hole(self, X0, X1, Z0, Z1, x0, x1, z0, z1, depth, mat=WALL, rmat=None, col=(1, 1, 1), bev=0., y=0.):
        rmat = mat if rmat is None else rmat
        q = lambda a, b, c, d, yy=y: self.quad((a, yy, c), (b, yy, c), (b, yy, d), (a, yy, d), mat=mat, col=col)
        q(X0, X1, Z0, z0 - bev); q(X0, X1, z1 + bev, Z1); q(X0, x0 - bev, z0 - bev, z1 + bev); q(x1 + bev, X1, z0 - bev, z1 + bev)
        o = [(x0 - bev, z0 - bev), (x1 + bev, z0 - bev), (x1 + bev, z1 + bev), (x0 - bev, z1 + bev)]
        i = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
        for k in range(4):
            a, b, c, d = o[k], o[(k + 1) % 4], i[(k + 1) % 4], i[k]
            self.quad((a[0], y, a[1]), (b[0], y, b[1]), (c[0], y + depth, c[1]), (d[0], y + depth, d[1]), mat=rmat, col=col)

    def frame(self, x0, x1, z0, z1, y, w=.06, d=.05, mat=PAINT, col=(1, 1, 1), vs=(), hs=()):
        """window frame bars in front of a pane at y"""
        for a, b in ((x0, x0 + w), (x1 - w, x1)):
            self.b(a, b, z0, z1, y - d, y, mat, col)
        for a, b in ((z0, z0 + w), (z1 - w, z1)):
            self.b(x0 + w, x1 - w, a, b, y - d, y, mat, col)
        for v in vs:
            self.b(v - w * .5, v + w * .5, z0 + w, z1 - w, y - d * .9, y, mat, col)
        for v in hs:
            self.b(x0 + w, x1 - w, v - w * .45, v + w * .45, y - d * .8, y, mat, col)

    def pane(self, x0, x1, z0, z1, y, r, tilt=1.1, col=(1, 1, 1)):
        k = r.uniform(.82, 1.15)
        a, b = math.radians(r.gauss(0, tilt)), math.radians(r.gauss(0, tilt))
        n = V((math.sin(a), -1, math.sin(b))).normalized()
        self.quad((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), mat=GLASS, nrm=n, col=tuple(min(1, c * k) for c in col))


WARM = [(1, .74, .42), (1, .66, .34), (1, .80, .55), (1, .58, .30)]
COOL = [(.86, .94, 1), (.93, 1, .96), (1, .97, .90)]


def room(R, x0, x1, z0, z1, y, r, kind='home', depth=3., bright=1.):
    """Tapered room behind an opening, so the straight-on view still shows floor, walls and ceiling."""
    w, h = x1 - x0, z1 - z0; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2 - h * .03
    s = .66
    P = lambda u, v, d: V((cx + (u - .5) * w * (1 - (1 - s) * d), y + .02 + depth * d,
                           cz + (v - .5) * h * (1 - (1 - s) * d) + (h * .03) * (1 - d)))
    office = kind == 'office'
    wallc = r.choice([(.72, .7, .66), (.75, .68, .55), (.6, .66, .68), (.7, .58, .48), (.76, .75, .7)]) if not office else (.72, .73, .73)
    fl = r.choice([(.32, .2, .12), (.4, .28, .18), (.25, .22, .2)]) if not office else (.2, .22, .25)
    Q = lambda a, b, c, d, col, mat=ROOM: R.quad(P(*a), P(*b), P(*c), P(*d), mat=mat, col=col)
    Q((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1), wallc)
    Q((0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0), wallc); Q((1, 0, 1), (1, 0, 0), (1, 1, 0), (1, 1, 1), wallc)
    Q((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1), fl); Q((0, 1, 1), (1, 1, 1), (1, 1, 0), (0, 1, 0), (.8, .8, .78))
    # seal towards the outside wall
    for a in ((x0 - .02, x0, z0, z1), (x1, x1 + .02, z0, z1)):
        pass
    lamp = r.choice(COOL if office or r.random() < .22 else WARM)
    pw = bright * r.choice([.55, .8, 1., 1.25, 1.6]) * r.uniform(.85, 1.15)
    lc = lambda k: tuple(min(1, c) * k for c in lamp)

    def rb(u0, u1, v0, v1, d0, d1, col, mat=ROOM):   # box in room space (front, top, sides)
        p = lambda u, v, d: P(u, v, d)
        R.quad(p(u0, v0, d0), p(u1, v0, d0), p(u1, v1, d0), p(u0, v1, d0), mat=mat, col=col)
        R.quad(p(u0, v1, d0), p(u1, v1, d0), p(u1, v1, d1), p(u0, v1, d1), mat=mat, col=col)
        R.quad(p(u0, v0, d1), p(u0, v0, d0), p(u0, v1, d0), p(u0, v1, d1), mat=mat, col=col)
        R.quad(p(u1, v0, d0), p(u1, v0, d1), p(u1, v1, d1), p(u1, v1, d0), mat=mat, col=col)
    if office:
        for d in (.2, .5, .8):
            for u in (.25, .75):
                Q((u - .17, .992, d + .06), (u + .17, .992, d + .06), (u + .17, .992, d - .06), (u - .17, .992, d - .06), lc(pw), LAMP)
        for i in range(r.choice((2, 3))):
            u = r.uniform(.05, .7); d = r.choice((.2, .45, .75))
            rb(u, u + .26, .0, .24, d, d + .12, (.42, .36, .3)); rb(u + .07, u + .19, .28, .4, d + .03, d + .05, (.04, .04, .05))
            rb(u + .1, u + .17, 0, .33, d - .1, d - .05, r.choice([(.06, .06, .08), (.1, .16, .28), (.3, .08, .06)]))
        if r.random() < .6:
            u = r.uniform(.0, .75); rb(u, u + .22, 0, .62, .93, 1, (.45, .43, .4))
            for k in range(3):
                rb(u + .02, u + .2, .06 + .19 * k, .2 + .19 * k, .92, .93, r.choice([(.2, .1, .08), (.1, .16, .22), (.3, .26, .18)]))
    else:
        u = r.uniform(.35, .65); sz = .05
        for (du, dv) in ((0, 0),):
            rb(u - sz, u + sz, .82, .9, .45, .55, lc(pw * 2.6), LAMP); rb(u - .004, u + .004, .9, 1, .49, .51, (.1, .1, .1))
        t = r.random()
        if t < .55:
            v = r.uniform(.05, .45); rb(v, v + .5, 0, .24, .6, .8, r.choice([(.3, .12, .08), (.16, .2, .26), (.34, .3, .22), (.1, .2, .14)]))
            rb(v, v + .5, .24, .36, .75, .8, (.25, .2, .16))
        else:
            v = r.uniform(.02, .6); rb(v, v + .32, 0, .75, .9, 1, (.28, .18, .1))
            for k in range(4):
                for j in range(5):
                    if r.random() < .8:
                        rb(v + .02 + .058 * j, v + .06 + .058 * j, .05 + .17 * k, .05 + .17 * k + r.uniform(.07, .13), .89, .9, (r.uniform(.05, .5), r.uniform(.05, .35), r.uniform(.05, .3)))
        v = r.uniform(.1, .6); rb(v, v + .22, .5, .74, .985, .99, r.choice([(.12, .2, .3), (.5, .3, .1), (.15, .25, .12), (.5, .46, .4)]))
        if r.random() < .4:
            u = r.uniform(.08, .85)
            for k in range(7):
                a = r.uniform(-.09, .09); rb(u + a - .02, u + a + .025, .2 + .05 * k, .3 + .05 * k, .25, .27, (.06, .16, .05))
            rb(u - .04, u + .04, 0, .2, .23, .3, (.35, .2, .12))
    # blinds or curtains just behind the glass, glowing with the room light
    t = r.random()
    if office:
        if t < .55:
            drop = r.choice((.18, .3, .45, .7)); n = int(h * drop / .07)
            for i in range(n):
                zz = z1 - .07 * i; q = .55 if i % 2 else .35
                R.quad((x0, y + .012, zz - .052), (x1, y + .012, zz - .052), (x1, y + .012, zz), (x0, y + .012, zz), mat=BLIND, col=lc(.34 * pw + .1))
    elif t < .72:
        cc = r.choice([(1, .93, .8), (.95, .8, .62), (.8, .85, .9), (1, .75, .6)])
        full = r.random() < .22
        for sg in (0, 1):
            k = .5 if full else r.uniform(.12, .3); n = max(3, int(k * w / .06))
            for i in range(n):
                a = i / n * k; b = (i + 1) / n * k
                xa, xb = (x0 + w * a, x0 + w * b) if sg == 0 else (x1 - w * b, x1 - w * a)
                f = (.42 if i % 2 else .27) * (.6 + .4 * pw)
                R.quad((xa, y + .015, z0), (xb, y + .015, z0), (xb, y + .015, z1), (xa, y + .015, z1), mat=BLIND, col=tuple(f * lamp[j] * cc[j] for j in range(3)))
    elif t < .88:
        zz = z1 - h * r.uniform(.15, .6)
        R.quad((x0, y + .015, zz), (x1, y + .015, zz), (x1, y + .015, z1), (x0, y + .015, z1), mat=BLIND, col=lc(.4))


def streaks(shape, wins, W, H, seed, amount=.5, length=1.1):
    """Dirt runs under sills. wins: (x0, x1, z) in metres. Returns 0..1 mask, row 0 top."""
    h, w = shape; m = np.zeros(shape, np.float32); rng = np.random.default_rng(seed)
    px = w / W
    nx = fnoise(w, .8, 6, seed=seed, m=8)[0]
    for (x0, x1, z) in wins:
        L = int(length * px); top = int((H - z) * px)
        c0, c1 = int((x0 - .05) * px), int((x1 + .05) * px)
        xs = np.arange(c0, c1); e = smooth(np.minimum(xs - c0, c1 - xs).astype(np.float32), 0, 5)
        edge = np.exp(-np.minimum(xs - c0, c1 - xs) / (px * .09))
        s = np.clip((nx[xs % w] - .35) * 1.6 + edge * .5, 0, 1) * e
        ln = .35 + .65 * rng.random(len(xs)); ln = np.convolve(ln, np.ones(5) / 5, 'same')
        for i in range(L):
            m[(top + i) % h, xs % w] = np.maximum(m[(top + i) % h, xs % w], s * np.clip(1 - i / (L * ln), 0, 1) * min(1, i / 3 + .3))
    return m * amount


def grade(name, col, pane):
    if name == 'glass':        # darker, bluer coated glass
        col = mix(col, col * np.array([.40, .46, .50]), pane)
    if name == 'concrete':     # greyer, calmer stains
        l = col.mean(-1, keepdims=True); g = mix(col, l * np.array([1.03, 1., .95]), .55)
        w = (1 - pane)[..., None]; col = col * (1 - w) + w * (np.where(l < .5, g ** .85 * .92, g * .86))
    return col


def regrade():
    """Apply grade() to colour maps that were baked before it existed."""
    for n in ('glass', 'concrete'):
        p = os.path.join(FAC, 'facade-%s-' % n)
        c = lin(read_img(p + 'color.webp')[..., :3]); o = read_img(p + 'orm.webp'); m, r = o[..., 2], o[..., 1]
        pane = smooth(m, .5, .56) * (1 - smooth(m, .68, .74)) if n == 'glass' else smooth(m, .28, .34) * (1 - smooth(r, .15, .3))
        save_webp(p + 'color.webp', srgb(np.clip(grade(n, c, pane), 0, 1)), 88)


def bake(name, F, R, mats, W, H, res, wins=(), dirt=(.3, .26, .2), damt=.45, glass=(.5, .06, (.5, .56, .6)), vis=.5, wrapz=True, exposure=1.,
         ao_dist=.7, glow=None):
    """F solid module incl. panes, R rooms. Writes the 4 maps."""
    cen = (W / 2, 0, H / 2)
    o = F.obj('F', mats)
    cp = []
    for i in (-1, 0, 1):
        for j in ((-1, 0, 1) if wrapz else (0,)):
            if i or j:
                c = bpy.data.objects.new('cp', o.data); c.location = (W * i, 0, H * j); bpy.context.scene.collection.objects.link(c); cp.append(c)
    a = ortho_bake(cen, (0, 1, 0), (0, 0, 1), W, H, res, 16, ao_dist)
    # second pass: panes gone, outside black, rooms lit
    for c in cp:
        bpy.data.objects.remove(c)
    bpy.data.objects.remove(o)
    keep = [i for i, m in enumerate(F.m) if m != GLASS]
    B = MB()
    for k in ('p', 'n', 'uv', 'c', 'm'):
        setattr(B, k, [getattr(F, k)[i] for i in keep])
    if glow:
        for i, m in enumerate(B.m):
            pass
    bl = black(); B.obj('B', {k: bl for k in range(32)})
    R.obj('R', {ROOM: fm('room', rough=.9), LAMP: emis('lamp', 7.), BLIND: emis('blind', 1.)})
    b = ortho_bake(cen, (0, 1, 0), (0, 0, 1), W, H, res, 20, ao_dist, bounces=3, denoise=True)
    pane = np.clip(a['id'][..., 1], 0, 1); wall = np.clip(a['id'][..., 0], 0, 1)
    met, rgh, gcol = glass
    ao = a['ao']
    col = a['alb']
    st = streaks(col.shape[:2], wins, W, H, 3, damt) * wall if wins else 0 * wall
    col = mix(col, np.array(dirt), st)
    grime = (1 - smooth(ao, .35, .95)) * .3 * wall
    col = mix(col, np.array(dirt) * .8, grime)
    inner = np.clip(b['alb'], 0, 1) * vis * (.35 + .65 * ao[..., None])
    gl = np.array(gcol) * a['alb'] / np.maximum(a['alb'].max(-1, keepdims=True).clip(.05), 1e-3) * np.clip(a['alb'].mean(-1, keepdims=True) * 1., .5, 1.2)
    col = np.where(pane[..., None] > .02, mix(col, np.clip(gl + inner, 0, 1), pane), col)
    rough = a['rough'] * (1 - pane) + rgh * pane + .06 * st; metal = a['metal'] * (1 - pane) + met * pane
    lit = b['comb'][pane > .9].max(-1)
    li = b['comb'] * exposure * .34 / np.percentile(lit, 55)
    if glow is not None:
        li = glow(li, a)
    li = li / (1 + .35 * li.max(-1, keepdims=True))
    col = grade(name, col, pane)
    pre = os.path.join(FAC, 'facade-' + name)
    save_webp(pre + '-color.webp', srgb(np.clip(col, 0, 1)), 86)
    save_webp(pre + '-normal.webp', a['nrm'], 88)
    save_webp(pre + '-orm.webp', np.stack([ao, np.clip(rough, .04, 1), metal], -1), 76)
    save_webp(pre + '-light.webp', srgb(np.clip(li, 0, 1)), 88)
    print(name, [os.path.getsize(pre + '-%s.webp' % k) // 1024 for k in ('color', 'normal', 'orm', 'light')], 'KB; mean albedo', srgb(col.mean((0, 1))), flush=True)


def glass():
    reset(); r = rnd(1); F, R = Bay(), Bay()
    al = (.55, .57, .6)
    M = {TRIM: fm('t', rough=.38, metal=.85, tint=al), GLASS: fm('g', rough=.05, metal=.6, pane=1), PAINT: fm('s', rough=.16, metal=.45, tint=(.17, .22, .27)),
         DARK: fm('d', tint=(.03, .03, .035)), METAL: fm('m', rough=.5, metal=.6, tint=(.3, .32, .34))}
    for f in range(4):
        z = 3 * f
        for i in range(8):
            x = 1.5 * i
            k = r.uniform(.85, 1.15)
            n = V((r.gauss(0, .012), -1, r.gauss(0, .012))).normalized()
            F.quad((x, .05, z + .02), (x + 1.5, .05, z + .02), (x + 1.5, .05, z + .72), (x, .05, z + .72), mat=PAINT, nrm=n, col=(min(1, k),) * 3)
            F.pane(x, x + 1.5, z + .72, z + 3, .05, r, .9)
            F.b(x - .035, x + .035, z, z + 3, -.16, .06, TRIM, (r.uniform(.94, 1),) * 3, 'YzZ')
            F.b(x - .05, x + .05, z, z + 3, -.01, .06, TRIM, (.7,) * 3, 'YzZ')
        F.b(0, 12, z + .69, z + .75, -.05, .06, TRIM, (.9,) * 3, 'YxX'); F.b(0, 12, z - .03, z + .03, -.05, .06, TRIM, (.9,) * 3, 'YxX')
        # opening vent in one pane per floor
        v = r.randrange(8) * 1.5
        F.frame(v + .05, v + 1.45, z + .8, z + 1.5, .05, .045, .05, TRIM, (.8,) * 3)
        for i in range(4):
            room(R, 3 * i + .03, 3 * i + 2.97, z + .75, z + 2.97, .08, r, 'office', 5.)
    bake('glass', F, R, M, 12, 12, (1024, 1024), glass=(.62, .06, (.34, .43, .5)), vis=.12, exposure=1.)


def concrete():
    reset(); r = rnd(2); F, R = Bay(), Bay()
    M = {WALL: fm('w', 'concrete', 4., (1.15, 1.12, 1.05), .88, bump=.02, wall=1), TRIM: fm('t', 'concrete', 3., (1.4, 1.36, 1.28), .85, bump=.015, wall=1),
         GLASS: fm('g', pane=1), PAINT: fm('p', rough=.45, metal=.5, tint=(.22, .2, .18)), METAL: fm('m', 'metal', 2., (.72, .72, .68), .5, .1),
         DARK: fm('d', tint=(.04, .04, .04)), BRICK: fm('agg', 'concrete', 1.5, (.95, .86, .72), .95, bump=.05, wall=1)}
    wins = []
    for f in range(4):
        for i in range(4):
            X, Z = 3 * i, 3 * f; k = r.uniform(.93, 1.05); c = (min(1, k * .93),) * 3
            x0, x1, z0, z1 = X + .42, X + 2.58, Z + .98, Z + 2.62
            F.wall_with_hole(X + .14, X + 2.86, Z + .12, Z + 2.88, x0, x1, z0, z1, .30, WALL, TRIM, c, bev=.13)
            for (a, b, cc, d) in ((X, X + .14, Z, Z + 3), (X + 2.86, X + 3, Z, Z + 3)):
                F.b(a, b, cc, d, -.24, .02, TRIM, c, 'YzZ')
            F.b(X + .14, X + 2.86, Z, Z + .12, -.1, .02, TRIM, c, 'YxX'); F.b(X + .14, X + 2.86, Z + 2.88, Z + 3, -.1, .02, TRIM, c, 'YxX')
            F.b(X + .1, X + 2.9, Z - .012, Z + .012, -.103, -.09, DARK)
            F.b(X + .5, X + 2.5, Z + .27, Z + .74, -.04, .01, BRICK, (min(1, k),) * 3)
            F.b(x0 - .08, x1 + .08, z0 - .11, z0 - .04, -.09, .2, TRIM, (.95,) * 3)
            wins.append((x0 - .05, x1 + .05, z0 - .11))
            y = .27; m = X + 1.5 + r.choice((-.36, 0, .36))
            F.pane(x0, m, z0, z1, y, r, .7); F.pane(m, x1, z0, z1, y, r, .7)
            fc = r.choice([(1, 1, 1)] * 3 + [(2.4, 2.4, 2.3)]); fc = tuple(min(1, q * .42) for q in fc)
            F.frame(x0, x1, z0, z1, y, .07, .06, PAINT, tuple(q * 1.8 if q < .5 else 1 for q in fc), vs=(m,), hs=())
            if r.random() < .3:
                a = X + r.choice((.55, 1.75)); F.b(a, a + .72, z0 - .04, z0 + .42, -.26, .24, METAL, (.95,) * 3)
                F.b(a + .04, a + .68, z0 + .03, z0 + .35, -.27, -.25, DARK, (5, 5, 5))
                for q in range(6):
                    F.b(a + .04, a + .68, z0 + .05 + q * .05, z0 + .072 + q * .05, -.285, -.26, METAL, (.75,) * 3)
            room(R, x0, x1, z0, z1, y + .02, r, 'office' if r.random() < .55 else 'home', 4., .95)
    bake('concrete', F, R, M, 12, 12, (1024, 1024), wins, (.10, .085, .07), .55, glass=(.4, .08, (.085, .11, .13)), vis=.15)


def brick():
    reset(); r = rnd(3); F, R = Bay(), Bay()
    M = {WALL: fm('w', 'plaster', 6., (1, 1, 1), .9, bump=.03, wall=1, brick=(hexl('8f4f3c'), hexl('b06a4c'), hexl('b3a797'))),
         TRIM: fm('t', 'concrete', 3., (1.3, 1.25, 1.12), .85, bump=.01, wall=1), GLASS: fm('g', pane=1),
         PAINT: fm('p', rough=.5, tint=(.82, .81, .77)), METAL: fm('m', 'metal', 2., (.75, .75, .72), .5, .1), DARK: fm('d', tint=(.04, .04, .04)),
         BRICK: fm('sold', 'concrete', 1.5, (1., .42, .3), .9, wall=1)}
    wins = []
    F.b(0, 12, 0, .2, -.06, .01, TRIM, skip='YxX'); F.b(0, 12, .2, .26, -.11, .01, TRIM, skip='YxX')
    for f in range(4):
        for i in range(4):
            X, Z = 3 * i, 3 * f; w = .66
            x0, x1, z0, z1 = X + 1.5 - w, X + 1.5 + w, Z + .8, Z + 2.52
            F.wall_with_hole(X, X + 3, Z + (.2 if f == 0 else 0), Z + 3, x0, x1, z0, z1, .17, WALL)
            F.b(x0 - .1, x1 + .1, z0 - .12, z0, -.09, .15, TRIM); wins.append((x0 - .1, x1 + .1, z0 - .12))
            n = 19                                          # soldier course lintel + keystone
            for q in range(n):
                a = x0 - .14 + (2 * w + .28) * q / n; b = x0 - .14 + (2 * w + .28) * (q + 1) / n
                F.b(a + .006, b - .006, z1, z1 + .24, -.022, .01, BRICK, (r.uniform(.45, 1),) * 3)
            F.b(x0 + w - .09, x1 - w + .09, z1 - .02, z1 + .3, -.055, .01, TRIM)
            y = .16
            zm = (z0 + z1) / 2; F.pane(x0, x1, zm, z1, y - .02, r, .8); F.pane(x0, x1, z0, zm, y, r, .8)
            cc = r.choice([(1, 1, 1)] * 4 + [(.3, .34, .32)])
            F.frame(x0, x1, z0, z1, y - .02, .065, .05, PAINT, cc, hs=(zm,), vs=(x0 + w,))
            if r.random() < .3:
                F.b(x0 + .22, x1 - .22, z0, z0 + .42, -.3, .12, METAL); F.b(x0 + .26, x1 - .26, z0 + .05, z0 + .36, -.31, -.29, DARK, (4, 4, 4))
                for q in range(6):
                    F.b(x0 + .26, x1 - .26, z0 + .06 + q * .05, z0 + .082 + q * .05, -.325, -.3, METAL, (.8,) * 3)
            elif r.random() < .25:                          # flower box
                F.b(x0 + .1, x1 - .1, z0, z0 + .16, -.2, -.02, DARK, (6, 3, 2))
                for q in range(170):
                    a, e = r.uniform(x0 + .1, x1 - .1), r.uniform(.12, .34); s = r.uniform(.035, .06)
                    F.leafy(a, z0 + e, -.2 + r.uniform(-.06, .06), s, DARK, r.choice([(2, 5, 1.2), (3, 7, 2), (2, 5, 1.2), (18, 3, 4)]), r)
            room(R, x0, x1, z0, z1, y + .02, r, 'home', 3.2)
    # rain pipe
    F.M = Matrix.Translation((6, -.09, 0)); F.tube([(0, 0, z) for z in (0, 12)], .055, 10, mat=METAL, col=(.35, .35, .36)); F.M = Matrix()
    for z in (1.6, 4.6, 7.6, 10.6):
        F.b(5.92, 6.08, z, z + .06, -.16, .01, METAL, (.3,) * 3)
    bake('brick', F, R, M, 12, 12, (1024, 1024), wins, (.07, .05, .04), .5, glass=(.4, .07, (.08, .105, .125)), vis=.15)


def render():
    reset(); r = rnd(6); F, R = Bay(), Bay()
    M = {WALL: fm('w', 'plaster', 6., (1.0, .93, .8), .9, bump=.012, wall=1), TRIM: fm('t', 'plaster', 4., (1.1, 1.09, 1.05), .85, wall=1), GLASS: fm('g', pane=1),
         PAINT: fm('p', rough=.55, tint=(1, 1, 1)), METAL: fm('m', rough=.45, metal=.3, tint=(1, 1, 1)), DARK: fm('d', tint=(.04, .04, .04))}
    wins = []; iron = (.045, .05, .055); W = (.8, .79, .76)
    for f in range(4):
        F.b(0, 12, 3 * f - .07, 3 * f + .07, -.035, .01, TRIM, skip='YxX')
        for i in range(4):
            X, Z = 3 * i, 3 * f
            if i % 2:
                x0, x1, z0, z1 = X + .65, X + 2.35, Z + .1, Z + 2.4
                F.wall_with_hole(X, X + 3, Z, Z + 3, x0, x1, z0, z1, .2, WALL); y = .19
                F.pane(x0, X + 1.5, z0, z1, y, r, .7); F.pane(X + 1.5, x1, z0, z1, y, r, .7)
                F.frame(x0, x1, z0, z1, y, .075, .06, PAINT, W, vs=(X + 1.5 - .035, X + 1.5 + .035), hs=(z0 + .35,))
                F.b(X + .18, X + 2.82, Z - .1, Z + .1, -.95, .01, TRIM, (.95,) * 3)
                wins.append((X + .2, X + 2.8, Z - .1))
                yy = -.92
                F.b(X + .2, X + 2.8, Z + 1.02, Z + 1.08, yy - .03, yy + .03, PAINT, iron); F.b(X + .2, X + 2.8, Z + .17, Z + .2, yy - .02, yy + .02, PAINT, iron)
                for q in range(22):
                    a = X + .22 + 2.56 * q / 21; F.b(a - .011, a + .011, Z + .1, Z + 1.05, yy - .012, yy + .012, PAINT, iron)
                if r.random() < .5:
                    a = X + r.choice((.25, 2.0)); F.b(a, a + .75, Z + .12, Z + .68, -.4, -.05, PAINT, (.7, .7, .67)); 
                    F.M = Matrix.Translation((a + .33, -.41, Z + .4)) @ Matrix.Rotation(pi / 2, 4, 'X'); F.lathe([(.22, 0), (.2, .01), (0, .01)], 16, mat=DARK, col=(2, 2, 2)); F.M = Matrix()
                if r.random() < .75:
                    for p in range(r.choice((1, 2, 3))):
                        a = X + r.uniform(.35, 2.5); F.b(a - .11, a + .11, Z + .1, Z + .36, -.75, -.55, PAINT, hexl('a8603f'))
                        for q in range(110):
                            u, e = r.gauss(0, .13), abs(r.gauss(.2, .2)); s = r.uniform(.035, .07)
                            F.leafy(a + u, Z + .34 + e, -.66 + r.uniform(-.1, .1), s, PAINT, r.choice([(.07, .16, .04), (.12, .24, .07), (.05, .12, .04)]), r)
                if r.random() < .35:
                    c = r.choice([(.55, .2, .13), (.2, .32, .36), (.62, .5, .3)])     # rolled awning
                    F.b(x0 - .1, x1 + .1, z1 + .06, z1 + .2, -.2, .01, PAINT, c)
            else:
                w = .6; x0, x1, z0, z1 = X + 1.5 - w, X + 1.5 + w, Z + .92, Z + 2.4
                F.wall_with_hole(X, X + 3, Z, Z + 3, x0, x1, z0, z1, .2, WALL); y = .19
                F.pane(x0, X + 1.5, z0, z1, y, r, .7); F.pane(X + 1.5, x1, z0, z1, y, r, .7)
                F.frame(x0, x1, z0, z1, y, .07, .06, PAINT, W, vs=(X + 1.5,), hs=(z1 - .42,))
                F.b(x0 - .12, x1 + .12, z0 - .1, z0, -.1, .18, TRIM); wins.append((x0 - .12, x1 + .12, z0 - .1))
                for (a, b) in ((x0 - .12, x0), (x1, x1 + .12)):
                    F.b(a, b, z0, z1 + .12, -.03, .01, TRIM)
                F.b(x0, x1, z1, z1 + .12, -.03, .01, TRIM)
                g = hexl('4f6b58'); half = r.random() < .2
                for sg in (0, 1):
                    a, b = (x0 - w - .02, x0 - .02) if sg == 0 else (x1 + .02, x1 + w + .02)
                    if half and sg:
                        a, b = X + 1.5, x1
                    dy = .16 if half and sg else 0
                    F.b(a, b, z0 + .01, z1 - .01, -.065 + dy, -.02 + dy, PAINT, tuple(q * .8 for q in g))
                    F.frame(a, b, z0 + .01, z1 - .01, -.065 + dy, .055, .025, PAINT, g, hs=((z0 + z1) / 2,))
                    n = 26
                    for q in range(n):
                        zz = z0 + .08 + (z1 - z0 - .16) * q / n
                        F.quad((a + .055, -.068 + dy, zz), (b - .055, -.068 + dy, zz), (b - .055, -.09 + dy, zz + .045), (a + .055, -.09 + dy, zz + .045), mat=PAINT,
                               col=tuple(t * r.uniform(.9, 1.05) for t in g), nrm=V((0, -1, -.45)).normalized())
            room(R, x0, x1, z0, z1, y + .02, r, 'home', 3.4)
    bake('render', F, R, M, 12, 12, (1024, 1024), wins, (.2, .17, .13), .42, glass=(.38, .08, (.08, .105, .12)), vis=.15, ao_dist=1.)


def shop():
    reset(); r = rnd(8); F, R = Bay(), Bay()
    M = {WALL: fm('w', 'plaster', 4., (.75, .72, .66), .88, bump=.01, wall=1), TRIM: fm('t', 'concrete', 4., (1.3, 1.25, 1.15), .85, bump=.01, wall=1),
         GLASS: fm('g', pane=1), PAINT: fm('p', rough=.45), METAL: fm('m', rough=.35, metal=.8), DARK: fm('d', rough=.7), BRICK: fm('cl', rough=.92)}
    cols = [hexl('23443c'), hexl('7c2f28'), hexl('26364f'), hexl('3a3633')]
    aw = [(hexl('d8d2c2'), hexl('2f5a4c')), (hexl('dfd6c4'), hexl('9c3b30')), None, (hexl('c9a25a'), hexl('c9a25a'))]
    sign = [hexl('1d3a33'), hexl('d9cfba'), hexl('dfe3e4'), hexl('2a2725')]
    F.quad((0, .02, 0), (16, .02, 0), (16, .02, 4), (0, .02, 4), mat=WALL)   # placeholder plane, holes are cut by rebuilding below
    F.p.clear(); F.n.clear(); F.uv.clear(); F.c.clear(); F.m.clear()
    glowrects = []
    for s in range(4):
        X = 4 * s; c = cols[s]
        for a in (X, X + 3.8):
            F.b(a, a + .2, 0, 4, -.14, .3, TRIM, skip='YzZ'); F.b(a, a + .2, 0, .3, -.18, 0, TRIM); F.b(a, a + .2, 3.72, 3.86, -.19, 0, TRIM)
        F.b(X + .2, X + 3.8, 3.86, 4, -.2, .3, TRIM, skip='YxXZ')
        F.b(X + .2, X + 3.8, 2.95, 3.86, 0, .3, PAINT, c, 'YxX')
        F.b(X + .3, X + 3.7, 3.16, 3.78, -.09, 0, PAINT, sign[s]); F.frame(X + .27, X + 3.73, 3.13, 3.81, -.07, .04, .05, METAL if s == 2 else PAINT, (.6, .5, .3))
        glowrects.append((X + .31, X + 3.69, 3.17, 3.77))
        for q in range(4):
            a = X + .7 + .87 * q; F.b(a - .015, a + .015, 3.8, 3.84, -.36, 0, METAL, (.2, .2, .2)); F.b(a - .05, a + .05, 3.77, 3.84, -.42, -.32, METAL, (.15,) * 3)
        d0 = X + (2.72, .32, 1.55, 2.62)[s]; d1 = d0 + .95; y = .22
        # door
        F.b(d0 - .08, d0, 0, 2.95, -.02, .3, PAINT, c); F.b(d1, d1 + .08, 0, 2.95, -.02, .3, PAINT, c)
        F.pane(d0, d1, .02, 2.95, y + .1, r, .4); F.frame(d0, d1, .02, 2.2, y + .1, .09, .06, PAINT, c, hs=(.22,)); F.frame(d0, d1, 2.2, 2.95, y + .1, .06, .06, PAINT, c)
        F.b(d0 + .1, d1 - .1, .06, .24, y + .03, y + .09, PAINT, c); F.b(d1 - .17, d1 - .13, .85, 1.35, y - .05, y + .05, METAL, (.8, .7, .45))
        room(R, d0, d1, .02, 2.95, y + .14, rnd(s), 'home', 3., .7)
        for a, b in ((X + .2, d0 - .08), (d1 + .08, X + 3.8)):
            if b - a < .15:
                F.b(a, b, 0, 2.95, 0, .3, PAINT, c); continue
            F.b(a, b, 0, .5, -.03, .3, PAINT, c); F.b(a, b, .5, .56, -.07, .3, PAINT, tuple(min(1, q * 1.3) for q in c))
            for q in range(max(1, int((b - a) / .6))):
                n = max(1, int((b - a) / .6)); w = (b - a) / n; F.frame(a + q * w + .06, a + q * w + w - .06, .08, .43, -.03, .025, .02, PAINT, c)
            F.pane(a, b, .56, 2.95, y, r, .4); n = 2 if b - a > 1.4 else 1
            F.frame(a, b, .56, 2.95, y, .06, .07, PAINT, c, vs=[a + (b - a) / n * (q + 1) for q in range(n - 1)], hs=(2.4,))
            # display
            x0, x1, z0, z1 = a, b, .56, 2.95; rr = rnd(40 + s * 3 + int(a * 10))
            m = Bay(); w = x1 - x0; g = R
            bc = [(.62, .5, .36), (.6, .55, .48), (.7, .72, .74), (.45, .3, .2)][s]
            g.quad((x0, 1.7, z0), (x1, 1.7, z0), (x1, 1.7, z1), (x0, 1.7, z1), mat=ROOM, col=bc)
            for q in ((x0, 1), (x1, -1)):
                k = [(q[0], y + .02, z0), (q[0], 1.7, z0), (q[0], 1.7, z1), (q[0], y + .02, z1)]
                g.face(k if q[1] > 0 else k[::-1], mat=ROOM, col=bc)
            g.quad((x0, y + .02, z0), (x1, y + .02, z0), (x1, 1.7, z0), (x0, 1.7, z0), mat=ROOM, col=(.4, .3, .2))
            g.quad((x0, 1.7, z1), (x1, 1.7, z1), (x1, y + .02, z1), (x0, y + .02, z1), mat=ROOM, col=(.7,) * 3)
            lk = [(1, .82, .56), (1, .74, .45), (.92, .97, 1), (1, .78, .5)][s]
            for q in range(max(1, int(w / .55))):
                u = x0 + w * (q + .5) / max(1, int(w / .55)); g.box((u, .75, z1 - .1), (.1, .1, .1), LAMP, tuple(k * 2.6 for k in lk))
            pal = [[(.5, .1, .06), (.7, .4, .05), (.15, .35, .08), (.6, .55, .1)], [(.6, .4, .2), (.75, .55, .3), (.5, .28, .12)],
                   [(.1, .15, .3), (.6, .15, .15), (.75, .75, .72), (.08, .08, .1)], [(.4, .1, .08), (.1, .25, .2), (.6, .5, .3), (.1, .1, .25)]][s]
            if s == 2:      # clothes: mannequins
                for q in range(max(1, int(w / .62))):
                    u = x0 + (q + .5) * w / max(1, int(w / .62)); cc = rr.choice(pal); c2 = rr.choice(pal)
                    g.lathe([(.03, 0), (.09, .1), (.13, .75), (.17, .8), (.12, 1.05), (.2, 1.32), (.05, 1.42), (.05, 1.47)], 12, (u, .7, z0), ROOM, cc)
                    g.lathe([(.14, .55), (.16, .8), (.13, 1.04), (.21, 1.33), (.06, 1.4)], 12, (u, .69, z0), ROOM, c2); g.lathe([(.04, 1.45), (.085, 1.52), (.09, 1.6), (.05, 1.69), (0, 1.71)], 12, (u, .7, z0), ROOM, (.75, .7, .65))
            else:           # shelves with goods
                for q in range(4):
                    zz = z0 + .02 + q * .5; g.box(((x0 + x1) / 2, .85 + .12 * q, zz), (w - .06, .3, .035), ROOM, (.4, .28, .16))
                    u = x0 + .06
                    while u < x1 - .14:
                        ww = rr.uniform(.07, .17); hh = rr.uniform(.12, .34) if s != 1 else rr.uniform(.08, .16)
                        if rr.random() < .88:
                            cc = tuple(k * rr.uniform(.6, 1.3) for k in rr.choice(pal))
                            if s == 3:
                                g.lathe([(ww * .35, 0), (ww * .38, hh * .6), (ww * .14, hh * .75), (ww * .13, hh)], 10, (u + ww / 2, .75 + .12 * q, zz + .02), ROOM, cc)
                            elif s == 1:
                                g.lathe([(ww * .45, 0), (ww * .55, hh * .4), (ww * .35, hh * .85), (0, hh)], 10, (u + ww / 2, .75 + .12 * q, zz + .02), ROOM, cc)
                            else:
                                for t in range(5):
                                    g.lathe([(0.001, 0), (.035, .02), (.04, .05), (.02, .085), (0, .09)], 8, (u + rr.uniform(0, ww), .72 + .12 * q + rr.uniform(-.06, .06), zz + .02 + rr.uniform(0, .1)), ROOM, cc)
                        u += ww + .02
        if aw[s]:
            n = 14; a0, a1 = X + .25, X + 3.75
            for q in range(n):
                a, b = a0 + (a1 - a0) * q / n, a0 + (a1 - a0) * (q + 1) / n; cc = aw[s][q % 2]
                F.quad((a, -.95, 2.72), (b, -.95, 2.72), (b, 0, 3.1), (a, 0, 3.1), mat=BRICK, col=cc); 
                F.face([(a, -.95, 2.56), ((a + b) / 2, -.95, 2.5), (b, -.95, 2.56), (b, -.95, 2.72), (a, -.95, 2.72)], mat=BRICK, col=tuple(k * .9 for k in cc))
    lamps = [(1, .86, .62), (1, .85, .6), (.9, .96, 1), (1, .8, .52)]

    def glow(li, a):
        h, w = li.shape[:2]; px = w / 16; u, v = np.meshgrid((np.arange(w) + .5) / px, 4 - (np.arange(h) + .5) / px)
        for s, (x0, x1, z0, z1) in enumerate(glowrects):
            m = ((u > x0) & (u < x1) & (v > z0) & (v < z1)).astype(np.float32)
            g = sum(np.exp(-((u - (4 * s + .7 + .87 * q)) / .3) ** 2) for q in range(4)) * np.exp(-(z1 - v) / .45) * .9 + .25
            li = li + (a['alb'] * .8 + .12) * m[..., None] * g[..., None] * np.array(lamps[s])
        return li
    bake('shop', F, R, M, 16, 4, (1024, 256), glass=(.12, .08, (.035, .045, .05)), vis=.5, wrapz=False, ao_dist=.8, glow=glow)


def sheet(out):
    """Flat lit view of the finished sets, for eyeballing only."""
    rows = []
    L = np.array([.45, .5, .74]); L = L / np.linalg.norm(L)
    for n in ('glass', 'concrete', 'brick', 'render', 'shop'):
        g = lambda k: read_img(os.path.join(FAC, 'facade-%s-%s.webp' % (n, k)))[..., :3]
        c, nn, o, li = lin(g('color')), g('normal') * 2 - 1, g('orm'), lin(g('light'))
        nn = nn / np.linalg.norm(nn, axis=-1, keepdims=True)
        sky = np.clip(.5 + nn[..., 1:2] * .5 + nn[..., :1] * .0, 0, 1) * np.array([.5, .65, .85])
        day = c * (1 - o[..., 2:]) * (np.clip(nn @ L, 0, 1)[..., None] * 2.2 + sky * .7) * (.2 + .8 * o[..., :1]) + c * o[..., 2:] * np.array([.6, .75, .95]) * (1.3 - o[..., 1:2])
        night = c * np.array([.03, .04, .07]) + li
        for k, a in (('day', day), ('night', night)):
            write_png(os.path.join(TMP, 'f_%s_%s.png' % (n, k)), srgb(a))
    F = [read_img(os.path.join(TMP, 'f_%s_%s.png' % (n, k))) for k in ('day', 'night') for n in ('glass', 'concrete', 'brick', 'render')]
    F = [resize(f, 512, 512) for f in F]
    write_png(out, np.concatenate([np.concatenate(F[:4], 1), np.concatenate(F[4:], 1)], 0))


for a in (args() if __name__ == '__main__' else []):
    if a.startswith('sheet='):
        sheet(a[6:])
    else:
        globals()[a]()
