"""Offline Blender 4.5 Cubemap Baker for Airy, Monumental 4-Hard-Band Studio Ghibli Cumulonimbus Clouds.

Art-direction calibrated against the Studio Ghibli reference:
  - Generous open cerulean sky breathing room (~40-45% clear sky above and around the snow peak).
  - Strictly CONVEX outward 3D billow inflation + blended radial tower normals -> ZERO awkward grey
    concave dimples/holes inside sunlit white cloud fronts!
  - Balanced 4 hard cel bands (sunlit pure white & warm cream dominate lit crowns; crisp cool slate-blue
    shadows stay cleanly anchored along cloud undersides and left-facing ledges).
  - 6 orthogonal 90-deg FOV cubemap faces (1024x1024 RGBA) mirrored horizontally per WebGL CubeMap spec.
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
    """Strictly convex outward 3D cumulus puff inflation (0..1) — NEVER carves concave dark dimples!"""
    n1 = value_noise_3d(p.x * 0.024 + 1.3, p.y * 0.024 - 2.1, p.z * 0.024 + 0.7)
    n2 = value_noise_3d(p.x * 0.052 - 3.7, p.y * 0.052 + 2.9, p.z * 0.052 - 1.4)
    b1 = 1.0 - abs(n1 * 2.0 - 1.0)
    b2 = 1.0 - abs(n2 * 2.0 - 1.0)
    return max(0.0, b1 * 0.74 + b2 * 0.26)


def make_4band_cloud_material():
    """Strictly 4 hard cel-shaded tonal bands with bright airy sunlit crowns & clean cool bases."""
    mat = bpy.data.materials.new("MAT_Cumulonimbus_4Band")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    # Upper-right sunlight in Blender coords matching Three.js sunDir (0.58, 0.62, 0.52) -> (0.58, -0.52, 0.62)
    sun_vec = nt.nodes.new("ShaderNodeCombineXYZ")
    sun_vec.inputs["X"].default_value = 0.54
    sun_vec.inputs["Y"].default_value = -0.48
    sun_vec.inputs["Z"].default_value = 0.69

    dot = nt.nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    nt.links.new(geom.outputs["Normal"], dot.inputs[0])
    nt.links.new(sun_vec.outputs["Vector"], dot.inputs[1])

    map_dot = nt.nodes.new("ShaderNodeMapRange")
    map_dot.inputs["From Min"].default_value = -0.78
    map_dot.inputs["From Max"].default_value = 0.72
    map_dot.inputs["To Min"].default_value = 0.0
    map_dot.inputs["To Max"].default_value = 1.0
    nt.links.new(dot.outputs["Value"], map_dot.inputs["Value"])

    attr_h = nt.nodes.new("ShaderNodeAttribute")
    attr_h.attribute_name = "HeightFac"

    # Strong vertical sunlight progression keeps cloud crowns luminous & bases cleanly grounded in cool shade
    mix_light = nt.nodes.new("ShaderNodeMix")
    mix_light.data_type = "FLOAT"
    mix_light.inputs["Factor"].default_value = 0.56
    nt.links.new(map_dot.outputs["Result"], mix_light.inputs["A"])
    nt.links.new(attr_h.outputs["Fac"], mix_light.inputs["B"])

    # Strict 4 hard cel bands via CONSTANT interpolation:
    #   Band 0 (0.00..0.24): deep cool periwinkle base shadow  (#7A93BA)
    #   Band 1 (0.24..0.46): clear soft sky-blue cloud shade   (#B2C6DF)
    #   Band 2 (0.46..0.68): warm cream sunlit cloud body      (#F1EEE2)
    #   Band 3 (0.68..1.00): crisp luminous white cloud crown  (#FFFFFF)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    elems = ramp.color_ramp.elements
    elems[0].position = 0.0
    elems[0].color = hex_rgba("#7A93BA")
    elems[1].position = 0.24
    elems[1].color = hex_rgba("#B2C6DF")
    e2 = elems.new(0.46)
    e2.color = hex_rgba("#F1EEE2")
    e3 = elems.new(0.68)
    e3.color = hex_rgba("#FFFFFF")

    nt.links.new(mix_light.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def create_sculpted_cumulonimbus(name, center, radius_x, radius_z, spheres_count, rng, mat, flat_bottom=True, bright_bias=0.0):
    """Stack spheres -> Voxel Remesh fuse -> Heavy smooth -> Convex 3D billow inflation -> Radial-blended normals."""
    cx, cy, cz = center
    bm = bmesh.new()

    sphere_specs = []
    # Broad crisp horizontal cloud shelf base
    base_n = max(6, spheres_count // 3)
    for i in range(base_n):
        t = (i / max(1, base_n - 1)) * 2.0 - 1.0
        ox = t * radius_x * 0.86 + rng.uniform(-radius_x * 0.08, radius_x * 0.08)
        oy = rng.uniform(-radius_x * 0.16, radius_x * 0.16)
        oz = rng.uniform(-radius_z * 0.08, radius_z * 0.10)
        sr = radius_x * rng.uniform(0.24, 0.34)
        sphere_specs.append((ox, oy, oz, sr, (1.28, 0.92, 0.74)))

    # Sculptural billowing mid cumulus terraces
    mid_n = max(7, spheres_count // 2)
    for i in range(mid_n):
        t = rng.uniform(-0.66, 0.66)
        ox = t * radius_x
        oy = rng.uniform(-radius_x * 0.14, radius_x * 0.14)
        oz = rng.uniform(radius_z * 0.14, radius_z * 0.62)
        sr = radius_x * rng.uniform(0.24, 0.38) * (1.0 - 0.20 * (oz / max(1.0, radius_z)))
        sphere_specs.append((ox, oy, oz, sr, (1.08, 0.90, 1.05)))

    # Soaring sunlit cumulus summit domes
    top_n = max(4, spheres_count - base_n - mid_n)
    for i in range(top_n):
        ox = rng.uniform(-radius_x * 0.42, radius_x * 0.42)
        oy = rng.uniform(-radius_x * 0.12, radius_x * 0.12)
        oz = rng.uniform(radius_z * 0.56, radius_z * 1.04)
        sr = radius_x * rng.uniform(0.20, 0.32)
        sphere_specs.append((ox, oy, oz, sr, (1.02, 0.88, 1.14)))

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

    # Fuse stacked spheres seamlessly into one monumental cloud volume
    rem = obj.modifiers.new("FuseCloud", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = max(3.0, min(5.4, radius_x * 0.062))
    rem.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=rem.name)

    sm = obj.modifiers.new("SmoothCloud", "SMOOTH")
    sm.factor = 0.72
    sm.iterations = 8
    bpy.ops.object.modifier_apply(modifier=sm.name)
    obj.select_set(False)

    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    # Apply STRICTLY CONVEX 3D billow inflation (zero inward dents -> zero grey spots on sunlit fronts!)
    z_min = cz - radius_z * 0.22
    z_max = cz + radius_z * 1.12
    inflate_amp = max(4.2, radius_x * 0.13)
    flat_cut = cz - radius_z * 0.10
    dome_center = Vector((cx, cy, cz + radius_z * 0.18))

    h_attr = mesh.attributes.new(name="HeightFac", type="FLOAT", domain="POINT")
    inflated_coords = []
    for idx, v in enumerate(mesh.vertices):
        wp = v.co.copy()
        nrm = v.normal.normalized() if v.normal.length > 1e-5 else Vector((0, 0, 1))
        inflate = convex_billow_3d(wp)
        # Push strictly outward (0..+inflate_amp) so lobes puff like cream without creating concave shadows!
        wp += nrm * (inflate_amp * inflate)
        if flat_bottom and wp.z < flat_cut:
            wp.z = flat_cut - (flat_cut - wp.z) * 0.18
        inflated_coords.append(wp)

        hf = (wp.z - z_min) / max(1.0, (z_max - z_min))
        hf = max(0.0, min(1.0, hf * 0.92 + inflate * 0.12 + bright_bias))
        h_attr.data[idx].value = hf

    for idx, wp in enumerate(inflated_coords):
        mesh.vertices[idx].co = wp
    mesh.update()

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    sm2 = obj.modifiers.new("PostInflateSmooth", "SMOOTH")
    sm2.factor = 0.55
    sm2.iterations = 5
    bpy.ops.object.modifier_apply(modifier=sm2.name)
    obj.select_set(False)

    # Blend 55% smooth radial dome normal with 45% inflated surface normal -> eliminates ALL stray grey spots!
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    clean_normals = []
    for v in mesh.vertices:
        rad_n = (v.co - dome_center)
        rad_n = rad_n.normalized() if rad_n.length > 1e-5 else Vector((0, 0, 1))
        surf_n = v.normal.normalized() if v.normal.length > 1e-5 else rad_n
        # Bias normal gently upward/sunward on front face so lit crowns read bold & clean
        blended = (rad_n * 0.58 + surf_n * 0.42).normalized()
        clean_normals.append(tuple(blended))
    mesh.normals_split_custom_set_from_vertices(clean_normals)
    mesh.update()

    obj.data.materials.append(mat)
    return obj


def build_cumulonimbus_sky_ring(mat):
    """Build airy, well-proportioned Studio Ghibli cumulus sky with generous open blue sky framing the snow peak."""
    rng = random.Random(202607)

    # Distance pushed out to r ~ 300-350 so clouds look monumental, high-altitude, and airy (NOT cramped in-your-face!).
    # Large open cerulean sky notch spans x = -55..+65 directly around & above the central snow peak!
    formations = [
        # --- NORTH-WEST (left of snow peak): soaring sculpted Miyazaki cumulus cathedral with open blue sky above ---
        ("Cloud_NW_Cathedral", (-175, 290, 56), 92, 108, 28, True, 0.04),
        ("Cloud_NW_Flank", (-258, 224, 48), 76, 78, 22, True, 0.02),
        ("Cloud_NW_LowStep", (-96, 326, 46), 54, 52, 18, True, 0.08),

        # --- NORTH-EAST (right of snow peak): soaring sunlit cumulus plume + airy trail toward right horizon ---
        ("Cloud_NE_Plume", (135, 305, 62), 78, 122, 28, True, 0.08),
        ("Cloud_NE_Shoulder", (232, 245, 50), 82, 82, 22, True, 0.06),
        ("Cloud_NE_LowRibbon", (298, 175, 42), 68, 48, 18, True, 0.10),

        # --- EAST (+X) & WEST (-X): graceful distant summer cumulus banks with generous open blue sky ---
        ("Cloud_East_N", (332, 48, 44), 86, 62, 20, True, 0.06),
        ("Cloud_East_S", (322, -88, 42), 76, 54, 18, True, 0.06),
        ("Cloud_West_N", (-330, 58, 46), 86, 64, 20, True, 0.04),
        ("Cloud_West_S", (-318, -82, 42), 74, 52, 18, True, 0.04),

        # --- SOUTH (-Y, over turquoise ocean cove): serene airy maritime cumulus clouds ---
        ("Cloud_South_W", (-185, -288, 44), 84, 62, 20, True, 0.08),
        ("Cloud_South_C", (-10, -325, 48), 92, 70, 22, True, 0.10),
        ("Cloud_South_E", (165, -290, 46), 82, 60, 20, True, 0.08),
        ("Cloud_South_SE", (265, -212, 42), 68, 48, 18, True, 0.06),
        ("Cloud_South_SW", (-265, -206, 42), 68, 48, 18, True, 0.06),
    ]

    for name, center, rx, rz, cnt, flat_b, b_bias in formations:
        create_sculpted_cumulonimbus(name, center, rx, rz, cnt, rng, mat, flat_bottom=flat_b, bright_bias=b_bias)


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
    cam_data.clip_end = 1500.0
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
