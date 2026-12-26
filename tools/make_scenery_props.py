"""Street, harbour and trackside props.  Usage: -- streetlight container gantry-crane ..."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_scenery_lib import *

T = lambda n, k: os.path.join(TEX, '%s_%s.webp' % (n, k))


def std(name, tex, n=True, o=True, **k):
    return material(name, T(tex, 'c'), T(tex, 'n') if n else None, T(tex, 'o') if o else None, **k)


def light(name='light', emit=(1, .86, .62), base=(.8, .78, .72)):
    return material(name, rough=.35, base=base, emit=emit)


def darkglass():
    return material('glass', rough=.07, metal=.35, base=(.075, .1, .12))


def ship(name, lods, mats, folder=ENV, blend=(), ao=1.5, floor=.4, ground=True):
    objs = []
    for n, mb in lods:
        if ao:
            mb.ao(ao, floor=floor, ground=ground, rays=16)
        objs.append((mb.obj(n, mats), n))
    export(os.path.join(folder, name + '.glb'), objs, blend)


def streetlight():
    reset(); g = (.42, .44, .46); m = {0: std('metal', 'metal', n=False), 1: light(emit=(1, .9, .74))}
    a, b = MB(), MB(); a.noao = b.noao = {1}
    a.box((0, 0, .02), (.36, .36, .04), 0, g, 'z')
    for x in (-.13, .13):
        for y in (-.13, .13):
            a.box((x, y, .06), (.035, .035, .05), 0, (.3, .3, .3), 'z')
    a.tube([(0, 0, .04), (0, 0, 1.25), (0, 0, 1.3), (0, 0, 7.45)], [.098, .098, .078, .055], 12, 0, g)
    a.box((0, -.094, .75), (.11, .02, .34), 0, (.36, .38, .4), 'Yz')
    arm = [(0, 0, 7.3), (0, -.06, 7.62), (0, -.28, 7.86), (0, -.7, 7.98), (0, -2.12, 8.1)]
    a.tube(arm, [.055, .052, .046, .042, .036], 8, 0, g)
    a.box((0, -2.18, 8.1), (.09, .2, .09), 0, (.36, .38, .4), rot=Matrix.Rotation(-.08, 4, 'X'))
    # flat LED head, tapered plan
    z0, z1 = 8.06, 8.15
    P = [(-.08, -2.1), (-.15, -2.28), (-.15, -2.72), (-.1, -2.8), (.1, -2.8), (.15, -2.72), (.15, -2.28), (.08, -2.1)]
    n = len(P)
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]
        a.quad((*p, z0), (*q, z0), (q[0] * .85, q[1], z1), (p[0] * .85, p[1], z1), mat=0, col=g)
    a.face([(x * .85, y, z1) for x, y in P], 0, g); a.face([(x, y, z0) for x, y in reversed(P)], 0, (.2, .2, .21))
    for i in range(4):
        a.box((0, -2.38 - .09 * i, z1 + .02), (.2, .02, .045), 0, g, 'z')
    a.quad((-.115, -2.3, z0 - .004), (-.115, -2.74, z0 - .004), (.115, -2.74, z0 - .004), (.115, -2.3, z0 - .004), mat=1)
    b.tube([(0, 0, 0), (0, 0, 7.5)], [.095, .055], 4, 0, g); b.tube([(0, 0, 7.5), (0, -.5, 7.95), (0, -2.1, 8.1)], [.05, .045, .036], 3, 0, g)
    b.box((0, -2.46, 8.1), (.28, .68, .09), 0, g, 'z'); b.quad((-.14, -2.12, z0), (-.14, -2.8, z0), (.14, -2.8, z0), (.14, -2.12, z0), mat=1)
    ship('streetlight', [('lod0', a), ('lod1', b)], m, ao=.6, floor=.55)


def container():
    import make_scenery_facades as mf
    reset(); r = rnd(3); L, H, W = 6.06, 2.6, 2.44
    B = mf.Bay
    M = {0: mf.fm('p', 'metal', 3.03, (.86, .86, .85), .5, wall=1), 1: mf.fm('d', tint=(.09, .09, .09), rough=.8), 2: mf.fm('g', tint=(.5, .5, .5), rough=.4, metal=.6)}

    def corr(b, x0, x1, z0, z1, pitch, d=.036):
        n = round((x1 - x0) / pitch); p = (x1 - x0) / n
        for i in range(n):
            a = x0 + p * i; k = [0, .26, .5, .76, 1]; y = [0, 0, d, d, 0]
            for j in range(4):
                b.quad((a + p * k[j], y[j], z0), (a + p * k[j + 1], y[j + 1], z0), (a + p * k[j + 1], y[j + 1], z1), (a + p * k[j], y[j], z1), mat=0)

    def rails(b, w):
        b.b(0, w, 0, .16, -.03, .05, 0); b.b(0, w, H - .12, H, -.03, .05, 0); b.b(0, .16, .16, H - .12, -.03, .05, 0); b.b(w - .16, w, .16, H - .12, -.03, .05, 0)
        for x in (0, w - .18):
            for z in (0, H - .12):
                b.b(x, x + .18, z, z + .12, -.045, .05, 0, (.8, .8, .8)); b.b(x + .055, x + .125, z + .03, z + .09, -.047, -.03, 1)
    side = B(); rails(side, L); corr(side, .16, L - .16, .16, H - .12, .278)
    for x in (1.9, 3.85):
        side.b(x, x + .35, .035, .125, -.032, 0, 1)
    end = B(); rails(end, W); corr(end, .16, W - .16, .16, H - .12, .265)
    door = B(); rails(door, W)
    for s in (0, 1):
        x0 = .16 + s * (W / 2 - .16); x1 = x0 + W / 2 - .16
        door.b(x0 + .012, x1 - .012, .17, H - .13, .0, .05, 0)
        for zz in (.27, .82, 1.37, 1.92):
            door.b(x0 + .1, x1 - .1, zz + .02, zz + .45, .02, .03, 0, (.94,) * 3); door.b(x0 + .1, x1 - .1, zz + .45, zz + .5, -.02, .03, 0)
        for q in (.27, .76):
            x = x0 + (x1 - x0) * q
            door.M = Matrix.Translation((x, -.045, 0)); door.tube([(0, 0, .1), (0, 0, H - .06)], .019, 10, mat=2); door.M = Matrix()
            for zz in (.12, .55, 1.3, 2.0, H - .16):
                door.b(x - .045, x + .045, zz, zz + .07, -.055, 0, 0, (.8,) * 3)
            door.b(x - .02, x + .32 * (1 if q < .5 else -1) if q < .5 else x + .02, 1.05, 1.085, -.085, -.06, 2) if q < .5 else door.b(x - .32, x + .02, 1.05, 1.085, -.085, -.06, 2)
        hx = x0 + .02 if s == 0 else x1 - .02
        for zz in (.35, .95, 1.55, 2.15):
            door.b(hx - .05, hx + .05, zz, zz + .1, -.035, 0, 0, (.75,) * 3)
    door.b(W / 2 - .012, W / 2 + .012, .17, H - .13, -.004, .06, 1)
    # grey blank data plates
    for q in range(3):
        door.b(W / 2 + .2, W / 2 + .5, .95 - .16 * q + .55, 1.06 - .16 * q + .55, .014, .03, 2, (1.2,) * 3)
    roof = B(); roof.b(0, L, 0, .12, -.03, .05, 0); roof.b(0, L, W - .12, W, -.03, .05, 0); roof.b(0, .14, .12, W - .12, -.03, .05, 0); roof.b(L - .14, L, .12, W - .12, -.03, .05, 0)
    corr(roof, .14, L - .14, .12, W - .12, .3, .022)
    for x in (0, L - .18):
        for z in (0, W - .16):
            roof.b(x, x + .18, z, z + .16, -.045, .05, 0, (.8,) * 3); roof.b(x + .05, x + .13, z + .05, z + .11, -.047, -.03, 1)
    at = {k: np.zeros((1024, 1024, 3), np.float32) for k in 'cno'}; at['n'][:] = (.5, .5, 1); at['c'][:] = .6; at['o'][:] = (1, .5, 0)
    R = {'side': (0, 0, 1024, 400), 'roof': (0, 404, 1024, 276), 'door': (0, 684, 336, 340), 'end': (344, 684, 336, 340)}
    for k, b, w, h, sd in (('side', side, L, H, 1), ('roof', roof, L, W, 2), ('door', door, W, H, 3), ('end', end, W, H, 4)):
        o = b.obj(k, M); x, y, pw, ph = R[k]
        bpy.context.scene.render.pixel_aspect_x = 1
        a2 = ortho_bake((w / 2, 0, h / 2), (0, 1, 0), (0, 0, 1), w, h, (pw, round(pw * h / w)), 24, .12); bpy.data.objects.remove(o)
        f = lambda q: resize(q, pw, ph)
        ao = f(a2['ao']); c = f(a2['alb']); nn = f(a2['nrm'])
        z = (np.arange(ph)[::-1, None] + .5) / ph * h
        rs = fnoise(512, 1.5, 3, seed=sd, sx=1, sy=9)[:ph if ph < 512 else 512]; rs = resize(rs, pw, ph)
        rb = fnoise(512, 1.6, 6, seed=sd + 20); rb = resize(rb, pw, ph)
        low = np.clip(1 - z / .5, 0, 1) if k != 'roof' else np.zeros_like(z)
        cre = (1 - smooth(ao, .5, .9))
        rust = np.clip(smooth(rb, .62, .78) * (.35 * low + .55 * cre + (.35 if k == 'roof' else .05)) + smooth(rs, .72, .9) * .35 * (.3 + low), 0, .85)
        c = mix(c, np.array(hexl('7a4326')), rust); c = mix(c, np.array(hexl('6b5f50')), np.clip(.35 * low * rb + .22 * cre, 0, 1)); c = c * (.72 + .28 * ao)[..., None]
        at['c'][y:y + ph, x:x + pw] = c; at['n'][y:y + ph, x:x + pw] = nn
        at['o'][y:y + ph, x:x + pw] = np.stack([ao, np.clip(f(a2['rough']) + .35 * rust, 0, 1), f(a2['metal']) * (1 - rust)], -1)
    save_webp(T('container', 'c'), srgb(np.clip(at['c'], 0, 1)), 80); save_webp(T('container', 'n'), at['n'], 82); save_webp(T('container', 'o'), at['o'], 74)
    np.savez(os.path.join(TEX, 'container_atlas.npz'), **at)
    container_mesh(R)


def container_mesh(R):
    reset(); L, H, W = 6.06, 2.6, 2.44
    m = {0: std('paint', 'container')}

    def uvr(k, u0, v0, u1, v1, w, h):
        x, y, pw, ph = R[k]
        return [((x + pw * u / w) / 1024, 1 - (y + ph * (1 - v / h)) / 1024) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
    # (atlas, matrix from local [x right, z up, -y out] , width, height)
    F = [('side', Matrix.Translation((-L / 2, -W / 2, 0)), L, H), ('side', Matrix.Translation((L / 2, W / 2, 0)) @ Matrix.Rotation(pi, 4, 'Z'), L, H),
         ('door', Matrix.Translation((L / 2, -W / 2, 0)) @ Matrix.Rotation(pi / 2, 4, 'Z'), W, H), ('end', Matrix.Translation((-L / 2, W / 2, 0)) @ Matrix.Rotation(-pi / 2, 4, 'Z'), W, H),
         ('roof', Matrix.Translation((-L / 2, -W / 2, H)) @ Matrix.Rotation(-pi / 2, 4, 'X'), L, W)]
    a, b = MB(), MB()
    for k, M, w, h in F:
        a.M = b.M = M
        q = lambda mb, x0, x1, z0, z1, y, col=(1, 1, 1): mb.quad((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), uv=uvr(k, x0, z0, x1, z1, w, h), col=col)
        q(b, 0, w, 0, h, 0)
        e, t = .16, .12; d = .035 if k != 'roof' else .02
        q(a, 0, w, 0, e, 0); q(a, 0, w, h - t, h, 0); q(a, 0, e, e, h - t, 0); q(a, w - e, w, e, h - t, 0)
        n = 4 if w > 3 else 2
        for i in range(n):
            q(a, e + (w - 2 * e) * i / n, e + (w - 2 * e) * (i + 1) / n, e, h - t, d)
        U = uvr(k, .02, .04, .1, .1, w, h)
        for s in ([(e, 0, e), (w - e, 0, e), (w - e, d, e), (e, d, e)], [(w - e, 0, h - t), (e, 0, h - t), (e, d, h - t), (w - e, d, h - t)],
                  [(e, 0, h - t), (e, 0, e), (e, d, e), (e, d, h - t)], [(w - e, 0, e), (w - e, 0, h - t), (w - e, d, h - t), (w - e, d, e)]):
            a.quad(*s, uv=U, col=(.8, .8, .8))
        if k == 'door':
            for s in (0, 1):
                x0 = .16 + s * (W / 2 - .16)
                for f in (.27, .76):
                    x = x0 + (W / 2 - .16) * f
                    a.tube([(x, -.02, .06), (x, -.02, H - .05)], .02, 6, col=(.72, .72, .72), us=.001, vs=1e4)
                    for zz in (.3, 1.2, 2.2):
                        a.box((x, -.012, zz), (.1, .05, .07), col=(.7, .7, .7), skip='Y', uv=U)
                x = x0 + (W / 2 - .16) * .5; a.box((x, -.05, 1.07), (.3, .02, .035), col=(.6, .6, .6), uv=U)
    a.M = b.M = Matrix()
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (0, 1):
                a.box((x * (L / 2 - .085), y * (W / 2 - .077), .056 + z * (H - .112)), (.186, .17, .124), col=(.75, .75, .75), uv=uvr('side', 0, 0, .18, .12, L, H))
    b.quad((-L / 2, W / 2, 0), (L / 2, W / 2, 0), (L / 2, -W / 2, 0), (-L / 2, -W / 2, 0), uv=uvr('roof', 0, 0, L, W, L, W), col=(.4,) * 3)
    a.quad((-L / 2, W / 2, .03), (L / 2, W / 2, .03), (L / 2, -W / 2, .03), (-L / 2, -W / 2, .03), uv=uvr('roof', 0, 0, L, W, L, W), col=(.4,) * 3)
    ship('container', [('lod0', a), ('lod1', b)], m, ao=.8, floor=.6, ground=False)


def gantry_crane():
    reset(); m = {0: std('paint', 'metal', n=False), 1: darkglass(), 2: light(emit=(1, .93, .8))}
    A, B = MB(), MB(); A.scale = B.scale = {0: 4.}; A.noao = B.noao = {1, 2}
    c = hexl('2f6f9e'); c2 = hexl('26597f'); y_ = hexl('d8a01c'); gr = (.42, .43, .44); w = (.82, .82, .8); dk = (.09, .09, .1)
    X, Y = 9., 8.; zt = 30.
    both = lambda *a, **k: (A.beam(*a, **k), B.beam(*a, **k))
    for x in (-X, X):
        for y in (-Y, Y):
            both((x, y, 2.6), (x, y, zt + .9), 1.15, 1.5, col=c)
            # bogies
            A.box((x, y, 2.1), (4.6, .9, .8), 0, c2); 
            for s in (-1, 1):
                A.box((x + s * 1.7, y, 1.35), (2.2, .75, .75), 0, c2)
                for t in (-.55, .55):
                    A.tube([(x + s * 1.7 + t, y - .28, .45), (x + s * 1.7 + t, y + .28, .45)], .45, 10, 0, dk, True, True)
                A.box((x + s * 2.95, y, 1.15), (.3, .3, .3), 0, y_)
            B.box((x, y, 1.4), (6, .8, 2.2), 0, c2, 'zZ')
        both((x, -Y, 11.5), (x, Y, 11.5), .95, 1.5, col=c, caps=False); both((x, -Y, zt), (x, Y, zt), .95, 1.5, col=c, caps=False)
        A.beam((x, -Y, 12.3), (x, Y, zt - .8), .6, .6, col=c, caps=False)
        A.beam((x, Y, 12.3), (x, .4, 20.6), .45, .45, col=c, caps=False)
        for y in (-Y, Y):
            for s in (-1, 1):
                A.box((x, y + s * 1.05, 11.5), (.6, .7, 1.1), 0, c, rot=Matrix.Rotation(s * .7, 4, 'X'))
    for y in (-Y, Y):
        both((-X, y, 3.3), (X, y, 3.3), 1.2, 1.4, col=c, caps=False); both((-X, y, zt + .2), (X, y, zt + .2), 1.1, 1.6, col=c, caps=False)
    # girders and boom
    gx = 2.4; y0, y1 = 21., -39.; gz = 32.3
    for x in (-gx, gx):
        both((x, y0, gz), (x, y1, gz), .95, 1.9, col=w)
        A.beam((x + math.copysign(.95, x), y0, gz + 1.0), (x + math.copysign(.95, x), y1, gz + 1.0), .9, .05, col=gr)       # walkway
        for h in (1.55, 2.05):
            A.beam((x + math.copysign(1.38, x), y0, gz + h), (x + math.copysign(1.38, x), y1, gz + h), .05, .05, col=y_, caps=False)
        for i in range(21):
            A.box((x + math.copysign(1.38, x), y0 - 3 * i, gz + 1.52), (.05, .05, 1.06), 0, y_, 'zZ')
    n = 12
    for i in range(n + 1):
        yy = y0 + (y1 - y0) * i / n; A.beam((-gx, yy, gz + .6), (gx, yy, gz + .6), .4, .5, col=w, caps=False)
        if i < n:
            s = 1 if i % 2 else -1; A.beam((-gx * s, yy, gz + .7), (gx * s, yy + (y1 - y0) / n, gz + .7), .22, .22, col=w, caps=False)
    B.quad((-gx, y0, gz + .7), (-gx, y1, gz + .7), (gx, y1, gz + .7), (gx, y0, gz + .7), col=tuple(q * .55 for q in w))
    # A frame, pylon and stays
    ap = (2., -6.2, 45.)
    for s in (-1, 1):
        P = (ap[0] * s, ap[1], ap[2])
        both((s * 4.2, -Y, zt + 1), P, .75, .95, col=c); both((s * 4.2, Y, zt + 1), P, .55, .6, col=c)
        A.beam((s * 3.1, -Y + 1., 38), (s * 3.1, .9, 38), .35, .35, col=c, caps=False)
        for yy in (-20, -35):
            A.beam(P, (s * gx, yy, gz + 1), .26, .26, col=gr, caps=False)
        both(P, (s * gx, 18, gz + 1), .26, .26, col=gr, caps=False)
        A.beam((s * .7, -6.2, 45.2), (s * .7, 13, gz + 5), .07, .07, col=dk, caps=False)
    both((-2.6, ap[1], 45), (2.6, ap[1], 45), .9, .9, col=c)
    A.beam((-3.6, -7.3, 37), (3.6, -7.3, 37), .5, .6, col=c, caps=False); A.beam((-3.3, -7.2, 37), (2.6, -6.5, 43.5), .28, .28, col=c, caps=False)
    A.box((0, ap[1], 46), (.12, .12, 1.4), 0, gr)
    for x in (-1.6, 1.6):
        A.tube([(x - .2, ap[1], 45.7), (x + .2, ap[1], 45.7)], .55, 10, 0, y_, True, True)
    # machinery house
    for mb in (A, B):
        mb.box((0, 13, gz + 3.2), (5.6, 8, 3.8), 0, w); 
    A.box((0, 13, gz + 5.2), (6., 8.4, .22), 0, c2)
    for i in range(3):
        A.quad((-2.82, 10.6 + 2.2 * i + .7, gz + 2.9), (-2.82, 10.6 + 2.2 * i - .7, gz + 2.9), (-2.82, 10.6 + 2.2 * i - .7, gz + 4), (-2.82, 10.6 + 2.2 * i + .7, gz + 4), mat=1)
        A.quad((2.82, 10.6 + 2.2 * i - .7, gz + 2.9), (2.82, 10.6 + 2.2 * i + .7, gz + 2.9), (2.82, 10.6 + 2.2 * i + .7, gz + 4), (2.82, 10.6 + 2.2 * i - .7, gz + 4), mat=1)
        A.box((-1.6 + 1.6 * i, 14, gz + 5.6), (.8, 1.2, .6), 0, gr)
    # trolley, cab, ropes, spreader
    ty = -24.
    for mb in (A, B):
        mb.box((0, ty, gz - 1.25), (5.4, 4.2, .6), 0, y_)
        mb.box((3.3, ty + 1.2, gz - 3.3), (2.2, 2.6, 2.5), 0, w)
        mb.box((0, ty, 13.6), (2.3, 6.1, .55), 0, y_)
    A.box((0, ty, gz - .8), (2.6, 2.4, .5), 0, dk)
    A.box((3.3, ty + 1.2, gz - 1.8), (.5, 1.2, .8), 0, y_)
    A.quad((2.3, ty - .11, gz - 4.3), (4.3, ty - .11, gz - 4.3), (4.3, ty - .11, gz - 2.5), (2.3, ty - .11, gz - 2.5), mat=1)
    for s, xx in ((1, 4.41), (-1, 2.19)):
        q = [(xx, ty, gz - 4.1), (xx, ty + 2.3, gz - 4.1), (xx, ty + 2.3, gz - 2.6), (xx, ty, gz - 2.6)]; A.face(q if s > 0 else q[::-1], 1)
    A.quad((2.4, ty + 1.8, gz - 4.56), (4.2, ty + 1.8, gz - 4.56), (4.2, ty, gz - 4.56), (2.4, ty, gz - 4.56), mat=1)
    for x in (-.85, .85):
        for yy in (-1.6, 1.6):
            both((x, ty + yy * .6, gz - 1.5), (x, ty + yy, 14.4), .06, .06, col=dk, caps=False)
    A.box((0, ty, 14.3), (1.6, 3.6, .8), 0, c2); 
    for yy in (-2.95, 2.95):
        A.box((0, ty + yy, 13.3), (2.44, .25, .5), 0, y_)
    # stairs on the landward leg
    sx = X + 1.35; lev = [2.6, 6.2, 9.8, 13.4, 17, 20.6, 24.2, 27.8, 31]
    for i in range(len(lev) - 1):
        a, b = (Y - 1.6, Y + 1.6) if i % 2 == 0 else (Y + 1.6, Y - 1.6)
        A.beam((sx, a, lev[i]), (sx, b, lev[i + 1]), .8, .16, col=gr); A.beam((sx + .4, a, lev[i] + 1), (sx + .4, b, lev[i + 1] + 1), .05, .05, col=y_, caps=False)
        A.box((sx, b + math.copysign(.5, b - Y), lev[i + 1]), (.95, 1., .1), 0, gr)
    # floodlights
    for yy in (2, -4, -12, -31, -37):
        for x in (-gx, gx):
            A.box((x, yy, gz - 1.12), (.5, .7, .25), 0, dk, 'Z'); A.quad((x - .2, yy + .3, gz - 1.26), (x + .2, yy + .3, gz - 1.26), (x + .2, yy - .3, gz - 1.26), (x - .2, yy - .3, gz - 1.26), mat=2)
    print('crane', A.tris(), B.tris())
    ship('gantry-crane', [('lod0', A), ('lod1', B)], m, ao=5., floor=.5)


def turbine_tower():
    reset(); m = {0: std('paint', 'metal', n=False)}; w = (.84, .85, .86); g = (.45, .46, .47); a, b = MB(), MB(); a.scale = b.scale = {0: 6.}
    for mb, s in ((a, 20), (b, 7)):
        pr = [(2.6, 0, (.6, .59, .56)), (2.6, .35, (.6, .59, .56)), (1.72, .35, w), (1.55, 9, w), (1.4, 18, w), (1.28, 27, w), (1.16, 36, w), (1.05, 43.4, w)] if s > 9 else [(1.75, 0, w), (1.05, 43.4, w)]
        mb.lathe(pr, s, mat=0, vs=6.)
    for z in (18, 31):
        a.lathe([(1.43 - (z - 18) * .011, z - .05), (1.45 - (z - 18) * .011, z), (1.43 - (z - 18) * .011, z + .05)], 20, col=g)
    a.box((0, -1.68, 1.75), (.95, .12, 2.1), 0, g); a.box((0, -2.15, .52), (1.4, 1., .36), 0, g); 
    a.lathe([(1.05, 43.4), (1.35, 43.5), (1.35, 43.75), (1.0, 43.8)], 16, col=g)
    # nacelle: rounded box section swept along y ; hub face at y = -2.9, axis z = 45
    def sec(y, hw, hh, zc, k, n):
        r = []
        for j in range(n):
            t = 2 * pi * (j + .5) / n; c, s = math.cos(t), math.sin(t); e = .55
            r.append(V((hw * math.copysign(abs(c) ** e, c), y, zc + hh * math.copysign(abs(s) ** e, s))))
        return r
    for mb, n, S in ((a, 16, [(-2.55, .9, .9, 45), (-2.45, 1.12, 1.1, 45), (-1.2, 1.35, 1.35, 45.05), (3.8, 1.35, 1.35, 45.1), (5.6, 1.05, 1.0, 45.25), (5.75, .85, .8, 45.25)]),
                     (b, 6, [(-2.5, 1.1, 1.1, 45), (5.7, 1.1, 1.15, 45.1)])):
        R = [sec(*q, 0, n) for q in S]; mid = [V((0, q[0], q[3])) for q in S]
        for i in range(len(R) - 1):
            for j in range(n):
                q = [R[i][j], R[i + 1][j], R[i + 1][(j + 1) % n], R[i][(j + 1) % n]]
                N = [(p - mid[i + (t in (1, 2))]) for t, p in enumerate(q)]; mb.face(q[::1], 0, w, nrm=[V((v.x, 0, v.z)).normalized() for v in N]) if (q[1] - q[0]).cross(q[3] - q[0]).dot(N[0]) > 0 else mb.face(q[::-1], 0, w, nrm=[V((v.x, 0, v.z)).normalized() for v in N[::-1]])
        mb.face(R[0], 0, w) ; mb.face(R[-1][::-1], 0, w)
    a.box((0, 4.6, 46.6), (.08, .08, .9), 0, g); a.box((0, 4.6, 47), (.5, .06, .06), 0, g); a.box((0, 2.2, 46.55), (1.2, 1.6, .3), 0, g)
    a.box((.6, 3.4, 46.65), (.16, .16, .3), 0, (.7, .08, .05))
    ship('turbine-tower', [('lod0', a), ('lod1', b)], m, ao=2.5, floor=.5)


def turbine_rotor():
    reset(); m = {0: std('paint', 'metal', n=False)}; w = (.85, .86, .87); a, b = MB(), MB(); a.scale = b.scale = {0: 6.}
    foil = lambda n: [(math.cos(2 * pi * j / n), math.sin(2 * pi * j / n)) for j in range(n)]
    st = [(.7, .55, 1., 14), (1.8, .56, 1., 14), (3.4, .95, .5, 13), (5., 1.12, .3, 11), (8., .95, .24, 8), (12, .74, .2, 5), (16, .55, .18, 3), (19.5, .38, .16, 1), (21.6, .2, .16, 0), (22, .04, .2, 0)]
    for mb, n, S in ((a, 10, st), (b, 4, [st[0], st[3], st[6], st[-1]])):
        for k in range(3):
            mb.M = Matrix.Rotation(k * 2 * pi / 3, 4, 'Y')
            R = []
            for (z, c, t, tw) in S:
                q = Matrix.Rotation(math.radians(tw + 4), 4, 'Z'); r = []
                for (cx, cy) in foil(n):
                    u = cx * c - (c * .35 if t < .9 else 0); sharp = 1 if t > .9 else (.5 - .5 * cx) ** .6 * 1.25
                    r.append(q @ V((-u, -cy * c * t * sharp - .012 * max(0, z - 6) ** 1.5 * .25, 0)) + V((0, 0, z)))
                R.append(r)
            for i in range(len(R) - 1):
                ci, cj = (sum(R[i + e], V((0, 0, 0))) / n for e in (0, 1))
                for j in range(n):
                    j2 = (j + 1) % n; q = [R[i][j], R[i][j2], R[i + 1][j2], R[i + 1][j]]

                    def nn(ii, jj):
                        d = R[ii][(jj + 1) % n] - R[ii][jj - 1]; e = V((0, 0, 1)); v = d.cross(e).normalized(); return v if v.dot(R[ii][jj] - (ci if ii == i else cj)) > 0 else -v
                    N = [nn(i, j), nn(i, j2), nn(i + 1, j2), nn(i + 1, j)]
                    g = (q[1] - q[0]).cross(q[3] - q[0]); tip = (.75, .12, .08) if S[i][0] >= 19 else w
                    if g.dot(N[0] + N[2]) < 0:
                        q.reverse(); N.reverse()
                    mb.face(q, 0, tip, nrm=N)
        mb.M = Matrix.Rotation(pi / 2, 4, 'X')     # spinner, nose toward -Y
        s = 18 if n > 5 else 6
        mb.lathe([(.95, -.75), (1.05, -.2), (1.0, .4), (.8, .95), (.45, 1.35), (0, 1.5)] if n > 5 else [(1.05, -.75), (.9, .6), (0, 1.5)], s, sharp=80, col=w)
        mb.M = Matrix()
    ship('turbine-rotor', [('lod0', a), ('lod1', b)], m, ao=1.2, floor=.6, ground=False)


def lighthouse():
    reset(); m = {0: std('paint', 'plaster', n=False), 1: darkglass(), 2: light(emit=(1, .93, .75), base=(.9, .88, .8))}
    a, b = MB(), MB(); a.scale = b.scale = {0: 3.}; a.noao = b.noao = {1, 2}
    w, red, st, ir = (.97, .97, .96), hexl('a83227'), (.52, .5, .47), (.1, .11, .12)
    rad = lambda z: 2.55 - (z - 1.4) / 15.6 * .95
    s = 16
    a.lathe([(3.5, 0, st), (3.4, .7, st), (3.1, .75, st), (3.0, 1.35, st), (2.62, 1.4, w)], s)
    zs = [(1.4, w), (3.4, w), (5.4, red), (8.6, red), (8.6, w), (11.8, red), (15, red), (15, w), (17, w)]
    zs = [(1.4, w), (3.2, w), (5.4, w), (5.4, red), (8.6, red), (8.6, w), (11.8, w), (11.8, red), (15., red), (15., w), (17., w)]
    for (z0, c0), (z1, c1) in zip(zs, zs[1:]):
        if z1 > z0:
            a.lathe([(rad(z0), z0), (rad(z1), z1)], s, col=c0)
    a.lathe([(1.6, 17), (1.72, 17.15), (2.45, 17.75), (2.45, 17.95), (1.55, 17.95), (1.5, 18.75), (1.58, 18.8), (1.45, 18.85)], s, col=w)
    for h in (.35, .7, 1.05):
        a.lathe([(2.38, 17.95 + h - .025), (2.38, 17.95 + h + .025)], s, col=ir)
    for i in range(12):
        t = i / 12 * 2 * pi; a.box((2.36 * math.cos(t), 2.36 * math.sin(t), 18.47), (.045, .045, 1.05), 0, ir, 'zZ')
    a.lathe([(1.36, 18.85), (1.36, 20.75)], 8, mat=1, sharp=1); a.lathe([(.32, 19.0), (.5, 19.4), (.5, 20.1), (.32, 20.5), (0, 20.5)], 10, mat=2)
    for i in range(8):
        t = i / 8 * 2 * pi; a.box((1.38 * math.cos(t), 1.38 * math.sin(t), 19.8), (.07, .07, 1.95), 0, ir, 'zZ', rot=Matrix.Rotation(t, 4, 'Z'))
    a.lathe([(1.4, 20.72), (1.72, 20.75), (1.7, 20.85), (1.3, 21.3), (.7, 21.7), (.22, 21.85), (.22, 22.05), (.3, 22.2), (.18, 22.4), (0, 22.45)], s, col=red, sharp=40)
    a.box((0, 0, 23), (.05, .05, 1.2), 0, ir)
    # door with porch and small recessed windows
    y = -rad(2.6)
    a.box((0, y - .15, 2.55), (1.5, .8, 2.35), 0, w, 'Y'); a.box((0, y - .22, 3.82), (1.8, 1., .2), 0, st); a.box((0, y - .56, 2.4), (.95, .06, 2.0), 0, hexl('2d4f46'), 'Y')
    for i in range(4):
        a.box((0, y - .95 - .3 * i, 1.4 - .17 - .35 * i), (1.7, .32, .35), 0, st, 'Yz')
    for k, z in enumerate((6.8, 10.2, 13.4, 4.6, 9.2)):
        t = (0, 0, 0, pi, 2.4)[k]; r = rad(z); a.M = Matrix.Rotation(t, 4, 'Z')
        for sx in (-1, 1):
            a.box((sx * .36, -r - .02, z), (.12, .3, 1.15), 0, st, 'Y')
        a.box((0, -r - .02, z + .62), (.9, .34, .14), 0, st, 'Y'); a.box((0, -r - .05, z - .62), (.95, .42, .14), 0, st, 'Y'); a.quad((-.3, -r - .04, z - .55), (.3, -r - .04, z - .55), (.3, -r - .04, z + .55), (-.3, -r - .04, z + .55), mat=1)
        a.M = Matrix()
    b.lathe([(3.4, 0, st), (3., 1.4, st), (2.5, 1.4, w), (rad(5.4), 5.4, red), (rad(8.6), 8.6, w), (rad(11.8), 11.8, red), (rad(15), 15, w), (1.6, 17.1, w), (2.4, 17.8, w), (2.4, 18.6, ir), (1.4, 18.8, w)], 8)
    b.lathe([(1.36, 18.8), (1.36, 20.75)], 6, mat=1); b.lathe([(1.7, 20.75), (0, 22.4)], 6, col=red)
    print('lighthouse', a.tris(), b.tris()); ship('lighthouse', [('lod0', a), ('lod1', b)], m, ao=1.5, floor=.45)


def boat():
    """40 m container feeder, bow toward -Y (file +Z), waterline at z = 0."""
    reset(); r = rnd(6); m = {0: std('paint', 'metal', n=False), 1: std('container', 'corrugated', o=False, rough=.5), 2: darkglass()}
    a, b = MB(), MB(); a.scale = b.scale = {0: 4., 1: 2.6}; a.noao = b.noao = {2}
    hull, boot, w, dk, bf = hexl('1f3550'), hexl('7d2b22'), (.86, .86, .83), hexl('6b3a2e'), hexl('c9871f')
    # stations: y, half beam at deck, at waterline, at keel, deck height
    ST = [(20, 3.6, 3.3, 1.6, 2.7), (18, 3.9, 3.8, 2.6, 2.6), (10, 4., 4., 3.6, 2.5), (-4, 4., 4., 3.6, 2.5), (-11, 3.85, 3.3, 2.4, 2.7), (-15, 3.1, 2., 1.1, 3.1), (-18, 1.7, .75, .25, 3.6), (-20, .12, .05, .05, 4.1)]

    def loft(mb, S, bul):
        for i in range(len(S) - 1):
            for sg in (-1, 1):
                sec = []
                for (y, d, wl, k, h) in (S[i], S[i + 1]):
                    t = h + bul
                    sec.append([(sg * k, y, -1.8), (sg * wl, y, -.05), (sg * wl, y, .25), (sg * (wl + (d - wl) * .5), y, .25 + (h - .25) * .5), (sg * d, y, h), (sg * d * 1.01, y, t)])
                cc = [boot, boot, hull, hull, (.8, .8, .78)]
                for j in range(5):
                    q = [sec[0][j], sec[1][j], sec[1][j + 1], sec[0][j + 1]]
                    q = [V(p) for p in q]
                    if (q[1] - q[0]).cross(q[3] - q[0]).x * sg < 0:
                        q.reverse()
                    mb.face(q, 0, cc[j])
                if bul:                                                  # inside of the bulwark
                    q = [V(sec[0][4]), V(sec[1][4]), V(sec[1][5]), V(sec[0][5])]; q = [p - V((sg * .06, 0, 0)) for p in q]
                    if (q[1] - q[0]).cross(q[3] - q[0]).x * sg > 0:
                        q.reverse()
                    mb.face(q, 0, w)
            y0, d0, _, _, h0 = S[i]; y1, d1, _, _, h1 = S[i + 1]; mb.quad((-d0, y0, h0), (-d1, y1, h1), (d1, y1, h1), (d0, y0, h0), col=dk)
        y, d, wl, k, h = S[0]; mb.face([(k, y, -1.8), (wl, y, 0), (d, y, h + bul), (-d, y, h + bul), (-wl, y, 0), (-k, y, -1.8)], 0, hull)
    loft(a, ST, .85); loft(b, [ST[0], ST[2], ST[4], ST[6], ST[7]], .8)
    # superstructure at the stern
    lv = [(2.6, 6.8, 13.2, 19), (5.1, 6.4, 13.6, 18.6), (7.4, 6.0, 13.9, 18.2)]
    for i, (z, wd, y0, y1) in enumerate(lv):
        for mb in (a, b):
            mb.box((0, (y0 + y1) / 2, z + 1.2), (wd, y1 - y0, 2.4), 0, w, 'z')
        a.box((0, (y0 + y1) / 2, z + 2.4), (wd + 1., y1 - y0 + 1.1, .1), 0, (.6, .62, .6))
        for sg in (-1, 1):
            a.beam((sg * (wd / 2 + .45), y0 - .5, z + 3.35), (sg * (wd / 2 + .45), y1 + .5, z + 3.35), .05, .05, col=w, caps=False)
            for q in range(4):
                a.box((sg * (wd / 2 + .45), y0 - .5 + (y1 - y0 + 1) * q / 3, z + 2.9), (.05, .05, .95), 0, w, 'zZ')
            for q in range(3):
                yc = y0 + 1.1 + 1.5 * q; x = sg * (wd / 2 + .012); f = [(x, yc - .3, z + 1.1), (x, yc + .3, z + 1.1), (x, yc + .3, z + 1.8), (x, yc - .3, z + 1.8)]; a.face(f if sg > 0 else f[::-1], 2)
        a.beam((-wd / 2 - .45, y0 - .5, z + 3.35), (wd / 2 + .45, y0 - .5, z + 3.35), .05, .05, col=w, caps=False)
        if i < 2:
            for q in range(4):
                x = -wd / 2 + .9 + (wd - 1.8) * q / 3; a.quad((x - .32, y0 - .012, z + 1.1), (x + .32, y0 - .012, z + 1.1), (x + .32, y0 - .012, z + 1.8), (x - .32, y0 - .012, z + 1.8), mat=2)
    # bridge
    z = 9.8
    for mb in (a, b):
        mb.box((0, 15.7, z + .5), (7.6, 3.6, 1.), 0, w, 'z'); mb.box((0, 15.7, z + 1.5), (7.4, 3.4, 1.), 2, (1, 1, 1), 'zZ'); mb.box((0, 15.7, z + 2.15), (8., 4., .3), 0, w)
    for i in range(9):
        a.box((-3.7 + 7.4 * i / 8, 13.98, z + 1.5), (.12, .06, 1.), 0, w, 'YzZ')
    for sg in (-1, 1):
        for q in range(4):
            a.box((sg * 3.72, 14.02 + 3.36 * q / 3, z + 1.5), (.06, .12, 1.), 0, w, 'zZ')
    a.box((0, 16.4, z + 4.1), (.22, .22, 3.8), 0, w); a.box((0, 16.4, z + 4.4), (2.6, .14, .14), 0, w); a.box((0, 16.2, z + 3.4), (1.7, .16, .2), 0, (.75, .75, .75)); a.tube([(1.2, 16.2, z + 2.3), (1.2, 16.2, z + 2.9)], .3, 8, 0, w, cap1=True)
    for mb in (a, b):
        mb.box((0, 18.3, 11.6), (1.7, 1.5, 3.4), 0, bf, 'z')
    a.box((0, 18.3, 13.05), (1.74, 1.54, .55), 0, (.05, .05, .05))
    for sg in (-1, 1):                                                    # orange lifeboats
        a.lathe([(.0, -1.6), (.45, -1.2), (.62, 0), (.45, 1.2), (0, 1.6)], 8, (0, 0, 0), 0, (.8, .24, .05), sharp=90); k = len(a.p)
        n = 8 * 4
        for f in range(k - n, k):
            R = Matrix.Translation((sg * 3.9, 16.4, 6.6)) @ Matrix.Rotation(pi / 2, 4, 'X'); a.p[f] = [R @ p for p in a.p[f]]; a.n[f] = [R.to_3x3() @ p for p in a.n[f]]
    # hatch coaming and containers
    for mb in (a, b):
        mb.box((0, 1.2, 3.), (6.9, 22.4, 1.), 0, hexl('7a7f80'), 'z')
    cc = [hexl(h) for h in ('9c3a2a', '2f5f8a', 'b8b4a8', '3f6b4a', 'c0782a', '6a2f35', '46525c')]
    for bay in range(3):
        for row in range(3):
            ht = r.choice((1, 2, 2, 3)) if bay else r.choice((1, 2))
            c0 = r.choice(cc)
            for k in range(ht):
                c0 = r.choice(cc); x, y, zc = -2.46 + 2.46 * row, 9 - 7.4 * bay, 3.5 + 1.3 + 2.6 * k
                a.box((x, y, zc), (2.42, 6.06, 2.58), 1, c0, 'z' if k else '')
                a.box((x, y - 3.04, zc), (2.3, .02, 2.4), 0, tuple(q * .9 for q in c0), 'Y') if bay == 2 or r.random() < .4 else None
            b.box((x, y, 3.5 + 1.3 * ht), (2.42, 6.06, 2.6 * ht), 1, c0, 'z')
    # foremast, windlass, hatch crane
    a.box((0, -14, 6.2), (.25, .25, 6), 0, w); a.box((0, -14, 8.2), (1.6, .12, .12), 0, w); a.box((0, -15.6, 3.7), (1.8, .9, .8), 0, (.3, .32, .33)); a.box((-3.6, 5.2, 5), (.5, .5, 5), 0, bf, 'z')
    for sg in (-1, 1):
        for y in (-17, -12, 11.5, 18.8):
            a.box((sg * (1.2 if y < -16 else 3.2), y, 3.2 + (.5 if y < -16 else 0)), (.3, .6, .5), 0, (.12, .12, .12))
    print('boat', a.tris(), b.tris()); ship('boat', [('lod0', a), ('lod1', b)], m, ao=2.5, floor=.4, ground=False)


def power_pole():
    reset(); m = {0: std('wood', 'wood'), 1: material('metal', rough=.4, metal=.2)}; a, b = MB(), MB(); a.scale = b.scale = {0: 1.}
    wd = (.9, .86, .82); g = (.42, .44, .45)
    a.tube([(0, 0, 0), (0, 0, 3), (.02, 0, 10)], [.17, .155, .115], 10, 0, wd, cap1=True, vs=2)
    for z, w in ((9.35, 2.6), (8.35, 2.1)):
        a.box((0, -.17, z), (w, .1, .13), 0, wd, uv=[(0, 0), (.12, 0), (.12, 1), (0, 1)])
        for s in (-1, 1):
            a.beam((s * w * .3, -.17, z - .06), (0, -.15, z - .62), .035, .035, 1, g, caps=False)
            for q in (.92, .5):
                a.lathe([(.02, 0), (.055, .08), (.02, .2)], 5, (s * w / 2 * q, -.17, z + .065), 1, hexl('7a4a34'), sharp=60)
    a.tube([(.33, 0, 6.6), (.33, 0, 7.45)], .21, 8, 1, (.55, .57, .57), True, True); a.box((.15, 0, 7.05), (.12, .12, .5), 1, g)
    b.tube([(0, 0, 0), (.02, 0, 10)], [.17, .115], 4, 0, wd, vs=2)
    for z, w in ((9.35, 2.6), (8.35, 2.1)):
        b.box((0, -.17, z), (w, .1, .13), 0, wd, 'xX')
    b.box((.33, 0, 7.02), (.38, .38, .85), 1, (.55, .57, .57)); print(a.tris())
    ship('power-pole', [('lod0', a), ('lod1', b)], m, ao=.6, floor=.55)


def traffic_cone():
    reset(); m = {0: material('paint', rough=.5)}; a = MB(); o, wh, bl = hexl('e2500f'), (.85, .85, .83), (.035, .035, .037)
    h = .2
    a.box((0, 0, .025), (.4, .4, .05), 0, bl, 'zZ')
    P = [V((x, y, .05)) for x, y in ((-.2, -.2), (.2, -.2), (.2, .2), (-.2, .2))]; Q = [V((p.x * .86, p.y * .86, .065)) for p in P]
    for i in range(4):
        a.quad(P[i], P[(i + 1) % 4], Q[(i + 1) % 4], Q[i], col=bl)
    a.face(Q, 0, bl)
    rr = lambda z: .145 - (z - .065) / .685 * .118
    z = [(.065, o), (.09, o), (.3, wh), (.43, o), (.5, wh), (.6, o), (.735, o)]
    a.lathe([(.158, .066, o), (.15, .085, o)] + [(rr(q[0]) + (.0015 if q[1] is wh else 0), q[0], q[1]) for q in z[2:]] + [(.018, .75, o), (.012, .745, bl), (0, .7, bl)], 18, sharp=25)
    print(a.tris()); ship('traffic-cone', [('lod0', a)], m, ao=.35, floor=.5)


def tyre_stack():
    reset(); m = {0: std('rubber', 'rubber')}; a, b = MB(), MB(); a.scale = b.scale = {0: .6}; r = rnd(3); a.top = 9.
    k = (9., 9., 9.)
    for i in range(5):
        z = i * .205; at = (r.uniform(-.025, .025), r.uniform(-.025, .025), z); t = r.uniform(0, 6)
        # painted bands use vertex colour over a black texture, so the texture is lifted here
        a.lathe([(.24, .012), (.295, .004), (.325, .055), (.325, .15), (.295, .201), (.24, .193)], 12, at, 0, (1, 1, 1), sharp=50, phase=t)
        a.lathe([(.23, .19), (.2, .1), (.23, .015)], 8, at, 0, (.4, .4, .4), phase=t) if i == 4 else None
    b.lathe([(.32, 0), (.32, 1.02), (.23, 1.02), (.2, .7)], 8, col=(.75, .75, .75))
    print(a.tris(), b.tris()); a.top = 1.; ship('tyre-stack', [('lod0', a), ('lod1', b)], m, ao=.25, floor=.3)


def bus_shelter():
    reset(); m = {0: std('metal', 'metal', n=False), 1: material('glass', rough=.05, metal=.1, base=(.62, .74, .74)), 2: light(emit=(.95, .97, 1), base=(.85, .87, .88))}
    m[1].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .24
    a, b = MB(), MB(); a.noao = b.noao = {1, 2}; d, w = (.12, .13, .14), hexl('8a5f3a')
    for x in (-1.9, -.65, .65, 1.9):
        a.box((x, .62, 1.2), (.07, .07, 2.4), 0, d, 'zZ'); a.box((x, .62, .02), (.18, .18, .04), 0, d, 'z')
    for x in (-1.9, 1.9):
        a.box((x, -.62, 1.2), (.07, .07, 2.4), 0, d, 'zZ'); a.beam((x, -.6, 2.34), (x, .6, 2.34), .06, .09, 0, d, caps=False)
    for z in (.32, 2.2):
        a.beam((-1.9, .62, z), (1.9, .62, z), .045, .045, 0, d, caps=False)
    gl = lambda mb, p, q: (mb.quad((p[0], p[1], .35), (q[0], q[1], .35), (q[0], q[1], 2.18), (p[0], p[1], 2.18), mat=1))
    for x in (-1.275, 0, 1.275):
        gl(a, (x - .58, .62), (x + .58, .62))
    gl(a, (-1.9, .55), (-1.9, -.55)); 
    # advert case: blank luminous panel both sides
    a.box((1.9, 0, 1.28), (.14, 1.16, 1.86), 0, d)
    for s in (-1, 1):
        x = 1.9 + s * .074; q = [(x, -s * -.5, .43), (x, -s * .5, .43), (x, -s * .5, 2.13), (x, -s * -.5, 2.13)]; q = [(x, -.5 * s, .43), (x, .5 * s, .43), (x, .5 * s, 2.13), (x, -.5 * s, 2.13)]; a.face(q, 2)
    # roof slab with rounded front lip
    a.box((0, -.05, 2.46), (4.2, 1.7, .1), 0, (.5, .52, .54)); a.box((0, -.93, 2.455), (4.2, .1, .15), 0, d); a.box((0, .82, 2.455), (4.2, .08, .15), 0, d)
    a.quad((-1.5, .1, 2.4), (1.5, .1, 2.4), (1.5, -.02, 2.4), (-1.5, -.02, 2.4), mat=2)
    for y in (.2, .33, .46):
        a.box((-.35, y, .5), (2.4, .11, .04), 0, w)
    for x in (-1.3, -.35, .6):
        a.box((x, .33, .25), (.05, .36, .48), 0, d, 'Zz')
    a.box((-1.62, -.72, .45), (.36, .36, .9), 0, d); a.box((-1.62, -.72, .92), (.4, .4, .05), 0, (.35, .36, .37)); a.quad((-1.74, -.902, .68), (-1.5, -.902, .68), (-1.5, -.902, .8), (-1.74, -.902, .8), col=(.01,) * 3)
    b.box((0, -.05, 2.46), (4.2, 1.8, .14), 0, (.4, .42, .44)); b.box((1.9, 0, 1.2), (.14, 1.16, 2.3), 0, d, 'zZ'); b.box((-1.9, .6, 1.2), (.08, .08, 2.4), 0, d, 'zZ'); b.box((-1.9, -.6, 1.2), (.08, .08, 2.4), 0, d, 'zZ'); gl(b, (-1.9, .62), (1.9, .62)); b.box((-.35, .33, .48), (2.4, .4, .08), 0, w)
    print(a.tris(), b.tris()); ship('bus-shelter', [('lod0', a), ('lod1', b)], m, blend=('glass',), ao=.9, floor=.45)


def rooftop_kit():
    reset(); m = {0: std('metal', 'metal', n=False)}; ob = []; g, d = (.66, .67, .66), (.08, .08, .085)
    a = MB()                                                              # package air conditioner 2.4 x 1.4 x 1.3
    a.box((0, 0, .06), (2.3, 1.3, .12), 0, (.3, .3, .3), 'z'); a.box((0, 0, .72), (2.4, 1.4, 1.2), 0, g)
    for i in range(7):
        a.box((-.45, -.72, .3 + .13 * i), (1.3, .05, .07), 0, (.5, .51, .5), 'Y', rot=Matrix.Rotation(.5, 4, 'X'))
    for x in (-.6, .6):
        a.lathe([(.5, 1.32), (.5, 1.42), (.44, 1.42), (.42, 1.34), (0, 1.34)], 14, (x, 0, 0), 0, (.35, .36, .36), sharp=20)
        for k in range(2):
            a.box((x, 0, 1.39), (.82, .1, .02), 0, d, 'z', rot=Matrix.Rotation(k * pi / 2 + .4, 4, 'Z'))
    ob.append(('ac', a))
    a = MB(); a.lathe([(.34, 0), (.34, .08), (.18, .12), (.18, .7), (.3, .72), (.36, .84), (.3, .98), (.12, 1.06), (0, 1.07)], 10, col=(.6, .62, .63), sharp=25)
    ob.append(('vent', a))
    a = MB(); wd = hexl('8b6a4a')                                          # timber water tank on legs
    for x in (-.85, .85):
        for y in (-.85, .85):
            a.box((x, y, .9), (.13, .13, 1.8), 0, d, 'zZ')
        a.beam((x, -.85, .2), (x, .85, 1.6), .06, .06, 0, d, caps=False); a.beam((-.85, x, .2), (.85, x, 1.6), .06, .06, 0, d, caps=False)
    a.box((0, 0, 1.85), (2.3, 2.3, .12), 0, (.25, .24, .22)); a.lathe([(1.2, 1.91), (1.17, 4.1), (1.32, 4.12), (0, 4.85)], 14, col=wd, sharp=15)
    for z in (2.2, 2.8, 3.4, 3.9):
        a.lathe([(1.21, z), (1.21, z + .04)], 14, col=d)
    ob.append(('tank', a))
    a = MB(); a.tube([(0, 0, 0), (0, 0, 4.2)], [.045, .025], 6, 0, g); a.box((0, 0, .04), (.5, .5, .08), 0, (.3,) * 3, 'z')
    for z, w in ((3.9, .5), (3.6, .7), (3.3, .9), (2.6, 1.1)):
        a.box((0, 0, z), (w, .025, .025), 0, g)
    a.box((0, 0, 3.6), (.03, 1., .03), 0, g)
    a.M = Matrix.Translation((.05, -.12, 1.9)) @ Matrix.Rotation(math.radians(70), 4, 'X'); a.lathe([(0, 0), (.25, .05), (.42, .16)], 10, col=(.75,) * 3, sharp=60); a.lathe([(.42, .16), (.25, .065), (0, .015)], 10, col=(.7,) * 3, sharp=60); a.M = Matrix()
    a.box((.05, -.5, 2.03), (.07, .1, .07), 0, d); a.beam((.05, -.16, 1.7), (.05, -.5, 2.), .02, .02, 0, d)
    for t in (0, 2.1, 4.2):
        a.beam((0, 0, 2.4), (1.2 * math.cos(t), 1.2 * math.sin(t), 0), .014, .014, 0, d, caps=False)
    ob.append(('antenna', a))
    for n, q in ob:
        q.scale = {0: 2.}; print(n, q.tris())
    ship('rooftop-kit', ob, m, ao=.9, floor=.45)


def scanned(src, name, tris, fix, res=512, floor=None, nq=84):
    """Decimate a scanned Poly Haven model, keep its UVs and its smooth normals."""
    reset(); d = os.path.join(RAW, 'model', src)
    bpy.ops.import_scene.gltf(filepath=os.path.join(d, src + '.gltf'))
    hi = next(o for o in bpy.data.objects if o.type == 'MESH'); bpy.context.view_layer.objects.active = hi
    hi.data.transform(hi.matrix_world); hi.parent = None; hi.matrix_world = Matrix(); fix(hi)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(hi.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(hi.data)
    # the decimator turns scan noise into spikes, so it works on a relaxed copy; fine relief stays in the normal map
    for _ in range(45):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    lowsrc = hi.data.copy(); bm.to_mesh(lowsrc); bm.free()
    for s, f in (('c', 'diff'), ('n', 'nor_gl'), ('o', 'arm')):
        im = read_img(os.path.join(d, 'textures', '%s_%s_1k.jpg' % (src, f)))[..., :3]
        save_webp(T(name, s), resize(im, res, res), 78 if s != 'n' else nq)
    m = std({'boulder': 'rock', 'barrier': 'concrete'}[name], name); out = []
    for k, t in enumerate(tris):
        o = hi.copy(); o.data = lowsrc.copy(); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
        q = o.modifiers.new('d', 'DECIMATE'); q.ratio = t / sum(len(p.vertices) - 2 for p in hi.data.polygons); q.use_collapse_triangulate = True
        q = o.modifiers.new('n', 'DATA_TRANSFER'); q.object = hi; q.use_loop_data = True; q.data_types_loops = {'CUSTOM_NORMAL'}; q.loop_mapping = 'POLYINTERP_NEAREST'
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
        me.materials.clear(); me.materials.append(m)
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = ca
        zs = [me.vertices[l.vertex_index].co.z for l in me.loops]; top = max(zs)
        ca.data.foreach_set('color', [x for z in zs for x in ((floor + (1 - floor) * min(1, max(0, z / (top * .45)))),) * 3 + (1,)])
        for ob in list(bpy.context.scene.objects):
            pass
        out.append((o, 'lod%d' % k))
    bpy.data.objects.remove(hi) if False else None
    export(os.path.join(ENV, name + '.glb'), out)


def boulder():
    def fix(o):
        o.data.transform(Matrix.Translation((.115, -.035, -.17)))
    scanned('boulder_01', 'boulder', (900, 120), fix, 512, .55)


def barrier():
    """Rebuilt as a 4 m Jersey profile: the scanned one is only 1.5 m long and does not tile."""
    reset(); m = {0: std('concrete', 'concrete')}; a = MB(); a.scale = {0: 1.6}; L = 2.
    P = [(-.3, 0), (-.3, .075), (-.265, .1), (-.135, .33), (-.085, .79), (-.06, .815), (.06, .815), (.085, .79), (.135, .33), (.265, .1), (.3, .075), (.3, 0)]
    r = rnd(4); w = lambda z: (.62 + .38 * min(1, z / .3)) * 1.
    ys = [-L, -L + .03, -1., -.6, .6, 1., L - .03, L]
    for i in range(len(ys) - 1):
        y0, y1 = ys[i], ys[i + 1]; e0, e1 = (.93 if i == 0 else 1), (.93 if i == len(ys) - 2 else 1)
        for j in range(len(P) - 1):
            p, q = P[j], P[j + 1]
            foot = i in (2, 4)                                         # forklift slots
            def pt(k, y, e):
                z = k[1]
                if foot and z == 0: z = 0
                return V((k[0] * e, y, z * (1 - (1 - e) * .25)))
            n = V((-(q[1] - p[1]), 0, q[0] - p[0])).normalized()
            q4 = [pt(p, y1, e1), pt(p, y0, e0), pt(q, y0, e0), pt(q, y1, e1)]
            s = [0]
            for u, v in zip(P, P[1:]): s.append(s[-1] + math.hypot(v[0] - u[0], v[1] - u[1]))
            uv = [(-k.y / 1.6, (s[j] if t in (0, 1) else s[j + 1]) / 1.6 + .13) for t, k in enumerate(q4)]
            a.face(q4, 0, [(w(k.z),) * 3 for k in q4], uv=uv)
    for sg in (-1, 1):
        f = [V((p[0] * .93, sg * L, p[1] * (1 - .07 * .25))) for p in P]; a.face(f if sg < 0 else f[::-1], 0, (.72,) * 3)
        a.box((0, sg * (L + .012), .42), (.05, .03, .5), 0, (.3, .3, .3), 'Y' if sg < 0 else 'y')
        for x in (-1, 1):                                              # dark slots under the foot
            y0 = sg * .8; X = x * .302; q = [(X, y0 - x * -.2, .0), (X, y0 + x * -.2, .0), (X, y0 + x * -.2, .07), (X, y0 - x * -.2, .07)]; q = [(X, y0 - x * .2, 0), (X, y0 + x * .2, 0), (X, y0 + x * .2, .07), (X, y0 - x * .2, .07)]; a.face(q, 0, (.05,) * 3)
    print(a.tris()); ship('barrier', [('lod0', a)], m, ao=.35, floor=.7)


for a in (args() if __name__ == '__main__' else []):
    try:
        globals()[a.replace('-', '_')]()
    except Exception:
        import traceback; print('FAILED', a); traceback.print_exc()
