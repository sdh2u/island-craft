"""Exact mirror of src/world/terrainMath.js for Blender 4.5 terrain generation.
Smooth Quintic C2 FBM + Gaussian slope envelopes for open sunlit valley & winding dirt road.
Strictly zero high-frequency realistic noise!

Blender coords: North = +Y, South = -Y, East = +X, Up = +Z.
When exported via glTF (+Y Up): (x_three, y_three, z_three) = (x_b, z_b, -y_b).
"""
import math

WORLD_HALF_SIZE = 180.0
SEA_LEVEL = 0.0
POND_LEVEL = 7.2
POND_CENTER = (18.0, -8.0, 16.5, 6.8)  # (x, yB, rx, ry)

CLEAR_PADS = (
    (-22.0, 22.0, 6.0),
    (-30.5, 25.5, 6.8),
    (-39.0, 20.5, 5.8),
    (-14.5, 28.0, 5.8),
    (-46.0, 29.0, 6.2),
    (-25.5, 29.5, 4.5),
    (18.0, 20.0, 5.8),
    (25.5, 15.0, 5.5),
    (36.0, 16.0, 6.2),
)


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def quintic(t):
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def gauss2(dx, dy, sx, sy):
    ux = dx / sx
    uy = dy / sy
    return math.exp(-(ux * ux + uy * uy))


def _hash2(ix, iy):
    s = math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123
    return s - math.floor(s)


def value_noise(x, y):
    ix = math.floor(x)
    iy = math.floor(y)
    fx = x - ix
    fy = y - iy
    ux = quintic(fx)
    uy = quintic(fy)
    a = _hash2(ix, iy)
    b = _hash2(ix + 1, iy)
    c = _hash2(ix, iy + 1)
    d = _hash2(ix + 1, iy + 1)
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy


def fbm(x, y, octaves=3):
    val = 0.0
    amp = 0.5
    freq = 1.0
    norm = 0.0
    for _ in range(octaves):
        val += value_noise(x * freq, y * freq) * amp
        norm += amp
        amp *= 0.48
        freq *= 1.98
    return val / norm


def get_path_weight(x, y_b):
    gentle_wobble = (fbm(x * 0.022 + 1.3, y_b * 0.022 - 2.1, 2) - 0.5) * 1.15

    main_center = (
        math.sin((y_b + 50.0) * 0.052) * 8.2
        + math.sin((y_b + 22.0) * 0.024) * 3.8
        - smoothstep(-26.0, 26.0, y_b) * 18.5
        + gentle_wobble
    )
    d_main = abs(x - main_center)
    width_main = 1.85 + smoothstep(-58.0, -34.0, y_b) * 0.35
    g_main = math.exp(-((d_main / width_main) ** 2.0))
    main_extent = smoothstep(-88.0, -74.0, y_b) * (1.0 - smoothstep(23.0, 34.0, y_b))
    w_main = smoothstep(0.18, 0.72, g_main) * main_extent

    t = clamp((x - 1.0) / 35.0, 0.0, 1.0)
    branch_y = -18.0 + t * 33.0 - math.sin(t * math.pi) * 5.0 + gentle_wobble * 0.7
    d_branch = abs(y_b - branch_y)
    g_branch = math.exp(-((d_branch / 1.55) ** 2.0))
    branch_extent = smoothstep(-1.0, 4.0, x) * (1.0 - smoothstep(32.0, 37.5, x))
    w_branch = smoothstep(0.20, 0.74, g_branch) * branch_extent

    return max(w_main, w_branch * 0.90)


def sample_terrain(x, y_b):
    n_macro = fbm(x * 0.0082 + 3.1, y_b * 0.0082 + 7.4, 3)
    n_gentle = fbm(x * 0.0185 - 4.7, y_b * 0.0185 + 2.3, 2)

    rx = x / 142.0
    ry = (y_b - 14.0) / 144.0
    radial = math.hypot(rx, ry) + (n_macro - 0.5) * 0.12
    island_mask = 1.0 - smoothstep(0.68, 1.02, radial)

    z = -5.8 + island_mask * (15.2 + (n_macro - 0.5) * 4.4 + (n_gentle - 0.5) * 1.6)

    z -= 3.1 * gauss2(x - 1.0, y_b + 4.0, 68.0, 38.0)
    z += 3.5 * gauss2(x, y_b + 56.0, 62.0, 25.0)
    z += 3.2 * gauss2(x + 76.0, y_b + 10.0, 36.0, 48.0)
    z += 3.0 * gauss2(x - 82.0, y_b + 12.0, 38.0, 48.0)

    vil_pad = gauss2(x + 28.0, y_b - 24.0, 22.0, 16.0)
    z = z * (1.0 - vil_pad * 0.65) + 11.4 * (vil_pad * 0.65)

    wm_pad = gauss2(x - 36.0, y_b - 16.0, 15.0, 14.0)
    z = z * (1.0 - wm_pad * 0.72) + 13.6 * (wm_pad * 0.72)

    treeline_berms = (
        5.4 * gauss2(x + 68.0, y_b - 76.0, 48.0, 22.0)
        + 5.0 * gauss2(x - 72.0, y_b - 74.0, 50.0, 22.0)
        + 2.8 * gauss2(x, y_b - 72.0, 58.0, 20.0)
    )
    z += treeline_berms * (0.88 + n_macro * 0.24) * smoothstep(0.12, 0.55, island_mask)

    cove_factor = gauss2(x - 2.0, y_b + 96.0, 38.0, 28.0) * smoothstep(-64.0, -86.0, y_b)
    beach_target = -1.4 + smoothstep(-110.0, -74.0, y_b) * 5.4
    z = z * (1.0 - cove_factor * 0.88) + beach_target * (cove_factor * 0.88)

    d_isle_a = math.hypot((x - 66.0) / 18.0, (y_b + 128.0) / 14.0)
    if d_isle_a < 1.2:
        h_a = -2.0 + (max(0.0, 1.0 - d_isle_a) ** 1.15) * (10.5 + n_gentle * 2.4)
        if h_a > z:
            z = h_a
    d_isle_b = math.hypot((x + 76.0) / 22.0, (y_b + 122.0) / 16.0)
    if d_isle_b < 1.2:
        h_b = -2.0 + (max(0.0, 1.0 - d_isle_b) ** 1.2) * (13.0 + n_gentle * 2.8)
        if h_b > z:
            z = h_b

    px, py, prx, pry = POND_CENTER
    p_dist = math.hypot((x - px) / prx, (y_b - py) / pry)
    is_pond = False
    if p_dist < 1.32:
        dip = 1.0 - smoothstep(0.42, 1.28, p_dist)
        z = z * (1.0 - dip) + 5.4 * dip
        if p_dist < 1.02 and z < POND_LEVEL + 0.05:
            is_pond = True

    path_w = get_path_weight(x, y_b) if (z > SEA_LEVEL + 2.4 and not is_pond) else 0.0
    beach_w = clamp(smoothstep(3.4, 0.2, z) * (1.0 - smoothstep(-1.8, -4.5, z)), 0.0, 1.0)
    cliff_w = clamp(
        smoothstep(4.2, 10.5, z) * smoothstep(-60.0, -90.0, y_b) * (1.0 - cove_factor * 0.72),
        0.0,
        1.0,
    )
    snow_w = clamp(smoothstep(46.0, 58.0, z + (n_gentle - 0.5) * 7.0), 0.0, 1.0)

    grass_mask = (
        smoothstep(3.2, 5.2, z)
        * (1.0 - smoothstep(23.5, 31.0, z))
        * (1.0 - smoothstep(0.24, 0.62, path_w))
        * (1.0 - smoothstep(0.18, 0.45, beach_w))
        * (1.0 - smoothstep(0.25, 0.6, cliff_w))
    )
    if p_dist < 1.24:
        grass_mask *= smoothstep(0.98, 1.22, p_dist)
    if is_pond or z < SEA_LEVEL + 1.5:
        grass_mask = 0.0
    for cx, cy, cr in CLEAR_PADS:
        pd = math.hypot(x - cx, y_b - cy)
        if pd < cr:
            grass_mask *= smoothstep(cr * 0.65, cr, pd)

    return {
        "height": z,
        "path_weight": path_w,
        "beach_weight": beach_w,
        "cliff_weight": cliff_w,
        "snow_weight": snow_w,
        "grass_mask": clamp(grass_mask, 0.0, 1.0),
        "is_pond": is_pond,
        "is_ocean": z < SEA_LEVEL,
    }


def get_height(x, y_b):
    return sample_terrain(x, y_b)["height"]
