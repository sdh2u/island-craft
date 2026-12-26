"""Offline Blender 4.5 Cubemap Baker for 4-Hard-Band Studio Ghibli Cumulonimbus Clouds.

Pipeline per cloud formation:
  1. Stack overlapping spheres into towering cauliflower cumulonimbus silhouettes.
  2. Fuse stacked spheres seamlessly with Voxel Remesh + Smooth (eliminating raw sphere intersections).
  3. Displace vertices outward with 3D billow inflation noise (plump organic Ghibli lobes, zero high-freq grit).
  4. Blend smoothed surface normals with radial cluster normals for ultra-clean cel shadow volumes.
  5. Shade strictly into 4 hard cel-shaded tonal bands (ShaderNodeValToRGB CONSTANT) on transparent RGBA film.
  6. Render 6 orthogonal 90-deg FOV cubemap faces (1024x1024) horizontally mirrored for WebGL CubeMap Table 8.19:
       - assets/sky/cubemap_{px,nx,py,ny,pz,nz}.png
       - blender/previews/cubemap_contact_sheet.png (unflipped human-readable preview over sky blue)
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


def billow_inflation_3d(p):
    """Smooth multi-scale 3D billow inflation noise (rounded outward cauliflower puffs, zero gritty noise)."""
    n1 = value_noise_3d(p.x * 0.030 + 1.3, p.y * 0.030 - 2.1, p.z * 0.030 + 0.7)
    n2 = value_noise_3d(p.x * 0.068 - 4.2, p.y * 0.068 + 3.4, p.z * 0.068 - 1.9)
    b1 = 1.0 - abs(n1 * 2.0 - 1.0)
    b2 = 1.0 - abs(n2 * 2.0 - 1.0)
    return b1 * 0.72 + b2 * 0.28


def make_4band_cloud_material():
    """Strictly 4 hard cel-shaded tonal bands with zero noisy grain."""
    mat = bpy.data.materials.new("MAT_Cumulonimbus_4Band")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    # Sun direction in Blender space matching Three.js sunDir (0.58, 0.62, 0.52) -> Blender (0.58, -0.52, 0.62)
    sun_vec = nt.nodes.new("ShaderNodeCombineXYZ")
    sun_vec.inputs["X"].default_value = 0.58
    sun_vec.inputs["Y"].default_value = -0.52
    sun_vec.inputs["Z"].default_value = 0.62

    dot = nt.nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    nt.links.new(geom.outputs["Normal"], dot.inputs[0])
    nt.links.new(sun_vec.outputs["Vector"], dot.inputs[1])

    map_dot = nt.nodes.new("ShaderNodeMapRange")
    map_dot.inputs["From Min"].default_value = -0.82
    map_dot.inputs["From Max"].default_value = 0.82
    map_dot.inputs["To Min"].default_value = 0.0
    map_dot.inputs["To Max"].default_value = 1.0
    nt.links.new(dot.outputs["Value"], map_dot.inputs["Value"])

    attr_h = nt.nodes.new("ShaderNodeAttribute")
    attr_h.attribute_name = "HeightFac"

    mix_light = nt.nodes.new("ShaderNodeMix")
    mix_light.data_type = "FLOAT"
    mix_light.inputs["Factor"].default_value = 0.48
    nt.links.new(map_dot.outputs["Result"], mix_light.inputs["A"])
    nt.links.new(attr_h.outputs["Fac"], mix_light.inputs["B"])

    # Strict 4 hard cel bands via CONSTANT interpolation:
    #   Band 0: cool violet-slate deep underside  (#7A93BA)
    #   Band 1: clear lavender-blue cloud shadow  (#B2C6DF)
    #   Band 2: warm cream sunlit puff body       (#F1EEE2)
    #   Band 3: crisp luminous white cloud crown  (#FFFFFF)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    elems = ramp.color_ramp.elements
    elems[0].position = 0.0
    elems[0].color = hex_rgba("#7A93BA")
    elems[1].position = 0.30
    elems[1].color = hex_rgba("#B2C6DF")
    e2 = elems.new(0.54)
    e2.color = hex_rgba("#F1EEE2")
    e3 = elems.new(0.76)
    e3.color = hex_rgba("#FFFFFF")

    nt.links.new(mix_light.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def create_fused_cumulonimbus(name, center, radius_x, radius_z, spheres_count, rng, mat, flat_bottom=True, bright_bias=0.0):
    """Stack spheres -> Voxel Remesh fuse -> Smooth -> 3D billow inflation noise -> crisp HeightFac."""
    cx, cy, cz = center
    bm = bmesh.new()

    sphere_specs = []
    # Broad flat-ish cloud base bank
    base_n = max(6, spheres_count // 3)
    for i in range(base_n):
        t = (i / max(1, base_n - 1)) * 2.0 - 1.0
        ox = t * radius_x * 0.82 + rng.uniform(-radius_x * 0.1, radius_x * 0.1)
        oy = rng.uniform(-radius_x * 0.22, radius_x * 0.22)
        oz = rng.uniform(-radius_z * 0.12, radius_z * 0.08)
        sr = radius_x * rng.uniform(0.28, 0.40)
        sphere_specs.append((ox, oy, oz, sr, (1.22, 1.0, 0.80)))

    # Plump billowing central cauliflower mass
    mid_n = max(8, spheres_count // 2)
    for i in range(mid_n):
        t = rng.uniform(-0.72, 0.72)
        ox = t * radius_x
        oy = rng.uniform(-radius_x * 0.20, radius_x * 0.20)
        oz = rng.uniform(radius_z * 0.10, radius_z * 0.62)
        sr = radius_x * rng.uniform(0.26, 0.42) * (1.0 - 0.18 * (oz / max(1.0, radius_z)))
        sphere_specs.append((ox, oy, oz, sr, (1.08, 0.96, 1.08)))

    # Soaring anvil / cauliflower summit towers
    top_n = max(4, spheres_count - base_n - mid_n)
    for i in range(top_n):
        ox = rng.uniform(-radius_x * 0.48, radius_x * 0.48)
        oy = rng.uniform(-radius_x * 0.14, radius_x * 0.14)
        oz = rng.uniform(radius_z * 0.56, radius_z * 1.05)
        sr = radius_x * rng.uniform(0.22, 0.36)
        sphere_specs.append((ox, oy, oz, sr, (1.02, 0.94, 1.15)))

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

    # Fuse stacked spheres into ONE unified volumetric cloud surface via Voxel Remesh + Smooth!
    rem = obj.modifiers.new("FuseCloud", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = max(2.8, min(5.2, radius_x * 0.058))
    rem.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=rem.name)

    sm = obj.modifiers.new("SmoothCloud", "SMOOTH")
    sm.factor = 0.65
    sm.iterations = 6
    bpy.ops.object.modifier_apply(modifier=sm.name)
    obj.select_set(False)

    # Apply 3D billow inflation noise along fused smooth normals + compute clean HeightFac attribute!
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()

    z_min = cz - radius_z * 0.25
    z_max = cz + radius_z * 1.15
    inflate_amp = max(4.5, radius_x * 0.14)
    flat_cut = cz - radius_z * 0.14

    h_attr = mesh.attributes.new(name="HeightFac", type="FLOAT", domain="POINT")
    inflated_coords = []
    for idx, v in enumerate(mesh.vertices):
        wp = v.co.copy()
        nrm = v.normal.normalized() if v.normal.length > 1e-5 else Vector((0, 0, 1))
        inflate = billow_inflation_3d(wp)
        wp += nrm * (inflate_amp * (inflate - 0.35))
        if flat_bottom and wp.z < flat_cut:
            wp.z = flat_cut - (flat_cut - wp.z) * 0.22
        inflated_coords.append(wp)

        hf = (wp.z - z_min) / max(1.0, (z_max - z_min))
        hf = max(0.0, min(1.0, hf * 0.88 + (inflate - 0.45) * 0.28 + bright_bias))
        h_attr.data[idx].value = hf

    for idx, wp in enumerate(inflated_coords):
        mesh.vertices[idx].co = wp
    mesh.update()

    # Smooth normals once more for crisp anime cel bands
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    sm2 = obj.modifiers.new("PostInflateSmooth", "SMOOTH")
    sm2.factor = 0.45
    sm2.iterations = 3
    bpy.ops.object.modifier_apply(modifier=sm2.name)
    obj.select_set(False)

    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.update()
    obj.data.materials.append(mat)
    return obj


def build_cumulonimbus_sky_ring(mat):
    """Build iconic 360-degree Studio Ghibli cumulonimbus wall matching the reference composition."""
    rng = random.Random(202605)

    # Blender coords: North (+Y) = behind central snow peak in Three.js (-Z); East (+X) = Right; Up = +Z.
    # Bases sit near z = +18..+30 (elevation 4..7 deg) so clouds rise seamlessly behind the green mountain ridges!
    formations = [
        # --- ICONIC NORTH (+Y) CUMULONIMBUS CATHEDRALS framing the central snow peak ---
        # Massive left-north billowing cumulonimbus cathedral (fills upper-left sky like reference!)
        ("Cloud_NorthLeft_Main", (-118, 222, 34), 86, 118, 30, True, 0.02),
        ("Cloud_NorthLeft_Far", (-186, 178, 26), 76, 92, 24, True, 0.0),
        ("Cloud_NorthLeft_Shoulder", (-58, 246, 38), 54, 88, 22, True, 0.04),
        # Massive right-north soaring cumulonimbus tower (fills upper-right sky like reference!)
        ("Cloud_NorthRight_Tower", (78, 236, 42), 74, 134, 30, True, 0.06),
        ("Cloud_NorthRight_Flank", (156, 206, 30), 82, 102, 26, True, 0.04),
        ("Cloud_NorthRight_East", (212, 152, 24), 70, 74, 20, True, 0.02),
        # Luminous low horizontal cloud collar hugging the snow peak base & right green ridge!
        ("Cloud_PeakCollar_C", (0, 265, 22), 72, 28, 18, True, 0.14),
        ("Cloud_PeakCollar_R", (102, 248, 20), 76, 26, 18, True, 0.14),
        ("Cloud_PeakCollar_L", (-98, 248, 20), 68, 24, 16, True, 0.10),

        # --- EAST (+X) & WEST (-X) horizon summer cumulus banks ---
        ("Cloud_East_N", (246, 46, 24), 84, 72, 22, True, 0.04),
        ("Cloud_East_S", (242, -68, 22), 76, 62, 20, True, 0.04),
        ("Cloud_West_N", (-246, 54, 24), 84, 74, 22, True, 0.0),
        ("Cloud_West_S", (-238, -62, 22), 76, 62, 20, True, 0.02),

        # --- SOUTH (-Y, over turquoise ocean horizon) serene cumulus horizon ---
        ("Cloud_South_W", (-138, -216, 24), 82, 68, 22, True, 0.06),
        ("Cloud_South_C", (-16, -240, 28), 88, 76, 24, True, 0.08),
        ("Cloud_South_E", (118, -216, 26), 80, 66, 22, True, 0.08),
        ("Cloud_South_SE", (192, -154, 22), 68, 54, 18, True, 0.05),
        ("Cloud_South_SW", (-194, -150, 22), 68, 54, 18, True, 0.04),

        # --- High sunlit drifting clouds near upper horizon (bright_bias lifts underside so never dark overhead!) ---
        ("Cloud_High_NW", (-148, 148, 146), 44, 28, 14, False, 0.28),
        ("Cloud_High_NE", (152, 152, 152), 46, 30, 14, False, 0.30),
    ]

    for name, center, rx, rz, cnt, flat_b, b_bias in formations:
        create_fused_cumulonimbus(name, center, rx, rz, cnt, rng, mat, flat_bottom=flat_b, bright_bias=b_bias)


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
    """Horizontally mirror rendered PNG so standard WebGL textureCube(dir) stitches 100% seamlessly."""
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
    sky_bg = np.array([0.34, 0.62, 0.86, 1.0], dtype=np.float32)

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
    cam_data.clip_end = 1000.0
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
