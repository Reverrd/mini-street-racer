"""Shrinks .glb models without changing their shape: compact normals and shading, unused data dropped.
   python3 tools/pack_models.py public/assets/models/vehicles/*.glb"""
import json, struct, sys
import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def pack(path):
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]; g = json.loads(raw[20:20 + n]); blob = raw[20 + n + 8:]
    if g.get('asset', {}).get('extras', {}).get('packed') or g.get('animations') or g.get('skins'): return len(raw), len(raw)
    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); k = N[a['type']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0); step = v.get('byteStride') or t.itemsize * k
        out = np.ndarray((a['count'], k), t, blob, off, (step, t.itemsize)).copy()
        if a.get('normalized'): out = np.maximum(out / np.iinfo(t).max, -1)
        return out
    data, views, accs, done = bytearray(), [], [], {}
    def view(b, target=None, stride=None):
        while len(data) % 4: data.append(0)
        v = {'buffer': 0, 'byteOffset': len(data), 'byteLength': len(b)}
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        data.extend(b); views.append(v); return len(views) - 1
    def acc(arr, ct, typ, norm=False, stride=None, target=34962, box=False):
        a = {'bufferView': view(arr.tobytes(), target, stride), 'componentType': ct, 'count': len(arr), 'type': typ}
        if norm: a['normalized'] = True
        if box: a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    for m in g['meshes']:
        for p in m['primitives']:
            A = p['attributes']; mat = g['materials'][p['material']] if 'material' in p else {}
            textured = 'Texture' in json.dumps(mat)
            key = (tuple(sorted(A.items())), textured)
            if key not in done:
                out = {'POSITION': acc(read(A['POSITION']).astype(np.float32), 5126, 'VEC3', box=True)}
                if 'NORMAL' in A:
                    q = np.zeros((g['accessors'][A['NORMAL']]['count'], 4), np.int16); q[:, :3] = np.round(read(A['NORMAL']) * 32767); out['NORMAL'] = acc(q, 5122, 'VEC3', True, 8)
                if textured:
                    for k in A:
                        if k.startswith('TEXCOORD'):
                            uv = read(A[k]).astype(np.float32)
                            out[k] = acc(np.round(uv * 65535).astype(np.uint16), 5123, 'VEC2', True, 4) if uv.min() >= 0 and uv.max() <= 1 else acc(uv, 5126, 'VEC2')
                        if k == 'TANGENT': out[k] = acc(np.round(read(A[k]) * 32767).astype(np.int16), 5122, 'VEC4', True)
                if 'COLOR_0' in A:
                    c = np.full((g['accessors'][A['COLOR_0']]['count'], 4), 255, np.uint8); v = read(A['COLOR_0']); c[:, :v.shape[1]] = np.round(np.clip(v, 0, 1) * 255); out['COLOR_0'] = acc(c, 5121, 'VEC4', True)
                done[key] = out
            count = g['accessors'][A['POSITION']]['count']; p['attributes'] = done[key]
            if 'indices' in p:
                i = read(p['indices']).ravel(); small = count < 65535
                p['indices'] = acc(i.astype(np.uint16 if small else np.uint32).reshape(-1, 1), 5123 if small else 5125, 'SCALAR', target=34963)
    for im in g.get('images', []):
        v = g['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0); im['bufferView'] = view(blob[o:o + v['byteLength']])
    while len(data) % 4: data.append(0)
    g['accessors'], g['bufferViews'], g['buffers'] = accs, views, [{'byteLength': len(data)}]
    for k in ('extensionsUsed', 'extensionsRequired'): g[k] = sorted({*g.get(k, []), 'KHR_mesh_quantization'})
    g['asset'].setdefault('extras', {})['packed'] = True
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    new = struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data
    if len(new) < len(raw): open(path, 'wb').write(new)
    return len(raw), min(len(new), len(raw))

if __name__ == '__main__':
    for f in sys.argv[1:]: a, b = pack(f); print(f"{f.split('/')[-1]:22} {a / 1024:7.0f} -> {b / 1024:.0f} KB")
