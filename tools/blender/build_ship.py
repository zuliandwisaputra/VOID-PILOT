"""
VOID PILOT — generator model pesawat untuk Blender (4.2+ / modul bpy 5.x).

Membangun pesawat tempur luar angkasa secara prosedural (dapat diulang):
badan "blended body" dengan dua nacelle mesin, kokpit kaca, sayap menyapu ke
belakang beraksen oranye, sirip ekor kembar, nozzle bersirip, dan detail kecil.
Lalu: UV otomatis, bake ambient occlusion (Cycles), export GLB.

Konvensi (sama dengan game): 1 unit = 1 meter, hidung menghadap -Z (glTF),
pusat di origin. Empty bernama engineL, engineR, navL, navR, navTail, beacon,
cockpit menandai titik pasang efek.

Jalankan (Blender terpasang):
  blender --background --python tools/blender/build_ship.py -- --out tools/blender/out/ship_raw.glb
Opsi:
  --preview DIR   render 4 sudut pandang (Cycles) untuk dicek
  --no-bake       lewati bake AO (lebih cepat saat mengutak-atik bentuk)
  --ao-size N     ukuran tekstur AO (default 1024)
Lalu kompres Draco + salin ke public/models/ship.glb:
  npm run ship
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

# ─────────────────────────────────────────────────────────────────────────────
# Argumen
# ─────────────────────────────────────────────────────────────────────────────

ARGS = {"out": "tools/blender/out/ship_raw.glb", "preview": None, "bake": True, "ao_size": 1024, "ao_samples": 96}
_argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
_i = 0
while _i < len(_argv):
    a = _argv[_i]
    if a == "--out":
        ARGS["out"] = _argv[_i + 1]
        _i += 1
    elif a == "--preview":
        ARGS["preview"] = _argv[_i + 1]
        _i += 1
    elif a == "--no-bake":
        ARGS["bake"] = False
    elif a == "--ao-size":
        ARGS["ao_size"] = int(_argv[_i + 1])
        _i += 1
    elif a == "--ao-samples":
        ARGS["ao_samples"] = int(_argv[_i + 1])
        _i += 1
    _i += 1

TAU = math.pi * 2


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(x, a, b):
    return max(a, min(b, x))


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def smax(a, b, k):
    """Maksimum halus (fillet) — menyatukan lobus badan tanpa sudut tajam."""
    h = max(k - abs(a - b), 0.0) / k
    return max(a, b) + h * h * k * 0.25


def smin(a, b, k):
    return -smax(-a, -b, k)


class Curve:
    """Interpolasi PCHIP (monoton, tanpa overshoot) untuk profil badan."""

    def __init__(self, pts):
        self.x = [p[0] for p in pts]
        self.y = [p[1] for p in pts]
        n = len(pts)
        h = [self.x[i + 1] - self.x[i] for i in range(n - 1)]
        d = [(self.y[i + 1] - self.y[i]) / h[i] for i in range(n - 1)]
        m = [0.0] * n
        if n == 2:
            m = [d[0], d[0]]
        else:
            m[0], m[-1] = d[0], d[-1]
            for i in range(1, n - 1):
                if d[i - 1] * d[i] <= 0:
                    m[i] = 0.0
                else:
                    w1 = 2 * h[i] + h[i - 1]
                    w2 = h[i] + 2 * h[i - 1]
                    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
        self.h, self.m = h, m

    def __call__(self, x):
        xs = self.x
        if x <= xs[0]:
            return self.y[0]
        if x >= xs[-1]:
            return self.y[-1]
        i = 0
        while xs[i + 1] < x:
            i += 1
        h = self.h[i]
        t = (x - xs[i]) / h
        t2, t3 = t * t, t * t * t
        return (
            (2 * t3 - 3 * t2 + 1) * self.y[i]
            + (t3 - 2 * t2 + t) * h * self.m[i]
            + (-2 * t3 + 3 * t2) * self.y[i + 1]
            + (t3 - t2) * h * self.m[i + 1]
        )


# ─────────────────────────────────────────────────────────────────────────────
# Material (urutan = indeks material di mesh)
# ─────────────────────────────────────────────────────────────────────────────

MATS = ["Hull", "HullMid", "HullDark", "Accent", "Glass", "NozzleMetal", "Intake", "EngineCore", "NavRed", "NavGreen", "NavWhite", "Glow"]
M = {n: i for i, n in enumerate(MATS)}
WHITE = (1.0, 1.0, 1.0, 1.0)


class Part:
    """Potongan mesh dalam koordinat game (x kanan, y atas, z belakang)."""

    def __init__(self, name, closed=True):
        self.name = name
        self.closed = closed
        self.v = []
        self.c = []
        self.f = []
        self.fm = []

    def add(self, p, col=WHITE):
        self.v.append(Vector(p))
        self.c.append(col)
        return len(self.v) - 1

    def ring(self, pts, col=WHITE):
        return [self.add(p, col) for p in pts]

    def face(self, idx, mat):
        self.f.append(tuple(idx))
        self.fm.append(mat)

    def loft(self, rings, mat, closed_ring=True, mat_fn=None):
        """Quad di antara cincin berurutan. Cincin CCW dilihat dari arah loft
        (lihat README) → normal menghadap keluar."""
        for k in range(len(rings) - 1):
            a, b = rings[k], rings[k + 1]
            n = len(a)
            for j in range(n if closed_ring else n - 1):
                j2 = (j + 1) % n
                m = mat_fn(k, j) if mat_fn else mat
                self.face((a[j], a[j2], b[j2], b[j]), m)

    def cap(self, ring, mat, forward, center=None):
        """Tutup cincin dengan kipas. forward=True: menghadap arah loft."""
        if center is None:
            c = Vector((0, 0, 0))
            for i in ring:
                c += self.v[i]
            c /= len(ring)
            center = self.add(c, self.c[ring[0]])
        n = len(ring)
        for j in range(n):
            a, b = ring[j], ring[(j + 1) % n]
            self.face((center, a, b) if forward else (center, b, a), mat)
        return center

    def transform(self, m4):
        for i, p in enumerate(self.v):
            self.v[i] = m4 @ p
        if m4.determinant() < 0:
            self.f = [tuple(reversed(f)) for f in self.f]
        return self

    def mirrored(self, name=None):
        p = Part(name or self.name + "_m", self.closed)
        p.v = [Vector((-q.x, q.y, q.z)) for q in self.v]
        p.c = list(self.c)
        p.f = [tuple(reversed(f)) for f in self.f]
        p.fm = list(self.fm)
        return p

    def signed_volume(self):
        vol = 0.0
        for f in self.f:
            p0 = self.v[f[0]]
            for i in range(1, len(f) - 1):
                vol += p0.dot(self.v[f[i]].cross(self.v[f[i + 1]])) / 6.0
        return vol

    def check(self):
        if not self.closed:
            return
        vol = self.signed_volume()
        if vol < 0:
            print(f"  · {self.name}: arah normal dibalik supaya menghadap keluar")
            self.f = [tuple(reversed(f)) for f in self.f]


PARTS = []


def keep(*parts):
    for p in parts:
        p.check()
        PARTS.append(p)


def lathe(part, profile, segs, mat, col_fn=None, mat_fn=None, cap_start=False, cap_end=False, phase=0.0):
    """Benda putar di sumbu Z. profile: [(r, z)], urut z naik (depan → belakang)."""
    rings = []
    for k, (r, z) in enumerate(profile):
        col = col_fn(z) if col_fn else WHITE
        pts = [(r * math.cos(phase + TAU * j / segs), r * math.sin(phase + TAU * j / segs), z) for j in range(segs)]
        rings.append(part.ring(pts, col))
    # Profil bisa berbalik arah z (bibir nozzle); orientasi diperbaiki oleh check().
    part.loft(rings, mat, mat_fn=mat_fn)
    if cap_start:
        part.cap(rings[0], mat, forward=False)
    if cap_end:
        part.cap(rings[-1], mat, forward=True)
    return rings


def box(part, center, size, mat, bevel=0.0):
    """Kotak (opsional dengan bevel sudut sederhana lewat chamfer 8 sisi per penampang)."""
    cx, cy, cz = center
    sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
    if bevel <= 0:
        rings = []
        for z in (cz - sz, cz + sz):
            rings.append(part.ring([(cx + sx, cy - sy, z), (cx + sx, cy + sy, z), (cx - sx, cy + sy, z), (cx - sx, cy - sy, z)]))
        part.loft(rings, mat)
        part.cap(rings[0], mat, forward=False)
        part.cap(rings[1], mat, forward=True)
        return
    b = min(bevel, sx * 0.9, sy * 0.9)
    prof = [(sx, -sy + b), (sx, sy - b), (sx - b, sy), (-sx + b, sy), (-sx, sy - b), (-sx, -sy + b), (-sx + b, -sy), (sx - b, -sy)]
    bz = min(bevel, sz * 0.9)
    rings = []
    for z, s in ((cz - sz, 1 - bz / max(sx, sy)), (cz - sz + bz, 1), (cz + sz - bz, 1), (cz + sz, 1 - bz / max(sx, sy))):
        rings.append(part.ring([(cx + x * s, cy + y * s, z) for x, y in prof]))
    part.loft(rings, mat)
    part.cap(rings[0], mat, forward=False)
    part.cap(rings[-1], mat, forward=True)


def tube(part, path, radius, mat, segs=6):
    """Pipa tipis menyusuri polyline (rangka kanopi, antena)."""
    rings = []
    n = len(path)
    for i, p in enumerate(path):
        p = Vector(p)
        t = (Vector(path[min(i + 1, n - 1)]) - Vector(path[max(i - 1, 0)])).normalized()
        ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        u = t.cross(ref).normalized()
        w = t.cross(u).normalized()
        rings.append(part.ring([p + (u * math.cos(TAU * j / segs) + w * math.sin(TAU * j / segs)) * radius for j in range(segs)]))
    part.loft(rings, mat)
    part.cap(rings[0], mat, forward=False)
    part.cap(rings[-1], mat, forward=True)


def airfoil(chord_pts, t):
    """Ketebalan NACA 00xx (tepi belakang tertutup) pada posisi chord c∈[0,1]."""
    out = []
    for c in chord_pts:
        yt = 5 * t * (0.2969 * math.sqrt(c) - 0.1260 * c - 0.3516 * c * c + 0.2843 * c**3 - 0.1036 * c**4)
        out.append(yt)
    return out


def chord_samples(n, breaks=()):
    """Sampel chord rapat di tepi depan (cosinus) + titik batas material."""
    cs = [0.5 * (1 - math.cos(math.pi * i / n)) for i in range(n + 1)]
    for b in breaks:
        cs.append(b)
    cs = sorted(set(round(c, 5) for c in cs))
    out = []
    for c in cs:
        if not out or c - out[-1] > 0.012 or c in breaks:
            out.append(c)
    if out[-1] != 1.0:
        out[-1] = 1.0
    return out


def wing_loft(part, stations, cs, mat_fn):
    """Loft sayap/sirip. stations: [(origin Vector LE, chord_dir Vector, thick_dir Vector, chord, t_ratio)].
    Cincin: LE → sisi atas → TE → sisi bawah → LE."""
    rings = []
    nc = len(cs)
    for le, cd, td, chord, tr in stations:
        yt = airfoil(cs, tr)
        top = [le + cd * (c * chord) + td * (yt[i] * chord) for i, c in enumerate(cs)]
        bot = [le + cd * (cs[i] * chord) - td * (yt[i] * chord) for i in range(nc - 2, 0, -1)]
        rings.append(part.ring(top + bot))
    ncs = nc

    def mf(k, j):
        # j < ncs-1: sisi atas, kolom chord j; selebihnya sisi bawah.
        if j < ncs - 1:
            return mat_fn(k, 0.5 * (cs[j] + cs[j + 1]), True)
        jb = j - (ncs - 1)
        ci = ncs - 1 - jb
        c0 = cs[ci]
        c1 = cs[ci - 1] if ci - 1 >= 0 else 0
        return mat_fn(k, 0.5 * (c0 + c1), False)

    part.loft(rings, M["Hull"], mat_fn=mf)
    part.cap(rings[0], mat_fn(0, 0.5, True), forward=False)
    part.cap(rings[-1], mat_fn(len(rings) - 2, 0.5, True), forward=True)
    return rings


# ─────────────────────────────────────────────────────────────────────────────
# Badan (blended body: fuselage + LERX + dua nacelle)
# ─────────────────────────────────────────────────────────────────────────────

XN = 1.72  # jarak sumbu mesin dari tengah
CYN = -0.12  # tinggi sumbu mesin
CYP = -0.06  # bidang LERX
TP = 0.08  # setengah tebal LERX
NOSE_Z = -8.62
TAIL_Z = 6.5

WF = Curve([(-8.75, 0.0), (-8.2, 0.17), (-7.2, 0.43), (-6.0, 0.66), (-4.8, 0.82), (-3.4, 0.94), (-2.0, 1.02), (-0.5, 1.06), (1.5, 1.04), (3.5, 0.9), (5.2, 0.68), (6.5, 0.5)])
FT = Curve([(-8.75, 0.0), (-8.2, 0.1), (-7.2, 0.26), (-6.0, 0.38), (-4.8, 0.45), (-3.4, 0.49), (-2.0, 0.6), (-0.8, 0.74), (1.5, 0.77), (3.5, 0.64), (5.2, 0.47), (6.5, 0.34)])
FB = Curve([(-8.75, 0.0), (-8.2, 0.09), (-7.2, 0.23), (-6.0, 0.35), (-4.8, 0.45), (-3.4, 0.53), (-2.0, 0.58), (-0.5, 0.6), (1.5, 0.6), (3.5, 0.52), (5.2, 0.42), (6.5, 0.34)])
CYF = Curve([(-8.75, -0.17), (-6.0, -0.07), (-3.0, 0.0), (6.5, 0.04)])
WP = Curve([(-6.6, 0.3), (-4.5, 0.9), (-3.0, 1.3), (-1.8, 1.8), (-1.0, 2.24), (0.0, 2.5), (1.0, 2.5), (6.5, 2.38)])
RN = Curve([(-2.0, 0.0), (-1.0, 0.42), (0.0, 0.76), (1.0, 0.87), (4.6, 0.9), (6.0, 0.88), (6.5, 0.86)])
NE = 2.0  # penampang nacelle bulat (cincin nozzle pas tanpa z-fighting)

NT = 64  # kolom per sisi atas/bawah


def body_top(x, z):
    ax = abs(x)
    wf, ft, cyf, wp, rn = WF(z), FT(z), CYF(z), WP(z), RN(z)
    v = -100.0
    if ax < wf:
        u = ax / wf
        v = cyf + ft * (1 - u**2.4)
    if ax < wp:
        u = ax / wp
        v = smax(v, CYP + TP * (1 - u * u), 0.16)
    d = abs(ax - XN)
    if rn > 1e-3 and d < rn:
        v = smax(v, CYN + rn * (1 - (d / rn) ** NE) ** (1 / NE), 0.22)
    return v


def body_bot(x, z):
    ax = abs(x)
    wf, fb, cyf, wp, rn = WF(z), FB(z), CYF(z), WP(z), RN(z)
    v = 100.0
    if ax < wf:
        u = ax / wf
        v = cyf - fb * (1 - u**2.2)
    if ax < wp:
        u = ax / wp
        v = smin(v, CYP - TP * (1 - u * u), 0.16)
    d = abs(ax - XN)
    if rn > 1e-3 and d < rn:
        v = smin(v, CYN - rn * (1 - (d / rn) ** NE) ** (1 / NE), 0.22)
    return v


def body_width(z):
    rn = RN(z)
    return max(WF(z), WP(z), XN + rn if rn > 1e-3 else 0.0)


def body_stations():
    zs = []
    z = NOSE_Z
    while z < TAIL_Z - 1e-6:
        zs.append(z)
        step = lerp(0.09, 0.2, smoothstep(-8.6, -6.5, z))
        if -2.2 < z < 0.6:
            step = 0.14
        z += step
    zs.append(TAIL_Z)
    # Batas wilayah material supaya tepinya lurus mengikuti grid.
    for b in (-8.25, -7.3, -5.35, 0.9, 2.2, 3.4, 4.3):
        zs.append(b)
    zs = sorted(zs)
    out = []
    for z in zs:
        if not out or z - out[-1] > 0.035:
            out.append(z)
    return out


def build_body():
    part = Part("body")
    zs = body_stations()
    cols = [math.cos(math.pi * i / NT) for i in range(NT + 1)]
    rings = []
    for z in zs:
        W = body_width(z)
        top = [(W * c, body_top(W * c * 0.99999, z), z) for c in cols]
        # Titik tepi: atas = bawah (tepi chine/sisi).
        top[0] = (W, body_top(W * 0.9999, z), z)
        top[-1] = (-W, top[0][1], z)
        bot = [(W * cols[i], body_bot(W * cols[i], z), z) for i in range(NT - 1, 0, -1)]
        rings.append(part.ring(top + bot))

    def mat_fn(k, j):
        zc = 0.5 * (zs[k] + zs[k + 1])
        if j < NT:
            i = j
            top = True
        else:
            i = NT - 1 - (j - NT)
            top = False
        xf = math.cos(math.pi * (i + 0.5) / NT)  # x / W
        W = body_width(zc)
        ax = abs(xf) * W
        if zc < -8.25:
            return M["HullDark"]  # ujung radome
        if top and -7.3 < zc < -5.35 and ax < 0.55 * WF(zc) + 0.05:
            return M["HullDark"]  # panel anti-silau di depan kaca
        if top and 1.3 < zc < 4.3 and (i == 3 or i == NT - 4):
            return M["Glow"]  # strip lampu cyan di sisi nacelle
        if top and 2.2 < zc < 4.3 and 1.3 < ax < 2.1:
            return M["HullMid"]  # panel servis di atas nacelle
        if not top and 1.0 < zc < 5.0 and ax < 0.28:
            return M["HullDark"]  # lunas bawah
        return M["Hull"]

    part.loft(rings, M["Hull"], mat_fn=mat_fn)
    # Ujung hidung: kipas ke titik runcing.
    tip = part.add((0, CYF(-8.75), -8.76))
    part.cap(rings[0], M["HullDark"], forward=False, center=tip)
    # Ekor: tutup tangga (atas↔bawah pada x yang sama) = sekat belakang gelap.
    last = rings[-1]
    n2 = len(last)
    for i in range(NT):
        t0, t1 = last[i], last[i + 1]
        b0 = last[0] if i == 0 else last[n2 - i]
        b1 = last[NT] if i + 1 == NT else last[n2 - (i + 1)]
        if i == 0:
            part.face((t0, t1, b1), M["HullDark"])
        elif i + 1 == NT:
            part.face((t0, t1, b0), M["HullDark"])
        else:
            part.face((t0, t1, b1, b0), M["HullDark"])
    keep(part)
    return part


# ─────────────────────────────────────────────────────────────────────────────
# Kanopi kokpit
# ─────────────────────────────────────────────────────────────────────────────

CW = Curve([(-5.5, 0.0), (-5.15, 0.24), (-4.5, 0.48), (-3.5, 0.6), (-2.6, 0.57), (-1.9, 0.44), (-1.45, 0.24), (-1.2, 0.04)])
CH = Curve([(-5.5, 0.0), (-5.15, 0.17), (-4.4, 0.5), (-3.4, 0.71), (-2.7, 0.7), (-2.0, 0.5), (-1.45, 0.25), (-1.2, 0.06)])
CANOPY_P = 2.4


def canopy_base(z):
    return CYF(z) + FT(z) - 0.1


def canopy_point(z, th, grow=0.0):
    w = CW(z) + grow
    h = CH(z) + grow
    c, s = math.cos(th), math.sin(th)
    x = w * math.copysign(abs(c) ** (2 / CANOPY_P), c)
    y = canopy_base(z) + h * abs(s) ** (2 / CANOPY_P)
    return (x, y, z)


def build_canopy():
    glass = Part("canopy")
    zs = [lerp(-5.42, -1.26, (1 - math.cos(math.pi * t / 34)) / 2) for t in range(35)]
    na = 28
    rings = []
    for z in zs:
        arc = [canopy_point(z, math.pi * j / na) for j in range(na + 1)]
        yb = canopy_base(z) - 0.06
        w = CW(z)
        bottom = [(-w * 0.5, yb, z), (w * 0.5, yb, z)]
        rings.append(glass.ring(arc + bottom))
    glass.loft(rings, M["Glass"])
    glass.cap(rings[0], M["Glass"], forward=False)
    glass.cap(rings[-1], M["Glass"], forward=True)
    keep(glass)

    # Rangka: busur kaca depan, busur belakang, dan rel bawah kiri-kanan.
    frame = Part("canopy_frame")
    for zb in (-4.32, -2.05):
        path = [canopy_point(zb, math.pi * j / 24, grow=0.012) for j in range(25)]
        tube(frame, path, 0.034, M["HullDark"], segs=6)
    sill = [canopy_point(z, 0.0, grow=0.01) for z in [lerp(-5.2, -1.4, t / 20) for t in range(21)]]
    sill = [(x, y + 0.02, z) for x, y, z in sill]
    tube(frame, sill, 0.03, M["HullDark"], segs=6)
    tube(frame, [(-x, y, z) for x, y, z in sill], 0.03, M["HullDark"], segs=6)
    keep(frame)


# ─────────────────────────────────────────────────────────────────────────────
# Sayap, sirip, pod
# ─────────────────────────────────────────────────────────────────────────────

WING_ROOT_X = 2.15
WING_TIP_X = 7.6
WING_ROOT_Y = -0.17
ANHEDRAL = math.radians(3.0)
WING_LE_ROOT_Z = -0.6  # tepi depan menyambung garis LERX
WING_SWEEP = 0.9  # tan(sapuan tepi depan) ≈ 42°
WING_TE_ROOT_Z = 5.4
WING_TE_TIP_Z = 5.55
STRIPE_S = 0.56  # pita oranye di tepi depan ujung sayap


def wing_at(s):
    x = lerp(WING_ROOT_X, WING_TIP_X, s)
    le_z = WING_LE_ROOT_Z + (x - WING_ROOT_X) * WING_SWEEP
    te_z = lerp(WING_TE_ROOT_Z, WING_TE_TIP_Z, s)
    y = WING_ROOT_Y - (x - WING_ROOT_X) * math.tan(ANHEDRAL)
    chord = te_z - le_z
    thick = lerp(0.32, 0.075, s) / chord
    return x, y, le_z, chord, thick


def build_wing():
    part = Part("wingR")
    ss = [0.0, 0.08, 0.18, 0.3, 0.45, STRIPE_S, 0.66, 0.78, 0.88, 0.95, 1.0]
    cs = chord_samples(22, breaks=(0.14, 0.3, 0.72, 0.8, 0.825))
    stations = []
    for s in ss:
        x, y, le_z, chord, tr = wing_at(s)
        stations.append((Vector((x, y, le_z)), Vector((0, 0, 1)), Vector((0, 1, 0)), chord, tr))

    def mat_fn(k, c, top):
        s0, s1 = ss[k], ss[min(k + 1, len(ss) - 1)]
        sc = 0.5 * (s0 + s1)
        if sc > STRIPE_S and c < 0.14:
            return M["Accent"]
        if top and 0.08 < sc < 0.45 and 0.3 < c < 0.72:
            return M["HullMid"]
        if 0.18 < sc < 0.95 and 0.8 < c < 0.825:
            return M["HullDark"]  # garis engsel elevon
        return M["Hull"]

    wing_loft(part, stations, cs, mat_fn)
    keep(part)

    # Pod ujung sayap dengan lensa lampu navigasi di depan.
    x, y, le_z, chord, _ = wing_at(1.0)
    pod = Part("wingtip_podR")
    prof = [(0.0, 3.86), (0.05, 3.9), (0.1, 3.98), (0.13, 4.12), (0.14, 4.4), (0.14, 5.35), (0.12, 5.6), (0.07, 5.75), (0.0, 5.8)]
    lathe(pod, [(r, z) for r, z in prof], 16, M["Hull"], mat_fn=lambda k, j: M["HullDark"] if k >= 6 else M["Hull"])
    pod.transform(Matrix.Translation((x + 0.03, y, 0)))
    keep(pod)
    lens = Part("navlensR")
    lathe(lens, [(0.0, 3.74), (0.06, 3.78), (0.09, 3.86), (0.095, 3.92)], 12, M["NavGreen"], cap_end=True)
    lens.transform(Matrix.Translation((x + 0.03, y, 0)))
    keep(lens)
    return (x + 0.03, y, 3.76)


def build_fin():
    """Sirip tegak kanan, miring 20° ke luar, di atas nacelle."""
    part = Part("finR")
    span = 2.5
    ss = [0.0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.86, 0.93, 1.0]
    cs = chord_samples(18, breaks=(0.7, 0.725))
    stations = []
    for s in ss:
        h = -0.3 + s * (span + 0.3)
        le_z = lerp(3.0, 5.05, smoothstep(0, 1, s) * 0.35 + s * 0.65)
        te_z = lerp(6.35, 6.15, s)
        chord = te_z - le_z
        tr = lerp(0.17, 0.06, s) / chord
        stations.append((Vector((0, h, le_z)), Vector((0, 0, 1)), Vector((1, 0, 0)), chord, tr))

    def mat_fn(k, c, top):
        sc = 0.5 * (ss[k] + ss[min(k + 1, len(ss) - 1)])
        if sc > 0.86:
            return M["Accent"]
        if 0.1 < sc < 0.86 and 0.7 < c < 0.725:
            return M["HullDark"]
        return M["Hull"]

    wing_loft(part, stations, cs, mat_fn)
    base_y = CYN + RN(4.5) - 0.18
    part.transform(Matrix.Translation((XN, base_y, 0)) @ Matrix.Rotation(math.radians(-20), 4, "Z"))
    keep(part)
    # Lampu strobo ekor di ujung belakang sirip kanan.
    tip_h = span
    tip = Matrix.Translation((XN, base_y, 0)) @ Matrix.Rotation(math.radians(-20), 4, "Z") @ Vector((0, tip_h + 0.04, 6.08))
    lens = Part("navTailLens")
    lathe(lens, [(0.0, -0.08), (0.05, -0.06), (0.06, 0.0), (0.05, 0.06), (0.0, 0.08)], 10, M["NavWhite"])
    lens.transform(Matrix.Translation(tip))
    keep(lens)
    return tuple(tip)


def build_ventral():
    part = Part("ventralR")
    ss = [0.0, 0.5, 1.0]
    cs = chord_samples(10)
    stations = []
    for s in ss:
        h = -0.2 + s * 1.0
        le_z = lerp(4.3, 5.4, s)
        te_z = lerp(6.2, 6.1, s)
        chord = te_z - le_z
        stations.append((Vector((0, -h, le_z)), Vector((0, 0, 1)), Vector((1, 0, 0)), chord, lerp(0.1, 0.05, s) / chord))
    wing_loft(part, stations, cs, lambda k, c, top: M["HullDark"] if k == 1 and c < 0.2 else M["Hull"])
    part.transform(Matrix.Translation((XN + 0.35, CYN - RN(5.2) + 0.2, 0)) @ Matrix.Rotation(math.radians(30), 4, "Z"))
    keep(part)


def build_sensor_pod():
    """Pod sensor sains di bawah sayap (misi pengumpul data, bukan senjata)."""
    x, y, le_z, chord, tr = wing_at(0.43)
    py = y - 0.62
    pod = Part("sensor_podR")
    prof = [(0.0, 1.35), (0.07, 1.38), (0.12, 1.46), (0.155, 1.6), (0.17, 1.8), (0.17, 3.8), (0.15, 4.15), (0.1, 4.4), (0.0, 4.5)]
    lathe(
        pod,
        prof,
        18,
        M["Hull"],
        mat_fn=lambda k, j: M["Glass"] if k <= 2 else (M["HullDark"] if k >= 6 else M["Hull"]),
    )
    pod.transform(Matrix.Translation((x, py, 0)))
    keep(pod)
    ring = Part("sensor_ringR")
    lathe(ring, [(0.172, 2.0), (0.185, 2.02), (0.185, 2.14), (0.172, 2.16)], 18, M["Accent"], cap_start=True, cap_end=True)
    ring.transform(Matrix.Translation((x, py, 0)))
    keep(ring)
    pylon = Part("pylonR")
    box(pylon, (x, py + 0.36, 2.9), (0.07, 0.5, 1.5), M["HullDark"], bevel=0.02)
    keep(pylon)


# ─────────────────────────────────────────────────────────────────────────────
# Mesin: intake, nozzle bersirip, inti bercahaya
# ─────────────────────────────────────────────────────────────────────────────

NOZZLE_EXIT_Z = 7.62


NOZZLE_BASE = (0.31, 0.285, 0.26)  # linear ≈ #9A928A


def heat_color(z):
    """Warna logam nozzle (disimpan sebagai warna vertex, dipakai langsung sebagai
    base color): titanium → emas → ungu → biru karena panas di ujung."""
    t = smoothstep(6.6, 7.62, z)
    gold = (1.0, 0.78, 0.5)
    purple = (0.62, 0.45, 0.78)
    blue = (0.38, 0.48, 0.85)
    if t < 0.5:
        a, b, u = (1.0, 1.0, 1.0), gold, t / 0.5
    elif t < 0.8:
        a, b, u = gold, purple, (t - 0.5) / 0.3
    else:
        a, b, u = purple, blue, (t - 0.8) / 0.2
    return tuple(NOZZLE_BASE[i] * lerp(a[i], b[i], u) for i in range(3)) + (1.0,)


def build_nozzle():
    """Satu nozzle di sumbu (0,0); dipindah ke (±XN, CYN)."""
    parts = []
    shroud = Part("nozzle_shroud")
    # (r, z): luar dari depan ke belakang, lalu bibir & dinding dalam kembali ke depan.
    prof = [
        (0.84, 5.9),
        (0.905, 5.98),
        (0.905, 6.26),
        (0.85, 6.32),
        (0.845, 6.7),
        (0.82, 7.05),
        (0.79, 7.3),
        (0.765, 7.36),
        (0.72, 7.34),
        (0.7, 7.1),
        (0.69, 6.75),
        (0.68, 6.6),
    ]

    def shroud_mat(k, j):
        z0 = prof[k][1]
        z1 = prof[k + 1][1]
        if 5.97 < 0.5 * (z0 + z1) < 6.27 and k in (1,):
            return M["Accent"]
        if k >= 7:
            return M["HullDark"]
        return M["NozzleMetal"]

    lathe(shroud, prof, 48, M["NozzleMetal"], col_fn=heat_color, mat_fn=shroud_mat, cap_start=True, cap_end=True)
    parts.append(shroud)

    # Sirip nozzle (petal) — 16 lempeng melengkung dengan celah.
    petals = Part("nozzle_petals")
    n = 16
    for p in range(n):
        a0 = TAU * (p + 0.06) / n
        a1 = TAU * (p + 0.94) / n
        seg = 4
        rings = []
        for z, r in ((7.18, 0.79), (7.42, 0.775), (7.62, 0.755)):
            col = heat_color(z)
            outer = [(r * math.cos(lerp(a0, a1, s / seg)), r * math.sin(lerp(a0, a1, s / seg)), z) for s in range(seg + 1)]
            ri = r - 0.035
            inner = [(ri * math.cos(lerp(a0, a1, s / seg)), ri * math.sin(lerp(a0, a1, s / seg)), z) for s in range(seg, -1, -1)]
            rings.append(petals.ring(outer + inner, col))
        petals.loft(rings, M["NozzleMetal"])
        petals.cap(rings[0], M["NozzleMetal"], forward=False)
        petals.cap(rings[-1], M["NozzleMetal"], forward=True)
    parts.append(petals)

    # Inti bercahaya (menghadap belakang) — warnanya diatur game sesuai daya dorong.
    core = Part("engine_core", closed=False)
    ring = core.ring([(0.69 * math.cos(TAU * j / 40), 0.69 * math.sin(TAU * j / 40), 6.66) for j in range(40)])
    core.cap(ring, M["EngineCore"], forward=True)
    parts.append(core)

    # Kerucut tengah (tail cone) gelap di depan inti.
    plug = Part("nozzle_plug")
    lathe(plug, [(0.0, 6.55), (0.27, 6.62), (0.26, 6.8), (0.17, 7.0), (0.06, 7.16), (0.0, 7.2)], 24, M["HullDark"])
    parts.append(plug)

    # Penyangga radial antara kerucut & dinding (flame holder).
    struts = Part("nozzle_struts")
    for p in range(6):
        a = TAU * p / 6 + 0.26
        c, s = math.cos(a), math.sin(a)
        r0, r1 = 0.22, 0.69
        w = 0.025
        nx, ny = -s * w, c * w
        rings = []
        for z in (6.67, 6.74):
            rings.append(struts.ring([(c * r0 + nx, s * r0 + ny, z), (c * r1 + nx, s * r1 + ny, z), (c * r1 - nx, s * r1 - ny, z), (c * r0 - nx, s * r0 - ny, z)]))
        struts.loft(rings, M["HullDark"])
        struts.cap(rings[0], M["HullDark"], forward=False)
        struts.cap(rings[1], M["HullDark"], forward=True)
    parts.append(struts)
    return parts


def build_intake():
    """Intake mesin di bawah LERX: saluran persegi membulat, mulut hitam menjorok."""
    part = Part("intakeR")

    def rrect(cx, cy, hw, hh, r, z, n=5):
        pts = []
        corners = [(cx + hw - r, cy + hh - r, 0), (cx - hw + r, cy + hh - r, 1), (cx - hw + r, cy - hh + r, 2), (cx + hw - r, cy - hh + r, 3)]
        for ccx, ccy, q in corners:
            for i in range(n + 1):
                a = q * math.pi / 2 + (math.pi / 2) * i / n
                pts.append((ccx + r * math.cos(a), ccy + r * math.sin(a), z))
        return pts

    stations = [(-1.78, 1.5, -0.3, 0.32, 0.26), (-1.3, 1.56, -0.3, 0.36, 0.29), (-0.4, 1.64, -0.26, 0.4, 0.34), (0.6, 1.72, -0.2, 0.42, 0.4)]
    rings = [part.ring(rrect(cx, cy, hw, hh, 0.13, z)) for z, cx, cy, hw, hh in stations]
    part.loft(rings, M["Hull"])
    part.cap(rings[-1], M["Hull"], forward=True)
    # Mulut: bibir miring ke dalam lalu muka hitam yang menjorok 0,3 m.
    z0, cx, cy, hw, hh = stations[0]
    inner = part.ring(rrect(cx, cy, hw - 0.06, hh - 0.06, 0.08, z0 + 0.3))
    part.loft([inner, rings[0]], M["HullDark"])
    c = part.add((cx, cy, z0 + 0.3))
    part.cap(inner, M["Intake"], forward=False, center=c)
    keep(part)


# ─────────────────────────────────────────────────────────────────────────────
# Detail kecil
# ─────────────────────────────────────────────────────────────────────────────


def build_details():
    # Tabung pitot di ujung hidung.
    pitot = Part("pitot")
    lathe(pitot, [(0.0, -9.45), (0.012, -9.4), (0.018, -9.1), (0.024, -8.85), (0.05, -8.66)], 8, M["HullDark"], cap_end=True)
    pitot.transform(Matrix.Translation((0, CYF(-8.75), 0)))
    keep(pitot)

    # Sensor optik di dagu (kubah kaca).
    chin = Part("chin_sensor")
    zc = -5.7
    yb = CYF(zc) - FB(zc)
    prof = [(0.0, -0.2), (0.11, -0.17), (0.17, -0.09), (0.19, 0.0), (0.17, 0.09), (0.11, 0.17), (0.0, 0.2)]
    lathe(chin, prof, 20, M["Glass"])
    chin.transform(Matrix.Translation((0, yb + 0.02, zc)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
    keep(chin)
    housing = Part("chin_housing")
    box(housing, (0, yb + 0.06, zc - 0.05), (0.42, 0.14, 0.62), M["HullDark"], bevel=0.04)
    keep(housing)

    # Antena bilah di punggung & perut.
    for name, y0, z0, h, flip in (("antenna_top", None, 1.9, 0.34, 1), ("antenna_bottom", None, -0.6, 0.26, -1)):
        ant = Part(name)
        base = (CYF(z0) + FT(z0) - 0.04) if flip > 0 else (CYF(z0) - FB(z0) + 0.04)
        ss = [0.0, 1.0]
        cs = chord_samples(6)
        st = []
        for s in ss:
            le = z0 + s * 0.32
            chord = lerp(0.55, 0.18, s)
            st.append((Vector((0, base + flip * s * h, le)), Vector((0, 0, 1)), Vector((1, 0, 0)), chord, lerp(0.09, 0.12, s)))
        wing_loft(ant, st, cs, lambda k, c, top: M["HullDark"])
        keep(ant)

    # Blok pendorong RCS di sisi hidung (dua lubang gelap).
    for zc in (-6.25,):
        w = WF(zc)
        y = CYF(zc) + 0.02
        rcs = Part("rcsR")
        box(rcs, (w - 0.02, y, zc), (0.12, 0.16, 0.34), M["HullDark"], bevel=0.025)
        keep(rcs)
        holes = Part("rcs_holesR")
        for dz in (-0.07, 0.07):
            box(holes, (w + 0.045, y, zc + dz), (0.012, 0.07, 0.07), M["Intake"])
        keep(holes)

    # Ekor tengah (stinger) di antara dua mesin.
    sting = Part("stinger")
    rings = []
    for z, w, h in ((6.3, 0.48, 0.3), (6.7, 0.4, 0.24), (7.05, 0.28, 0.16), (7.3, 0.14, 0.08)):
        cy = CYF(6.5) + 0.02
        rings.append(sting.ring([(w * math.cos(TAU * j / 20), cy + h * math.sin(TAU * j / 20), z) for j in range(20)]))
    sting.loft(rings, M["Hull"], mat_fn=lambda k, j: M["HullDark"] if k == 2 else M["Hull"])
    sting.cap(rings[0], M["Hull"], forward=False)
    sting.cap(rings[-1], M["HullDark"], forward=True)
    keep(sting)

    # Lampu beacon merah di perut.
    zc = 1.2
    yb = CYF(zc) - FB(zc)
    beacon = Part("beacon_lens")
    lathe(beacon, [(0.0, -0.09), (0.07, -0.07), (0.09, 0.0), (0.07, 0.07), (0.0, 0.09)], 12, M["NavRed"])
    beacon.transform(Matrix.Translation((0, yb - 0.02, zc)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
    keep(beacon)
    return (0, yb - 0.08, zc)


# ─────────────────────────────────────────────────────────────────────────────
# Rakit semuanya
# ─────────────────────────────────────────────────────────────────────────────


def build_all():
    build_body()
    build_canopy()
    nav_r = build_wing()
    nav_tail = build_fin()
    build_ventral()
    build_sensor_pod()
    build_intake()
    beacon = build_details()

    # Nozzle kanan & kiri.
    for p in build_nozzle():
        p.transform(Matrix.Translation((XN, CYN, 0)))
        keep(p)

    # Cermin semua bagian sisi kanan (nama berakhiran R) ke kiri.
    mirrored = []
    for p in list(PARTS):
        if p.name.endswith("R") or p.name.startswith("nozzle") or p.name == "engine_core":
            m = p.mirrored(p.name[:-1] + "L" if p.name.endswith("R") else p.name + "_L")
            if m.name == "navlensL":
                m.fm = [M["NavRed"] for _ in m.fm]  # lampu kiri merah
            mirrored.append(m)
    for m in mirrored:
        m.check() if m.closed else None
        PARTS.append(m)

    anchors = {
        "engineL": (-XN, CYN, NOZZLE_EXIT_Z - 0.06),
        "engineR": (XN, CYN, NOZZLE_EXIT_Z - 0.06),
        "navL": (-nav_r[0], nav_r[1], nav_r[2]),
        "navR": nav_r,
        "navTail": nav_tail,
        "beacon": beacon,
        "cockpit": (0, 0.95, -3.0),
    }
    return anchors


# ─────────────────────────────────────────────────────────────────────────────
# Blender: material, objek, bake, export, preview
# ─────────────────────────────────────────────────────────────────────────────

G2B = Matrix.Rotation(math.radians(90), 4, "X")  # game (y atas, z belakang) → Blender (z atas, -y belakang)


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def make_materials():
    specs = {
        "Hull": dict(base=srgb("#BCC3CC"), metal=0.42, rough=0.38, coat=0.35, coat_rough=0.24),
        "HullMid": dict(base=srgb("#7D858F"), metal=0.5, rough=0.42, coat=0.3, coat_rough=0.26),
        "HullDark": dict(base=srgb("#262B33"), metal=0.55, rough=0.46),
        "Accent": dict(base=srgb("#FF8A2A"), metal=0.25, rough=0.36, emit=srgb("#FF8A2A"), emit_s=0.06, coat=0.4, coat_rough=0.25),
        "Glass": dict(base=srgb("#070D16"), metal=0.2, rough=0.07, coat=1.0, coat_rough=0.06, emit=srgb("#0C4660"), emit_s=0.22),
        "NozzleMetal": dict(base=(1, 1, 1), metal=1.0, rough=0.3, vcol=True),
        "Intake": dict(base=(0.004, 0.004, 0.005), metal=0.3, rough=0.75),
        "EngineCore": dict(base=(0, 0, 0), metal=0, rough=1, emit=srgb("#2AD4FF"), emit_s=6.0),
        "NavRed": dict(base=(0.3, 0.01, 0.01), metal=0, rough=0.2, emit=(1.0, 0.05, 0.03), emit_s=4.0),
        "NavGreen": dict(base=(0.01, 0.3, 0.05), metal=0, rough=0.2, emit=(0.06, 1.0, 0.25), emit_s=4.0),
        "NavWhite": dict(base=(0.5, 0.5, 0.5), metal=0, rough=0.2, emit=(1, 1, 1), emit_s=4.0),
        "Glow": dict(base=(0.0, 0.05, 0.08), metal=0, rough=0.4, emit=srgb("#2AD4FF"), emit_s=2.4),
    }
    mats = []
    for name in MATS:
        sp = specs[name]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.use_backface_culling = True  # glTF: satu sisi
        nt = m.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*sp["base"], 1)
        bsdf.inputs["Metallic"].default_value = sp["metal"]
        bsdf.inputs["Roughness"].default_value = sp["rough"]
        if "coat" in sp:
            bsdf.inputs["Coat Weight"].default_value = sp["coat"]
            bsdf.inputs["Coat Roughness"].default_value = sp["coat_rough"]
        if "emit" in sp:
            bsdf.inputs["Emission Color"].default_value = (*sp["emit"], 1)
            bsdf.inputs["Emission Strength"].default_value = sp["emit_s"]
        if sp.get("vcol"):
            # Warna vertex langsung ke Base Color → glTF COLOR_0.
            attr = nt.nodes.new("ShaderNodeVertexColor")
            attr.layer_name = "Col"
            nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
        mats.append(m)
    return mats


def parts_to_object(name, parts, mats):
    verts, faces, fmat, cols = [], [], [], []
    for p in parts:
        off = len(verts)
        verts.extend(G2B @ v for v in p.v)
        cols.extend(p.c)
        faces.extend(tuple(i + off for i in f) for f in p.f)
        fmat.extend(p.fm)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", fmat)
    ca = me.color_attributes.new("Col", "BYTE_COLOR", "POINT")
    for i, c in enumerate(cols):
        ca.data[i].color = c
    me.color_attributes.active_color = ca
    n_before = len(me.polygons)
    me.validate(clean_customdata=False)
    if len(me.polygons) != n_before:
        print(f"  [!] validate menghapus {n_before - len(me.polygons)} poligon rusak")
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(34))
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def triangle_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def bake_ao(ob, mats, size, samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    scene.world.light_settings.distance = 1.6
    # UV otomatis untuk atlas AO.
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.6, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")

    img = bpy.data.images.new("ShipAO", size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    nodes_by_mat = {}
    for m in mats:
        nt = m.node_tree
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.interpolation = "Linear"
        nt.nodes.active = tex
        nodes_by_mat[m.name] = tex
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = True
    bpy.ops.object.bake(type="AO")
    out_dir = os.path.dirname(os.path.abspath(ARGS["out"]))
    path = os.path.join(out_dir, "ship_ao.png")
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()

    # glTF: sambungkan AO sebagai occlusion lewat grup "glTF Material Output".
    grp = bpy.data.node_groups.get("glTF Material Output")
    if grp is None:
        grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        grp.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    for m in mats:
        nt = m.node_tree
        tex = nodes_by_mat[m.name]
        if m.name in ("EngineCore", "NavRed", "NavGreen", "NavWhite", "Glow", "Glass"):
            nt.nodes.remove(tex)
            continue
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(tex.outputs["Color"], sep.inputs["Color"])
        g = nt.nodes.new("ShaderNodeGroup")
        g.node_tree = grp
        nt.links.new(sep.outputs["Red"], g.inputs["Occlusion"])
    return path


def make_empty(name, p):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "PLAIN_AXES"
    e.empty_display_size = 0.3
    e.location = G2B @ Vector(p)
    bpy.context.scene.collection.objects.link(e)
    return e


def export_glb(objs, path):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_vertex_color="MATERIAL",
        export_image_format="JPEG",
        export_image_quality=82,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )


def render_previews(out_dir, ship):
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    try:
        scene.cycles.use_denoising = True
    except Exception:
        pass
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.view_settings.view_transform = "AgX"
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.012, 0.016, 0.026, 1)
    bg.inputs["Strength"].default_value = 1.0

    def light(name, kind, energy, rot, color=(1, 1, 1), size=None):
        ld = bpy.data.lights.new(name, kind)
        ld.energy = energy
        ld.color = color
        if size is not None:
            ld.angle = size
        lo = bpy.data.objects.new(name, ld)
        lo.rotation_euler = rot
        scene.collection.objects.link(lo)
        return lo

    light("key", "SUN", 4.2, (math.radians(50), math.radians(-25), math.radians(-35)), (1.0, 0.86, 0.7), math.radians(2))
    light("rim", "SUN", 2.4, (math.radians(-60), math.radians(30), math.radians(160)), (0.55, 0.75, 1.0), math.radians(4))
    light("fill", "SUN", 0.5, (math.radians(140), 0, 0), (0.6, 0.7, 1.0), math.radians(20))

    cam_d = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    target = G2B @ Vector((0, 0, 0.4))
    views = {
        "front34": (Vector((-17, 8.5, -20)), 40),
        "chase": (Vector((0, 7.5, 28)), 40),
        "side": (Vector((-30, 1.2, 0.2)), 32),
        "top": (Vector((0.01, 32, 5.0)), 34),
        "rear34": (Vector((15, 4.5, 21)), 38),
        "below": (Vector((-13, -11, -15)), 38),
    }
    for name, (pos, lens_mm) in views.items():
        p = G2B @ pos
        cam.location = p
        d = (target - p).normalized()
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        cam_d.lens = lens_mm
        scene.render.filepath = os.path.join(out_dir, f"{name}.png")
        bpy.ops.render.render(write_still=True)
        print("  preview:", scene.render.filepath)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    anchors = build_all()
    mats = make_materials()
    ship = parts_to_object("ShipHull", PARTS, mats)
    tris = triangle_count(ship)
    print(f"Segitiga: {tris}  (batas 60.000)  bagian: {len(PARTS)}")
    if tris > 60000:
        raise SystemExit("Terlalu banyak segitiga!")
    empties = [make_empty(n, p) for n, p in anchors.items()]
    if ARGS["bake"]:
        print("Bake AO…")
        path = bake_ao(ship, mats, ARGS["ao_size"], ARGS["ao_samples"])
        print("  AO:", path)
    export_glb([ship, *empties], ARGS["out"])
    print("GLB:", os.path.abspath(ARGS["out"]))
    if ARGS["preview"]:
        render_previews(ARGS["preview"], ship)


main()
