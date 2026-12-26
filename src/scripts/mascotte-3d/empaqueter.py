"""Phase 7 — emballe le GLB sorti de Baku pour le web : tout est quantifié, puis compressé une seule fois.

  python3 empaqueter.py coach.glb relief.png ombre.png public/coach-mascot/3d
"""
import gzip, json, struct, sys, os
import numpy as np
from PIL import Image

glb, relief, ombre, dest = sys.argv[1:]
os.makedirs(dest, exist_ok=True)
b = open(glb, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; g = json.loads(b[20:20 + n]); octets = b[28 + n:]
T = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; K = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def lire(i):
    a = g["accessors"][i]; k = K[a["type"]]; r = np.zeros((a["count"], k), T[a["componentType"]])
    def bloc(vue, debut, type_, compte, larg):
        v = g["bufferViews"][vue]; return np.frombuffer(octets, T[type_], compte * larg, v.get("byteOffset", 0) + debut).reshape(-1, larg)
    if "bufferView" in a: r = bloc(a["bufferView"], a.get("byteOffset", 0), a["componentType"], a["count"], k).copy()
    if "sparse" in a:
        s = a["sparse"]; r[bloc(s["indices"]["bufferView"], s["indices"].get("byteOffset", 0), s["indices"]["componentType"], s["count"], 1)[:, 0]] = bloc(s["values"]["bufferView"], s["values"].get("byteOffset", 0), a["componentType"], s["count"], k)
    if a.get("normalized"): r = r.astype(np.float32) / np.iinfo(T[a["componentType"]]).max
    return r


noeuds = g["nodes"]; joints = [j for j in g["skins"][0]["joints"] if not noeuds[j]["name"].startswith("IK.")]
parent = {c: i for i, x in enumerate(noeuds) for c in x.get("children", [])}; rang = {noeuds[j]["name"]: i for i, j in enumerate(joints)}
sortie, morceaux, pos = {"os": [], "mailles": [], "clips": {}}, [], 0


def ranger(a):
    global pos
    a = np.ascontiguousarray(a); o = a.tobytes(); d = pos; morceaux.append(o + b"\0" * (-len(o) % 4)); pos += len(morceaux[-1]); return [d, int(a.size), a.dtype.name]


# Repos : l'inverse des matrices de liaison donne la place de chaque os dans le modèle.
inv = lire(g["skins"][0]["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1); monde = {j: np.linalg.inv(inv[i]) for i, j in enumerate(g["skins"][0]["joints"])}
def quat(m):
    w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2; x = np.copysign(np.sqrt(max(0, 1 + m[0, 0] - m[1, 1] - m[2, 2])) / 2, m[2, 1] - m[1, 2]); y = np.copysign(np.sqrt(max(0, 1 - m[0, 0] + m[1, 1] - m[2, 2])) / 2, m[0, 2] - m[2, 0]); z = np.copysign(np.sqrt(max(0, 1 - m[0, 0] - m[1, 1] + m[2, 2])) / 2, m[1, 0] - m[0, 1]); q = np.array([x, y, z, w]); return q / np.linalg.norm(q)
base = {}
for j in joints:
    p = parent.get(j); local = np.linalg.inv(monde[p]) @ monde[j] if p in monde else monde[j]; base[j] = (local[:3, 3], quat(local[:3, :3]))
    sortie["os"].append({"n": noeuds[j]["name"], "p": rang.get(noeuds[p]["name"], -1) if p is not None else -1, "t": [round(float(x), 5) for x in local[:3, 3]], "q": [round(float(x), 5) for x in base[j][1]]})

mini, maxi = np.array([-0.9, -0.25, -0.6]), np.array([0.9, 1.45, 0.7])
for no in noeuds:
    if "mesh" not in no: continue
    m = g["meshes"][no["mesh"]]; nom = m["name"].split(".")[0]; table = [noeuds[j]["name"] for j in g["skins"][no["skin"]]["joints"]]
    for pr in m["primitives"]:
        at = pr["attributes"]; P = lire(at["POSITION"]); assert (P >= mini).all() and (P <= maxi).all(), (nom, P.min(0), P.max(0))
        q = lambda v: np.round((v - mini) / (maxi - mini) * 65535).astype(np.uint16)
        W, J = lire(at["WEIGHTS_0"]), lire(at["JOINTS_0"]); o = np.argsort(-W, 1)[:, :2]; W, J = np.take_along_axis(W, o, 1), np.take_along_axis(J, o, 1); W = W / W.sum(1, keepdims=True)
        conv = np.array([rang.get(t, 0) for t in table], np.uint8); e = {"n": nom, "m": g["materials"][pr["material"]]["name"][2:], "p": ranger(q(P)), "i": ranger(lire(pr["indices"])[:, 0].astype(np.uint16 if len(P) < 65536 else np.uint32))}
        e["os"] = ranger(conv[J]); e["po"] = ranger(np.round(W[:, 0] * 255).astype(np.uint8))
        if nom not in ("oeilD", "oeilG", "bouche"): e["no"] = ranger(np.round(lire(at["NORMAL"]) * 127).astype(np.int8))
        if nom.startswith("corps_") and nom != "corps_ecran": e["uv"] = ranger(np.round(np.clip(lire(at["TEXCOORD_0"]), 0, 1) * 65535).astype(np.uint16))
        if "COLOR_0" in at: e["a"] = ranger(np.round(lire(at["COLOR_0"])[:, 3] * 255).astype(np.uint8))
        if "targets" in pr: e["cles"] = {k: ranger(np.round(lire(t["POSITION"]) * 100000).astype(np.int16)) for k, t in zip(m["extras"]["targetNames"], pr["targets"])}
        sortie["mailles"].append(e)
sortie["boite"] = [mini.tolist(), maxi.tolist()]

for a in g["animations"]:
    duree = max(float(lire(s["input"]).max()) for s in a["samplers"]); nb = max(2, round(duree * 12) + 1); t = np.linspace(0, duree, nb); pistes, bassin = {}, None
    for c in a["channels"]:
        nom = noeuds[c["target"]["node"]].get("name")
        if nom not in rang: continue
        s = a["samplers"][c["sampler"]]; x, v = lire(s["input"])[:, 0], lire(s["output"]).astype(float); ch = c["target"]["path"]
        if ch == "translation" and nom == "bassin": bassin = np.stack([np.interp(t, x, v[:, k]) for k in range(3)], 1)
        if ch != "rotation": continue
        for k in range(1, len(v)):
            if (v[k] * v[k - 1]).sum() < 0: v[k] = -v[k]
        r = np.stack([np.interp(t, x, v[:, k]) for k in range(4)], 1); r /= np.linalg.norm(r, axis=1, keepdims=True); fixe = np.abs(r - r[0]).max() < 2e-4
        pistes[rang[nom]] = ranger(np.round((r[:1] if fixe else r) * 32767).astype(np.int16).T)      # rangé par composante : se compresse mieux
    sortie["clips"][a["name"]] = {"d": round(duree, 4), "nb": nb, "r": pistes, "b": ranger(bassin.astype(np.float32)) if bassin is not None else None}

j = json.dumps(sortie, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
brut = struct.pack("<I", len(j)) + j + b"".join(morceaux); z = gzip.compress(brut, 9, mtime=0)
open(f"{dest}/coach.bin", "wb").write(z)
Image.open(relief).convert("RGB").resize((1024, 1024), Image.LANCZOS).save(f"{dest}/relief.webp", quality=82, method=6)
Image.open(ombre).convert("L").resize((512, 512), Image.LANCZOS).save(f"{dest}/ombre.webp", quality=80, method=6)
print(len(brut), "→", len(z), {f: os.path.getsize(f"{dest}/{f}") for f in ("coach.bin", "relief.webp", "ombre.webp")}, "triangles", sum(e["i"][1] // 3 for e in sortie["mailles"]))
