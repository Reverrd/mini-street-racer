"""Contact sheet of finished GLBs.  -- out.png size lod file[@dist][@yaw] ...   lod: lod0|lod1|all|both"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_scenery_lib import *
a = args(); outp, size, lod, files = a[0], int(a[1]), a[2], a[3:]
tiles = []
for f in files:
    p = f.split('@'); fac = float(p[1]) if len(p) > 1 else 1.; yaw = float(p[2]) if len(p) > 2 else 35.
    pitch = float(p[3]) if len(p) > 3 else 9.
    for L in (['lod0', 'lod1'] if lod == 'both' else [lod]):
        reset(); sc = cycles(10, False, 3); sc.cycles.use_denoising = True
        path = p[0] if os.path.isabs(p[0]) else os.path.join(ROOT, 'public/assets/models', p[0] + '.glb')
        bpy.ops.import_scene.gltf(filepath=path)
        ob = [o for o in bpy.data.objects if o.type == 'MESH']
        if L != 'all' and any(o.name.startswith(L) for o in ob):
            for o in ob:
                if not o.name.startswith(L):
                    o.hide_render = True
            ob = [o for o in ob if o.name.startswith(L)]
        P = [o.matrix_world @ V(c) for o in ob for c in o.bound_box]
        lo = V([min(q[i] for q in P) for i in range(3)]); hi = V([max(q[i] for q in P) for i in range(3)])
        c = (lo + hi) / 2; R = (hi - lo).length / 2
        w = sc.world; w.use_nodes = True; nt = w.node_tree
        sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'NISHITA'; sky.sun_elevation = math.radians(38)
        sky.sun_rotation = math.radians(-140 + 180); sky.sun_disc = True; sky.sun_intensity = .5
        nt.links.new(sky.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = .13
        me = bpy.data.meshes.new('g'); b = 400
        me.from_pydata([(-b, -b, lo.z), (b, -b, lo.z), (b, b, lo.z), (-b, b, lo.z)], [], [(0, 1, 2, 3)])
        g = bpy.data.objects.new('g', me); sc.collection.objects.link(g); me.materials.append(material('g', base=(.13, .13, .12), rough=.95))
        cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
        cam.angle = math.radians(35); cam.clip_end = 2000
        y, pt = math.radians(yaw), math.radians(pitch)
        d = V((math.sin(y) * math.cos(pt), -math.cos(y) * math.cos(pt), math.sin(pt)))
        co.location = c + d * R / math.tan(cam.angle / 2) * 1.02 * fac
        co.location.z = max(co.location.z, lo.z + .3)
        co.rotation_euler = (c - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
        sc.render.resolution_x = sc.render.resolution_y = size
        sc.view_settings.view_transform = 'AgX'
        sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = os.path.join(TMP, 'pv.png')
        bpy.ops.render.render(write_still=True)
        tiles.append(read_img(sc.render.filepath)[..., :3])
n = len(tiles); cols = min(n, 4 if n > 3 else n); rows = -(-n // cols)
sh = np.zeros((rows * size, cols * size, 3), np.float32)
for i, t in enumerate(tiles):
    sh[i // cols * size:(i // cols + 1) * size, i % cols * size:(i % cols + 1) * size] = t
write_png(outp, sh)
