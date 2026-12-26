"""Shared helpers for the make_scenery_*.py Blender scripts (run inside Blender 4.5).

Everything is built in Blender space (Z up, front = -Y), which the glTF exporter
turns into Y up, front = +Z.  Every script takes its scratch folder from the
SCENERY_TMP environment variable and writes finished files into public/assets.
"""
import bpy, os, sys, math, json, struct, random, subprocess
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
import OpenImageIO as oiio

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TMP = os.environ.get('SCENERY_TMP', '/tmp/scenery')
RAW = os.environ.get('SCENERY_RAW', '')
FFMPEG = os.environ.get('SCENERY_FFMPEG', 'ffmpeg')
TEX = os.path.join(TMP, 'tex')
ENV = os.path.join(ROOT, 'public/assets/models/environment')
BLD = os.path.join(ROOT, 'public/assets/models/buildings')
FAC = os.path.join(ROOT, 'public/assets/textures/environment')
for d in (TMP, TEX, ENV, BLD, FAC):
    os.makedirs(d, exist_ok=True)
V = Vector
pi = math.pi


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def reset():
    _img.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------- images
def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)


def lin(a):
    a = np.asarray(a, dtype=np.float32)
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def hexl(h):
    h = h.lstrip('#')
    return tuple(float(x) for x in lin([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]))


def write_png(path, a):
    """a: HxWxC float 0..1, already display encoded, row 0 = top."""
    a = np.clip(a, 0, 1)
    if a.ndim == 2:
        a = a[..., None].repeat(3, 2)
    b = np.ascontiguousarray((a * 255 + .5).astype(np.uint8))
    o = oiio.ImageOutput.create(path)
    o.open(path, oiio.ImageSpec(b.shape[1], b.shape[0], b.shape[2], 'uint8'))
    o.write_image(b)
    o.close()


def read_img(path):
    i = oiio.ImageInput.open(path)
    a = i.read_image('float')
    i.close()
    return np.array(a)


def save_webp(path, a, q=80):
    png = os.path.join(TMP, 'tmp_%d.png' % os.getpid())
    write_png(png, a)
    fmt = 'yuva420p' if a.ndim == 3 and a.shape[2] == 4 else 'yuv420p'
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-pix_fmt', fmt,
                    '-quality', str(q), '-compression_level', '6', path], check=True)
    os.remove(png)
    return path


def resize(a, w, h):
    """Box filter by integer factor when possible, else bilinear."""
    H, W = a.shape[:2]
    if a.ndim == 2:
        return resize(a[..., None], w, h)[..., 0]
    if W % w == 0 and H % h == 0:
        fx, fy = W // w, H // h
        return a.reshape(h, fy, w, fx, -1).mean((1, 3))
    b = oiio.ImageBuf(np.ascontiguousarray(a.astype(np.float32)))
    r = oiio.ImageBufAlgo.resize(b, roi=oiio.ROI(0, w, 0, h, 0, 1, 0, a.shape[2]))
    return r.get_pixels(oiio.FLOAT).reshape(h, w, -1)


def fnoise(n, beta=2., lo=1, hi=None, seed=0, sx=1., sy=1., m=None):
    """Periodic gaussian noise (0..1, mean .5) with a 1/f^beta spectrum."""
    m = m or n
    rng = np.random.default_rng(seed)
    f = np.fft.rfft2(rng.standard_normal((m, n)))
    ky = np.fft.fftfreq(m)[:, None] * m * sy
    kx = np.fft.rfftfreq(n)[None] * n * sx
    k = np.sqrt(kx * kx + ky * ky)
    amp = np.where(k < lo, 0, 1 / np.maximum(k, 1e-6) ** (beta / 2 + .5))
    if hi:
        amp = amp * np.exp(-(k / hi) ** 4)
    a = np.fft.irfft2(f * amp, s=(m, n))
    a = (a - a.mean()) / (a.std() + 1e-9)
    return np.clip(.5 + a / 6, 0, 1).astype(np.float32)


def smooth(a, e0, e1):
    t = np.clip((a - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    if np.ndim(t) == 2:
        t = t[..., None]
    return a * (1 - t) + b * t


def normal_from_height(h, strength):
    """h in texel units * strength; row 0 = top; OpenGL (+Y up)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * .5 * strength
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def dilate(rgb, alpha, it=24):
    """Bleed colour outwards into transparent texels."""
    c = rgb * (alpha[..., None] > .3)
    w = (alpha > .3).astype(np.float32)
    for _ in range(it):
        s = c.copy(); t = w.copy()
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            s += np.roll(c, d, ax); t += np.roll(w, d, ax)
        new = (w == 0) & (t > 0)
        c[new] = s[new] / t[new][..., None]
        w[new] = 1
    mean = rgb[alpha > .5].mean(0) if (alpha > .5).any() else np.zeros(3)
    c[w == 0] = mean
    return c


# ---------------------------------------------------------------- materials
_img = {}


def load_img(path, data=False):
    k = (path, data)
    if k not in _img:
        im = bpy.data.images.load(path, check_existing=False)
        im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        _img[k] = im
    return _img[k]


def material(name, color=None, normal=None, orm=None, rough=.6, metal=0., base=(1, 1, 1), alpha=False, emit=None):
    """Material whose node layout the glTF exporter reads one to one."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*base, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if color:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = load_img(color)
        nt.links.new(t.outputs[0], p.inputs['Base Color'])
        if alpha:
            nt.links.new(t.outputs[1], p.inputs['Alpha'])
    if normal:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = load_img(normal, True)
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(t.outputs[0], nm.inputs['Color'])
        nt.links.new(nm.outputs[0], p.inputs['Normal'])
    if orm:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = load_img(orm, True)
        s = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(t.outputs[0], s.inputs[0])
        nt.links.new(s.outputs[1], p.inputs['Roughness'])
        nt.links.new(s.outputs[2], p.inputs['Metallic'])
        g = bpy.data.node_groups.get('glTF Material Output')
        if not g:
            g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
            g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        gn = nt.nodes.new('ShaderNodeGroup'); gn.node_tree = g
        nt.links.new(s.outputs[0], gn.inputs['Occlusion'])
    if emit:
        p.inputs['Emission Color'].default_value = (*emit, 1)
        p.inputs['Emission Strength'].default_value = 1
    m.use_backface_culling = not alpha
    return m


# ---------------------------------------------------------------- mesh builder
class MB:
    """Collects polygons with explicit corner normals, UVs, tint and material."""

    def __init__(self):
        self.p = []      # per face: list of points
        self.n = []; self.uv = []; self.c = []; self.m = []
        self.M = Matrix()
        self.scale = {}  # material index -> metres per texture tile
        self.noao = set()
        self.off = (0, 0)
        self.top = 1.    # bake-only meshes may use tints above 1

    def face(self, pts, mat=0, col=(1, 1, 1), uv=None, nrm=None):
        pts = [V(q) for q in pts]
        a = V((0, 0, 0))
        for i in range(len(pts)):   # Newell
            u, w = pts[i], pts[(i + 1) % len(pts)]
            a += V(((u.y - w.y) * (u.z + w.z), (u.z - w.z) * (u.x + w.x), (u.x - w.x) * (u.y + w.y)))
        if a.length < 1e-12:
            return
        fn = a.normalized()
        if uv is None:
            s = self.scale.get(mat, 1.)
            ax = max(range(3), key=lambda i: abs(fn[i]))
            if ax == 2:
                uv = [((q.x) / s, (q.y) / s) for q in pts]
            elif ax == 1:
                sg = -1 if fn.y > 0 else 1
                uv = [(q.x * sg / s, q.z / s) for q in pts]
            else:
                sg = 1 if fn.x > 0 else -1
                uv = [(q.y * sg / s, q.z / s) for q in pts]
            uv = [(u + self.off[0], w + self.off[1]) for u, w in uv]
        R = self.M.to_3x3().inverted().transposed()
        ns = nrm if nrm is not None else [fn] * len(pts)
        if isinstance(ns, Vector):
            ns = [ns] * len(pts)
        flip = self.M.to_3x3().determinant() < 0
        P = [self.M @ q for q in pts]; N = [(R @ V(k)).normalized() for k in ns]
        U = list(uv)
        C = list(col) if isinstance(col[0], (tuple, list)) else [tuple(col)] * len(pts)
        if flip:
            P.reverse(); N.reverse(); U.reverse(); C.reverse()
        self.p.append(P); self.n.append(N); self.uv.append(U); self.c.append(C); self.m.append(mat)

    def quad(self, a, b, c, d, **k):
        self.face([a, b, c, d], **k)

    def box(self, c, s, mat=0, col=(1, 1, 1), skip='', rot=None, uv=None):
        """c centre, s size, skip letters among x X y Y z Z (min/max sides)."""
        c, h = V(c), V(s) / 2
        R = rot.to_3x3() if rot is not None else Matrix.Identity(3)

        def P(x, y, z):
            return c + R @ V((x * h.x, y * h.y, z * h.z))
        F = {'x': [(-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1)],
             'X': [(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)],
             'y': [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)],
             'Y': [(1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)],
             'z': [(-1, 1, -1), (1, 1, -1), (1, -1, -1), (-1, -1, -1)],
             'Z': [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]}
        for k, q in F.items():
            if k not in skip:
                self.face([P(*t) for t in q], mat=mat, col=col, uv=uv)

    def beam(self, a, b, w, h=None, mat=0, col=(1, 1, 1), up=(0, 0, 1), caps=True):
        a, b = V(a), V(b); h = h or w
        d = b - a; L = d.length; d.normalize()
        up = V(up)
        if abs(d.dot(up)) > .98:
            up = V((0, 1, 0)) if abs(d.y) < .9 else V((1, 0, 0))
        x = d.cross(up).normalized(); z = x.cross(d)
        R = Matrix((x, d, z)).transposed()
        self.box((a + b) / 2, (w, L, h), mat=mat, col=col, rot=R, skip='' if caps else 'yY')

    def tube(self, path, rad, sides=8, mat=0, col=(1, 1, 1), cap0=False, cap1=False, vs=1., us=1., ribs=None, flat=False,
             phase=0.):
        """Swept tube. rad: number or per point; ribs(theta, i)->radius factor."""
        path = [V(q) for q in path]; n = len(path)
        rad = [rad] * n if isinstance(rad, (int, float)) else rad
        T = [((path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()) for i in range(n)]
        up = V((0, 1, 0)) if abs(T[0].z) > .7 else V((0, 0, 1))
        x = T[0].cross(up).normalized()
        rings, nr, vv = [], [], []
        L = 0
        for i in range(n):
            if i:
                x = (x - T[i] * x.dot(T[i])).normalized(); L += (path[i] - path[i - 1]).length
            y = T[i].cross(x)
            r, k = [], []
            slope = 0
            i0, i1 = max(i - 1, 0), min(i + 1, n - 1)
            dl = (path[i1] - path[i0]).length
            if dl > 1e-6:
                slope = (rad[i0] - rad[i1]) / dl
            for j in range(sides + 1):
                th = 2 * pi * (j % sides) / sides + phase
                f = ribs(th, i) if ribs else 1
                d = x * math.cos(th) + y * math.sin(th)
                r.append(path[i] + d * rad[i] * f)
                if ribs:
                    e = .02
                    df = (ribs(th + e, i) - ribs(th - e, i)) / (2 * e)
                    tan = (-x * math.sin(th) + y * math.cos(th))
                    d = (d * f - tan * df).normalized()
                k.append((d + T[i] * slope).normalized())
            rings.append(r); nr.append(k); vv.append(L)
        cc = col if callable(col) else (lambda i, j: col)
        for i in range(n - 1):
            for j in range(sides):
                uv = [(j / sides * us, vv[i] / vs), ((j + 1) / sides * us, vv[i] / vs),
                      ((j + 1) / sides * us, vv[i + 1] / vs), (j / sides * us, vv[i + 1] / vs)]
                q = [rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]]
                nn = None if flat else [nr[i][j], nr[i][j + 1], nr[i + 1][j + 1], nr[i + 1][j]]
                if rad[i + 1] < 1e-5:
                    q, uv = q[:3], uv[:3]; nn = nn and nn[:3]
                elif rad[i] < 1e-5:
                    q = [q[0], q[2], q[3]]; uv = [uv[0], uv[2], uv[3]]; nn = nn and [nn[0], nn[2], nn[3]]
                self.face(q, mat=mat, col=[cc(i, j), cc(i, j + 1), cc(i + 1, j + 1), cc(i + 1, j)][:len(q)], uv=uv, nrm=nn)
        if cap0:
            self.face(list(reversed(rings[0][:-1])), mat=mat, col=cc(0, 0))
        if cap1:
            self.face(rings[-1][:-1], mat=mat, col=cc(n - 1, 0))

    def lathe(self, prof, sides=16, at=(0, 0, 0), mat=0, col=(1, 1, 1), sharp=30, us=None, vs=1., phase=0., arc=1.):
        """prof: [(r, z) or (r, z, col)] bottom to top, outside surface."""
        at = V(at)
        seg = []
        for a, b in zip(prof, prof[1:]):
            seg.append(V((b[1] - a[1], a[0] - b[0])).normalized())  # (radial, z) normal
        L = 0; per = 2 * pi * max(q[0] for q in prof)
        us = us or max(1, round(per / vs))
        for i, (a, b) in enumerate(zip(prof, prof[1:])):
            n0 = n1 = seg[i]
            if i and seg[i - 1].angle(seg[i]) < math.radians(sharp):
                n0 = (seg[i - 1] + seg[i]).normalized()
            if i + 1 < len(seg) and seg[i + 1].angle(seg[i]) < math.radians(sharp):
                n1 = (seg[i + 1] + seg[i]).normalized()
            dl = math.hypot(a[0] - b[0], a[1] - b[1])
            ca = a[2] if len(a) > 2 else col
            for j in range(sides):
                t0, t1 = (2 * pi * arc * (j + k) / sides + phase for k in (0, 1))
                d0, d1 = V((math.cos(t0), math.sin(t0), 0)), V((math.cos(t1), math.sin(t1), 0))
                z = V((0, 0, 1))
                q = [at + d0 * a[0] + z * a[1], at + d1 * a[0] + z * a[1], at + d1 * b[0] + z * b[1], at + d0 * b[0] + z * b[1]]
                nn = [d0 * n0.x + z * n0.y, d1 * n0.x + z * n0.y, d1 * n1.x + z * n1.y, d0 * n1.x + z * n1.y]
                uv = [(j / sides * us, L / vs), ((j + 1) / sides * us, L / vs),
                      ((j + 1) / sides * us, (L + dl) / vs), (j / sides * us, (L + dl) / vs)]
                if b[0] < 1e-5:
                    q, nn, uv = q[:3], nn[:3], uv[:3]
                elif a[0] < 1e-5:
                    q, nn, uv = [[w[0], w[2], w[3]] for w in (q, nn, uv)]
                self.face(q, mat=mat, col=ca, nrm=nn, uv=uv)
            L += dl

    def ao(self, dist=1.5, rays=40, floor=.35, ground=True, gamma=1., only=None, seed=1):
        """Multiply every corner colour by ray traced ambient occlusion."""
        vs, fs = [], []
        for q in self.p:
            fs.append(range(len(vs), len(vs) + len(q))); vs += q
        if ground:
            b = 300; k = len(vs)
            vs += [V((-b, -b, 0)), V((b, -b, 0)), V((b, b, 0)), V((-b, b, 0))]; fs.append(range(k, k + 4))
        t = BVHTree.FromPolygons(vs, [list(f) for f in fs])
        rng = random.Random(seed)
        dirs = []
        for i in range(rays):
            r = math.sqrt((i + .5) / rays); th = i * 2.399963
            dirs.append(V((r * math.cos(th), r * math.sin(th), math.sqrt(1 - r * r))))
        cache = {}
        for fi, q in enumerate(self.p):
            if self.m[fi] in self.noao or (only is not None and self.m[fi] not in only):
                continue
            cen = sum(q, V((0, 0, 0))) / len(q)
            for i, w in enumerate(q):
                n = self.n[fi][i]
                d = cen - w
                o = w + d * min(.25, .05 / max(d.length, 1e-6)) + n * .012
                key = (round(o.x, 2), round(o.y, 2), round(o.z, 2), round(n.x, 1), round(n.y, 1), round(n.z, 1))
                if key not in cache:
                    rot = V((0, 0, 1)).rotation_difference(n)
                    occ = 0
                    for e in dirs:
                        h = t.ray_cast(o, rot @ e, dist)
                        if h[0] is not None:
                            occ += 1 - (h[3] / dist) ** 1.0 * .8
                    a = (1 - occ / rays) ** gamma
                    cache[key] = floor + (1 - floor) * max(0, a)
                a = cache[key]
                self.c[fi][i] = tuple(x * a for x in self.c[fi][i])

    def tris(self):
        return sum(len(q) - 2 for q in self.p)

    def obj(self, name, mats):
        vs, fs = [], []
        for q in self.p:
            fs.append(list(range(len(vs), len(vs) + len(q)))); vs += q
        me = bpy.data.meshes.new(name)
        me.from_pydata(vs, [], fs)
        used = sorted(set(self.m)); remap = {k: i for i, k in enumerate(used)}
        for k in used:
            me.materials.append(mats[k])
        me.polygons.foreach_set('material_index', [remap[k] for k in self.m])
        me.polygons.foreach_set('use_smooth', [True] * len(fs))
        uv = me.uv_layers.new(name='UVMap')
        uv.data.foreach_set('uv', [x for f in self.uv for c in f for x in c])
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        ca.data.foreach_set('color', [x for f in self.c for c in f for x in (*[min(self.top, max(0, t)) for t in c], 1)])
        me.color_attributes.active_color = ca
        me.normals_split_custom_set([tuple(n) for f in self.n for n in f])
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


# ---------------------------------------------------------------- export
def export(path, objs, blend=(), emissive=True):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    names = {}
    for o, n in objs:
        for q in list(bpy.data.objects):
            if q.name == n and q is not o:
                q.name = '_' + n
        o.name = n; o.data.name = n; o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False,
                              export_image_format='WEBP', export_image_quality=82, export_yup=True,
                              export_animations=False, export_skins=False, export_morph=False, export_cameras=False,
                              export_lights=False, export_extras=False, export_normals=True, export_texcoords=True,
                              export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
    patch(path, blend)
    j, _ = read_glb(path)
    info = []
    for nd in j['nodes']:
        me = j['meshes'][nd['mesh']]
        t = sum(j['accessors'][pr['indices']]['count'] // 3 for pr in me['primitives'])
        lo = np.min([j['accessors'][pr['attributes']['POSITION']]['min'] for pr in me['primitives']], 0)
        hi = np.max([j['accessors'][pr['attributes']['POSITION']]['max'] for pr in me['primitives']], 0)
        info.append('%s=%d tris %s [%s]..[%s]' % (nd['name'], t, '+'.join(j['materials'][pr['material']]['name'] for pr in me['primitives']),
                    ' '.join('%.2f' % x for x in lo), ' '.join('%.2f' % x for x in hi)))
        if 'COLOR_0' not in me['primitives'][0]['attributes']:
            info.append('NO COLOR_0')
    print('GLB', os.path.basename(path), os.path.getsize(path) // 1024, 'KB', '|'.join(info), flush=True)


def read_glb(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[20 + n:]


def patch(path, blend=()):
    j, rest = read_glb(path)
    for m in j.get('materials', []):
        # Blender keeps names unique with .001 suffixes
        m['name'] = m['name'].split('.')[0]
        n = m['name']
        for k in ('alphaMode', 'alphaCutoff', 'doubleSided'):
            m.pop(k, None)
        if n.startswith('leaves'):
            m.update(alphaMode='MASK', alphaCutoff=.4, doubleSided=True)
        if n in blend:
            m.update(alphaMode='BLEND', doubleSided=True)
    s = json.dumps(j, separators=(',', ':')).encode()
    s += b' ' * (-len(s) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 20 + len(s) + len(rest)))
        f.write(struct.pack('<I4s', len(s), b'JSON')); f.write(s); f.write(rest)


# ---------------------------------------------------------------- orthographic baking
def bake_mat(name, color=(.8, .8, .8), rough=.7, metal=0., setup=None):
    """Material for ortho_bake: writes albedo + rough/metal into AOVs.
    setup(nt, geo_pos) may return dict(color=socket, rough=socket, normal=socket)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    nt.links.new(d.outputs[0], out.inputs[0])
    a = nt.nodes.new('ShaderNodeOutputAOV'); a.aov_name = 'alb'
    r = nt.nodes.new('ShaderNodeOutputAOV'); r.aov_name = 'rm'
    cc = nt.nodes.new('ShaderNodeCombineColor')
    cc.inputs[0].default_value = rough; cc.inputs[1].default_value = metal
    nt.links.new(cc.outputs[0], r.inputs['Color'])
    a.inputs['Color'].default_value = (*color, 1)
    d.inputs['Color'].default_value = (*color, 1)
    if setup:
        s = setup(nt) or {}
        if 'color' in s:
            nt.links.new(s['color'], a.inputs['Color']); nt.links.new(s['color'], d.inputs['Color'])
        if 'rough' in s:
            nt.links.new(s['rough'], cc.inputs[0])
        if 'metal' in s:
            nt.links.new(s['metal'], cc.inputs[1])
        if 'normal' in s:
            nt.links.new(s['normal'], d.inputs['Normal'])
    return m


def ortho_cam(center, look, up, width, height, res):
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
    look, up = V(look).normalized(), V(up)
    right = look.cross(up).normalized(); up = right.cross(look)
    M = Matrix((right, up, -look)).transposed().to_4x4()
    M.translation = V(center) - look * 60
    co.matrix_world = M
    cam.type = 'ORTHO'; cam.ortho_scale = max(width, height); cam.clip_end = 200; cam.clip_start = .1
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    return right, up, -look


def cycles(samples=24, transparent=True, bounces=0):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.samples = samples; sc.cycles.use_adaptive_sampling = False
    sc.cycles.max_bounces = bounces
    sc.cycles.transparent_max_bounces = 32
    sc.cycles.use_denoising = False
    sc.render.film_transparent = transparent
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    if not sc.world:
        sc.world = bpy.data.worlds.new('w')
    return sc


def read_exr(path):
    i = oiio.ImageInput.open(path)
    s = i.spec(); a = np.array(i.read_image('float')); i.close()
    d = {}
    for k, n in enumerate(s.channelnames):
        parts = n.split('.')
        d.setdefault(parts[-2] if len(parts) > 1 else 'C', {})[parts[-1]] = a[..., k]
    return d


def ortho_bake(center, look, up, width, height, res, samples=24, ao_dist=.6, bounces=0, denoise=False):
    """Returns dict of row-0-top arrays: alb (linear), nrm (0..1 tangent), ao, rough, metal, alpha."""
    sc = cycles(samples, bounces=bounces); sc.cycles.use_denoising = denoise
    r, u, f = ortho_cam(center, look, up, width, height, res)
    vl = sc.view_layers[0]
    vl.use_pass_normal = True; vl.use_pass_ambient_occlusion = True; vl.use_pass_z = True
    for n in ('alb', 'rm', 'id'):
        if n not in vl.aovs:
            a = vl.aovs.add(); a.name = n; a.type = 'COLOR'
    sc.world.light_settings.distance = ao_dist
    sc.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'
    sc.render.image_settings.color_depth = '32'
    p = os.path.join(TMP, 'bake_%d.exr' % os.getpid()); sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    d = read_exr(p); os.remove(p)

    def rgb(n, ch='RGB'):
        k = next(x for x in d if x == n)
        c = d[k]
        return np.stack([c[x] for x in ch], -1)
    al = d['Combined']['A']
    w = np.maximum(al, 1e-4)[..., None]
    n = rgb('Normal', 'XYZ')
    t = np.stack([n @ np.array(r), n @ np.array(u), n @ np.array(f)], -1)
    t /= np.linalg.norm(t, axis=-1, keepdims=True) + 1e-6
    aok = 'AO' if 'AO' in d else 'Ambient Occlusion'
    ao = list(d[aok].values())[0] / w[..., 0]
    rm = rgb('rm') / w
    return dict(alb=np.clip(rgb('alb') / w, 0, 1), nrm=t * .5 + .5, ao=np.clip(ao, 0, 1), rough=rm[..., 0], metal=rm[..., 1], id=rgb('id') / w, comb=rgb('Combined'), alpha=np.clip(al, 0, 1))


def rnd(seed):
    return random.Random(seed)
