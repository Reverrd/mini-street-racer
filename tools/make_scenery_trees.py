"""Trees and plants.  Usage: -- pine pine-b broadleaf palm saguaro shrub"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_scenery_lib import *

T = lambda n, k: os.path.join(TEX, '%s_%s.webp' % (n, k))
BARK, LEAF = 0, 1


def std(name, tex, **k):
    return material(name, T(tex, 'c'), T(tex, 'n'), T(tex, 'o'), **k)


def card(mb, frames, uvr, nfn, tint, mat=LEAF, flipv=False):
    """frames: [(point, half width vector, tint)], uvr=(u0,v0,u1,v1) in top-left pixels /1024 fractions."""
    u0, t0, u1, t1 = uvr
    if flipv:
        t0, t1 = t1, t0
    n = len(frames)
    for i in range(n - 1):
        (a, wa, ca), (b, wb, cb) = frames[i], frames[i + 1]
        ua, ub = u0 + (u1 - u0) * i / (n - 1), u0 + (u1 - u0) * (i + 1) / (n - 1)
        q = [a - wa, b - wb, b + wb, a + wa]
        uv = [(ua, 1 - t1), (ub, 1 - t1), (ub, 1 - t0), (ua, 1 - t0)]
        cc = [ca, cb, cb, ca]
        g = (q[1] - q[0]).cross(q[3] - q[0])
        N = [nfn(x) for x in q]
        if g.dot(sum(N, V((0, 0, 0)))) < 0:
            q.reverse(); uv.reverse(); cc.reverse(); N.reverse(); g = -g
        gn = g.normalized()
        N = [(k * .8 + gn * .2).normalized() for k in N]
        mb.face(q, mat=mat, uv=uv, col=[tint(x, c) for x, c in zip(q, cc)], nrm=N)


def impostor(ob, atlas, rect, w, h):
    """Render the finished lod0 (emission only) into the atlas rectangle (pixels x,y,w,h)."""
    sc = cycles(48)
    ms = list(ob.data.materials)
    for i, m in enumerate(ms):
        e = m.copy(); nt = e.node_tree
        p = nt.nodes['Principled BSDF']; out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        em = nt.nodes.new('ShaderNodeEmission'); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
        mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
        l = p.inputs['Base Color'].links
        if l:
            nt.links.new(l[0].from_socket, mx.inputs[6])
        nt.links.new(vc.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], em.inputs[0])
        if p.inputs['Alpha'].links:
            tr = nt.nodes.new('ShaderNodeBsdfTransparent'); ms2 = nt.nodes.new('ShaderNodeMixShader')
            gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .4
            nt.links.new(p.inputs['Alpha'].links[0].from_socket, gt.inputs[0]); nt.links.new(gt.outputs[0], ms2.inputs[0])
            nt.links.new(tr.outputs[0], ms2.inputs[1]); nt.links.new(em.outputs[0], ms2.inputs[2])
            nt.links.new(ms2.outputs[0], out.inputs[0])
        else:
            nt.links.new(em.outputs[0], out.inputs[0])
        ob.data.materials[i] = e
    x, y, pw, ph = rect
    ortho_cam((0, 0, h / 2), (0, 1, 0), (0, 0, 1), w, h, (pw, ph))
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'
    f = os.path.join(TMP, 'imp.exr'); sc.render.filepath = f
    bpy.ops.render.render(write_still=True)
    a = read_img(f); os.remove(f)
    al = np.clip(a[..., 3], 0, 1); rgb = a[..., :3] / np.maximum(al, 1e-4)[..., None]
    rgb = dilate(np.clip(rgb, 0, 1), al, 40)
    atlas[y:y + ph, x:x + pw] = np.concatenate([srgb(rgb), al[..., None]], -1)
    for i, m in enumerate(ms):
        ob.data.materials[i] = m


def crossed(mb, w, h, rect, size, cen, planes=2, tint=(1, 1, 1)):
    x, y, pw, ph = rect; W, H = size
    for k in range(planes):
        an = pi * k / planes
        s = V((math.cos(an), math.sin(an), 0)) * w / 2
        for zi in range(2):
            for si in (-1, 0):
                z0, z1 = h * zi / 2, h * (zi + 1) / 2
                q = [s * si + V((0, 0, z0)), s * (si + 1) + V((0, 0, z0)), s * (si + 1) + V((0, 0, z1)), s * si + V((0, 0, z1))]
                uu = lambda t: (x + pw * (t + 1) / 2) / W
                vv = lambda z: 1 - (y + ph * (1 - z / h)) / H
                uv = [(uu(si), vv(z0)), (uu(si + 1), vv(z0)), (uu(si + 1), vv(z1)), (uu(si), vv(z1))]
                pn = V((-math.sin(an), math.cos(an), 0)) * -1
                N = [((p - cen).normalized() * .75 + pn * .5 + V((0, 0, .15))).normalized() for p in q]
                mb.face(q, mat=LEAF, uv=uv, nrm=N, col=tint)


def finish(name, mb, atlas, rect, w, h, cen, bark, q=80, tint=(1, 1, 1), extra=None):
    f0 = os.path.join(TEX, name + '_leaf0.webp'); save_webp(f0, atlas, 95)
    mats = {BARK: bark, LEAF: material('leaves', f0, rough=.62, alpha=True)}
    if extra:
        mats.update(extra)
    o0 = mb.obj('lod0', mats)
    if rect:
        impostor(o0, atlas, rect, w, h)
        f1 = os.path.join(TEX, name + '_leaf.webp'); save_webp(f1, atlas, q)
        lm = material('leaves', f1, rough=.62, alpha=True)
        o0.data.materials[list(o0.data.materials).index(mats[LEAF])] = lm
        b = MB(); crossed(b, w, h, rect, (atlas.shape[1], atlas.shape[0]), cen, tint=tint)
        o1 = b.obj('lod1', {LEAF: lm})
        export(os.path.join(ENV, name + '.glb'), [(o0, 'lod0'), (o1, 'lod1')])


# ---------------------------------------------------------------- conifers
def conifer(name, H, R, seed, z0, whorl, per, lean, thin, power, droop, tintc):
    reset(); r = rnd(seed); mb = MB()
    atlas = np.load(os.path.join(TEX, 'needles.npy')).copy()
    A, B = (0, 0, 1, 480 / 1024), (0, 480 / 1024, 704 / 1024, 960 / 1024)
    tr = lambda z: V((math.sin(z * .5 + seed) * .06 * lean, math.cos(z * .4) * .06 * lean, z))
    n = 6
    zs = [0, .35, 2, H * .45, H * .75, H]
    rad = [.26 * H / 11, .18 * H / 11, .155 * H / 11, .1 * H / 11, .05 * H / 11, .012]
    mb.tube([tr(z) for z in zs], rad, 7, mat=BARK, vs=2, us=2, col=lambda i, j: (.75, .72, .7) if zs[min(i, 5)] > z0 else (1, 1, 1))
    cen = lambda p: V((0, 0, max(z0, p.z * .75 - .3)))
    nfn = lambda p: ((p - cen(p)).normalized() + V((0, 0, .25))).normalized()
    z = z0; k = 0
    while z < H - .35:
        t = (z - z0) / (H - z0)
        L = R * (1 - t) ** power * (1 if t > .06 else .8) + .32
        cnt = per if t < .75 else per - 1
        for i in range(cnt):
            if r.random() < thin:
                continue
            an = (i + r.uniform(-.3, .3)) / cnt * 2 * pi + k * 2.4
            l = L * r.uniform(.62, 1.16)
            d = V((math.cos(an), math.sin(an), 0)); s = V((-d.y, d.x, 0))
            pit = math.radians(-droop + (droop + 42) * t ** 1.3 + r.uniform(-14, 14))
            zz = z + r.uniform(-.24, .24)
            roll = r.choice((-1, 1)) * r.uniform(.45, 1.1)
            uvr, asp = (A, .47) if l > 1.35 or r.random() < .3 else (B, .64)
            hw = l * asp / 2 * (1.08 if l < 1 else 1)
            dirn = d * math.cos(pit) + V((0, 0, math.sin(pit)))
            up = s.cross(dirn).normalized() * -1
            side = (s * math.cos(roll) + up * math.sin(roll)) * hw
            p0 = tr(zz); fr = []
            for j in range(3):
                q = j / 2
                p = p0 + dirn * l * q + V((0, 0, -.10 * l * math.sin(q * pi) + .05 * l * q * q))
                fr.append((p, side, q))
            shade = r.uniform(.86, 1.08)

            def tint(p, q, shade=shade, l=l):
                rr = math.hypot(p.x, p.y)
                a = (.34 + .66 * min(1, rr / max(.4, L * .8)) ** .9) * shade * (.86 + .14 * min(1, (p.z - z0) / 3 + .3))
                return tuple(a * c for c in tintc)
            card(mb, fr, uvr, nfn, tint, flipv=r.random() < .5)
        z += whorl * (1 - .35 * t); k += 1
    for i in range(3):   # leader shoot
        an = i * pi / 3; s = V((math.cos(an), math.sin(an), 0)) * .24
        card(mb, [(tr(H - .75), s, 0), (tr(H + .32), s, 1)], B, nfn, lambda p, q: tuple(c * .95 for c in tintc))
    w = 2 * R + .9; h = H + .45
    ph = 544; pw = 320
    w = max(w, h * pw / ph)
    h = w * ph / pw
    finish(name, mb, atlas, (704, 480, pw, ph), w, h, V((0, 0, H * .35)), std('bark', 'bark'), q=80)


def pine():
    conifer('pine', 10.6, 2.45, 3, 1.0, .40, 8, 1, .05, .82, 24, (1, 1, 1))


def pine_b():
    conifer('pine-b', 11.8, 1.5, 11, 2.3, .40, 8, 2.2, .1, .62, 34, (.97, 1.0, .86))


# ---------------------------------------------------------------- street tree
def broadleaf():
    name = 'broadleaf'; reset(); r = rnd(12); mb = MB()
    atlas = np.load(os.path.join(TEX, 'leaves.npy')).copy()
    rects = [(0, 0, .5, .5), (.5, 0, 1, .5), (0, .5, .5, 1)]
    zs = [0, .25, 1.2, 2.4, 3.6]
    tr = lambda z: V((.07 * math.sin(z * 1.3), .06 * math.sin(z * .9 + 1), z))
    mb.tube([tr(z) for z in zs], [.22, .155, .13, .12, .09], 8, mat=BARK, vs=2, us=1)
    blobs = [(V((.1, -.1, 5.75)), 1.35), (V((-.75, .5, 5.35)), 1.15), (V((.8, .35, 5.3)), 1.15)]
    for i in range(5):
        an = i / 5 * 2 * pi + .4 + r.uniform(-.25, .25)
        blobs.append((V((math.cos(an) * r.uniform(1.15, 1.5), math.sin(an) * r.uniform(1.15, 1.5), r.uniform(3.75, 4.75))), r.uniform(1.05, 1.35)))
    blobs.append((V((.1, 0, 4.4)), 1.4))
    for c, rr in blobs[:1] + blobs[3:8]:
        a = tr(r.uniform(2.1, 2.9)); m = a.lerp(c, .5) + V((0, 0, -.15))
        mb.tube([a, m, a.lerp(c, .95)], [.075, .05, .02], 5, mat=BARK, vs=2, us=1, col=(.75, .75, .72))
    C = V((0, 0, 4.4))

    def nfn(p):
        q = p - C
        return V((q.x / 2.5, q.y / 2.5, q.z / 2.3 + .12)).normalized()
    n = 322; w = [b[1] ** 2 for b in blobs]
    for i in range(n):
        c, rr = r.choices(blobs, w)[0]
        z = r.uniform(-.85, 1); an = r.uniform(0, 2 * pi); s = math.sqrt(1 - z * z)
        d = V((s * math.cos(an), s * math.sin(an), z))
        p = c + d * rr * r.uniform(.55, .95)
        # outward facing, tumbled
        nn = (d + V((r.gauss(0, .55), r.gauss(0, .55), r.gauss(0, .55)))).normalized()
        a = nn.cross(V((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1)))).normalized(); b = nn.cross(a)
        sz = r.uniform(.5, .72)
        sh = r.uniform(.84, 1.1)

        def tint(q, _, sh=sh):
            e = q - C; rad = math.sqrt((e.x / 2.6) ** 2 + (e.y / 2.6) ** 2 + (e.z / 2.45) ** 2)
            k = (.42 + .58 * smooth(np.float32(rad), .35, 1.)) * (.8 + .2 * smooth(np.float32(q.z), 2.8, 5.5)) * sh
            return (float(k), float(k), float(k * .97))
        card(mb, [(p - a * sz, b * sz, 0), (p + a * sz, b * sz, 1)], r.choice(rects), nfn, tint)
    finish(name, mb, atlas, (512, 512, 512, 512), 7.3, 7.3, V((0, 0, 3.6)), std('bark', 'bark'))


# ---------------------------------------------------------------- palm
def palm():
    name = 'palm'; reset(); r = rnd(5); mb = MB()
    atlas = np.load(os.path.join(TEX, 'palm.npy')).copy()
    H = 7.6
    tr = lambda z: V((.75 * (z / H) ** 1.8 - .15, .12 * math.sin(z * .5), z))
    zs = [0, .3, .9, 2.2, 3.6, 5., 6.3, 7.2, H]
    mb.tube([tr(z) for z in zs], [.3, .23, .185, .165, .155, .15, .15, .2, .13], 9, mat=BARK, vs=1, us=1)
    top = tr(H); C = top + V((0, 0, -.9))
    nfn = lambda p: ((p - C).normalized() + V((0, 0, .35))).normalized()
    uvr = (0, 0, 1, 352 / 1024)
    N = 27
    for i in range(N):
        t = i / (N - 1)                       # 0 = youngest, upright ; 1 = oldest, hanging
        an = i * 2.39996 + r.uniform(-.2, .2)
        pit = math.radians(76 - 98 * t + r.uniform(-7, 7)); L = 2.75 * (.8 + .35 * math.sin(t * pi)) * r.uniform(.92, 1.08)
        d = V((math.cos(an), math.sin(an), 0)); s = V((-d.y, d.x, 0))
        p = top + d * .08 + V((0, 0, .1 - .3 * t)); fr = []; seg = 4
        roll = r.uniform(-.3, .3)
        sag = math.radians(62 + 30 * t)
        for j in range(seg + 1):
            q = j / seg; a = pit - sag * q ** 1.25
            fr.append((p.copy(), a, q)); p = p + (d * math.cos(a) + V((0, 0, math.sin(a)))) * L / seg
        sh = r.uniform(.88, 1.08); dry = t > .88
        col = (1.25, .92, .62) if dry else (1, 1, 1)
        # two leaf halves folded down from the midrib like a tent
        for sg in (-1, 1):
            f2 = []
            for (pp, a, q) in fr:
                up = V((-d.x * math.sin(a), -d.y * math.sin(a), math.cos(a)))
                fold = math.radians(28 + 14 * t)
                w = (s * sg * math.cos(fold) - up * math.sin(fold)) * L * .172
                w = Quaternion(d, roll) @ w
                f2.append((pp + w * .5, w * .5, q))
            v = (0, 176 / 1024, 1, 0) if sg > 0 else (0, 176 / 1024, 1, 352 / 1024)

            def tint(p, q, sh=sh, col=col):
                k = sh * (.42 + .58 * min(1, q * 1.7))
                return tuple(min(1, k * c) for c in col)
            card(mb, f2, v, nfn, tint)
    finish(name, mb, atlas, (0, 360, 590, 664), 8.35, 8.35 * 664 / 590, C + V((0, 0, -1)), std('bark', 'palmbark'))


# ---------------------------------------------------------------- saguaro
def saguaro():
    reset(); mb = MB(); r = rnd(2)

    def rib(k, amp):
        return lambda th, i: 1 - amp * (.5 - .5 * math.cos(k * th))

    def column(b, path, rad, k, sides, amp):
        def col(i, j):
            groove = .5 - .5 * math.cos(k * 2 * pi * j / sides)
            f = 1 - .42 * groove
            return (f, f, f)
        b.tube(path, rad, sides, mat=0, vs=1, us=k / 4 , ribs=rib(k, amp), col=col)
        
    def build(b, k, mult, rings, krings, ar):
        H = 6.2
        zs = np.linspace(0, 1, rings)
        prof = lambda t: .27 * (1 + .22 * math.sin(min(1, t * 1.25) * pi * .85)) 
        path, rad = [], []
        for t in zs:
            path.append(V((.05 * math.sin(t * 3), 0, t * (H - .28)))); rad.append(prof(t))
        for a in (.5, .85, 1.):
            path.append(V((.05 * math.sin(3), 0, H - .28 + .28 * math.sin(a * pi / 2)))); rad.append(max(1e-6, prof(1) * math.cos(a * pi / 2)))
        column(b, path, rad, k, k * mult, .2)
        for (z, an, out, h, rr) in ((2.5, .25, .78, 2.3, .185), (3.15, 3.5, .7, 1.75, .165)):
            d = V((math.cos(an), math.sin(an), 0)); p = [V((0, 0, z)) + d * .12, V((0, 0, z + .02)) + d * out * .62, V((0, 0, z + .16)) + d * out * .92,
                                                         V((0, 0, z + .5)) + d * out * 1.05, V((0, 0, z + h * .75)) + d * out * 1.08]
            ra = [rr * .72, rr * .92, rr, rr * 1.08, rr * 1.05]
            for a in (.0, .55, 1.):
                p.append(V((0, 0, z + h - rr + rr * math.sin(a * pi / 2))) + d * out * 1.06); ra.append(max(1e-6, rr * .92 * math.cos(a * pi / 2)))
            if not ar:
                p = [p[0], p[2], p[4], p[-1]]; ra = [ra[0], ra[2], ra[4], 1e-6]
            column(b, p, ra, krings, krings * (mult if ar else 1), .17)
    build(mb, 11, 2, 5, 7, True)
    lo = MB(); build(lo, 5, 1, 2, 4, False)
    mb.ao(1.2, floor=.45); lo.ao(1.2, floor=.45)
    m = {0: std('cactus', 'cactus')}
    print('sag', mb.tris(), lo.tris())
    export(os.path.join(ENV, 'saguaro.glb'), [(mb.obj('lod0', m), 'lod0'), (lo.obj('lod1', m), 'lod1')])


# ---------------------------------------------------------------- shrub
def shrub():
    name = 'shrub'; reset(); r = rnd(4); mb = MB()
    atlas = np.load(os.path.join(TEX, 'shrub.npy')).copy()
    C = V((0, 0, .1))
    nfn = lambda p: ((p - C).normalized() + V((0, 0, .2))).normalized()
    rects = [(0, 0, 1 / 3, 1), (1 / 3, 0, 2 / 3, 1)]
    # sprigs radiate from the root in all directions, each card twisted freely around its own axis
    N = 120
    for i in range(N):
        z = (i + .5) / N; an = i * 2.39996 + r.uniform(-.3, .3); q = math.sqrt(1 - z * z)
        d = V((q * math.cos(an), q * math.sin(an), z * .95 + .12)).normalized()
        L = r.uniform(.62, .85); w = L * r.uniform(.42, .55); R0 = r.uniform(.12, .5) * (1.15 if z < .4 else 1)
        s = d.cross(V((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1)))).normalized()
        base = d * R0 + V((r.uniform(-.12, .12), r.uniform(-.12, .12), .04)); sh = r.uniform(.82, 1.12); uvr = r.choice(rects)

        def tint(p, sh=sh):
            k = (.34 + .66 * smooth(np.float32(math.sqrt(p.x ** 2 + p.y ** 2 + (p.z * 1.05) ** 2)), .3, 1.15)) * sh
            return (float(k),) * 3
        q = [base - s * w, base + s * w, base + d * L + s * w, base + d * L - s * w]
        q = [V((p.x, p.y, max(-.06, p.z))) for p in q]
        uv = [(uvr[0], .1), (uvr[2], .1), (uvr[2], 1), (uvr[0], 1)]; M = [nfn(x) for x in q]
        if (q[1] - q[0]).cross(q[2] - q[0]).dot(sum(M, V((0, 0, 0)))) < 0:
            q.reverse(); uv.reverse(); M.reverse()
        mb.face(q, mat=LEAF, uv=uv, nrm=M, col=[tint(x) for x in q])
    finish(name, mb, atlas, (1024, 0, 512, 512), 2.7, 2.7, V((0, 0, .1)), None)


for a in args():
    globals()[a.replace('-', '_')]()
