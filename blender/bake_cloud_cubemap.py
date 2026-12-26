"""Offline Blender 4.5 Cubemap Baker for Airy, Naturally Proportioned 4-Hard-Band Ghibli Cumulus Clouds.

Calibrated for open, natural Studio Ghibli summer sky proportions:
  - Much smaller, graceful distant cumulus scale (~40-50% smaller than cramped wall-clouds) leaving
    ~60-65% open cerulean sky above & around the mountain peaks.
  - Multi-scale organic cauliflower puffs + wind-sheared trailing wisps + fine voxel detail with light
    smoothing so clouds look crisp and hand-painted (NEVER giant smooth balloons/marshmallows!).
  - Strictly convex outward 3D cumulus puff inflation + balanced radial/surface normals -> crisp 4-band
    cel shading with zero ugly grey concave dimples.
  - Tastefully spaced 360-deg formations designed to drift continuously around the sky without seams.
"""
import math
import os
import random
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
SKY_DIR = os.path.join(PROJECT_DIR, "assets", "sky")
PREVIEWS_DIR = os.path.join(SCRIPT_DIR, "previews")
os.makedirs(SKY_DIR, exist_ok=True)
os.makedirs(PREVIEWS_DIR, exist_ok=True)

FACE_RES = 1024


def hex_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    def to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (to_lin(r), to_lin(g), to_lin(b), alpha)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    return scene


def hash3(ix, iy, iz):
    v = math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123
    return v - math.floor(v)


def quintic(t):
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def value_noise_3d(x, y, z):
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z)
    fx, fy, fz = quintic(x - ix), quintic(y - iy), quintic(z - iz)
    c000 = hash3(ix, iy, iz)
    c100 = hash3(ix + 1, iy, iz)
    c010 = hash3(ix, iy + 1, iz)
    c110 = hash3(ix + 1, iy + 1, iz)
    c001 = hash3(ix, iy, iz + 1)
    c101 = hash3(ix + 1, iy, iz + 1)
    c011 = hash3(ix, iy + 1, iz + 1)
    c111 = hash3(ix + 1, iy + 1, iz + 1)
    x00 = c000 + (c100 - c000) * fx
    x10 = c010 + (c110 - c010) * fx
    x01 = c001 + (c101 - c001) * fx
    x11 = c011 + (c111 - c011) * fx
    y0 = x00 + (x10 - x00) * fy
    y1 = x01 + (x11 - x01) * fy
    return y0 + (y1 - y0) * fz


def convex_billow_3d(p):
    """3-octave strictly CONVEX outward cumulus cauliflower inflation (0..1) — crisp puffs, zero dark dimples!"""
    n1 = value_noise_3d(p.x * 0.036 + 1.3, p.y * 0.036 - 2.1, p.z * 0.036 + 0.7)
    n2 = value_noise_3d(p.x * 0.078 - 3.7, p.y * 0.078 + 2.9, p.z * 0.078 - 1.4)
    n3 = value_noise_3d(p.x * 0.145 + 5.1, p.y * 0.145 - 4.3, p.z * 0.145 + 2.2)
    b1 = 1.0 - abs(n1 * 2.0 - 1.0)
    b2 = 1.0 - abs(n2 * 2.0 - 1.0)
    b3 = 1.0 - abs(n3 * 2.0 - 1.0)
    return max(0.0, b1 * 0.56 + b2 * 0.30 + b3 * 0.14)


def make_4band_cloud_material():
    """Strictly 4 hard cel-shaded tonal bands with crisp sunlit crowns & grounded cool blue-grey undersides."""
    mat = bpy.data.materials.new("MAT_Cumulonimbus_4Band")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    # Consistent high-summer sunlight from upper-right/front
    sun_vec = nt.nodes.new("ShaderNodeCombineXYZ")
    sun_vec.inputs["X"].default_value = 0.50
    sun_vec.inputs["Y"].default_value = -0.44
    sun_vec.inputs["Z"].default_value = 0.75

    dot = nt.nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    nt.links.new(geom.outputs["Normal"], dot.inputs[0])
    nt.links.new(sun_vec.outputs["Vector"], dot.inputs[1])

    map_dot = nt.nodes.new("ShaderNodeMapRange")
    map_dot.inputs["From Min"].default_value = -0.74
    map_dot.inputs["From Max"].default_value = 0.72
    map_dot.inputs["To Min"].default_value = 0.0
    map_dot.inputs["To Max"].default_value = 1.0
    nt.links.new(dot.outputs["Value"], map_dot.inputs["Value"])

    attr_h = nt.nodes.new("ShaderNodeAttribute")
    attr_h.attribute_name = "HeightFac"

    mix_light = nt.nodes.new("ShaderNodeMix")
    mix_light.data_type = "FLOAT"
    mix_light.inputs["Factor"].default_value = 0.54
    nt.links.new(map_dot.outputs["Result"], mix_light.inputs["A"])
    nt.links.new(attr_h.outputs["Fac"], mix_light.inputs["B"])

    # Strict 4 hard cel bands via CONSTANT interpolation:
    #   Band 0 (0.00..0.22): deep cool blue-slate base shadow  (#7A93BA)
    #   Band 1 (0.22..0.44): soft cerulean-grey mid shade      (#B2C6DF)
    #   Band 2 (0.44..0.66): warm cream sunlit cloud body      (#F1EEE2)
    #   Band 3 (0.66..1.00): luminous crisp white cloud crown  (#FFFFFF)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    elems = ramp.color_ramp.elements
    elems[0].position = 0.0
    elems[0].color = hex_rgba("#7A93BA")
    elems[1].position = 0.22
    elems[1].color = hex_rgba("#B2C6DF")
    e2 = elems.new(0.44)
    e2.color = hex_rgba("#F1EEE2")
    e3 = elems.new(0.66)
    e3.color = hex_rgba("#FFFFFF")

    nt.links.new(mix_light.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def create_sculpted_cumulus(name, center, radius_x, radius_z, puffs_count, rng, mat, lean_dir=1.0, bright_bias=0.0):
    """Build an airy, multi-scale Ghibli cumulus formation with crisp cauliflower lobes & wind-sheared wisps."""
    cx, cy, cz = center
    bm = bmesh.new()

    sphere_specs = []

    # 1. Flat-bottomed wispy base shelf with tapering asymmetric side tails
    base_n = max(8, puffs_count // 3)
    for i in range(base_n):
        t = (i / max(1, base_n - 1)) * 2.0 - 1.0  # -1..+1
        edge_taper = 1.0 - 0.58 * (t * t)
        ox = t * radius_x * 1.05 + rng.uniform(-radius_x * 0.06, radius_x * 0.06)
        oy = rng.uniform(-radius_x * 0.14, radius_x * 0.14)
        oz = rng.uniform(-radius_z * 0.05, radius_z * 0.12) * edge_taper
        sr = radius_x * rng.uniform(0.14, 0.24) * (0.65 + 0.55 * edge_taper)
        sphere_specs.append((ox, oy, oz, sr, (1.42, 0.90, 0.58)))

    # 2. Asymmetric billowing convective mid-body (tilted gently by high-altitude summer wind!)
    mid_n = max(10, puffs_count // 2)
    for i in range(mid_n):
        t = rng.gauss(0.12 * lean_dir, 0.42)
        t = max(-0.82, min(0.82, t))
        h_frac = rng.uniform(0.14, 0.68)
        ox = t * radius_x + lean_dir * h_frac * radius_x * 0.16
        oy = rng.uniform(-radius_x * 0.14, radius_x * 0.14)
        oz = h_frac * radius_z
        sr = radius_x * rng.uniform(0.15, 0.27) * (1.05 - 0.28 * h_frac)
        sphere_specs.append((ox, oy, oz, sr, (1.14, 0.88, 0.96)))

    # 3. Crisp multi-scale cauliflower turret crowns (smaller distinct domes for organic silhouette!)
    top_n = max(8, puffs_count - base_n - mid_n)
    turret_x = lean_dir * radius_x * rng.uniform(0.06, 0.24)
    for i in range(top_n):
        h_frac = rng.uniform(0.54, 1.06)
        spread = radius_x * (0.42 - 0.22 * max(0.0, h_frac - 0.5))
        ox = turret_x + rng.uniform(-spread, spread)
        oy = rng.uniform(-radius_x * 0.12, radius_x * 0.12)
        oz = h_frac * radius_z
        # Distinct smaller billowing puffs create classic anime cloud edges instead of giant smooth eggs!
        sr = radius_x * rng.uniform(0.11, 0.20) * (1.0 - 0.18 * (h_frac - 0.5))
        sphere_specs.append((ox, oy, oz, sr, (1.04, 0.86, 1.08)))

    # 4. Crisp small secondary accent puffs hugging shoulders for delicate broken edges
    for _ in range(max(5, puffs_count // 5)):
        side = rng.choice((-1.0, 1.0))
        ox = side * radius_x * rng.uniform(0.45, 0.92)
        oy = rng.uniform(-radius_x * 0.10, radius_x * 0.10)
        oz = radius_z * rng.uniform(0.08, 0.46)
        sr = radius_x * rng.uniform(0.09, 0.15)
        sphere_specs.append((ox, oy, oz, sr, (1.28, 0.85, 0.78)))

    radial_xy = Vector((cx, cy, 0.0))
    yaw = 0.0 if radial_xy.length < 1e-4 else (math.atan2(cy, cx) - math.pi * 0.5)
    rot_m = Matrix.Rotation(yaw, 3, "Z")

    for ox, oy, oz, sr, sc in sphere_specs:
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=sr)
        local_center = rot_m @ Vector((ox, oy, oz)) + Vector((cx, cy, cz))
        for v in res["verts"]:
            p = Vector((v.co.x * sc[0], v.co.y * sc[1], v.co.z * sc[2]))
            v.co = local_center + (rot_m @ p)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    # Finer voxel fusion + light smooth preserves crisp cauliflower cumulus silhouettes (NOT over-smoothed eggs!)
    rem = obj.modifiers.new("FuseCloud", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = max(1.6, min(2.8, radius_x * 0.038))
    rem.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=rem.name)

    sm = obj.modifiers.new("SmoothCloud", "SMOOTH")
    sm.factor = 0.45
    sm.iterations = 3
    bpy.ops.object.modifier_apply(modifier=sm.name)
    obj.select_set(False)

    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    # Strictly CONVEX 3D cumulus puff inflation (preserves rich crisp lobe ridges with ZERO dark dimples)
    z_min = cz - radius_z * 0.14
    z_max = cz + radius_z * 1.12
    inflate_amp = max(2.6, radius_x * 0.105)
    flat_cut = cz - radius_z * 0.05
    dome_center = Vector((cx, cy, cz + radius_z * 0.22))

    h_attr = mesh.attributes.new(name="HeightFac", type="FLOAT", domain="POINT")
    inflated_coords = []
    for idx, v in enumerate(mesh.vertices):
        wp = v.co.copy()
        nrm = v.normal.normalized() if v.normal.length > 1e-5 else Vector((0, 0, 1))
        inflate = convex_billow_3d(wp)
        wp += nrm * (inflate_amp * inflate)
        if wp.z < flat_cut:
            wp.z = flat_cut - (flat_cut - wp.z) * 0.14
        inflated_coords.append(wp)

        hf = (wp.z - z_min) / max(1.0, (z_max - z_min))
        hf = max(0.0, min(1.0, hf * 0.90 + inflate * 0.15 + bright_bias))
        h_attr.data[idx].value = hf

    for idx, wp in enumerate(inflated_coords):
        mesh.vertices[idx].co = wp
    mesh.update()

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    sm2 = obj.modifiers.new("PostInflateSmooth", "SMOOTH")
    sm2.factor = 0.30
    sm2.iterations = 2
    bpy.ops.object.modifier_apply(modifier=sm2.name)
    obj.select_set(False)

    # Balanced radial + crisp inflated puff normal -> clean 4-band anime shading with tactile cauliflower relief
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    clean_normals = []
    for v in mesh.vertices:
        rad_n = (v.co - dome_center)
        rad_n = rad_n.normalized() if rad_n.length > 1e-5 else Vector((0, 0, 1))
        surf_n = v.normal.normalized() if v.normal.length > 1e-5 else rad_n
        blended = (rad_n * 0.46 + surf_n * 0.54).normalized()
        clean_normals.append(tuple(blended))
    mesh.normals_split_custom_set_from_vertices(clean_normals)
    mesh.update()

    obj.data.materials.append(mat)
    return obj


def build_cumulonimbus_sky_ring(mat):
    """Build airy, well-proportioned, gracefully spaced 360-deg summer cumulus formations (r ~ 450-520).

    Every formation sits comfortably within elev ~ 7..20 deg (NEVER slammed into the 28-deg top border!),
    leaving 60-65% open blue sky and varied small/medium/tall cloud silhouettes that look natural as
    the entire sky slowly drifts around the horizon!
    """
    rng = random.Random(202612)

    # Helper to place cloud at azimuth (deg: 0=North/+Y, +90=East/+X, -90=West/-X, 180=South/-Y), distance, base Z
    def polar(az_deg, dist, base_z):
        a = math.radians(az_deg)
        return (math.sin(a) * dist, math.cos(a) * dist, base_z)

    # Carefully balanced 360-deg rhythm: airy small-to-medium cumulus floating gracefully in the open blue sky!
    # Lifted gently (base_z ~ 78..116 at dist ~ 470..520 -> elev ~ 9.5..19 deg) so clouds float naturally above
    # the hills with generous blue sky breathing room above, below, and around the snow peak!
    # (name, az_deg, dist, base_z, radius_x, radius_z, puffs_count, lean_dir, bright_bias)
    specs = [
        # --- NORTH-WEST to NORTH-EAST hero panorama (airy summer clouds framing open blue sky cleanly!) ---
        ("Cloud_NW_Main",     -38, 480,  84, 54, 46, 30,  1.0, 0.06),
        ("Cloud_NW_Daughter", -21, 515, 108, 24, 16, 16,  1.0, 0.14),
        ("Cloud_NW_Outer",    -60, 495,  78, 44, 34, 24,  0.8, 0.06),
        ("Cloud_NE_Tower",     34, 475,  86, 52, 50, 30,  1.0, 0.08),
        ("Cloud_NE_Puff",      52, 510, 104, 28, 18, 18,  1.0, 0.12),
        ("Cloud_NE_Bank",      70, 490,  78, 46, 36, 24,  0.8, 0.06),

        # --- EAST (+X): graceful mid-height summer cumulus & delicate high cotton puffs ---
        ("Cloud_E_Main",       98, 485,  84, 50, 42, 26,  1.0, 0.08),
        ("Cloud_E_Small",     116, 520, 114, 24, 16, 16,  1.0, 0.14),
        ("Cloud_SE_Bank",     138, 495,  80, 48, 38, 24,  0.9, 0.08),

        # --- SOUTH (over turquoise cove): airy distant sea cumulus with broad clear zenith ---
        ("Cloud_S_East",      164, 490,  82, 46, 36, 24,  1.0, 0.08),
        ("Cloud_S_Puff",      182, 520, 108, 26, 18, 16,  1.0, 0.14),
        ("Cloud_S_West",     -156, 485,  84, 52, 44, 26,  0.8, 0.08),

        # --- WEST (-X): gentle rolling afternoon cumulus banks ---
        ("Cloud_SW_Bank",    -126, 500,  78, 44, 34, 22,  1.0, 0.06),
        ("Cloud_W_Tower",     -96, 480,  86, 54, 48, 28,  1.0, 0.06),
        ("Cloud_W_Small",     -76, 520, 112, 24, 16, 16,  1.0, 0.12),
    ]

    for name, az, dist, bz, rx, rz, cnt, lean, bias in specs:
        center = polar(az, dist, bz)
        create_sculpted_cumulus(name, center, rx, rz, cnt, rng, mat, lean_dir=lean, bright_bias=bias)


def make_camera_matrix(right_b, up_b, look_b):
    r = Vector(right_b).normalized()
    u = Vector(up_b).normalized()
    back = (-Vector(look_b)).normalized()
    return Matrix((
        (r.x, u.x, back.x, 0.0),
        (r.y, u.y, back.y, 0.0),
        (r.z, u.z, back.z, 0.0),
        (0.0, 0.0, 0.0, 1.0),
    ))


def flip_png_horizontal(src_path, dst_path):
    img = bpy.data.images.load(src_path, check_existing=False)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    px_flipped = px[:, ::-1, :].copy()

    out_img = bpy.data.images.new("_flip_tmp", width=w, height=h, alpha=True)
    out_img.pixels.foreach_set(px_flipped.ravel())
    out_img.filepath_raw = dst_path
    out_img.file_format = "PNG"
    out_img.save()

    bpy.data.images.remove(out_img)
    bpy.data.images.remove(img)
    return px


def save_contact_sheet(unflipped_faces):
    thumb = 384
    sheet = np.zeros((thumb * 2, thumb * 3, 4), dtype=np.float32)
    order = ["nz", "px", "pz", "nx", "py", "ny"]
    sky_bg = np.array([0.30, 0.58, 0.85, 1.0], dtype=np.float32)

    for idx, key in enumerate(order):
        arr = unflipped_faces[key]
        step = arr.shape[0] / thumb
        ys = (np.arange(thumb) * step).astype(np.int32)
        xs = (np.arange(thumb) * step).astype(np.int32)
        small = arr[np.ix_(ys, xs)]
        a = small[:, :, 3:4]
        comp = small[:, :, :3] * a + sky_bg[:3] * (1.0 - a)
        row = 1 - (idx // 3)
        col = idx % 3
        sheet[row * thumb:(row + 1) * thumb, col * thumb:(col + 1) * thumb, :3] = comp
        sheet[row * thumb:(row + 1) * thumb, col * thumb:(col + 1) * thumb, 3] = 1.0

    out_img = bpy.data.images.new("_contact_sheet", width=thumb * 3, height=thumb * 2, alpha=True)
    out_img.pixels.foreach_set(sheet.ravel())
    out_img.filepath_raw = os.path.join(PREVIEWS_DIR, "cubemap_contact_sheet.png")
    out_img.file_format = "PNG"
    out_img.save()
    bpy.data.images.remove(out_img)


def main():
    scene = clear_scene()
    mat = make_4band_cloud_material()
    build_cumulonimbus_sky_ring(mat)

    world = bpy.data.worlds.new("TransparentSky")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Strength"].default_value = 0.0

    cam_data = bpy.data.cameras.new("CubeCam")
    cam_data.lens_unit = "FOV"
    cam_data.angle = math.pi * 0.5
    cam_data.sensor_fit = "HORIZONTAL"
    cam_data.clip_start = 1.0
    cam_data.clip_end = 1800.0
    cam = bpy.data.objects.new("CubeCam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    scene.render.engine = "BLENDER_EEVEE_NEXT"
    try:
        scene.eevee.taa_render_samples = 8
    except Exception:
        pass
    scene.render.resolution_x = FACE_RES
    scene.render.resolution_y = FACE_RES
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 65
    try:
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
        scene.view_settings.exposure = 0.0
    except Exception:
        pass

    faces = {
        "px": ((0, -1, 0), (0, 0, 1), (1, 0, 0)),
        "nx": ((0, 1, 0), (0, 0, 1), (-1, 0, 0)),
        "py": ((-1, 0, 0), (0, 1, 0), (0, 0, 1)),
        "ny": ((-1, 0, 0), (0, -1, 0), (0, 0, -1)),
        "pz": ((-1, 0, 0), (0, 0, 1), (0, -1, 0)),
        "nz": ((1, 0, 0), (0, 0, 1), (0, 1, 0)),
    }

    tmp_path = os.path.join(PREVIEWS_DIR, "_tmp_cube_face.png")
    unflipped = {}
    for key, (right_b, up_b, look_b) in faces.items():
        cam.matrix_world = make_camera_matrix(right_b, up_b, look_b)
        scene.render.filepath = tmp_path
        bpy.ops.render.render(write_still=True)
        out_path = os.path.join(SKY_DIR, f"cubemap_{key}.png")
        unflipped[key] = flip_png_horizontal(tmp_path, out_path)
        print(f"[cubemap] baked {os.path.basename(out_path)} ({os.path.getsize(out_path)/1024:.1f} KB)")

    if os.path.exists(tmp_path):
        os.remove(tmp_path)

    save_contact_sheet(unflipped)
    print(f"[cubemap] saved preview contact sheet -> {os.path.join(PREVIEWS_DIR, 'cubemap_contact_sheet.png')}")


if __name__ == "__main__":
    main()
