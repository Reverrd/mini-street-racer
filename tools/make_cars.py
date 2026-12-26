# Models the five cars and writes public/assets/models/vehicles/<id>.glb
#   Blender -b --factory-startup -t 3 --python tools/make_cars.py -- [--only pip] [--preview DIR]
# Everything is written in game axes: x = left/right, y = up, z = forward. V() converts to Blender.
import bpy, bmesh, math, os, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda k: ARGS[ARGS.index(k) + 1] if k in ARGS else None
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public/assets/models/vehicles')
V = lambda x, y, z: Vector((x, -z, y))
lerp = lambda a, b, t: a + (b - a) * t
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))

# body rows: z, sill, shoulder, fender top, centre top, half widths at sill, shoulder, fender top (tail to nose)
# cabin rows: z, base, roof, half base, half roof.  segs: what each stretch between cabin rows is made of
CARS = {
  'pip': dict(R=.335, tw=.21, wz=(1.28, -1.27), flare=.035, nose=(.10, 0, .02, .10), tail=(.12, 0, .02, .05), round=(.26, .10),
    body=[(-2.03,.34,.72,.93,.95,.72,.84,.74),(-1.8,.24,.74,.95,.97,.8,.89,.78),(-1.27,.2,.74,.95,.97,.84,.905,.80),(-.4,.18,.72,.93,.95,.86,.9,.81),(.5,.18,.71,.91,.94,.86,.9,.81),(.95,.19,.70,.88,.92,.85,.9,.79),(1.28,.2,.68,.84,.885,.83,.905,.77),(1.75,.22,.62,.77,.81,.8,.87,.70),(2.02,.26,.56,.69,.72,.72,.80,.62)],
    cabin=[(-1.95,.93,.955,.74,.66),(-1.66,.93,1.36,.77,.62),(-1.22,.93,1.42,.79,.64),(-.26,.92,1.45,.80,.65),(-.17,.92,1.45,.80,.65),(.28,.91,1.425,.80,.64),(1.08,.885,.90,.77,.70)], segs=['rear','C','side','B','side','front'],
    door=(-.24, .98), bonnet=(1.12, 1.86, .60), head=[(.42,.60),(.76,.61),(.76,.74),(.40,.71)], beams=[(.52,.655,.045),(.65,.665,.045)], drl='round',
    tail_l=[(.50,.66),(.83,.66),(.80,.88),(.52,.88)], grille=[(.40,.33,.52)], slats=4, tbar=False, wing='roof', exhaust=[(.45,.30,.04)], spokes=(8,.10,0), rim='silver', clad=True, seats=.62, fogs=True),
  'brute': dict(R=.36, tw=.26, wz=(1.42, -1.33), flare=.045, nose=(.06, .02, .0, .04), tail=(.12, .04, .0, .03), round=(.16, .08),
    body=[(-2.42,.42,.80,.96,.97,.78,.90,.80),(-2.1,.28,.82,1.0,1.0,.86,.95,.84),(-1.33,.22,.82,1.02,.99,.9,.97,.84),(-.5,.19,.78,.97,.96,.9,.94,.84),(.4,.19,.77,.95,.96,.9,.94,.84),(.9,.2,.77,.94,.96,.9,.95,.83),(1.42,.21,.76,.93,.95,.89,.965,.82),(2.0,.24,.73,.87,.89,.86,.94,.78),(2.32,.30,.68,.80,.82,.8,.9,.74)],
    cabin=[(-1.95,.97,.985,.70,.60),(-1.0,.96,1.30,.78,.57),(-.7,.955,1.33,.785,.585),(-.3,.95,1.345,.79,.6),(.1,.94,1.325,.79,.59),(.95,.935,.95,.78,.70)], segs=['rear','C','side','side','front'],
    door=(-.62, .95), bonnet=(1.02, 2.18, .62), head=[(.48,.62),(.84,.62),(.84,.745),(.48,.745)], beams=[(.57,.685,.05),(.73,.685,.05)], drl='round',
    tail_l=[(.30,.72),(.84,.72),(.84,.86),(.30,.86)], grille=[(.46,.60,.75),(.62,.34,.48)], slats=5, tbar=False, wing='duck', exhaust=[(.55,.30,.05),(.68,.30,.05)], spokes=(5,.20,0), rim='dark', scoop=True, seats=.56),
  'wren': dict(R=.325, tw=.22, wz=(1.22, -1.23), flare=.04, nose=(.08, 0, .06, .16), tail=(.14, .05, .0, .05), round=(.36, .16),
    body=[(-2.02,.42,.72,.84,.86,.7,.82,.72),(-1.75,.26,.76,.91,.90,.82,.90,.78),(-1.23,.19,.74,.93,.88,.86,.915,.80),(-.4,.16,.66,.82,.82,.86,.87,.76),(.4,.16,.62,.76,.78,.86,.87,.76),(.8,.16,.64,.80,.77,.85,.89,.77),(1.22,.17,.68,.85,.76,.82,.905,.77),(1.65,.19,.56,.73,.66,.76,.85,.67),(1.93,.22,.44,.50,.49,.64,.74,.54)],
    cabin=[(-1.25,.86,.875,.62,.5),(-.55,.83,1.10,.70,.50),(-.32,.81,1.14,.72,.52),(.05,.78,1.145,.73,.54),(.9,.74,.755,.70,.62)], segs=['rear','C','side','front'],
    door=(-.42, .86), bonnet=(.98, 1.62, .46), head=[(.46,.50),(.74,.54),(.76,.68),(.56,.60)], beams=[(.57,.555,.036),(.67,.595,.036)], drl='line',
    tail_l=[(.42,.70),(.74,.70),(.74,.80),(.42,.80)], grille=[(.50,.27,.37)], slats=2, tbar=False, wing='lip', exhaust=[(.10,.44,.04)], spokes=(10,.055,0), rim='silver', seats=.40, vents=True),
  'yokai': dict(R=.34, tw=.25, wz=(1.32, -1.26), flare=.05, nose=(.02, 0, .06, .14), tail=(.12, .03, .0, .04), round=(.28, .12),
    body=[(-2.2,.4,.78,.94,.95,.76,.87,.76),(-1.9,.24,.80,.98,.98,.86,.93,.8),(-1.26,.17,.78,.96,.95,.9,.955,.81),(-.4,.15,.72,.90,.91,.9,.90,.80),(.5,.15,.70,.87,.89,.9,.90,.80),(.9,.15,.69,.86,.87,.9,.92,.79),(1.32,.16,.66,.83,.82,.88,.945,.78),(1.85,.17,.57,.70,.71,.84,.88,.70),(2.16,.18,.49,.585,.60,.74,.79,.6)],
    cabin=[(-1.72,.935,.95,.68,.56),(-.95,.92,1.215,.75,.54),(-.78,.905,1.24,.76,.555),(-.15,.90,1.265,.765,.57),(.12,.89,1.25,.765,.565),(.98,.86,.875,.75,.66)], segs=['rear','C','side','side','front'],
    door=(-.55, .95), bonnet=(1.04, 1.92, .58), head=[(.40,.53),(.79,.56),(.77,.66),(.42,.60)], beams=[(.50,.565,.032),(.64,.585,.032)], drl='line',
    tail_l=[(.34,.73),(.82,.73),(.82,.87),(.40,.87)], grille=[(.56,.22,.43)], slats=3, tbar=False, wing='gt', exhaust=[(.52,.27,.06)], spokes=(6,.09,.12), rim='bronze', scoop=False, seats=.50, vents=False),
  'apogee': dict(R=.355, tw=.28, wz=(1.40, -1.30), flare=.05, nose=(.0, .02, .05, .16), tail=(.20, .10, .0, .04), round=(.40, .14),
    body=[(-2.32,.45,.74,.88,.88,.78,.92,.74),(-2.0,.28,.80,.95,.90,.9,.99,.78),(-1.3,.17,.76,.96,.88,.95,1.01,.80),(-.5,.13,.62,.78,.84,.95,.93,.74),(.4,.13,.56,.70,.74,.95,.92,.72),(.9,.13,.62,.80,.70,.95,.97,.77),(1.4,.14,.70,.885,.70,.93,1.0,.80),(1.9,.15,.54,.69,.57,.86,.93,.68),(2.28,.17,.36,.42,.41,.74,.8,.52)],
    cabin=[(-1.7,.84,.86,.42,.32),(-.6,.80,1.06,.62,.44),(-.3,.77,1.10,.68,.48),(.1,.73,1.105,.70,.5),(1.15,.64,.655,.68,.56)], segs=['rear','C','side','front'],
    door=(-.45, .98), bonnet=(1.22, 1.80, .42), head=[(.48,.44),(.80,.50),(.82,.60),(.62,.52)], beams=[(.60,.485,.026),(.69,.51,.026),(.77,.535,.024)], drl='line',
    tail_l=[(.10,.755),(.88,.755),(.86,.80),(.10,.80)], grille=[(.30,.21,.31),], slats=2, tbar=True, wing='active', exhaust=[(.09,.60,.05),(-.09,.60,.05)], spokes=(10,.05,.05), rim='dark', seats=.34, vents=True, intakes=True),
}

COL = dict(paint=(.8,.8,.8), gap=(.006,.006,.007), trim=(.018,.018,.02), interior=(.03,.03,.034), chrome=(.75,.76,.78), rubber=(.022,.022,.023), silver=(.62,.63,.65), dark=(.06,.062,.068), bronze=(.36,.2,.08), disc=(.42,.42,.43), caliper=(.55,.03,.02), glass=(.02,.025,.03), lens=(.9,.93,.95), headlight=(1,1,1), taillight=(1,.03,.02), indicator=(1,.4,.02), plate=(.75,.75,.72))
RM = dict(paint=(.35,.4), gap=(.95,0), trim=(.55,0), interior=(.8,0), chrome=(.12,1), rubber=(.88,0), silver=(.25,1), dark=(.32,.9), bronze=(.3,1), disc=(.35,1), caliper=(.4,0), glass=(.03,0), lens=(.02,0), headlight=(.3,0), taillight=(.3,0), indicator=(.3,0), plate=(.5,0))
MATS = {}
def mat(n):
    if n not in MATS:
        m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*COL[n], 1); b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = RM[n]
        if n in ('headlight', 'taillight', 'indicator'): b.inputs['Emission Color'].default_value = (*COL[n], 1); b.inputs['Emission Strength'].default_value = 1
        if n in ('glass', 'lens'): b.inputs['Alpha'].default_value = .5 if n == 'glass' else .15
        MATS[n] = m
    return MATS[n]

def obj(name, verts, faces, mats, idx=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([V(*v) for v in verts], [], faces)
    for m in ([mats] if isinstance(mats, str) else mats): me.materials.append(mat(m))
    if idx: me.polygons.foreach_set('material_index', idx)
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def fix_normals(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o

def apply(o, *mods):
    bpy.context.view_layer.objects.active = o
    for kind, kw in mods:
        m = o.modifiers.new('m', kind)
        for k, v in kw.items(): setattr(m, k, v)
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    o.modifiers.clear(); o.data = me; return o

def box(c, s, m, rot=(0, 0, 0), bevel=0, taper=1):
    x, y, z = [k / 2 for k in s]
    P = [(-x,-y,-z),(x,-y,-z),(x,-y,z),(-x,-y,z),(-x*taper,y,-z*taper),(x*taper,y,-z*taper),(x*taper,y,z*taper),(-x*taper,y,z*taper)]
    rx, ry, rz = rot
    def r(p):
        x, y, z = p
        y, z = y*math.cos(rx)-z*math.sin(rx), y*math.sin(rx)+z*math.cos(rx)
        x, z = x*math.cos(ry)+z*math.sin(ry), -x*math.sin(ry)+z*math.cos(ry)
        x, y = x*math.cos(rz)-y*math.sin(rz), x*math.sin(rz)+y*math.cos(rz)
        return (x+c[0], y+c[1], z+c[2])
    o = fix_normals(obj('box', [r(p) for p in P], [(0,1,2,3),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], m))
    if bevel: apply(o, ('BEVEL', dict(width=bevel, segments=2, limit_method='NONE')))
    return o

def lathe(profile, m, n=40, x0=0, close=False):
    # profile: (x, radius) or (x, radius, material); spun about the x axis
    v, f, idx, names = [], [], [], []
    for p in profile:
        for i in range(n): a = i / n * math.tau; v.append((p[0] + x0, math.cos(a) * p[1], math.sin(a) * p[1]))
    for r in range(len(profile) - 1):
        nm = profile[r][2] if len(profile[r]) > 2 else m
        if nm not in names: names.append(nm)
        for i in range(n): j = (i + 1) % n; f.append((r*n+i, r*n+j, (r+1)*n+j, (r+1)*n+i)); idx.append(names.index(nm))
    return fix_normals(obj('lathe', v, f, names, idx))

def tube(p0, p1, r, m, n=10):
    a, b = Vector(p0), Vector(p1); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u)
    v = [tuple(c + (u * math.cos(i/n*math.tau) + w * math.sin(i/n*math.tau)) * r) for c in (a, b) for i in range(n)]
    return fix_normals(obj('tube', v, [(i, (i+1)%n, n+(i+1)%n, n+i) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2*n))], m))

def move(o, d): o.data.transform(__import__('mathutils').Matrix.Translation(V(*d))); return o
def mirror(o):
    me = o.data.copy(); q = bpy.data.objects.new('mir', me); bpy.context.scene.collection.objects.link(q)
    me.transform(__import__('mathutils').Matrix.Diagonal((-1, 1, 1, 1))); me.flip_normals(); return q
def both(o): return [o, mirror(o)]

def join(objs, name):
    objs = [o for o in objs if o and len(o.data.polygons)]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; return o

def rows_at(rows, zs):
    out = []
    for z in zs:
        z = max(rows[0][0], min(rows[-1][0], z))
        i = max(0, min(len(rows) - 2, sum(1 for r in rows if r[0] <= z) - 1))
        a, b = rows[i], rows[i+1]; t = (z - a[0]) / (b[0] - a[0]); p, n = rows[max(0, i-1)], rows[min(len(rows)-1, i+2)]
        def h(k):  # smooth, without overshooting
            d = lambda u, v: (v[k] - u[k]) / max(1e-6, v[0] - u[0])
            s = d(a, b); m = lambda q: 0 if s * q <= 0 else math.copysign(min(abs((s+q)/2), 2*abs(s), 2*abs(q)), s)
            w = b[0] - a[0]; m0, m1 = (m(d(p, a)) if p is not a else s) * w, (m(d(b, n)) if n is not b else s) * w
            return (2*t**3-3*t*t+1)*a[k] + (t**3-2*t*t+t)*m0 + (-2*t**3+3*t*t)*b[k] + (t**3-t*t)*m1
        out.append([z] + [h(k) for k in range(1, len(a))])
    return out

def make_body(c, dense):
    B = c['body']; z0, z1 = B[0][0], B[-1][0]; n = 22 if dense else 16
    zs = [z0 + (z1 - z0) * i / n for i in range(n + 1)]; zs[1:1] = [z0 + .06]; zs[-1:-1] = [z1 - .06]
    R = rows_at(B, zs); v, f, crease = [], [], {}
    fl = lambda z: sum(math.exp(-((z - w) / .40) ** 2) for w in c['wz']) * c['flare']
    def warp(x, y, z, W):
        q = min(1.15, abs(x) / W); a, b = c['round']
        return (x, y, z - a * q ** 2.4 * sm(z1 - 1.0, z1, z) + b * q ** 2.4 * sm(z0 + .8, z0, z))
    ring_n = 14
    for (z, yb, ys, ye, yc, wb, wm, wt) in R:
        k = fl(z); wm += k; wt += k * .7; ye += k * .5; ys += k * .3
        half = [(0,yb),(.55*wb,yb),(wb,yb),(wm*(.985-.035*(1-math.exp(-((z-c['wz'][0])/.55)**2)-math.exp(-((z-c['wz'][1])/.55)**2))),yb+.45*(ys-yb)),(wm,ys),(wt,ye),(.62*wt,lerp(ye,yc,.75)),(0,yc)]
        ring = half + [(-x, y) for x, y in half[-2:0:-1]]
        v += [warp(x * 1.012, y, z, wm) for x, y in ring]
    m = len(R)
    for r in range(m - 1):
        for i in range(ring_n): j = (i+1) % ring_n; f.append((r*ring_n+i, r*ring_n+j, (r+1)*ring_n+j, (r+1)*ring_n+i))
    for end, off in ((0, c['tail']), (m - 1, c['nose'])):
        o = end * ring_n; sgn = 1 if end else -1
        ids = lambda k: o + k % ring_n
        grid = [[ids(12), ids(13), ids(0), ids(1), ids(2)], [ids(11), 0, 0, 0, ids(3)], [ids(10), 0, 0, 0, ids(4)], [ids(9), ids(8), ids(7), ids(6), ids(5)]]
        for row in (1, 2):
            L, Rr = v[grid[row][0]], v[grid[row][4]]
            for col in (1, 2, 3):
                x = lerp(L[0], Rr[0], [0, .22, .5, .78, 1][col]); ref = v[grid[0][col]][2] * (1 - row / 3) + v[grid[3][col]][2] * (row / 3)
                v.append((x, L[1], ref + sgn * .015)); grid[row][col] = len(v) - 1
        for row in range(4):
            for col in range(5): x, y, z = v[grid[row][col]]; v[grid[row][col]] = (x, y, z - sgn * off[row])
        for row in range(3):
            for col in range(4): f.append((grid[row][col], grid[row][col+1], grid[row+1][col+1], grid[row+1][col]))
    o = obj('body', v, f, ['paint']); fix_normals(o)
    # A soft crease along the shoulder and sill gives the panels tension
    at = o.data.attributes.new('crease_edge', 'FLOAT', 'EDGE'); vals = []
    for e in o.data.edges:
        a, b = e.vertices; s = 0
        if a < m * ring_n and b < m * ring_n and a % ring_n == b % ring_n: s = {5: .45, 9: .45, 4: .35, 10: .35, 2: .6, 12: .6}.get(a % ring_n, 0)
        vals.append(s)
    at.data.foreach_set('value', vals)
    return apply(o, ('SUBSURF', dict(levels=2 if dense else 1, render_levels=2)))

def make_cabin(c, dense):
    C = c['cabin']; v, f, idx = [], [], []; names = ['paint', 'glass', 'gap']
    front0 = C[-2][0]
    for r, (z, yb, yr, wb, wr) in enumerate(C):
        end = r in (0, len(C) - 1); cr = .012 if end else .045; h = yr - yb
        half = [(wb, yb - .07), (wb, yb + min(.028, h * .5)), (lerp(wb, wr, .86), yb + h * .86), (wr, yr), (wr * .86, yr + cr * .45), (wr * .45, yr + cr * .9), (0, yr + cr)]
        ring = half + [(-x, y) for x, y in half[-2::-1]]
        bow = .20 if r == len(C) - 1 else .07 if r == len(C) - 2 else -.12 if r == 0 else -.05 if r == 1 else 0
        for x, y in ring: v.append((x, y, z + bow * (1 - (x / wb) ** 2) - bow * .35))
    n = 13
    for r, s in enumerate(c['segs']):
        for i in range(n - 1):
            j = i if i < 6 else 11 - i  # 0 seal, 1 window, 2 rail, 3 edge, 4-5 top
            m = 2 if j == 0 else 0
            if j == 1: m = 1 if s in ('side', 'front') else 2 if s == 'B' else 0
            if j >= 4 and s in ('front', 'rear'): m = 1
            if j == 3 and s in ('front', 'rear'): m = 0
            f.append((r*n+i, r*n+i+1, (r+1)*n+i+1, (r+1)*n+i)); idx.append(m)
    o = obj('cabin', v, f, names, idx); bm = bmesh.new(); bm.from_mesh(o.data)
    ctr = Vector(V(0, C[2][1], 0)); bm.normal_update()
    if sum((p.normal.dot(p.calc_center_median() - ctr) > 0) * 2 - 1 for p in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
    at = o.data.attributes.new('crease_edge', 'FLOAT', 'EDGE'); vals = []
    for e in o.data.edges:
        a, b = sorted(e.vertices); s = 0
        if b - a == n: s = {3: .5, 9: .5, 1: .7, 11: .7, 4: .35, 8: .35}.get(a % n, 0)
        elif b - a == 1: s = .55 if a // n in (1, len(C) - 2) else .2
        vals.append(s)
    at.data.foreach_set('value', vals)
    return apply(o, ('SUBSURF', dict(levels=2 if dense else 1, render_levels=2)))

class Skin:
    # Finds points on the finished body so lights, plates and handles sit exactly on it
    def __init__(s, o): s.me = o.data; s.b = BVHTree.FromPolygons([v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons]); s.N = [v.normal.copy() for v in o.data.vertices]
    def hit(s, p, d):
        h = s.b.ray_cast(V(*p), V(*d)); return None if h[0] is None else (h[0].x, h[0].z, -h[0].y)
    def front(s, x, y, sg=1): return s.hit((x, y, 6 * sg), (0, 0, -sg))
    def side(s, y, z): return s.hit((3, y, z), (-1, 0, 0))
    def top(s, x, z): return s.hit((x, 3, z), (0, -1, 0))
    def normal(s, co):
        loc, n, i, _ = s.b.find_nearest(co); P = s.me.polygons[i].vertices
        w = [1 / (1e-6 + (s.me.vertices[k].co - loc).length ** 2) for k in P]; q = Vector()
        for k, a in zip(P, w): q += s.N[k] * a
        return q.normalized()

def patch(skin, quad, m, sg=1, nx=6, ny=3, off=.003, inset=0):
    # A panel that follows the body, from four (x, y) corners seen from the front or back
    cx, cy = sum(p[0] for p in quad) / 4, sum(p[1] for p in quad) / 4
    Q = [(lerp(x, cx, inset), lerp(y, cy, inset)) for x, y in quad]; v = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            a = [lerp(Q[0][k], Q[1][k], i/nx) for k in (0, 1)]; b = [lerp(Q[3][k], Q[2][k], i/nx) for k in (0, 1)]
            x, y = lerp(a[0], b[0], j/ny), lerp(a[1], b[1], j/ny); h = skin.front(x, y, sg)
            v.append((x, y, h[2] + off * sg) if h else None)
    if any(p is None for p in v):
        zs = [p[2] for p in v if p]; print('   patch missed', m, sum(p is None for p in v))
        if not zs: return None
        v = [p or (0, .5, min(zs)) for p in v]
    f = [(j*(nx+1)+i, j*(nx+1)+i+1, (j+1)*(nx+1)+i+1, (j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]
    if sg < 0: f = [t[::-1] for t in f]
    return obj('patch', v, f, m)

def recess(skin, quad, depth, sg=1, m='gap'):
    n = 6; top = [(lerp(quad[3][0], quad[2][0], i/n), lerp(quad[3][1], quad[2][1], i/n)) for i in range(n+1)]; bot = [(lerp(quad[0][0], quad[1][0], i/n), lerp(quad[0][1], quad[1][1], i/n)) for i in range(n+1)]
    loop = bot + top[::-1]; back = []
    for x, y in loop: h = skin.front(x, y, sg); back.append((x, y, (h[2] if h else skin.front(x * .9, y, sg)[2]) - depth * sg))
    v = back + [(x, y, 3.2 * sg) for x, y in loop]; k = len(loop)
    return fix_normals(obj('cut', v, [(i, (i+1)%k, k+(i+1)%k, k+i) for i in range(k)] + [(i, i+1, k-2-i, k-1-i) for i in range(n)] + [tuple(range(k, 2*k))], m))

def groove(poly, to3, lo, hi, w=.0045):
    # Panel gap: a thin closed ribbon used to cut a slot
    k = len(poly); P = []
    for i in range(k):
        a, b, c = Vector(poly[i-1]), Vector(poly[i]), Vector(poly[(i+1) % k]); d1, d2 = (b-a).normalized(), (c-b).normalized()
        n = (Vector((d1.y, -d1.x)) + Vector((d2.y, -d2.x))); n = n / max(.35, n.length_squared / 2); P.append((b + n * w, b - n * w))
    v = [to3(*p[s], h) for h in (lo, hi) for s in (0, 1) for p in P]; f = []
    for i in range(k):
        j = (i + 1) % k
        for a, b in ((0, 1), (1, 3), (3, 2), (2, 0)): f.append((a*k+i, a*k+j, b*k+j, b*k+i))
    return fix_normals(obj('groove', v, f, 'gap'))

def rounded(P, r=.05, n=3):
    out = []; k = len(P)
    for i in range(k):
        a, b, c = Vector(P[i-1]), Vector(P[i]), Vector(P[(i+1)%k]); p, q = b + (a-b).normalized()*min(r, (a-b).length*.45), b + (c-b).normalized()*min(r, (c-b).length*.45)
        for t in range(n+1): t /= n; out.append(tuple(p*(1-t)**2 + b*2*t*(1-t) + q*t*t))
    return out

def make_wheel(c, dense):
    R, w = c['R'], c['tw'] / 2; n = 44 if dense else 18; r = R * .70; g = .007
    if not dense: return join([lathe([(-w,r),(-w,R*.93),(-w*.75,R),(w*.75,R),(w,R*.93),(w,r)], 'rubber', n), lathe([(w*.9,r),(w*.55,r*.5),(w*.6,.001)], c['rim'], n)], 'wheel_lod1')
    P = [(-w*.92,r),(-w,R*.80),(-w*.98,R*.92),(-w*.86,R*.985),(-w*.7,R)]
    for x in (-.45, 0, .45): P += [(w*(x-.05),R),(w*(x-.045),R-g),(w*(x+.045),R-g),(w*(x+.05),R)]
    P += [(w*.7,R),(w*.86,R*.985),(w*.98,R*.92),(w,R*.80),(w*.97,r*1.03),(w*.9,r)]
    parts = [lathe(P, 'rubber', n)]
    rim = c['rim']; parts.append(lathe([(w*.92,r*1.01),(w*.99,r*1.0),(w*.99,r*.965),(w*.88,r*.94),(w*.2,r*.90),(-w*.9,r*.92)], rim, n))
    N, sw, dish = c['spokes']; hub = w * (.62 - dish * 2.2); out = w * .90
    for i in range(N):
        a = i / N * math.tau; prof = []
        for t, wd in ((0, 1.25), (.35, .85), (.75, .95), (1, 1.45)):
            rad = lerp(r * .20, r * .955, t); x = lerp(hub, out, t ** 1.5); hw = sw * wd * r / .24 * .5 * .5
            prof.append((rad, x, hw))
        v = []
        for rad, x, hw in prof:
            for dx, s in ((-.030, -1), (-.004, -1), (0, -.7), (0, .7), (-.004, 1), (-.030, 1)): y0, z0 = rad, s * hw; v.append((x + dx, y0*math.cos(a) - z0*math.sin(a), y0*math.sin(a) + z0*math.cos(a)))
        f = [(k*6+i2, k*6+(i2+1)%6, (k+1)*6+(i2+1)%6, (k+1)*6+i2) for k in range(3) for i2 in range(6)]
        parts.append(fix_normals(obj('spoke', v, f, rim)))
    parts.append(lathe([(hub-.03,r*.26),(hub+.004,r*.25),(hub+.008,r*.22),(hub+.008,r*.12),(hub+.018,r*.11),(hub+.018,.0005)], rim, 20))
    for i in range(5): a = i/5*math.tau+.3; parts.append(tube((hub, math.cos(a)*r*.175, math.sin(a)*r*.175), (hub+.017, math.cos(a)*r*.175, math.sin(a)*r*.175), .009, 'chrome', 6))
    return join(parts, 'wheel')

def make_brake(c):
    r = c['R'] * .70; w = c['tw'] / 2; x = w * .02
    d = lathe([(x-.012,r*.40),(x-.012,r*.80),(x+.012,r*.80),(x+.012,r*.40),(x+.03,r*.36),(x+.03,.001)], 'disc', 28)
    v, f = [], []; k = 7
    for i in range(k):
        a = math.radians(150 + i * 10)
        for dx, rr in ((-.035,.50),(.035,.50),(.035,.88),(-.035,.88)): v.append((x+dx, math.sin(a)*r*rr, math.cos(a)*r*rr))
    for i in range(k-1):
        for j in range(4): f.append((i*4+j, i*4+(j+1)%4, (i+1)*4+(j+1)%4, (i+1)*4+j))
    cal = fix_normals(obj('cal', v, f + [(0,1,2,3), tuple(range((k-1)*4, k*4))], 'caliper'))
    apply(cal, ('BEVEL', dict(width=.006, segments=1)))
    return join([d, cal], 'brake')

def foil(x0, x1, y, z, chord, th, ang, m='paint', dihedral=0):
    P = [(-.5,0),(-.3,.5),(0,.62),(.3,.45),(.47,.12),(.5,0),(.3,-.22),(-.2,-.12)]; v = []
    for x in (x0, x1):
        for a, b in P: a *= chord; b *= th; v.append((x, y + b*math.cos(ang) + a*math.sin(ang) + dihedral*abs(x), z + a*math.cos(ang) - b*math.sin(ang)))
    n = len(P); return fix_normals(obj('foil', v, [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)] + [tuple(range(n)), tuple(range(n,2*n))], m))

def make_car(cid, c):
    body = make_body(c, True); skin = Skin(body); cabin = make_cabin(c, True); cskin = Skin(cabin)
    B = c['body']; z0, z1 = B[0][0], B[-1][0]; R = c['R']; wf, wr = c['wz']; cuts, P = [], []
    wide = max(r[6] for r in B); sill = min(r[1] for r in B)
    # wheel wells
    for wz in (wf, wr): cuts += both(move(lathe([(.56,.001),(.56,R+.045),(1.4,R+.045),(1.4,.001)], 'gap', 40), (0, R + .012, wz)))
    # doors, bonnet, boot
    zr, zf = c['door']; yt = 1.25; bo = lambda z, y: (z, y)
    door = rounded([(zr, yt), (zr - .03, .58), (zr + .12, sill + .10), (zf - .16, sill + .09), (zf, .48), (zf - .05, yt)], .10)
    cuts += both(groove(door, lambda z, y, h: (h, y, z), .70, 1.25))
    b0, b1, bw = c['bonnet']
    cuts.append(groove(rounded([(-bw*1.08, b0), (-bw, lerp(b0,b1,.7)), (-bw*.62, b1), (bw*.62, b1), (bw, lerp(b0,b1,.7)), (bw*1.08, b0)], .08), lambda x, z, h: (x, h, z), .47, 1.3))
    cz = c['cabin'][0][0]
    # lights
    H = c['head']; T = c['tail_l']; mir = lambda q: [(-x, y) for x, y in (q[1], q[0], q[3], q[2])]
    for q in (H, mir(H)): cuts.append(recess(skin, q, .075)); P.append(patch(skin, q, 'lens', 1, 8, 4, .001))
    for q in (T, mir(T)): cuts.append(recess(skin, q, .05, -1)); P.append(patch(skin, q, 'lens', -1, 10, 3, .001))
    for sx in (1, -1):
        q = H if sx > 0 else mir(H); P.append(patch(skin, q, 'dark', 1, 8, 3, -.07, .02))
        for x, y, r in c['beams']:
            h = skin.front(sx * x, y); z = h[2]
            ring = lathe([(-.045,r*.8),(-.012,r*1.12),(-.006,r*1.12),(-.010,r*.92,'headlight'),(-.004,r*.6,'headlight'),(-.002,.0005)], 'chrome', 20)
            ring.data.transform(__import__('mathutils').Matrix.Rotation(-math.pi/2, 4, 'Z')); P.append(move(ring, (sx * x, y, z - .012)))
        Q = q if c['drl'] == 'line' else None
        if Q: P.append(patch(skin, [Q[3], Q[2], (lerp(Q[2][0],Q[1][0],.16), lerp(Q[2][1],Q[1][1],.16)), (lerp(Q[3][0],Q[0][0],.16), lerp(Q[3][1],Q[0][1],.16))][::-1] if False else [(lerp(Q[3][0],Q[0][0],.2), lerp(Q[3][1],Q[0][1],.2)), (lerp(Q[2][0],Q[1][0],.2), lerp(Q[2][1],Q[1][1],.2)), (Q[2][0]*.995, Q[2][1]-.006), (Q[3][0]*.995, Q[3][1]-.006)], 'headlight', 1, 8, 1, -.014))
        # tail lamps: a bright outline and an amber corner inside a smoked lens
        t = T if sx > 0 else mir(T); P.append(patch(skin, t, 'dark', -1, 8, 3, -.045, .01)); y0 = min(p[1] for p in t); y1 = max(p[1] for p in t); xs = sorted(p[0] for p in t); xa, xb = xs[0] + .02, xs[-1] - .03; hh = y1 - y0
        bar = lambda a, b, lo, hi, m: P.append(patch(skin, [(a, y0 + hh*lo), (b, y0 + hh*lo), (b, y0 + hh*hi), (a, y0 + hh*hi)], m, -1, 8, 1, -.016))
        inner, outer = (xa, xb) if sx > 0 else (xb, xa)
        if hh < .07: bar(xa, xb, .2, .8, 'taillight')
        else:
            bar(xa, xb, .70, .88, 'taillight'); bar(xa, xb, .12, .30, 'taillight'); a, b = sorted((lerp(inner, outer, .05), lerp(inner, outer, .38))); bar(a, b, .38, .62, 'indicator')
            for u in (.55, .8): a, b = sorted((lerp(inner, outer, u), lerp(inner, outer, u + .15))); bar(a, b, .38, .62, 'taillight')
    # small amber repeaters behind the front wheels
    for y, z in ((B[4][2] + .03, wf - R - .16),):
        h = skin.side(y, z)
        if h: P += both(box((h[0] + .001, y, z), (.008, .018, .06), 'indicator', bevel=.002))
    # grilles
    for hw, y0, y1 in c['grille']:
        q = [(-hw, y0), (hw, y0), (hw * .93, y1), (-hw * .93, y1)]; cuts.append(recess(skin, q, .11)); n = c['slats']
        for i in range(n):
            a, b = lerp(y0, y1, (i + .5) / n) - .006, lerp(y0, y1, (i + .5) / n) + .006; P.append(patch(skin, [(-hw*.99, a), (hw*.99, a), (hw*.97, b), (-hw*.97, b)], 'trim', 1, 14, 1, -.025))
        for i in range(-6, 7): x = i / 6.5 * hw * .95; P.append(patch(skin, [(x-.005, y0), (x+.005, y0), (x+.005, y1), (x-.005, y1)], 'trim', 1, 1, 4, -.045))
    if c.get('intakes') or cid in ('yokai', 'wren', 'brute'):
        a, b, y0, y1 = {'apogee': (.42,.74,.21,.34), 'yokai': (.62,.76,.24,.42), 'wren': (.56,.68,.27,.37), 'brute': (.68,.82,.36,.46)}[cid]
        for q in ([(a,y0),(b,y0+.01),(b,y1-.02),(a,y1)], mir([(a,y0),(b,y0+.01),(b,y1-.02),(a,y1)])): cuts.append(recess(skin, q, .12)); mid=(y0+y1)/2; P.append(patch(skin, [(min(p[0] for p in q),mid-.006),(max(p[0] for p in q),mid-.006),(max(p[0] for p in q),mid+.006),(min(p[0] for p in q),mid+.006)], 'trim', 1, 4, 1, -.03))
    if c.get('fogs'):
        for q in ([(.52,.36),(.68,.37),(.68,.45),(.52,.45)], mir([(.52,.36),(.68,.37),(.68,.45),(.52,.45)])): cuts.append(recess(skin, q, .06))
        for sx in (1,-1): h = skin.front(sx*.60,.405); r = lathe([(-.02,.032),(0,.034),(.002,.026,'lens'),(.004,.0005)], 'chrome', 14); r.data.transform(__import__('mathutils').Matrix.Rotation(-math.pi/2,4,'Z')); P.append(move(r,(sx*.60,.405,h[2]-.02)))
    # side air intake ahead of the rear wheel
    if c.get('intakes') or c.get('vents'):
        z = wr + R + .22; y = lerp(sill, B[3][3], .62); o = groove([(z-.14,y-.10),(z+.17,y-.04),(z+.12,y+.10),(z-.12,y+.09)], lambda z, y, h: (h, y, z), .6, 1.3)
        bpy.data.objects.remove(o); v = [(x, yy, zz) for x in (.74, 1.3) for zz, yy in ((z-.14,y-.10),(z+.17,y-.04),(z+.12,y+.10),(z-.12,y+.09))]
        cuts += both(fix_normals(obj('cut', v, [(0,1,2,3),(4,5,6,7)] + [(i,(i+1)%4,4+(i+1)%4,4+i) for i in range(4)], 'gap')))
    # rear bumper opening for the plate
    py = lerp(B[0][1], B[0][2], .62) if cid != 'apogee' else .52
    pq = [(.27, py-.065), (-.27, py-.065), (-.27, py+.065), (.27, py+.065)]
    if cid != 'apogee': cuts.append(recess(skin, [(-.33,py-.085),(.33,py-.085),(.31,py+.085),(-.31,py+.085)], .03, -1, 'trim'))
    h = skin.front(0, py, -1); P.append(box((0, py, h[2] + (.016 if cid != 'apogee' else -.006)), (.50, .11, .008), 'plate'))
    hf = skin.front(0, c['grille'][0][1] - .03 if cid == 'brute' else lerp(c['grille'][0][2], .5, .35))
    # cut everything
    # one at a time, checking each result: a bad cut leaves pieces of the cutter outside the body or eats the shell
    def area(me): return sum(p.area for p in me.polygons if me.materials[p.material_index].name == 'paint')
    lim = max(abs(v.co.x) for v in body.data.vertices) + .004
    for t in cuts:
        keep, a0 = body.data.copy(), area(body.data)
        for go in range(4):
            apply(body, ('BOOLEAN', dict(operation='DIFFERENCE', object=t, solver='EXACT', material_mode='TRANSFER'))); a1 = area(body.data)
            if max(abs(v.co.x) for v in body.data.vertices) <= lim and .86 * a0 < a1 <= a0 * 1.002 and a1 < a0 - 1e-5: break
            body.data = keep.copy()
            if go < 3: t.data.transform(__import__('mathutils').Matrix.Scale(1.0013 + go * .001, 4)); fix_normals(t)
            else: print('   cut skipped', cid, t.name)
        bpy.data.objects.remove(t)
    # panel under the cabin becomes the interior
    names = [m.name for m in body.data.materials]; body.data.materials.append(mat('interior')); C = c['cabin']
    cab = lambda z: next((lerp(a[3], b[3], (z-a[0])/(b[0]-a[0])) for a, b in zip(C, C[1:]) if a[0] <= z <= b[0]), 0)
    for p in body.data.polygons:
        if names[p.material_index] == 'paint' and p.normal.z > .6 and C[0][0] + .1 < -p.center.y < C[-1][0] - .02 and abs(p.center.x) < cab(-p.center.y) - .05: p.material_index = len(names)
    shell = {'paint', 'interior'}
    P.append(cabin)
    # trim: splitter, skirts, diffuser, exhausts
    nose = skin.front(0, B[-1][1] + .06); lowz = nose[2]
    v, f = [], []; k = 12
    for i in range(k + 1):
        x = lerp(-B[-2][5], B[-2][5], i / k); h = skin.front(x * .97, B[-1][1] + .07); z = (h[2] if h else lowz - .3)
        for dz, dy in ((.045, 0), (-.30, 0), (-.30, -.02), (.045, -.012)): v.append((x, B[-1][1] - .005 + dy, z + dz))
    for i in range(k): 
        for j in range(4): f.append((i*4+j, i*4+(j+1)%4, (i+1)*4+(j+1)%4, (i+1)*4+j))
    P.append(fix_normals(obj('split', v, f + [(0,1,2,3), tuple(range(k*4, k*4+4))], 'trim')))
    ln = wf - wr - 2 * R - .16; P += both(box((B[4][5] + .015, sill + .012, (wf + wr) / 2), (.07, .06, ln), 'trim', bevel=.012))
    tz = skin.front(0, B[0][1] + .08, -1)[2]
    P.append(box((0, B[0][1] - .05, tz + .26), (B[0][5] * 1.75, .03, .46), 'trim', rot=(.28, 0, 0)))
    for i in range(-2, 3): P.append(box((i * .17, B[0][1] - .075, tz + .20), (.012, .10, .34), 'trim', rot=(.2, 0, 0)))
    for x, y, r in c['exhaust']:
        for sx in ((1, -1) if x > .2 else (1,)):
            h = skin.front(sx * x, max(y, B[0][1] + .03), -1); e = lathe([(-.16,r*.92,'gap'),(.025,r*.90,'chrome'),(.03,r*.97,'chrome'),(.02,r*1.05,'chrome'),(-.16,r*1.05)], 'gap', 18); e.data.transform(__import__('mathutils').Matrix.Rotation(math.pi/2, 4, 'Z')); P.append(move(e, (sx * x, y, h[2] - .0 + (.05 if y < B[0][1] + .02 else 0))))
    # black arch trim on the hatch
    if c.get('clad'):
        for wz in (wf, wr):
            v, f = [], []; k = 22
            for i in range(k + 1):
                a = math.pi * (i / k) * 1.06 - .09
                for rr in (.045, .10):
                    y, z = R + .012 + math.sin(a) * (R + rr), wz + math.cos(a) * (R + rr); h = skin.side(max(y, sill + .03), z)
                    v += [((h[0] if h else .85) + .012, y, z), ((h[0] if h else .85) - .03, y, z)]
            for i in range(k): a = i * 4; f += [(a, a+2, a+6, a+4), (a+2, a+3, a+7, a+6), (a+1, a, a+4, a+5)]
            P += both(fix_normals(obj('clad', v, f, 'trim')))
    # mirrors, handles, wipers
    mz = C[-2][0] + (C[-1][0] - C[-2][0]) * .56; my = C[-1][1] + .10; mx = C[-1][3] + .15
    m = obj('mirror', *(lambda bm: ([tuple(v.co) for v in bm.verts], [tuple(v.index for v in p.verts) for p in bm.faces]))((lambda bm: (bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1), bm.verts.ensure_lookup_table(), bm.verts.index_update(), bm)[-1])(bmesh.new())), 'paint')
    for q in m.data.vertices: x, y, z = q.co; e = lambda t, k=.6: math.copysign(abs(t) ** k, t); q.co = V(mx + e(x) * .086, my + e(z) * .052, mz + (max(-.25, e(-y, .8))) * .085)
    fix_normals(m); P += both(m); P += both(box((mx, my, mz - .024), (.145, .078, .004), 'chrome', bevel=.0015)); P += both(tube((mx - .02, my - .03, mz + .01), (C[-1][3] - .03, my - .095, mz + .05), .014, 'trim', 8))
    hz = zr + .16; hy = lerp(B[3][2], B[3][3], .35); h = skin.side(hy, hz)
    if h: P += both(box((h[0] + .010, hy, hz), (.022, .022, .17), 'paint' if cid != 'pip' else 'trim', bevel=.007))
    for sx in (1, -1):
        cw = C[-1]; a = (sx * .10 - .1, 0, cw[0] - .02); pts = []
        for t in (0, .5, 1): x = sx * lerp(.02, .52, t) - .12; zz = cw[0] - .03 - t * .02; h = cskin.top(x, zz); pts.append((x, (h[1] if h else cw[1]) + .012, zz))
        P.append(tube(pts[0], pts[1], .007, 'gap', 5)); P.append(tube(pts[1], pts[2], .007, 'gap', 5))
    # cabin fittings
    s = c['seats']; by = C[-1][1]; rf = max(r[2] for r in C); sz = C[-3][0] - .12 if len(C) < 7 else -.18
    for sx in (.34, -.34):
        P.append(box((sx, by - .02, sz), (.44, rf - by - .16, .12), 'interior', rot=(-.24, 0, 0), bevel=.04, taper=.85)); P.append(box((sx, rf - .17, sz - .07), (.22, .13, .08), 'interior', rot=(-.2, 0, 0), bevel=.03))
    P.append(box((0, by - .02, C[-2][0] + .38), (C[-1][3] * 1.7, .10, .30), 'interior', rot=(.1, 0, 0), bevel=.03))
    w = lathe([(0,.165),(.012,.177),(0,.189),(-.012,.177),(0,.165)], 'trim', 24); w.data.transform(__import__('mathutils').Matrix.Rotation(-math.pi/2 + 0, 4, 'Z')); w.data.transform(__import__('mathutils').Matrix.Rotation(.35, 4, 'X')); P.append(move(w, (.34, by + .03, C[-2][0] + .12)))
    # aerodynamics
    ty = B[1][4]; W = c['wing']
    if W == 'roof': P.append(foil(-.64, .64, C[1][2] + .055, C[1][0] - .08, .30, .035, .10))
    if W == 'duck':
        v, f = [], []; k = 10
        for i in range(k + 1): x = lerp(-.80, .80, i/k); q = 1 - .25 * abs(x/.8) ** 3; zz = z0 + .14 + .10 * abs(x/.8) ** 2; h = skin.top(x, zz + .16); y = h[1] if h else ty; v += [(x, y - .02, zz + .20), (x, y + .075 * q, zz - .06), (x, y + .066 * q, zz - .075), (x, y - .05, zz - .05)]
        for i in range(k): f += [(i*4+j, i*4+(j+1)%4, i*4+4+(j+1)%4, i*4+4+j) for j in range(4)]
        P.append(fix_normals(obj('duck', v, f + [(0,1,2,3), tuple(range(k*4,k*4+4))], 'paint')))
    if W == 'lip': P.append(foil(-.66, .66, ty + .035, z0 + .22, .20, .03, -.18))
    if W == 'gt':
        P.append(foil(-.82, .82, ty + .32, z0 + .20, .30, .035, -.12, 'dark')); P += both(box((.825, ty + .29, z0 + .20), (.010, .13, .30), 'dark')); P += both(box((.42, ty + .15, z0 + .26), (.014, .36, .12), 'dark', rot=(-.2, 0, 0)))
    if W == 'active': P.append(foil(-.80, .80, ty + .20, z0 + .26, .34, .034, -.10, 'paint')); P += both(box((.36, ty + .08, z0 + .32), (.02, .26, .14), 'dark', rot=(-.15, 0, 0), bevel=.004)); P += both(box((.805, ty + .20, z0 + .26), (.012, .07, .34), 'dark'))
    if c.get('scoop'):
        h = skin.top(0, 1.55); P.append(box((0, h[1] + .012, 1.45), (.50, .075, .62), 'paint', rot=(.02, 0, 0), bevel=.03, taper=.86)); P.append(box((0, h[1] + .022, 1.755), (.38, .035, .03), 'gap', bevel=.005))
    if c.get('intakes'): P.append(box((0, C[1][2] - .01, C[1][0] - .15), (.20, .12, .60), 'dark', rot=(-.2, 0, 0), bevel=.03, taper=.7))
    det = [p for p in P if p]
    # normals: painted skin keeps the smooth shape from before the cuts, everything else is hard edged
    me = body.data; me.set_sharp_from_angle(angle=math.radians(32)); N = [n.vector.copy() for n in me.corner_normals]; nm = [m.name for m in me.materials]
    for p in me.polygons:
        if nm[p.material_index] in shell:
            for li in p.loop_indices: N[li] = skin.normal(me.vertices[me.loops[li].vertex_index].co)
    me.normals_split_custom_set(N)
    for d in det:
        if d is not cabin: d.data.set_sharp_from_angle(angle=math.radians(38))
        else: d.data.normals_split_custom_set([n.vector.copy() for n in d.data.corner_normals])
    full = join([body] + det, 'body')
    lod = join([make_body(c, False), make_cabin(c, False)] + lod_bits(c, skin), 'body_lod1')
    return full, lod, make_wheel(c, True), make_wheel(c, False), make_brake(c)

def lod_bits(c, skin):
    out = []; R = c['R']; mir = lambda q: [(-x, y) for x, y in (q[1], q[0], q[3], q[2])]
    for q in (c['head'], mir(c['head'])): out.append(patch(skin, q, 'headlight', 1, 2, 1, .012))
    for q in (c['tail_l'], mir(c['tail_l'])): out.append(patch(skin, q, 'taillight', -1, 2, 1, .012))
    for hw, y0, y1 in c['grille']: out.append(patch(skin, [(-hw,y0),(hw,y0),(hw*.93,y1),(-hw*.93,y1)], 'gap', 1, 4, 1, .012))
    for wz in c['wz']:
        for sx in (1, -1):
            h = skin.side(R + .1, wz); d = lathe([(h[0] * sx * .6, R + .05), (h[0] * sx + .012 * sx, R + .05), (h[0] * sx + .012 * sx, .001)], 'gap', 16); out.append(move(d, (0, R, wz)))
    if c['wing'] in ('gt', 'active'): out.append(foil(-.8, .8, c['body'][1][4] + (.32 if c['wing'] == 'gt' else .2), c['body'][0][0] + .22, .30, .035, -.12, 'dark' if c['wing'] == 'gt' else 'paint'))
    return out

def bake_ao(c, objs, wheel):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = .7
    g = obj('ground', [(-4,0,-4),(4,0,-4),(4,0,4),(-4,0,4)], [(0,1,2,3)], 'trim'); extra = [g]
    for wz in c['wz']:
        for sx in (1, -1): w = wheel.copy(); w.scale = (sx, sx, 1); w.location = V(sx * hubx(c, wz), c['R'], wz); sc.collection.objects.link(w); extra.append(w)
    for o in objs:
        others = [x for x in objs if x is not o]
        for x in others: x.hide_render = True
        for x in extra: x.hide_render = 'lod1' in o.name or ('body' not in o.name)
        a = o.data.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER'); o.data.color_attributes.active_color = a
        glass = [s for s in o.material_slots if s.material.name in ('glass', 'lens')]
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        for x in others: x.hide_render = False
    for x in extra: bpy.data.objects.remove(x)

def hubx(c, wz):
    r = rows_at(c['body'], [wz])[0]; return r[6] + c['flare'] - c['tw'] / 2 - .012

def preview(cid, c, parts, d):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = sc.world or bpy.data.worlds.new('w'); full, lod, wheel, wl, brake = parts; lod.hide_render = wl.hide_render = True; tmp = []
    wheel.hide_render = brake.hide_render = True
    for wz in c['wz']:
        for sx in (1, -1):
            for o in (wheel, brake): w = o.copy(); w.hide_render = False; w.scale = (sx, sx, 1); w.location = V(sx * hubx(c, wz), c['R'], wz); sc.collection.objects.link(w); tmp.append(w)
    col = {'pip': (.85,.42,.01), 'brute': (.55,.015,.01), 'wren': (.01,.25,.18), 'yokai': (.12,.04,.5), 'apogee': (.75,.72,.68)}[cid]; b = mat('paint').node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .03
    g = obj('floor', [(-30,0,-30),(30,0,-30),(30,0,30),(-30,0,30)], [(0,1,2,3)], 'dark'); mat('dark')
    w = sc.world; w.use_nodes = True; nt = w.node_tree; e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load('/private/tmp/claude-501/s/122389799607/scratchpad/raw/sky/kloppenheim_06_puresky.hdr'); nt.links.new(e.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = .8
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 55
    sc.cycles.samples = 10; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 640, 360; sc.view_settings.view_transform = 'AgX'
    for n, p in (('front', (4.2, 1.5, 6.2)), ('back', (-4.4, 1.7, -6.0))):
        cam.location = V(*p); cam.rotation_euler = (V(0, .55, 0) - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(d, f'{cid}-{n}.png'); bpy.ops.render.render(write_still=True)

for cid, c in CARS.items():
    if opt('--only') and cid not in opt('--only').split(','): continue
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
    parts = make_car(cid, c); full, lod, wheel, wl, brake = parts
    if '--draft' not in ARGS: bake_ao(c, [full, lod, wheel, brake], wheel)
    for o in parts: apply(o, ('TRIANGULATE', dict(keep_custom_normals=True)))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, cid + '.glb'), export_format='GLB', use_selection=True, export_apply=False, export_yup=True, export_texcoords=False, export_vertex_color='ACTIVE', export_materials='EXPORT', export_animations=False)
    print('CAR', cid, {o.name: len(o.data.polygons) for o in parts}, os.path.getsize(os.path.join(OUT, cid + '.glb')) // 1024, 'KB', 'hub', [round(hubx(c, z), 3) for z in c['wz']])
    if opt('--preview'): preview(cid, c, parts, opt('--preview'))
