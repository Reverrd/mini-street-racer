# Models the five cars and writes public/assets/models/vehicles/<id>.glb
#   Blender -b --factory-startup -t 3 --python tools/make_cars.py -- [--only pip] [--preview DIR]
# Everything is written in game axes: x = left/right, y = up, z = forward. V() converts to Blender.
import bpy, bmesh, math, os, sys
from random import uniform, seed as reseed
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda k: ARGS[ARGS.index(k) + 1] if k in ARGS else None
OUT = opt('--out') or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public/assets/models/vehicles')
V = lambda x, y, z: Vector((x, -z, y))
lerp = lambda a, b, t: a + (b - a) * t
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))

# body rows: z, sill, shoulder, fender top, centre top, half widths at sill, shoulder, fender top (tail to nose)
# cabin rows: z, base, roof, half base, half roof.  segs: what each stretch between cabin rows is made of
CARS = {
  'pip': dict(R=.345, tw=.225, rim_r=.75, scallop=.06, sharp=.8, wz=(1.28, -1.27), flare=.035, nose=(.10, 0, .02, .10), tail=(.12, 0, .02, .05), round=(.26, .10),
    body=[(-2.03,.34,.72,.93,.95,.72,.84,.74),(-1.8,.24,.74,.95,.97,.8,.89,.78),(-1.27,.2,.74,.95,.97,.84,.905,.80),(-.4,.18,.72,.93,.95,.86,.9,.81),(.5,.18,.71,.91,.94,.86,.9,.81),(.95,.19,.70,.88,.92,.85,.9,.79),(1.28,.2,.68,.84,.885,.83,.905,.77),(1.75,.22,.62,.77,.81,.8,.87,.70),(2.02,.26,.56,.69,.72,.72,.80,.62)],
    cabin=[(-1.95,.93,.955,.74,.66),(-1.66,.93,1.36,.77,.62),(-1.22,.93,1.42,.79,.64),(-.26,.92,1.45,.80,.65),(-.17,.92,1.45,.80,.65),(.28,.91,1.425,.80,.64),(1.08,.885,.90,.77,.70)], segs=['rear','C','side','B','side','front'],
    door=(-.24, .98), bonnet=(1.12, 1.86, .60), head=[(.42,.60),(.76,.61),(.76,.74),(.40,.71)], beams=[(.52,.655,.045),(.65,.665,.045)], drl='round',
    tail_l=[(.40,.76),(.85,.74),(.83,.88),(.46,.87)], grille=[(.40,.33,.52)], slats=4, tbar=False, wing='roof', exhaust=[(.45,.30,.04)], spokes=(5,.13,.02), split=.055, rim='dark', lip='chrome', seat_z=-.12, clad=True, seats=.62, fogs=True),
  'brute': dict(R=.375, tw=.28, rim_r=.74, scallop=.05, sharp=.85, boot=(-1.86, -2.16, .62), wz=(1.42, -1.33), flare=.045, nose=(.06, .02, .0, .04), tail=(.12, .04, .0, .03), round=(.16, .08),
    body=[(-2.42,.42,.80,.96,.97,.78,.90,.80),(-2.1,.28,.82,1.0,1.0,.86,.95,.84),(-1.33,.22,.82,1.02,.99,.9,.97,.84),(-.5,.19,.78,.97,.96,.9,.94,.84),(.4,.19,.77,.95,.96,.9,.94,.84),(.9,.2,.77,.94,.96,.9,.95,.83),(1.42,.21,.76,.93,.95,.89,.965,.82),(2.0,.24,.73,.87,.89,.86,.94,.78),(2.32,.30,.68,.80,.82,.8,.9,.74)],
    cabin=[(-1.95,.97,.985,.70,.60),(-1.0,.96,1.30,.78,.57),(-.7,.955,1.33,.785,.585),(-.3,.95,1.345,.79,.6),(.1,.94,1.325,.79,.59),(.95,.935,.95,.78,.70)], segs=['rear','C','side','side','front'],
    door=(-.62, .95), bonnet=(1.02, 2.18, .62), head=[(.48,.62),(.84,.62),(.84,.745),(.48,.745)], beams=[(.57,.685,.05),(.73,.685,.05)], drl='round',
    tail_l=[(.16,.76),(.86,.76),(.86,.87),(.16,.87)], grille=[(.46,.60,.75),(.62,.34,.48)], slats=5, tbar=False, wing='duck', exhaust=[(.55,.30,.05),(.68,.30,.05)], spokes=(5,.15,.03), split=.05, lip='silver', rim='dark', scoop=True, seats=.56),
  'wren': dict(R=.335, tw=.235, rim_r=.75, scallop=.06, sharp=.8, wz=(1.22, -1.23), flare=.04, nose=(.08, 0, .06, .16), tail=(.14, .05, .0, .05), round=(.36, .16),
    body=[(-2.02,.42,.72,.84,.86,.7,.82,.72),(-1.75,.26,.76,.91,.90,.82,.90,.78),(-1.23,.19,.74,.93,.88,.86,.915,.80),(-.4,.16,.66,.82,.82,.86,.87,.76),(.4,.16,.62,.76,.78,.86,.87,.76),(.8,.16,.64,.80,.77,.85,.89,.77),(1.22,.17,.68,.85,.76,.82,.905,.77),(1.65,.19,.56,.73,.66,.76,.85,.67),(1.93,.22,.44,.50,.49,.64,.74,.54)],
    cabin=[(-1.25,.86,.875,.62,.5),(-.55,.83,1.10,.70,.50),(-.32,.81,1.14,.72,.52),(.05,.78,1.145,.73,.54),(.9,.74,.755,.70,.62)], segs=['rear','C','side','front'],
    door=(-.42, .86), bonnet=(.98, 1.62, .46), head=[(.46,.50),(.74,.54),(.76,.68),(.56,.60)], beams=[(.57,.555,.036),(.67,.595,.036)], drl='line',
    tail_l=[(.42,.70),(.74,.70),(.74,.80),(.42,.80)], grille=[(.50,.27,.37)], slats=2, tbar=False, wing='lip', exhaust=[(.10,.44,.04)], spokes=(7,.075,.02), split=.04, rim='silver', seats=.40, vents=True),
  'yokai': dict(R=.35, tw=.265, rim_r=.76, scallop=.065, sharp=.88, boot=(-1.66, -1.98, .60), wz=(1.32, -1.26), flare=.05, nose=(.02, 0, .06, .14), tail=(.12, .03, .0, .04), round=(.28, .12),
    body=[(-2.2,.4,.78,.94,.95,.76,.87,.76),(-1.9,.24,.80,.98,.98,.86,.93,.8),(-1.26,.17,.78,.96,.95,.9,.955,.81),(-.4,.15,.72,.90,.91,.9,.90,.80),(.5,.15,.70,.87,.89,.9,.90,.80),(.9,.15,.69,.86,.87,.9,.92,.79),(1.32,.16,.66,.83,.82,.88,.945,.78),(1.85,.17,.57,.70,.71,.84,.88,.70),(2.16,.18,.49,.585,.60,.74,.79,.6)],
    cabin=[(-1.72,.935,.95,.68,.56),(-.95,.92,1.215,.75,.54),(-.78,.905,1.24,.76,.555),(-.15,.90,1.265,.765,.57),(.12,.89,1.25,.765,.565),(.98,.86,.875,.75,.66)], segs=['rear','C','side','side','front'],
    door=(-.55, .95), bonnet=(1.04, 1.92, .58), head=[(.40,.53),(.79,.56),(.77,.66),(.42,.60)], beams=[(.50,.565,.032),(.64,.585,.032)], drl='line',
    tail_l=[(.20,.80),(.86,.77),(.85,.88),(.20,.875)], grille=[(.56,.22,.43)], slats=3, tbar=False, wing='gt', exhaust=[(.52,.27,.06)], spokes=(6,.09,.09), rim='bronze', lip='bronze', caliper='gold', scoop=False, seats=.50, vents=False),
  'apogee': dict(R=.365, tw=.295, rim_r=.77, scallop=.09, sharp=.9, wz=(1.40, -1.30), flare=.05, nose=(.0, .02, .05, .16), tail=(.20, .10, .0, .04), round=(.40, .14),
    body=[(-2.32,.45,.74,.88,.88,.78,.92,.74),(-2.0,.28,.80,.95,.90,.9,.99,.78),(-1.3,.17,.76,.96,.88,.95,1.01,.80),(-.5,.13,.62,.78,.84,.95,.93,.74),(.4,.13,.56,.70,.74,.95,.92,.72),(.9,.13,.62,.80,.70,.95,.97,.77),(1.4,.14,.70,.885,.70,.93,1.0,.80),(1.9,.15,.54,.69,.57,.86,.93,.68),(2.28,.17,.36,.42,.41,.74,.8,.52)],
    cabin=[(-1.7,.84,.86,.42,.32),(-.6,.80,1.06,.62,.44),(-.3,.77,1.10,.68,.48),(.1,.73,1.105,.70,.5),(1.15,.64,.655,.68,.56)], segs=['rear','C','side','front'],
    door=(-.45, .98), bonnet=(1.22, 1.80, .42), head=[(.48,.44),(.80,.50),(.82,.60),(.62,.52)], beams=[(.60,.485,.026),(.69,.51,.026),(.77,.535,.024)], drl='line',
    tail_l=[(.10,.755),(.88,.755),(.86,.80),(.10,.80)], grille=[(.30,.21,.31),], slats=2, tbar=True, wing='active', exhaust=[(.09,.60,.05),(-.09,.60,.05)], spokes=(5,.09,.05), split=.07, rim='dark', lip='silver', caliper='gold', seats=.34, vents=True, intakes=True),
}

# Civilian cars: the same workshop with fewer cuts. rear_door: from, to. rows: rows of seats
CIVIL = {
  'sedan': dict(R=.335, tw=.21, wz=(1.42, -1.38), flare=.02, nose=(.06, 0, .02, .10), tail=(.10, .02, .0, .04), round=(.24, .12),
    body=[(-2.34,.40,.76,.99,1.0,.76,.86,.76),(-2.05,.26,.78,1.02,1.03,.84,.90,.79),(-1.38,.21,.78,1.02,1.03,.87,.92,.81),(-.4,.19,.75,.97,.99,.88,.92,.82),(.5,.19,.74,.95,.97,.88,.92,.82),(1.0,.20,.72,.92,.95,.86,.92,.80),(1.42,.21,.70,.88,.91,.85,.91,.78),(1.95,.24,.62,.78,.81,.80,.87,.70),(2.24,.30,.56,.69,.72,.72,.79,.61)],
    cabin=[(-1.98,1.0,1.02,.70,.60),(-1.28,.985,1.36,.79,.60),(-.92,.98,1.42,.80,.62),(-.36,.97,1.455,.81,.64),(-.26,.97,1.455,.81,.64),(.28,.955,1.43,.81,.63),(1.16,.93,.945,.78,.70)], segs=['rear','side','side','B','side','front'],
    door=(-.32, 1.04), rear_door=(-1.12, -.32), bonnet=(1.18, 2.06, .62), head=[(.46,.60),(.80,.62),(.79,.72),(.42,.68)], beams=[(.54,.655,.036),(.67,.665,.036)], drl='line', tail_l=[(.46,.80),(.84,.80),(.84,.92),(.40,.90)], grille=[(.38,.44,.60),(.56,.30,.40)], slats=4, tbar=False, wing='', exhaust=[(.55,.29,.035)], spokes=(10,.075,0), rim='silver', rows=2),
  'hatch': dict(R=.32, tw=.20, wz=(1.22, -1.22), flare=.02, nose=(.08, 0, .02, .10), tail=(.10, 0, .02, .05), round=(.26, .10),
    body=[(-1.96,.36,.76,.98,1.0,.72,.83,.74),(-1.72,.26,.78,1.0,1.02,.79,.87,.77),(-1.22,.21,.78,1.0,1.02,.82,.885,.79),(-.4,.19,.75,.97,.99,.84,.88,.79),(.5,.19,.74,.95,.97,.84,.88,.79),(.92,.20,.72,.92,.95,.82,.885,.77),(1.22,.21,.70,.88,.92,.81,.88,.75),(1.70,.24,.62,.79,.83,.77,.84,.68),(1.94,.30,.56,.70,.74,.70,.77,.60)],
    cabin=[(-1.88,.985,1.01,.72,.64),(-1.62,.985,1.40,.76,.60),(-1.16,.98,1.46,.77,.62),(-.32,.97,1.49,.78,.63),(-.22,.97,1.49,.78,.63),(.26,.955,1.465,.78,.62),(1.06,.93,.945,.75,.68)], segs=['rear','C','side','B','side','front'],
    door=(-.28, .96), rear_door=(-1.0, -.28), bonnet=(1.08, 1.78, .58), head=[(.42,.62),(.75,.63),(.75,.76),(.40,.72)], beams=[(.50,.675,.04),(.63,.69,.04)], drl='round', tail_l=[(.50,.72),(.82,.72),(.80,.94),(.54,.94)], grille=[(.40,.36,.54)], slats=4, tbar=False, wing='roof', exhaust=[(.45,.30,.03)], spokes=(7,.10,0), rim='silver', rows=2),
  'suv': dict(R=.385, tw=.24, wz=(1.42, -1.40), flare=.035, nose=(.05, 0, .0, .06), tail=(.10, 0, .0, .04), round=(.20, .10), clad=True,
    body=[(-2.32,.48,.90,1.16,1.18,.78,.90,.80),(-2.05,.36,.92,1.18,1.20,.86,.94,.83),(-1.40,.31,.92,1.18,1.20,.89,.96,.85),(-.4,.29,.89,1.14,1.16,.90,.955,.85),(.5,.29,.88,1.12,1.14,.90,.955,.85),(1.0,.30,.87,1.10,1.13,.89,.96,.84),(1.42,.31,.86,1.07,1.11,.88,.96,.83),(2.0,.34,.80,.99,1.03,.84,.92,.77),(2.30,.42,.74,.90,.94,.77,.85,.70)],
    cabin=[(-2.18,1.16,1.18,.76,.68),(-1.96,1.16,1.62,.81,.66),(-1.45,1.155,1.70,.82,.68),(-.34,1.14,1.74,.83,.69),(-.24,1.14,1.74,.83,.69),(.30,1.13,1.71,.83,.68),(1.12,1.10,1.115,.80,.73)], segs=['rear','side','side','B','side','front'],
    door=(-.30, 1.02), rear_door=(-1.12, -.30), bonnet=(1.14, 2.14, .66), head=[(.50,.76),(.84,.77),(.84,.89),(.46,.87)], beams=[(.57,.82,.042),(.71,.825,.042)], drl='line', tail_l=[(.56,.86),(.88,.86),(.86,1.08),(.60,1.08)], grille=[(.42,.58,.84),(.60,.44,.53)], slats=5, tbar=False, wing='roof', exhaust=[(.58,.42,.04)], spokes=(5,.17,0), rim='dark', rows=2),
  'pickup': dict(R=.40, tw=.25, wz=(1.72, -1.62), flare=.04, nose=(.04, 0, .0, .05), tail=(.04, 0, .0, .02), round=(.16, .05), clad=True, bed=(-2.52, -.98),
    body=[(-2.68,.52,.92,1.16,1.17,.86,.94,.88),(-2.4,.42,.92,1.17,1.18,.90,.96,.89),(-1.62,.38,.92,1.17,1.18,.91,.97,.89),(-.6,.33,.89,1.13,1.15,.91,.96,.86),(.5,.32,.88,1.11,1.13,.91,.96,.86),(1.2,.33,.87,1.10,1.13,.90,.965,.85),(1.72,.34,.86,1.08,1.12,.89,.97,.84),(2.35,.38,.82,1.02,1.06,.86,.94,.79),(2.66,.46,.77,.94,.97,.79,.87,.73)],
    cabin=[(-.94,1.14,1.16,.80,.74),(-.86,1.14,1.64,.82,.68),(-.52,1.135,1.71,.83,.69),(.02,1.13,1.73,.83,.69),(.12,1.13,1.73,.83,.69),(.64,1.12,1.70,.83,.68),(1.42,1.09,1.105,.80,.73)], segs=['rear','side','side','B','side','front'],
    door=(.06, 1.32), rear_door=(-.78, .06), bonnet=(1.44, 2.48, .68), head=[(.54,.78),(.86,.78),(.86,.93),(.52,.93)], beams=[(.62,.85,.048),(.76,.85,.044)], drl='round', tail_l=[(.78,.76),(.90,.76),(.90,1.10),(.78,1.10)], grille=[(.48,.60,.92),(.64,.45,.55)], slats=4, tbar=False, wing='', exhaust=[(.62,.42,.04)], spokes=(6,.15,0), rim='dark', seat_z=.42, rows=1),
  'van': dict(R=.345, tw=.22, wz=(1.62, -1.55), flare=.015, nose=(.06, 0, .0, .16), tail=(.03, 0, .0, .0), round=(.22, .03), valance_r=1, tub=False,
    body=[(-2.62,.40,1.0,1.42,1.43,.92,.97,.94),(-2.4,.30,1.0,1.43,1.44,.94,.985,.95),(-1.55,.26,1.0,1.43,1.44,.95,.99,.95),(-.4,.25,.98,1.42,1.43,.95,.99,.95),(.5,.25,.96,1.34,1.36,.95,.99,.94),(1.15,.26,.90,1.18,1.24,.93,.985,.90),(1.62,.27,.82,1.02,1.12,.91,.97,.85),(2.2,.30,.72,.90,.96,.86,.92,.77),(2.52,.36,.64,.78,.82,.78,.84,.68)],
    cabin=[(-2.60,1.40,2.02,.945,.86),(-2.42,1.41,2.12,.95,.86),(-.10,1.40,2.16,.95,.86),(.02,1.39,2.16,.95,.86),(.38,1.35,2.12,.945,.84),(.92,1.24,1.98,.93,.80),(1.86,1.02,1.04,.86,.76)], segs=['C','C','C','C','side','front'],
    door=(.10, 1.20), bonnet=None, head=[(.52,.70),(.84,.74),(.82,.92),(.56,.86)], beams=[(.62,.775,.045),(.74,.81,.04)], drl='round', tail_l=[(.80,.78),(.93,.78),(.93,1.22),(.80,1.22)], grille=[(.46,.40,.62)], slats=4, tbar=False, wing='', exhaust=[(.55,.28,.03)], spokes=(8,.12,0), rim='silver', seat_z=.55, rows=1, least=.7),
}
for c in CIVIL.values(): c.update(lite=True, caliper='dark', least=c.get('least', .70))
# Lorries and buses, built from panels by make_big()
BIG = {'truck': dict(L=8.2, W=2.42, R=.50, tw=.30, wz=(2.95, -2.35)), 'dumper': dict(L=7.4, W=2.46, R=.52, tw=.32, wz=(2.55, -1.95)), 'bus': dict(L=11.2, W=2.5, R=.48, tw=.29, wz=(3.25, -3.05))}
for k, c in BIG.items(): c.update(lite=True, big=k, rim='silver', caliper='dark', spokes=(8, .22, .09), rim_r=.60, flare=0, least=.5)
CIVIL.update(BIG)

COL = dict(paint=(.8,.8,.8), gap=(.006,.006,.007), trim=(.018,.018,.02), interior=(.03,.03,.034), chrome=(.75,.76,.78), rubber=(.022,.022,.023), silver=(.62,.63,.65), dark=(.06,.062,.068), bronze=(.36,.2,.08), disc=(.42,.42,.43), caliper=(.55,.03,.02), panel=(.78,.79,.79), steel=(.20,.21,.22), earth=(.16,.115,.075), dest=(1,.55,.08), gold=(.6,.40,.06), stitch=(.42,.42,.44), dial=(.9,.92,.95), dial_red=(1,.12,.04), screen=(.10,.32,.44), glass=(.02,.025,.03), lens=(.9,.93,.95), headlight=(1,1,1), taillight=(1,.03,.02), indicator=(1,.4,.02), plate=(.75,.75,.72))
RM = dict(paint=(.35,.4), gap=(.95,0), trim=(.55,0), interior=(.8,0), chrome=(.12,1), rubber=(.88,0), silver=(.25,1), dark=(.32,.9), bronze=(.3,1), disc=(.35,1), caliper=(.4,0), panel=(.45,.1), steel=(.55,.6), earth=(.97,0), dest=(.5,0), gold=(.4,.2), stitch=(.8,0), dial=(.6,0), dial_red=(.6,0), screen=(.25,0), glass=(.03,0), lens=(.02,0), headlight=(.3,0), taillight=(.3,0), indicator=(.3,0), plate=(.5,0))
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

HALF = 11          # points from the middle of the floor, round one side, to the middle of the bonnet
RING = 2 * HALF - 2
def make_body(c, dense):
    B = c['body']; z0, z1 = B[0][0], B[-1][0]; n = {True: 24, 'mid': 20}.get(dense, 12)
    zs = [z0 + (z1 - z0) * i / n for i in range(n + 1)]; zs[1:1] = [z0 + .06]; zs[-1:-1] = [z1 - .06]
    R = rows_at(B, zs); v, f, low = [], [], []; wf, wr = c['wz']; sc, line = c.get('scallop', .045), c.get('line', .022)
    fl = lambda z: sum(math.exp(-((z - w) / .40) ** 2) for w in c['wz']) * c['flare']
    between = lambda z: sm(wr + .30, wr + .85, z) * (1 - sm(wf - .85, wf - .30, z))   # 1 along the doors, 0 at the wheels
    def warp(x, y, z, W):
        q = min(1.15, abs(x) / W); a, b = c['round']
        return (x, y, z - a * q ** 2.4 * sm(z1 - 1.0, z1, z) + b * q ** 2.4 * sm(z0 + .8, z0, z))
    for (z, yb, ys, ye, yc, wb, wm, wt) in R:
        k, d = fl(z), between(z); wm += k; wt += k * .7; ye += k * .5; ys += k * .3; h = ys - yb
        half = [(0, yb), (.55*wb, yb), (wb, yb), (wm*(.985+.012*d), yb+.17*h), (wm*(.982-sc*d), yb+.34*h), (wm*(.985-sc*.55*d), yb+.68*h), (wm, ys), (wm*lerp(.99, .972-line, d)-(wm-wt)*.22, lerp(ys, ye, .52)), (wt, ye), (.62*wt, lerp(ye, yc, .75)), (0, yc)]
        ring = half + [(-x, y) for x, y in half[-2:0:-1]]
        v += [warp(x * 1.012, y, z, wm) for x, y in ring]
    m = len(R)
    for r in range(m - 1):
        for i in range(RING): j = (i+1) % RING; f.append((r*RING+i, r*RING+j, (r+1)*RING+j, (r+1)*RING+i)); low.append(int(min(i, RING - 1 - i) < 3))
    rows = HALF - 4 + 1   # floor row, one per side point, top row
    lay = lambda off, t: (lambda g, i: lerp(off[i], off[i+1], g - i))(t * 3, min(2, int(t * 3)))
    for end, off in ((0, c['tail']), (m - 1, c['nose'])):
        o = end * RING; sgn = 1 if end else -1; ids = lambda k: o + k % RING
        grid = [[ids(-2), ids(-1), ids(0), ids(1), ids(2)]] + [[ids(-k), 0, 0, 0, ids(k)] for k in range(3, HALF - 3)] + [[ids(-(HALF-3)), ids(-(HALF-2)), ids(HALF-1), ids(HALF-2), ids(HALF-3)]]
        rows = len(grid)
        for row in range(1, rows - 1):
            L, Rr = v[grid[row][0]], v[grid[row][4]]; t = row / (rows - 1)
            for col in (1, 2, 3):
                x = lerp(L[0], Rr[0], [0, .22, .5, .78, 1][col]); ref = v[grid[0][col]][2] * (1 - t) + v[grid[rows-1][col]][2] * t
                v.append((x, L[1], ref + sgn * .015)); grid[row][col] = len(v) - 1
        for row in range(rows):
            for col in range(5): x, y, z = v[grid[row][col]]; v[grid[row][col]] = (x, y, z - sgn * lay(off, row / (rows - 1)))
        for row in range(rows - 1):
            for col in range(4): f.append((grid[row][col], grid[row][col+1], grid[row+1][col+1], grid[row+1][col])); low.append(int(row < (c.get('valance', 1) if end else c.get('valance_r', 2))))
    o = obj('body', v, f, ['paint', 'trim'], low); fix_normals(o)
    # Creases give the panels tension: a crisp waistline, a sharp sill, and a firm edge along the wings
    at = o.data.attributes.new('crease_edge', 'FLOAT', 'EDGE'); vals = []; E = {6: c.get('sharp', .72), 8: .55, 2: .8, 3: .5}
    for e in o.data.edges:
        a, b = e.vertices; w = 0
        if a < m * RING and b < m * RING and a % RING == b % RING: k = a % RING; w = E.get(min(k, RING - k), 0)
        vals.append(w)
    at.data.foreach_set('value', vals)
    return apply(o, ('SUBSURF', dict(levels=2 if dense is True else 1, render_levels=2)))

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
    return apply(o, ('SUBSURF', dict(levels=2 if dense is True else 1, render_levels=2)))

def seals(cabin, r=.007):
    me = cabin.data; gl = [i for i, m in enumerate(me.materials) if m.name == 'glass'][0]; near = {}
    for p in me.polygons:
        for e in p.edge_keys: near.setdefault(e, []).append(p)
    v, f = [], []
    for (a, b), P in near.items():
        if len(P) != 2 or (P[0].material_index == gl) == (P[1].material_index == gl): continue
        A, Bv = me.vertices[a].co, me.vertices[b].co; n = (P[0].normal + P[1].normal).normalized(); d = (Bv - A); s2 = d.cross(n).normalized() * r * 1.5; up = n * r * .55; o = len(v)
        for q in (A - d * .04, Bv + d * .04):
            for w in (-s2 - n * .004, -s2 * .8 + up, s2 * .8 + up, s2 - n * .004): c = q + w; v.append((c.x, c.z, -c.y))
        f += [(o, o+1, o+5, o+4), (o+1, o+2, o+6, o+5), (o+2, o+3, o+7, o+6)]
    return fix_normals(obj('seal', v, f, 'trim')) if v else None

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
    R, w = c['R'], c['tw'] / 2; lite = c.get('lite'); n = (26 if lite else 48) if dense else 14; r = R * c.get('rim_r', .72); g = .008
    if not dense: return join([lathe([(-w,r),(-w,R*.93),(-w*.75,R),(w*.75,R),(w,R*.93),(w,r)], 'rubber', n), lathe([(w*.9,r),(w*.55,r*.5),(w*.6,.001)], c['rim'], n)], 'wheel_lod1')
    # tyre: bulging sidewalls with a raised band, square shoulders and three grooves
    P = [(-w*.90,r),(-w*1.0,R*.80),(-w*1.0,R*.90),(-w*.90,R*.975),(-w*.80,R)]
    for x in ((0,) if lite else (-.48, 0, .48)): P += [(w*(x-.055),R),(w*(x-.05),R-g),(w*(x+.05),R-g),(w*(x+.055),R)]
    P += [(w*.80,R),(w*.90,R*.975),(w*1.0,R*.90)] + ([] if lite else [(w*1.0,R*.865),(w*1.02,R*.86),(w*1.02,R*.81),(w*1.0,R*.80)]) + [(w*.96,r*1.02),(w*.9,r)]
    parts = [lathe(P, 'rubber', n)]; rim = c['rim']; lip = c.get('lip', rim)
    if not lite: # tread blocks cut across the shoulders
        k = 40; v, f = [], []
        for i in range(k):
            a = i / k * math.tau; b = a + .035
            for sx in (-1, 1):
                o = len(v)
                for x, rad in ((sx*w*.56, R+.0012), (sx*w*.80, R+.0012), (sx*w*.905, R*.978)):
                    for t in (a, b): v.append((x, rad*math.cos(t), rad*math.sin(t)))
                f += [(o, o+1, o+3, o+2), (o+2, o+3, o+5, o+4)]
        parts.append(fix_normals(obj('tread', v, f, 'gap')))
    parts.append(lathe([(w*.92,r*1.01),(w*1.0,r*1.0),(w*1.0,r*.972,lip),(w*.90,r*.95,lip),(w*.55,r*.925),(w*.2,r*.90),(-w*.9,r*.92)], rim, n))
    N, sw, dish = c['spokes']; hub = w * (.62 - dish * 2.2); out = w * .90; split = c.get('split', 0)
    steps = ((0, 1.25), (.35, .85), (.75, .95), (1, 1.45)) if lite else ((0, 1.5), (.14, 1.05), (.35, .82), (.6, .80), (.85, 1.0), (1, 1.6))
    for i in range(N):
        for q in ((-1, 1) if split else (0,)):
            a = i / N * math.tau; prof = []
            for t, wd in steps:
                rad = lerp(r * .20, r * .955, t); x = lerp(hub, out, t ** 1.5) + (0 if lite else .008 * math.sin(t * math.pi)); hw = sw * wd * r / .24 * .25 * (.62 if split else 1); prof.append((rad, x, hw, q * split * r * (.12 + t)))
            v = []; m = 8 if not lite else 6
            for rad, x, hw, sh in prof:
                sec = ((-.034, -1), (-.006, -1), (0, -.72), (0, .72), (-.006, 1), (-.034, 1)) if lite else ((-.036, -.9), (-.008, -1), (-.001, -.78), (-.005, -.45), (-.005, .45), (-.001, .78), (-.008, 1), (-.036, .9))
                for dx, sd in sec: y0, zz = rad, sd * hw + sh; v.append((x + dx, y0*math.cos(a) - zz*math.sin(a), y0*math.sin(a) + zz*math.cos(a)))
            f = [(k*m+i2, k*m+(i2+1)%m, (k+1)*m+(i2+1)%m, (k+1)*m+i2) for k in range(len(steps)-1) for i2 in range(m)]
            parts.append(fix_normals(obj('spoke', v, f, rim)))
    parts.append(lathe([(hub-.03,r*.26),(hub+.004,r*.25),(hub+.008,r*.22),(hub+.008,r*.12),(hub+.018,r*.11),(hub+.018,.0005)], rim, 12 if lite else 24))
    if not lite:
        for i in range(5): a = i/5*math.tau+.3; parts.append(tube((hub, math.cos(a)*r*.175, math.sin(a)*r*.175), (hub+.017, math.cos(a)*r*.175, math.sin(a)*r*.175), .009, 'chrome', 6))
        parts.append(tube((w*.80, r*.93*math.cos(.2), r*.93*math.sin(.2)), (w*.99, r*.90*math.cos(.2), r*.90*math.sin(.2)), .0035, 'rubber', 5)) # valve
    return join(parts, 'wheel')

def make_brake(c):
    r = c['R'] * c.get('rim_r', .72); w = c['tw'] / 2; x = w * .02; lite = c.get('lite')
    parts = [lathe([(x-.014,r*.42),(x-.014,r*.84),(x-.004,r*.84,'gap'),(x+.004,r*.84),(x+.014,r*.84),(x+.014,r*.42),(x+.03,r*.36,'dark'),(x+.034,.001,'dark')], 'disc', 18 if lite else 36)]
    if not lite: # drilled face
        v, f = [], []
        for i in range(54):
            a = i / 18 * math.tau + (i // 18) * .115; rad = r * (.52 + .11 * (i // 18)); o = len(v); cy, cz = rad*math.cos(a), rad*math.sin(a)
            for k in range(5): t = k/5*math.tau; v.append((x+.0148, cy + .0052*math.cos(t), cz + .0052*math.sin(t)))
            f.append(tuple(range(o, o+5)))
        parts.append(fix_normals(obj('holes', v, f, 'gap')))
    v, f = [], []; k = 7
    for i in range(k):
        a = math.radians(145 + i * 11.5); q = 1 if 0 < i < k-1 else .8
        for dx, rr in ((-.04*q,.52),(.046*q,.52),(.052*q,.72),(.046*q,.90),(-.04*q,.90)): v.append((x+dx, math.sin(a)*r*rr, math.cos(a)*r*rr))
    for i in range(k-1):
        for j in range(5): f.append((i*5+j, i*5+(j+1)%5, (i+1)*5+(j+1)%5, (i+1)*5+j))
    cal = fix_normals(obj('cal', v, f + [tuple(range(5)), tuple(range((k-1)*5, k*5))], c.get('caliper', 'caliper')))
    if not lite: apply(cal, ('BEVEL', dict(width=.005, segments=2, limit_method='ANGLE')))
    return join(parts + [cal], 'brake')

def foil(x0, x1, y, z, chord, th, ang, m='paint', dihedral=0):
    P = [(-.5,0),(-.3,.5),(0,.62),(.3,.45),(.47,.12),(.5,0),(.3,-.22),(-.2,-.12)]; v = []
    for x in (x0, x1):
        for a, b in P: a *= chord; b *= th; v.append((x, y + b*math.cos(ang) + a*math.sin(ang) + dihedral*abs(x), z + a*math.cos(ang) - b*math.sin(ang)))
    n = len(P); return fix_normals(obj('foil', v, [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)] + [tuple(range(n)), tuple(range(n,2*n))], m))

def make_car(cid, c):
    body = make_body(c, not c.get('lite') or 'mid'); skin = Skin(body); cabin = make_cabin(c, True); cskin = Skin(cabin)
    B = c['body']; z0, z1 = B[0][0], B[-1][0]; R = c['R']; wf, wr = c['wz']; cuts, P = [], []
    wide = max(r[6] for r in B); sill = min(r[1] for r in B)
    # wheel wells
    for wz in (wf, wr): cuts += both(move(lathe([(.56,.001),(.56,R+.045),(1.4,R+.045),(1.4,.001)], 'gap', 40), (0, R + .012, wz)))
    # doors, bonnet, boot
    zr, zf = c['door']; yt = 1.25; bo = lambda z, y: (z, y)
    door = rounded([(zr, yt), (zr - .03, .58), (zr + .12, sill + .10), (zf - .16, sill + .09), (zf, .48), (zf - .05, yt)], .10)
    cuts += both(groove(door, lambda z, y, h: (h, y, z), .70, 1.25))
    if c['bonnet']:
        b0, b1, bw = c['bonnet']
        cuts.append(groove(rounded([(-bw*1.08, b0), (-bw, lerp(b0,b1,.7)), (-bw*.62, b1), (bw*.62, b1), (bw, lerp(b0,b1,.7)), (bw*1.08, b0)], .08), lambda x, z, h: (x, h, z), .47, 1.3))
    cz, C0 = c['cabin'][0][0], c['cabin']
    side3 = lambda z, y, h: (h, y, z); top3 = lambda x, z, h: (x, h, z); hl, tl = c['head'], c['tail_l']
    yf = min(q[1] for q in hl) - .02; yr = min(q[1] for q in tl) - .03
    cuts += both(groove([(wf + R * .55, yf), (z1 + .4, yf), (z1 + .4, -.3), (wf + R * .55, -.3)], side3, .45, 1.3, .0035))      # front bumper
    cuts += both(groove([(wr - R * .55, yr), (z0 - .4, yr), (z0 - .4, -.3), (wr - R * .55, -.3)], side3, .45, 1.3, .0035))      # rear bumper
    if not c.get('lite'): cuts.append(groove([(-1.2, yr), (1.2, yr), (1.2, -.3), (-1.2, -.3)], lambda x, y, h: (x, y, h), z0 - .3, z0 + .5, .0035))
    if c.get('rear_door'): a, b = c['rear_door']; cuts += both(groove(rounded([(a, yt), (a - .02, .66), (a + .22, .50), (a + .34, sill + .10), (b - .012, sill + .09), (b - .012, yt)], .07), side3, .70, 1.25))
    if c.get('boot'): a, b, w2 = c['boot']; cuts.append(groove(rounded([(-w2, a), (-w2 * .97, b), (w2 * .97, b), (w2, a)], .06), top3, .6, 1.4, .0035))
    if not c.get('lite'): fx, fy = c.get('cap', (wr + .10, lerp(B[1][2], B[1][3], .55))); cuts.append(groove([(fx + .075 * math.cos(t/14*math.tau), fy + .068 * math.sin(t/14*math.tau)) for t in range(14)], side3, .6, 1.3, .0028))
    if c.get('tub', True): # hollow out the cabin, so there is room for people
        q = C0[-2][0] + .34; b = c.get('tub_z', max(C0[0][0] + .55, wr + .10)); wd = min(C0[-2][3], C0[1][3]) - .07; cuts.append(move(box((0, 0, 0), (wd * 2, 1.2, q - b), 'interior', bevel=.05), (0, .24 + .6, (q + b) / 2))); cuts[-1]['tub'] = 1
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
    if c.get('bed'): a, b = c['bed']; cuts.append(move(box((0, 0, 0), (1.62, 1.0, b - a), 'trim', bevel=.03), (0, .72 + .5, (a + b) / 2)))
    # one at a time, checking each result: a bad cut leaves pieces of the cutter outside the body or eats the shell
    def area(me): return sum(p.area for p in me.polygons if me.materials[p.material_index].name == 'paint')
    lim = max(abs(v.co.x) for v in body.data.vertices) + .004
    for t in cuts:
        keep, a0 = body.data.copy(), area(body.data)
        for go in range(4):
            apply(body, ('BOOLEAN', dict(operation='DIFFERENCE', object=t, solver='EXACT', material_mode='TRANSFER'))); a1 = area(body.data)
            if max(abs(v.co.x) for v in body.data.vertices) <= lim and (.55 if t.get('tub') else c.get('least', .80)) * a0 < a1 <= a0 * 1.002 and a1 < a0 - 1e-5: break
            body.data = keep.copy()
            if go < 3: t.data.transform(__import__('mathutils').Matrix.Scale(1.0013 + go * .001, 4)); fix_normals(t)
            else: print('   cut skipped', cid, t.name, 'tub' if t.get('tub') else '', round(a1 / a0, 3), round(max(abs(v.co.x) for v in keep.vertices), 3), lim)
        bpy.data.objects.remove(t)
    # panel under the cabin becomes the interior
    names = [m.name for m in body.data.materials]; body.data.materials.append(mat('interior')); C = c['cabin']
    cab = lambda z: next((lerp(a[3], b[3], (z-a[0])/(b[0]-a[0])) for a, b in zip(C, C[1:]) if a[0] <= z <= b[0]), 0)
    for p in body.data.polygons:
        if names[p.material_index] == 'paint' and p.normal.z > .6 and C[0][0] + .1 < -p.center.y < C[-1][0] - .02 and abs(p.center.x) < cab(-p.center.y) - .05: p.material_index = len(names)
    shell = {'paint', 'interior'}
    P.append(cabin); P.append(seals(cabin, .006 if c.get('lite') else .008))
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
    for i in (() if c.get('lite') else range(-2, 3)): P.append(box((i * .17, B[0][1] - .075, tz + .20), (.012, .10, .34), 'trim', rot=(.2, 0, 0)))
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
    # cabin fittings: plain seats for cars seen from outside, a full interior and a separate steering wheel for the player's
    seatz = c.get('seat_z', .5 * (C[-2][0] + C[0][0]) + .12) if len(C) > 6 else C[-2][0] - .62; cab_in = dict(by=C[-1][1], rf=max(q[2] for q in C), dash=C[-2][0] + .30, w=C[-1][3] - .06, seat=seatz)
    plain = []
    for sx in (.36, -.36): plain += seat(sx, seatz, cab_in, True)
    if c.get('lite') and c.get('rows', 1) > 1:
        for sx in (.36, -.36): plain += seat(sx, seatz - .85, cab_in, True)
    plain.append(box((0, cab_in['by'] - .03, cab_in['dash']), (cab_in['w'] * 2, .16, .40), 'interior', rot=(.1, 0, 0), bevel=.03)); plain.append(steering(True, (.36, cab_in['by'] - .02, cab_in['dash'] - .30)))
    # aerodynamics
    ty = B[1][4]; W = c['wing']
    if W == 'roof': P.append(foil(-.64, .64, C[1][2] + (.045 if c.get('lite') else .055), C[1][0] - (-.02 if c.get('lite') else .08), .30, .035, .10))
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
    c['parts'] = [join(plain, 'seats')] + ([] if c.get('lite') else [interior(c, cab_in)] + [cabin_wheel(c, cab_in)])
    lod = join([make_body(c, False), make_cabin(c, False)] + lod_bits(c, skin), 'body_lod1')
    return full, lod, make_wheel(c, True), make_wheel(c, False), make_brake(c)

def seat(x, z, k, simple):
    f = .30; top = min(f + .78, k['rf'] - .10); m = 'interior'; h = top - f - .12; out = [box((x, f, z + .06), (.48, .15, .52), m, rot=(-.10, 0, 0), bevel=.04), box((x, f + .06 + h * .5, z - .25), (.46, h, .13), m, rot=(-.28, 0, 0), bevel=.045, taper=.88), box((x, top + .01, z - .40), (.24, .16, .08), m, rot=(-.22, 0, 0), bevel=.03)]
    if simple: return out
    for sx in (-1, 1): # bolsters, stitched panels and belts
        out += [box((x + sx * .215, f + .085, z + .05), (.075, .10, .46), 'trim', rot=(-.10, 0, 0), bevel=.03), box((x + sx * .205, f + .05 + h * .45, z - .19), (.075, h * .72, .13), 'trim', rot=(-.28, 0, 0), bevel=.03), box((x + sx * .085, f + .05 + h * .55, z - .178), (.004, h * .8, .006), 'stitch', rot=(-.28, 0, 0))]
    for i in range(4): out.append(box((x, f + .14 + h * .19 * i, z - .172 - i * h * .053), (.17, .004, .006), 'stitch', rot=(-.28, 0, 0)))
    return out

def steering(simple, at):
    P = [(-.017, .0), (-.012, .012), (0, .017), (.012, .012), (.017, 0), (.012, -.012), (0, -.017), (-.012, -.012), (-.017, 0)]; n = 22 if simple else 40
    w = lathe([(b, .172 + a) for a, b in (P[::2] if simple else P)], 'trim', n); parts = [w]
    if not simple:
        parts.append(lathe([(-.02, .001), (-.02, .050), (.004, .058), (.016, .05), (.022, .001)], 'interior', 20)); parts.append(lathe([(-.0225, .001), (-.0225, .022)], 'chrome', 16))
        for a in (0, math.pi, math.pi * 1.5):
            y, z = math.sin(a), math.cos(a); o = box((0, 0, 0), (.014, .034, .135), 'dark', bevel=.005); o.data.transform(__import__('mathutils').Matrix.Rotation(a, 4, 'X')); parts.append(move(o, (.004, -y * .105, z * .105)))
        for sz in (1, -1): parts.append(box((-.012, .02, sz * .078), (.012, .03, .034), 'gap', bevel=.004)); parts.append(box((.022, .03, sz * .105), (.006, .05, .05), 'chrome', bevel=.002))
        parts.append(box((0, .172, 0), (.036, .038, .014), 'caliper', bevel=.004)) # a mark at the top, so its turning shows
    o = join(parts, 'steer'); M = __import__('mathutils').Matrix; o.data.transform(M.Rotation(math.pi / 2, 4, 'Z')) # faces the driver
    if simple: o.data.transform(M.Rotation(-.36, 4, 'X')); move(o, at)
    return o

def cabin_wheel(c, k): # stays at the origin; the game places and turns it
    o = steering(False, None); c['steer_at'] = (.36, k['by'] - .02, k['dash'] - .30); return o

def interior(c, k):
    P = []; by, z, w = k['by'], k['dash'], k['w']; M = __import__('mathutils').Matrix
    for sx in (.36, -.36): P += seat(sx, k['seat'], k, False)
    # dashboard: a padded top, a deep face, vents, a screen and a hooded set of dials
    P.append(box((0, by - .005, z + .06), (w * 2, .07, .50), 'interior', rot=(.10, 0, 0), bevel=.03)); P.append(box((0, by - .15, z - .10), (w * 2 - .04, .24, .16), 'trim', rot=(-.25, 0, 0), bevel=.03)); P.append(box((0, by - .075, z - .192), (w * 1.9, .012, .01), 'chrome', bevel=.002))
    P.append(box((.36, by + .055, z - .13), (.32, .085, .16), 'interior', rot=(.05, 0, 0), bevel=.03)); P.append(box((.36, by + .045, z - .212), (.27, .070, .006), 'gap', rot=(-.12, 0, 0), bevel=.002))
    for x, rr in ((.30, .030), (.42, .030), (.36, .017)):
        d = lathe([(.0, rr), (.003, rr * .94), (.0, rr * .9)], 'chrome', 20); d.data.transform(M.Rotation(-math.pi / 2, 4, 'Z')); d.data.transform(M.Rotation(.12, 4, 'X')); P.append(move(d, (x, by + .045, z - .217)))
        a = 2.3 if x < .35 else .9; P.append(box((x + math.cos(a) * rr * .4, by + .045 + math.sin(a) * rr * .4, z - .2185), (.003, rr * .85, .002), 'dial_red', rot=(0, 0, a - math.pi / 2)))
        for i in range(9): t = math.pi * (-.2 + 1.4 * i / 8); P.append(box((x + math.cos(t) * rr * .78, by + .045 + math.sin(t) * rr * .78, z - .2175), (.002, rr * .18, .002), 'dial', rot=(0, 0, t - math.pi / 2)))
    P.append(box((0, by + .012, z - .20), (.24, .125, .014), 'gap', rot=(-.15, 0, 0), bevel=.004)); P.append(box((0, by + .012, z - .2085), (.22, .107, .002), 'screen', rot=(-.15, 0, 0)))
    for x in (.62, -.62, .155, -.155): P.append(box((min(x, w - .06) if x > 0 else max(x, -w + .06), by - .035, z - .198), (.085, .045, .01), 'gap', bevel=.004)); [P.append(box((min(x, w - .06) if x > 0 else max(x, -w + .06), by - .05 + i * .0105, z - .204), (.078, .002, .008), 'trim')) for i in range(4)]
    # tunnel, gear lever, handbrake, pedals
    P.append(box((0, .37, k['seat'] + .30), (.20, .22, 1.0), 'interior', bevel=.03)); P.append(box((0, .485, k['seat'] + .35), (.15, .012, .5), 'dark', bevel=.003)); P.append(tube((0, .48, k['seat'] + .42), (.01, .60, k['seat'] + .39), .007, 'chrome', 8)); P.append(box((.012, .61, k['seat'] + .388), (.042, .05, .042), 'trim', bevel=.015)); P.append(tube((.06, .47, k['seat'] + .02), (.06, .545, k['seat'] + .22), .012, 'trim', 8))
    for x in (.24, .35, .47): P.append(box((x, .33, z + .02), (.06, .09, .012), 'chrome', rot=(.5, 0, 0), bevel=.003))
    # door cards, sills, a cage-free roof lining and the mirror
    for sx in (1, -1): P += [box((sx * (w - .015), by - .23, k['seat'] + .30), (.03, .42, 1.05), 'interior', bevel=.012), box((sx * (w - .055), by - .20, k['seat'] + .25), (.07, .045, .42), 'trim', bevel=.018), box((sx * (w - .045), by - .09, k['seat'] + .52), (.02, .02, .10), 'chrome', bevel=.006)]
    P.append(box((0, k['rf'] - .055, k['seat'] + .62), (.235, .065, .03), 'trim', bevel=.012)); P.append(box((0, k['rf'] - .055, k['seat'] + .603), (.215, .050, .003), 'chrome', bevel=.001)); P.append(tube((0, k['rf'] - .02, k['seat'] + .68), (0, k['rf'] - .05, k['seat'] + .63), .008, 'trim', 6))
    return join(P, 'inside')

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

def make_big(cid, c):
    L, W, R = c['L'], c['W'], c['R']; h, z1, z0 = W / 2, c['L'] / 2, -c['L'] / 2; wf, wr = c['wz']; P, F = [], []  # P: the full model, F: the far one
    def add(o, far=False): P.append(o); (F.append(o.copy()) or setattr(F[-1], 'data', o.data.copy()) or bpy.context.scene.collection.objects.link(F[-1])) if far else None; return o
    def pane(c0, size, rot=(0, 0, 0), n=(0, 0, 1), far=False): # glass in a black rubber frame, standing just proud of the panel
        q = lambda d: tuple(c0[k] + n[k] * d for k in range(3)); g = [size[k] + (0 if n[k] else .07) for k in range(3)]
        P.append(box(q(.002), tuple(g), 'gap', rot=rot, bevel=.004)); add(box(q(.012), size, 'glass', rot=rot), far)
    def lamp(x, y, z, w, hh, m, sg): P.append(box((x, y, z), (w + .03, hh + .03, .03), 'dark', bevel=.008)); add(box((x, y, z + sg * .016), (w, hh, .012), m, bevel=.004), True)
    def wells(o, zs): # cut the wheel arches out of a panelled body
        for z in zs:
            for t in both(move(lathe([(h - .62, .001), (h - .62, R + .08), (h + .3, R + .08), (h + .3, .001)], 'gap', 28), (0, R, z))): apply(o, ('BOOLEAN', dict(operation='DIFFERENCE', object=t, solver='EXACT', material_mode='TRANSFER'))); bpy.data.objects.remove(t)
        return o
    if cid == 'bus':
        add(wells(box((0, 1.72, 0), (W, 2.62, L), 'paint', bevel=.13), (wf, wr)), True); [add(box((0, .42, (a + b) / 2), (W + .012, .14, b - a), 'trim', bevel=.02)) for a, b in ((z0 + .2, wr - R - .1), (wr + R + .1, wf - R - .1), (wf + R + .1, z1 - .2))]; add(box((0, 1.02, 0), (W + .014, .035, L - .3), 'chrome'))
        for sx in (1, -1):
            n = 6; w = (L - 2.3) / n
            for i in range(n):
                z = z0 + .55 + w * (i + .5)
                if sx < 0 and i == 3: # doors, kerb side
                    for d in (-.24, .24): pane((sx * h, 1.62, z + d), (.012, 1.95, .43), n=(sx, 0, 0), far=d > 0)
                    continue
                pane((sx * h, 2.02, z), (.012, .95, w - .13), n=(sx, 0, 0), far=True)
            pane((sx * h, 1.90, z1 - 1.05), (.012, 1.15, 1.0), n=(sx, 0, 0), far=True)
            if sx < 0:
                for d in (-.24, .24): P.append(box((sx * (h + .012), 1.62, z1 - 1.05 + d), (.012, 1.95, .03), 'trim'))
            P.append(tube((sx * (h - .02), 2.55, z1 - .10), (sx * (h + .22), 2.40, z1 + .22), .022, 'trim', 6)); P.append(box((sx * (h + .24), 2.18, z1 + .24), (.20, .42, .09), 'trim', bevel=.03)); P.append(box((sx * (h + .24), 2.18, z1 + .192), (.17, .37, .006), 'chrome'))
            lamp(sx * .92, .72, z1 + .005, .36, .17, 'headlight', 1); lamp(sx * .62, .72, z1 + .005, .13, .10, 'indicator', 1); lamp(sx * 1.05, 1.05, z0 - .005, .14, .34, 'taillight', -1); lamp(sx * 1.05, .78, z0 - .005, .14, .12, 'indicator', -1)
        pane((0, 1.78, z1), (W - .30, 1.42, .012), far=True); add(box((0, 2.74, z1 + .004), (W - .42, .28, .02), 'gap', bevel=.004)); add(box((0, 2.74, z1 + .018), (1.35, .17, .006), 'dest')); pane((0, 2.15, z0), (W - .5, .9, .012), n=(0, 0, -1), far=True)
        for sx in (.42, -.42): P.append(tube((sx, 1.12, z1 + .03), (sx - .34, 1.62, z1 + .035), .010, 'gap', 5))
        P.append(box((0, .98, z0 - .006), (1.5, .62, .02), 'dark')); [P.append(box((0, .74 + i * .08, z0 - .018), (1.44, .025, .014), 'gap')) for i in range(7)]; add(box((0, .47, z1 + .01), (W - .1, .22, .08), 'trim', bevel=.03)); add(box((0, .47, z0 - .01), (W - .1, .22, .08), 'trim', bevel=.03))
        add(box((0, 3.10, -1.2), (1.7, .22, 2.6), 'panel', bevel=.07), True); add(box((0, 3.08, 2.6), (1.0, .16, 1.0), 'panel', bevel=.05)); P.append(box((0, .86, z1 + .055), (.52, .12, .008), 'plate')); P.append(box((.7, .60, z0 - .055), (.52, .12, .008), 'plate'))
        for i in range(7): # seats you can see through the windows
            for sx in (.75, -.75): P.append(box((sx, 1.40, z0 + 1.1 + i * 1.12), (.85, .75, .12), 'interior', rot=(-.15, 0, 0), bevel=.03))
    else:
        cz = z1 - 1.05; ch = 2.45; add(wells(box((0, .62 + ch / 2 - .05, cz), (W - .06, ch, 1.95), 'paint', bevel=.11, taper=.955), (wf,)), True); top = .62 + ch - .05; fz = z1 - .075
        pane((0, 2.22, fz - .02), (W - .42, .86, .012), rot=(-.045, 0, 0), far=True); P.append(box((0, 2.80, z1 + .02), (W - .3, .05, .30), 'trim', rot=(.35, 0, 0), bevel=.015))
        for sx in (.45, -.45): P.append(tube((sx, 1.76, fz + .03), (sx - .38, 2.05, fz + .015), .009, 'gap', 5))
        for i in range(6): P.append(box((0, 1.12 + i * .085, z1 - .055), (1.55, .05, .05), 'trim', bevel=.01))
        P.append(box((0, 1.33, z1 - .068), (1.62, .56, .02), 'gap')); add(box((0, 1.68, z1 - .05), (1.62, .05, .05), 'chrome', bevel=.012)); add(box((0, .68, z1 - .02), (W, .42, .26), 'trim', bevel=.05), True); P.append(box((0, .62, z1 + .113), (.52, .12, .008), 'plate'))
        for sx in (1, -1):
            pane((sx * (h - .045), 2.18, cz + .18), (.012, .74, .98), rot=(0, 0, sx * .022), n=(sx, 0, 0), far=True); P.append(box((sx * (h - .018), 1.60, cz - .25), (.02, .035, .17), 'chrome', bevel=.006)); P.append(box((sx * (h - .024), 1.42, cz + .72), (.006, 1.9, .012), 'gap')); P.append(box((sx * (h - .024), 1.42, cz - .42), (.006, 1.9, .012), 'gap'))
            lamp(sx * .93, .78, z1 + .105, .36, .16, 'headlight', 1); lamp(sx * .62, .78, z1 + .105, .15, .10, 'indicator', 1); P.append(tube((sx * (h - .08), 2.62, z1 - .25), (sx * (h + .16), 2.55, z1 - .06), .018, 'trim', 6)); P.append(box((sx * (h + .17), 2.25, z1 - .05), (.19, .52, .08), 'trim', bevel=.03)); P.append(box((sx * (h + .17), 2.25, z1 - .093), (.16, .46, .006), 'chrome'))
            for i in range(2): P.append(box((sx * (h - .10), .48 + i * .26, cz - .62), (.24, .05, .42), 'dark', bevel=.01))
            lamp(sx * .95, .92, z0 - .03, .34, .13, 'taillight', -1); lamp(sx * .66, .92, z0 - .03, .15, .13, 'indicator', -1); P.append(box((sx * .98, .40, wr - R - .28), (.42, .52, .02), 'rubber')); add(box((sx * .42, .86, (z0 + cz) / 2), (.09, .22, cz - z0), 'dark'), True)
            P.append(tube((sx * .92, .72, wf - 1.95), (sx * .92, .72, wf - 1.05), .27, 'chrome' if sx > 0 else 'dark', 18))
            for i in range(3): P.append(box((sx * (h - .02), 1.02, lerp(z0 + .5, cz - 1.4, i / 2)), (.03, .05, .11), 'indicator', bevel=.008))
        P.append(box((0, .92, z0 + .02), (W - .1, .18, .10), 'trim', bevel=.02)); P.append(box((0, .52, z0 + .10), (W - .3, .10, .06), 'dark', bevel=.01)); P.append(box((0, .92, z0 - .035), (.52, .12, .008), 'plate')); P.append(tube((h - .42, 1.0, cz - 1.12), (h - .42, 2.95, cz - 1.12), .065, 'chrome', 12))
        b1 = cz - 1.24; ln = b1 - z0 - .02; mz = (b1 + z0) / 2
        if cid == 'truck':
            add(box((0, 2.28, mz), (W, 2.44, ln), 'panel', bevel=.03), True); n = int(ln / .42)
            for sx in (1, -1):
                for i in range(n): P.append(box((sx * (h + .006), 2.28, z0 + .25 + i * (ln - .45) / (n - 1)), (.016, 2.26, .035), 'panel'))
                for y in (1.08, 3.48): add(box((sx * (h + .004), y, mz), (.03, .09, ln + .01), 'chrome'))
                add(box((sx * (h + .012), 2.42, mz + .2), (.008, .62, ln * .58), 'paint'), True); P.append(box((sx * .02, 2.28, z0 - .012), (.012, 2.3, .012), 'gap')); P.append(tube((sx * .32, 1.12, z0 - .03), (sx * .32, 3.42, z0 - .03), .018, 'chrome', 6)); P.append(box((sx * .32, 1.75, z0 - .04), (.22, .05, .03), 'dark', bevel=.008))
        else:
            v = [(-h, 1.12, z0 + .25), (h, 1.12, z0 + .25), (h, 1.12, b1), (-h, 1.12, b1), (-h, 2.35, z0 - .10), (h, 2.35, z0 - .10), (h, 2.55, b1), (-h, 2.55, b1)]; t = .07
            inn = [(x - math.copysign(t, x), y + (t if i < 4 else .001), z + (t if i in (0, 1, 4, 5) else -t)) for i, (x, y, z) in enumerate(v)]; q = [(0,1,2,3),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
            tub = fix_normals(obj('tub', v + inn, q + [tuple(k + 8 for k in f)[::-1] for f in q] + [(4+i, 4+(i+1)%4, 12+(i+1)%4, 12+i) for i in range(4)], 'steel')); add(tub, True)
            for sx in (1, -1):
                for i in range(6): P.append(box((sx * (h + .025), 1.78, z0 + .45 + i * (ln - .6) / 5), (.06, 1.18, .08), 'steel', bevel=.01))
                add(box((sx * h, 2.44, mz), (.12, .10, ln + .1), 'steel', rot=(-.043, 0, 0), bevel=.015))
            add(box((0, 2.62, b1 + .32), (W - .1, .07, .95), 'steel', bevel=.015)); m = [(uniform(-1, 1), uniform(-1, 1)) for _ in range(26)]
            for x, z in m: r0 = .16 + .12 * abs(x * z); P.append(box((x * (h - .35), 2.10 - .30 * (x * x + z * z) * .5 + r0 * .4, mz + z * (ln / 2 - .4)), (r0 * 2, r0 * 1.5, r0 * 2), 'earth', rot=(x * 3, z * 3, x + z), bevel=r0 * .35))
            add(box((0, 1.74, mz), (W - .22, .5, ln - .3), 'earth'), True)
        d = [move(lathe([(sx * .5, R + .06), (sx * (h - .02), R + .06), (sx * (h - .02), R + .09), (sx * .5, R + .09)], 'dark', 26), (0, R, wr)) for sx in (1, -1)]; P.extend(d)
    det = [p for p in P if p]
    for d in det + F: d.data.set_sharp_from_angle(angle=math.radians(38))
    c['parts'] = []; c['hub'] = h - c['tw'] / 2 - .02; wheel = make_wheel(c, True)
    return join(det, 'body'), join(F + [move(lathe([(sx * .6, R), (sx * (h - .06), R), (sx * (h - .06), .001)], 'gap', 14), (0, R, wz)) for sx in (1, -1) for wz in c['wz']], 'body_lod1'), wheel, make_wheel(c, False), make_brake(c)

def bake_ao(c, objs, wheel):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = .7
    g = obj('ground', [(-4,0,-4),(4,0,-4),(4,0,4),(-4,0,4)], [(0,1,2,3)], 'trim'); extra = [g]
    for wz in c['wz']:
        for sx in (1, -1): w = wheel.copy(); w.scale = (sx, sx, 1); w.location = V(sx * hubx(c, wz), c['R'], wz); sc.collection.objects.link(w); extra.append(w)
    for o in objs:
        shell = o.name in ('seats', 'inside'); others = [x for x in objs if x is not o and not (shell and x.name == 'body')] # the cabin is shaded by the car round it
        for x in others: x.hide_render = True
        for x in extra: x.hide_render = o.name != 'body'
        a = o.data.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER'); o.data.color_attributes.active_color = a
        glass = [s for s in o.material_slots if s.material.name in ('glass', 'lens')]
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        for x in others: x.hide_render = False
    for x in extra: bpy.data.objects.remove(x)

def hubx(c, wz):
    if 'hub' in c: return c['hub']
    r = rows_at(c['body'], [wz])[0]; return r[6] + c['flare'] - c['tw'] / 2 - .012

def preview(cid, c, parts, d):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = sc.world or bpy.data.worlds.new('w'); full, lod, wheel, wl, brake = parts[:5]; lod.hide_render = wl.hide_render = True; tmp = []; [setattr(x, 'hide_render', x.name in ('seats', 'steer')) for x in parts[5:]]
    wheel.hide_render = brake.hide_render = True
    for wz in c['wz']:
        for sx in (1, -1):
            for o in (wheel, brake): w = o.copy(); w.hide_render = False; w.scale = (sx, sx, 1); w.location = V(sx * hubx(c, wz), c['R'], wz); sc.collection.objects.link(w); tmp.append(w)
    col = {'pip': (.85,.42,.01), 'brute': (.55,.015,.01), 'wren': (.01,.25,.18), 'yokai': (.12,.04,.5), 'apogee': (.75,.72,.68)}.get(cid, (.55,.57,.6)); b = mat('paint').node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .03
    g = obj('floor', [(-30,0,-30),(30,0,-30),(30,0,30),(-30,0,30)], [(0,1,2,3)], 'dark'); mat('dark')
    w = sc.world; w.use_nodes = True; nt = w.node_tree; e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(opt('--sky') or os.path.join(os.path.dirname(OUT), '..', 'textures/environment', 'sky-desert.webp')); nt.links.new(e.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = 3.2
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 55
    sc.cycles.samples = 10; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = (560, 320) if '--sheet' in ARGS else (900, 500); sc.view_settings.view_transform = 'AgX'
    k = max(1, c.get('L', 4.3) / 4.3)
    for n, p in (('front', (3.6, 1.35, 5.4)), ('back', (-3.8, 1.6, -5.2)), ('side', (7.4, 1.2, .2))):
        cam.location = V(p[0] * k * 1.1, p[1] * k, p[2] * k * 1.1); cam.rotation_euler = (V(0, .55, 0) - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(d, f'{cid}-{n}.png'); bpy.ops.render.render(write_still=True)

OUT_CIVIL = os.path.join(os.path.dirname(OUT), 'traffic') if not opt('--out') else OUT
for cid, c in {**CARS, **CIVIL}.items():
    if opt('--only') and cid not in opt('--only').split(','): continue
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
    reseed(4); parts = make_big(cid, c) if c.get('big') else make_car(cid, c); full, lod, wheel, wl, brake = parts
    more = c['parts']
    if '--draft' not in ARGS: bake_ao(c, [full, lod, wheel, brake] + more, wheel)
    parts = list(parts) + more
    for o in parts: apply(o, ('TRIANGULATE', dict(keep_custom_normals=True)))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    os.makedirs(OUT, exist_ok=True); os.makedirs(OUT_CIVIL, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT_CIVIL if c.get('lite') else OUT, cid + '.glb'), export_format='GLB', use_selection=True, export_apply=False, export_yup=True, export_texcoords=False, export_vertex_color='ACTIVE', export_materials='EXPORT', export_animations=False)
    print('CAR', cid, {o.name: len(o.data.polygons) for o in parts}, os.path.getsize(os.path.join(OUT_CIVIL if c.get('lite') else OUT, cid + '.glb')) // 1024, 'KB', 'hub', [round(hubx(c, z), 3) for z in c['wz']], 'steer', [round(q, 3) for q in c.get('steer_at', ())])
    if opt('--preview'): preview(cid, c, parts, opt('--preview'))

if opt('--preview') and '--sheet' in ARGS: # all previews in one picture
    import numpy as np, glob
    d = opt('--preview'); ids = [i for i in ({**CARS, **CIVIL} if 'CIVIL' in globals() else CARS) if (not opt('--only') or i in opt('--only').split(','))]; rows = []
    for i in ids:
        row = []
        for v in ('front', 'side', 'back'): im = bpy.data.images.load(os.path.join(d, f'{i}-{v}.png')); a = np.array(im.pixels[:]).reshape(im.size[1], im.size[0], 4); row.append(a)
        rows.insert(0, np.concatenate(row, 1))
    a = np.concatenate(rows, 0); out = bpy.data.images.new('sheet', a.shape[1], a.shape[0]); out.pixels = a.ravel().tolist(); out.filepath_raw = os.path.join(d, 'sheet.png'); out.file_format = 'PNG'; out.save()
