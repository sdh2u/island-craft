"""Build the Studio Ghibli-inspired 3D Island Highland scene in Blender 4.5.14 LTS.

Produces:
  - blender/ghibli_island.blend (packed, ready for local preview & Colab L4 Cycles render)
  - blender/previews/preview_hero.png & preview_coast.png (fast local EEVEE previews)
  - assets/models/*.glb (12 game-ready GLB assets for Three.js real-time roaming)
"""
import math
import os
import random
import sys
import bpy
import bmesh
from mathutils import Vector, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
MODELS_DIR = os.path.join(PROJECT_DIR, "assets", "models")
PREVIEWS_DIR = os.path.join(SCRIPT_DIR, "previews")
BLEND_PATH = os.path.join(SCRIPT_DIR, "ghibli_island.blend")

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(PREVIEWS_DIR, exist_ok=True)

if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import terrain_math as tm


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


def make_collection(name, parent=None):
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_to_col(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def make_mat(name, color_hex, roughness=0.88, spec=0.10, emission_strength=0.0, emission_hex=None):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_rgba(color_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    if emission_strength > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emission_hex or color_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_vcol_mat(name, attr_name="Col", roughness=0.95, spec=0.04):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    attr_node = nt.nodes.new("ShaderNodeVertexColor")
    attr_node.layer_name = attr_name
    nt.links.new(attr_node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def set_smooth(obj):
    if obj.type != "MESH" or not obj.data:
        return
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()


def join_objects(objs, name):
    objs = [o for o in objs if o is not None]
    if not objs:
        return None
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    return obj


def apply_spherical_normals(target_obj, center_z=None):
    bbox = [target_obj.matrix_world @ Vector(c) for c in target_obj.bound_box]
    min_v = Vector((min(v.x for v in bbox), min(v.y for v in bbox), min(v.z for v in bbox)))
    max_v = Vector((max(v.x for v in bbox), max(v.y for v in bbox), max(v.z for v in bbox)))
    center = (min_v + max_v) * 0.5
    if center_z is not None:
        center.z = center_z
    radius = max((max_v - min_v).length * 0.62, 1.0)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=radius, location=center)
    dome = bpy.context.active_object
    dome.name = "_TMP_NormalDome"
    set_smooth(dome)

    mod = target_obj.modifiers.new(name="GhibliNormals", type="DATA_TRANSFER")
    mod.object = dome
    mod.use_loop_data = True
    mod.data_types_loops = {"CUSTOM_NORMAL"}
    mod.loop_mapping = "POLYINTERP_NEAREST"

    bpy.ops.object.select_all(action="DESELECT")
    target_obj.select_set(True)
    bpy.context.view_layer.objects.active = target_obj
    try:
        bpy.ops.object.modifier_apply(modifier=mod.name)
    except Exception as exc:
        print(f"[warn] normal transfer skipped for {target_obj.name}: {exc}")
        if mod.name in target_obj.modifiers:
            target_obj.modifiers.remove(mod)

    bpy.data.objects.remove(dome, do_unlink=True)


def create_uv_sphere(name, radius, loc, scale=(1, 1, 1), segs=12, rings=8, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    for v in bm.verts:
        v.co.x *= scale[0]
        v.co.y *= scale[1]
        v.co.z *= scale[2]
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def create_box(name, size, loc, rot=(0, 0, 0), mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = Euler(rot, "XYZ")
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def create_cone(name, r1, r2, depth, segs, loc, rot=(0, 0, 0), mat=None, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = Euler(rot, "XYZ")
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        set_smooth(obj)
    return obj


# === Terrain & Water ===
def build_terrain_mesh(col):
    segs = 180
    half = tm.WORLD_HALF_SIZE
    verts = []
    faces = []
    colors = []

    def mix(c1, c2, t):
        t = tm.clamp(t, 0.0, 1.0)
        return (
            c1[0] + (c2[0] - c1[0]) * t,
            c1[1] + (c2[1] - c1[1]) * t,
            c1[2] + (c2[2] - c1[2]) * t,
            1.0,
        )

    c_grass_sun = hex_rgba("#7AC957")
    c_grass_mid = hex_rgba("#5AAA4B")
    c_meadow_deep = hex_rgba("#438C45")
    c_path = hex_rgba("#DFCEA0")
    c_sand = hex_rgba("#F0DC9E")
    c_cliff = hex_rgba("#82936F")
    c_mountain_rock = hex_rgba("#6E8496")
    c_rock = hex_rgba("#8192A2")
    c_snow = hex_rgba("#E4EEF8")
    c_pond_bed = hex_rgba("#4F8E8B")
    c_seabed = hex_rgba("#2F7D91")

    for j in range(segs + 1):
        y_b = -half + (2.0 * half) * j / segs
        for i in range(segs + 1):
            x = -half + (2.0 * half) * i / segs
            s = tm.sample_terrain(x, y_b)
            z = s["height"]
            verts.append((x, y_b, z))

            nv = tm.fbm(x * 0.018, y_b * 0.018, 2)
            col_c = mix(c_grass_mid, c_grass_sun, nv)
            if z > 18.0:
                col_c = mix(col_c, c_meadow_deep, tm.smoothstep(16.0, 30.0, z))
            if z > 28.0:
                col_c = mix(col_c, c_mountain_rock, tm.smoothstep(26.0, 44.0, z) * 0.78)
            if z > 44.0:
                col_c = mix(col_c, c_rock, tm.smoothstep(42.0, 56.0, z))
            if s["snow_weight"] > 0.05:
                col_c = mix(col_c, c_snow, tm.smoothstep(0.18, 0.78, s["snow_weight"]))
            if s["cliff_weight"] > 0.05:
                col_c = mix(col_c, c_cliff, s["cliff_weight"] * 0.65)
            if s["path_weight"] > 0.01:
                col_c = mix(col_c, c_path, s["path_weight"] * 0.92)
            if s["is_pond"]:
                col_c = mix(col_c, c_pond_bed, 0.78)
            if s["beach_weight"] > 0.01:
                col_c = mix(col_c, c_sand, s["beach_weight"])
            if z < -0.6:
                col_c = mix(col_c, c_seabed, tm.smoothstep(-0.4, -4.5, z))
            colors.append(col_c)

    row = segs + 1
    for j in range(segs):
        for i in range(segs):
            a = j * row + i
            faces.append((a, a + 1, a + row + 1, a + row))

    mesh = bpy.data.meshes.new("SM_IslandTerrain")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    ca = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    for idx, c in enumerate(colors):
        ca.data[idx].color = c

    obj = bpy.data.objects.new("SM_IslandTerrain", mesh)
    link_to_col(obj, col)
    obj.data.materials.append(make_vcol_mat("MAT_Terrain", "Col", roughness=0.95, spec=0.04))
    set_smooth(obj)
    return obj


def build_water_planes(col):
    # Ocean plane extending cleanly to horizon
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=8, y_segments=8, size=620.0)
    mesh = bpy.data.meshes.new("SM_Ocean")
    bm.to_mesh(mesh)
    bm.free()
    ocean = bpy.data.objects.new("SM_Ocean", mesh)
    ocean.location = (0, 0, tm.SEA_LEVEL)
    ocean.data.materials.append(make_mat("MAT_Ocean", "#3FA5C4", roughness=0.22, spec=0.45))
    link_to_col(ocean, col)

    # Freshwater mirror pond nestled inside basin (slightly lower so grass banks cradle it seamlessly!)
    px, py, prx, pry = tm.POND_CENTER
    bm2 = bmesh.new()
    bmesh.ops.create_circle(bm2, cap_ends=True, cap_tris=False, segments=32, radius=1.0)
    for v in bm2.verts:
        v.co.x *= prx * 0.96
        v.co.y *= pry * 0.94
    pmesh = bpy.data.meshes.new("SM_Pond")
    bm2.to_mesh(pmesh)
    bm2.free()
    pond = bpy.data.objects.new("SM_Pond", pmesh)
    pond.location = (px, py, tm.POND_LEVEL - 0.65)
    pond.data.materials.append(make_mat("MAT_Pond", "#72B9D4", roughness=0.14, spec=0.55))
    link_to_col(pond, col)
    return ocean, pond


# === Modular Asset Builders ===
def build_cottage(name, variant="a"):
    m_wall = make_mat("MAT_WhitePlaster", "#F4EFE2", roughness=0.9)
    m_roof = make_mat("MAT_Terracotta", "#E26C44" if variant == "a" else "#D95D3A", roughness=0.82)
    m_wood = make_mat("MAT_WarmWood", "#875B38", roughness=0.86)
    m_win = make_mat("MAT_WarmWindow", "#FFE4A6", roughness=0.3, emission_strength=0.35)
    m_stone = make_mat("MAT_ChimneyStone", "#B8B2A6", roughness=0.92)

    parts = []
    if variant == "a":
        w, d, h = 6.2, 4.8, 3.6
        parts.append(create_box("wall", (w, d, h), (0, 0, h * 0.5), mat=m_wall))
        parts.append(create_cone("roof", 4.7, 0.2, 2.7, 4, (0, 0, h + 1.15), rot=(0, 0, math.pi / 4), mat=m_roof, smooth=False))
        parts[-1].scale = (1.12, 0.88, 1.0)
        parts.append(create_box("chimney", (0.75, 0.75, 2.2), (1.7, 0.7, h + 1.55), mat=m_stone))
        parts.append(create_box("door", (1.05, 0.2, 1.85), (0, -d * 0.5 - 0.05, 0.92), mat=m_wood))
        parts.append(create_box("win1", (0.9, 0.2, 0.85), (-1.75, -d * 0.5 - 0.05, 2.0), mat=m_win))
        parts.append(create_box("win2", (0.9, 0.2, 0.85), (1.75, -d * 0.5 - 0.05, 2.0), mat=m_win))
    else:
        w, d, h = 7.4, 5.2, 4.4
        parts.append(create_box("main", (w, d, h), (0, 0, h * 0.5), mat=m_wall))
        parts.append(create_box("wing", (3.6, 3.8, 3.0), (2.4, -2.5, 1.5), mat=m_wall))
        parts.append(create_cone("roof_m", 5.5, 0.25, 3.0, 4, (0, 0, h + 1.35), rot=(0, 0, math.pi / 4), mat=m_roof, smooth=False))
        parts[-1].scale = (1.14, 0.86, 1.0)
        parts.append(create_cone("roof_w", 3.1, 0.2, 2.1, 4, (2.4, -2.5, 3.95), rot=(0, 0, math.pi / 4), mat=m_roof, smooth=False))
        parts.append(create_box("chimney", (0.8, 0.8, 2.6), (-2.1, 0.8, h + 1.8), mat=m_stone))
        parts.append(create_box("door", (1.1, 0.2, 1.9), (-1.2, -d * 0.5 - 0.05, 0.95), mat=m_wood))
        for wx in (-2.4, 0.5, 2.4):
            parts.append(create_box(f"win_{wx}", (0.85, 0.2, 0.9), (wx, -d * 0.5 - 0.05, 2.9), mat=m_win))

    obj = join_objects(parts, name)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj


def build_bell_tower(name="SM_BellTower"):
    m_wall = make_mat("MAT_WhitePlaster", "#F4EFE2", roughness=0.9)
    m_roof = make_mat("MAT_Terracotta", "#E26C44", roughness=0.82)
    m_wood = make_mat("MAT_WarmWood", "#875B38", roughness=0.86)
    m_win = make_mat("MAT_BellArch", "#5A4E48", roughness=0.9)
    parts = [
        create_box("base", (3.6, 3.6, 10.5), (0, 0, 5.25), mat=m_wall),
        create_box("trim", (4.0, 4.0, 0.4), (0, 0, 7.6), mat=m_wood),
        create_cone("spire", 2.9, 0.15, 4.2, 4, (0, 0, 12.6), rot=(0, 0, math.pi / 4), mat=m_roof, smooth=False),
        create_box("arch_f", (1.2, 0.3, 1.9), (0, -1.75, 8.9), mat=m_win),
        create_box("arch_b", (1.2, 0.3, 1.9), (0, 1.75, 8.9), mat=m_win),
        create_box("arch_l", (0.3, 1.2, 1.9), (-1.75, 0, 8.9), mat=m_win),
        create_box("arch_r", (0.3, 1.2, 1.9), (1.75, 0, 8.9), mat=m_win),
    ]
    obj = join_objects(parts, name)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj


def build_windmill():
    """Upright Dutch/Ghibli windmill with 4 crisp vertical lattice blades facing -Y (South)."""
    m_wall = make_mat("MAT_WindmillWhite", "#F8F4EC", roughness=0.88)
    m_roof = make_mat("MAT_Terracotta", "#E26C44", roughness=0.82)
    m_wood = make_mat("MAT_WarmWood", "#7A5234", roughness=0.88)
    m_sail = make_mat("MAT_WindmillSail", "#FFFDF8", roughness=0.72, emission_strength=0.14)

    tower_parts = [
        create_cone("shaft", 3.1, 2.05, 11.4, 16, (0, 0, 5.7), mat=m_wall, smooth=True),
        create_cone("cap", 2.45, 0.18, 2.6, 16, (0, 0, 12.5), mat=m_roof, smooth=True),
        create_box("door", (1.25, 0.3, 2.1), (0, -2.95, 1.05), mat=m_wood),
        create_box("balcony", (5.4, 5.4, 0.28), (0, 0, 2.8), mat=m_wood),
        create_cone("hub_housing", 0.52, 0.44, 1.5, 10, (0, -2.2, 10.6), rot=(math.pi / 2, 0, 0), mat=m_wood, smooth=True),
    ]
    tower = join_objects(tower_parts, "SM_Windmill")
    bpy.context.view_layer.objects.active = tower
    # CRITICAL: Apply location=True so tower.location is (0, 0, 0) and WindmillBlades attach right onto the hub!
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Build upright 4-blade rotor strictly around local origin (0, 0, 0) in the XZ plane!
    bm = bmesh.new()
    mat_map = [m_wood, m_sail]
    blade_mesh = bpy.data.meshes.new("WindmillBladesMesh")
    blade_obj = bpy.data.objects.new("WindmillBlades", blade_mesh)
    for m in mat_map:
        blade_obj.data.materials.append(m)

    def add_box_bm(cx, cy, cz, sx, sy, sz, rot_y, mat_idx):
        res = bmesh.ops.create_cube(bm, size=1.0)
        rot_m = Euler((0.0, rot_y, 0.0), "XYZ").to_matrix()
        for v in res["verts"]:
            p = Vector((cx + v.co.x * sx, cy + v.co.y * sy, cz + v.co.z * sz))
            v.co = rot_m @ p
        for f in set(f for v in res["verts"] for f in v.link_faces):
            f.material_index = mat_idx

    # Hub cap
    add_box_bm(0.0, 0.0, 0.0, 0.85, 0.55, 0.85, 0.0, 0)
    # 4 upright blades radiating outward in the XZ plane (rotated cleanly around Y axis!)
    for i in range(4):
        ang = i * (math.pi * 0.5) + 0.52
        add_box_bm(0.0, -0.02, 4.1, 0.30, 0.16, 8.2, ang, 0)
        add_box_bm(0.75, -0.10, 4.55, 1.38, 0.07, 6.2, ang, 1)

    bm.to_mesh(blade_mesh)
    bm.free()
    bpy.context.scene.collection.objects.link(blade_obj)
    blade_obj.location = (0.0, -2.75, 10.6)
    blade_obj.parent = tower
    return tower, blade_obj


def make_foliage_card_mat(name="MAT_FoliageLeafCard", color_hex="#56A94A"):
    """Procedural clean elliptical foliage-card material for Blender preview (upgraded in Three.js)."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_rgba(color_hex)
    bsdf.inputs["Roughness"].default_value = 0.88
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.03
    uv = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uv.outputs["UV"], sep.inputs["Vector"])
    # Clean radial alpha disc in Blender preview (no external photos!)
    v_sub = nt.nodes.new("ShaderNodeVectorMath")
    v_sub.operation = "DISTANCE"
    v_sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(uv.outputs["UV"], v_sub.inputs[0])
    lt = nt.nodes.new("ShaderNodeMath")
    lt.operation = "LESS_THAN"
    lt.inputs[1].default_value = 0.44
    nt.links.new(v_sub.outputs["Value"], lt.inputs[0])
    nt.links.new(lt.outputs["Value"], bsdf.inputs["Alpha"])
    return mat


def build_radial_foliage_layers(base_name, clusters, seed=7, card_density=20, core_hex="#469244", card_hex="#5CB04D"):
    """Build solid inner foliage cores + outer painterly leaf cards with FORCED per-cluster outward radial normals!

    Every vertex normal on both the inner core AND every outer leaf card is explicitly overwritten to
    point radially outward from its own foliage cluster sphere center C_k (blended 16% with canopy center),
    creating clean, sculptural Studio Ghibli light-and-shadow foliage masses with fluffy silhouettes.
    """
    rng = random.Random(seed)
    m_core = make_mat(f"MAT_{base_name}_FoliageCore", core_hex, roughness=0.90, spec=0.03)
    m_card = make_foliage_card_mat(f"MAT_{base_name}_FoliageLeafCard", card_hex)

    # Canopy macro center shifted slightly downward so canopy underside smoothly wraps into cool shade
    canopy_center = Vector((
        sum(c[0] for c in clusters) / len(clusters),
        sum(c[1] for c in clusters) / len(clusters),
        sum(c[2] for c in clusters) / len(clusters) - 0.35,
    ))

    # --- 1. Solid inner foliage cluster cores (prevents hollow sky holes inside crown) ---
    bm_core = bmesh.new()
    core_norms = []
    for cx, cy, cz, r, sz in clusters:
        c_vec = Vector((cx, cy, cz))
        res = bmesh.ops.create_icosphere(bm_core, subdivisions=2, radius=r * 0.78)
        for v in res["verts"]:
            v.co.x = cx + v.co.x
            v.co.y = cy + v.co.y
            v.co.z = cz + v.co.z * sz
            n_cl = (v.co - c_vec)
            n_cl = n_cl.normalized() if n_cl.length > 1e-5 else Vector((0, 0, 1))
            n_ca = (v.co - canopy_center)
            n_ca = n_ca.normalized() if n_ca.length > 1e-5 else Vector((0, 0, 1))
            forced = (n_cl * 0.84 + n_ca * 0.16).normalized()
            core_norms.append(forced)

    core_mesh = bpy.data.meshes.new(f"{base_name}_CoreMesh")
    bm_core.to_mesh(core_mesh)
    bm_core.free()
    core_mesh.polygons.foreach_set("use_smooth", [True] * len(core_mesh.polygons))
    core_mesh.update()
    core_mesh.normals_split_custom_set_from_vertices([tuple(n) for n in core_norms])
    core_mesh.update()

    core_obj = bpy.data.objects.new(f"{base_name}_Core", core_mesh)
    bpy.context.scene.collection.objects.link(core_obj)
    core_obj.data.materials.append(m_core)

    # --- 2. Outer painterly leaf-card shell with FORCED cluster-center radial normals ---
    bm_cards = bmesh.new()
    uv_layer = bm_cards.loops.layers.uv.new("UVMap")
    card_norms = []
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))

    for cx, cy, cz, r, sz in clusters:
        c_vec = Vector((cx, cy, cz))
        for j in range(card_density):
            # Fibonacci sphere distribution biased slightly upward so crown top & sides stay lush
            frac = (j + 0.5) / card_density
            y_u = 1.0 - frac * 1.78  # covers upper + mid + lower-flank hemisphere (-0.78..+1.0)
            rad_xy = math.sqrt(max(0.0, 1.0 - y_u * y_u))
            theta = golden_angle * j + rng.uniform(-0.22, 0.22)
            dir_u = Vector((math.cos(theta) * rad_xy, math.sin(theta) * rad_xy, y_u)).normalized()

            shell_r = r * rng.uniform(0.84, 1.03)
            card_pos = Vector((
                cx + dir_u.x * shell_r,
                cy + dir_u.y * shell_r,
                cz + dir_u.z * shell_r * sz,
            ))

            # Tangent frame facing roughly outward along dir_u with slight organic painterly tilt
            up_ref = Vector((0, 0, 1)) if abs(dir_u.z) < 0.92 else Vector((1, 0, 0))
            tan_u = dir_u.cross(up_ref).normalized()
            tan_v = dir_u.cross(tan_u).normalized()

            roll = rng.uniform(0.0, math.tau)
            cr, sr_ang = math.cos(roll), math.sin(roll)
            ru = tan_u * cr + tan_v * sr_ang
            rv = -tan_u * sr_ang + tan_v * cr

            # Add subtle outward tilt so silhouette reads fluffy from every angle
            tilt_u = rng.uniform(-0.34, 0.34)
            tilt_v = rng.uniform(-0.34, 0.34)
            ru = (ru + dir_u * tilt_u).normalized()
            rv = (rv + dir_u * tilt_v).normalized()

            half_s = r * rng.uniform(0.38, 0.54)
            corners = [
                card_pos - ru * half_s - rv * half_s,
                card_pos + ru * half_s - rv * half_s,
                card_pos + ru * half_s + rv * half_s,
                card_pos - ru * half_s + rv * half_s,
            ]
            verts = []
            for p in corners:
                v = bm_cards.verts.new(p)
                verts.append(v)
                # FORCE every leaf-card vertex normal radially outward from cluster center C_k!
                n_cl = (p - c_vec)
                n_cl = n_cl.normalized() if n_cl.length > 1e-5 else dir_u
                n_ca = (p - canopy_center)
                n_ca = n_ca.normalized() if n_ca.length > 1e-5 else dir_u
                forced = (n_cl * 0.85 + n_ca * 0.15).normalized()
                card_norms.append(forced)

            face = bm_cards.faces.new(verts)
            uvs = ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))
            for loop, uv_co in zip(face.loops, uvs):
                loop[uv_layer].uv = uv_co

    cards_mesh = bpy.data.meshes.new(f"{base_name}_LeafCardsMesh")
    bm_cards.to_mesh(cards_mesh)
    bm_cards.free()
    cards_mesh.polygons.foreach_set("use_smooth", [True] * len(cards_mesh.polygons))
    cards_mesh.update()
    cards_mesh.normals_split_custom_set_from_vertices([tuple(n) for n in card_norms])
    cards_mesh.update()

    cards_obj = bpy.data.objects.new(f"{base_name}_LeafCards", cards_mesh)
    bpy.context.scene.collection.objects.link(cards_obj)
    cards_obj.data.materials.append(m_card)
    return core_obj, cards_obj


def build_broadleaf_tree(name="SM_TreeBroadleaf", seed=7):
    m_trunk = make_mat("MAT_TreeBark", "#6E4F37", roughness=0.92)
    # Tapered trunk + 4 sturdy boughs extending deeply INTO the foliage clusters (never detached!)
    trunk_parts = [
        create_cone("t0", 0.56, 0.30, 4.1, 8, (0, 0, 2.05), mat=m_trunk),
        create_cone("b1", 0.26, 0.13, 2.5, 6, (0.62, 0.22, 3.95), rot=(0.24, 0.58, 0.12), mat=m_trunk),
        create_cone("b2", 0.25, 0.12, 2.4, 6, (-0.58, -0.18, 3.85), rot=(-0.22, -0.55, 0.28), mat=m_trunk),
        create_cone("b3", 0.22, 0.11, 2.2, 6, (0.14, 0.58, 3.90), rot=(-0.54, 0.16, 0.0), mat=m_trunk),
        create_cone("b4", 0.22, 0.11, 2.1, 6, (-0.12, -0.54, 3.80), rot=(0.52, -0.14, 0.0), mat=m_trunk),
    ]
    trunk = join_objects(trunk_parts, name)
    bpy.context.view_layer.objects.active = trunk
    # CRITICAL: Apply location=True so trunk.location is strictly (0, 0, 0) before parenting foliage!
    # Otherwise child canopy meshes inherit trunk.location.z (+2.05m) and float detached above the branches!
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # 8 lush overlapping foliage cluster spheres cradling the upper trunk & bough tips (z = 3.2..7.5)
    clusters = [
        (0.0, 0.0, 4.95, 2.25, 0.88),
        (1.55, 0.36, 4.35, 1.75, 0.85),
        (-1.52, -0.28, 4.30, 1.78, 0.85),
        (0.26, 1.42, 4.42, 1.68, 0.84),
        (-0.24, -1.38, 4.36, 1.66, 0.85),
        (0.85, -0.78, 5.75, 1.48, 0.88),
        (-0.85, 0.80, 5.72, 1.50, 0.86),
        (0.04, 0.10, 6.42, 1.32, 0.86),
    ]
    core_obj, cards_obj = build_radial_foliage_layers(
        name, clusters, seed=seed, card_density=20, core_hex="#428F44", card_hex="#59B04E"
    )
    core_obj.parent = trunk
    cards_obj.parent = trunk
    return [trunk, core_obj, cards_obj]


def build_pine_tree(name="SM_TreePine", seed=19):
    """Organic painterly Ghibli spruce/cypress with irregular scalloped bough clusters & radial leaf cards (NOT rigid cones!)."""
    rng = random.Random(seed)
    m_trunk = make_mat("MAT_TreeBark", "#5A4230", roughness=0.92)
    m_core = make_mat(f"MAT_{name}_FoliageCore", "#2D614B", roughness=0.90, spec=0.03)
    m_card = make_foliage_card_mat(f"MAT_{name}_FoliageLeafCard", "#3C7D58")

    # Slender grounded tapered trunk extending deep into upper boughs
    trunk = create_cone("trunk", 0.24, 0.08, 4.4, 8, (0, 0, 2.2), mat=m_trunk)
    trunk.name = name
    bpy.ops.object.select_all(action="DESELECT")
    trunk.select_set(True)
    bpy.context.view_layer.objects.active = trunk
    # CRITICAL: Apply location=True while selected so trunk.location is strictly (0, 0, 0)!
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # 1. Organic overlapping scalloped bough clusters tapering upward into a soft conifer spire
    #    (named SM_TreePine_Canopy to preserve grounding verification contract!)
    bm_core = bmesh.new()
    core_norms = []
    canopy_center = Vector((0.0, 0.0, 3.85))
    bough_clusters = []

    # 5 staggered tiers of radiating plump evergreen boughs (organic asymmetric rhythm!)
    tier_specs = [
        (2.15, 6, 1.05, 0.92, 0.62),
        (3.25, 6, 0.88, 0.80, 0.62),
        (4.30, 5, 0.68, 0.68, 0.66),
        (5.28, 4, 0.46, 0.56, 0.72),
        (6.15, 3, 0.24, 0.44, 0.82),
    ]
    for t_idx, (tz, count, ring_r, lobe_r, sz) in enumerate(tier_specs):
        base_ang = t_idx * 0.72 + rng.uniform(-0.2, 0.2)
        # Central inner core lobe per tier so no gaps ever show through the silhouette
        bough_clusters.append((0.0, 0.0, tz + 0.12, lobe_r * 0.96, sz * 1.10))
        for k in range(count):
            ang = base_ang + (k / count) * math.tau + rng.uniform(-0.22, 0.22)
            rr = ring_r * rng.uniform(0.84, 1.14)
            bx = math.cos(ang) * rr
            by = math.sin(ang) * rr
            bz = tz + rng.uniform(-0.18, 0.16)
            br = lobe_r * rng.uniform(0.82, 1.12)
            bough_clusters.append((bx, by, bz, br, sz))
    # Soft tapered top conifer finial crown
    bough_clusters.append((0.0, 0.0, 6.88, 0.36, 1.38))

    for cx, cy, cz, r, sz in bough_clusters:
        c_vec = Vector((cx, cy, cz))
        res = bmesh.ops.create_icosphere(bm_core, subdivisions=2, radius=r * 0.82)
        for v in res["verts"]:
            v.co.x = cx + v.co.x
            v.co.y = cy + v.co.y
            v.co.z = cz + v.co.z * sz
            n_cl = (v.co - c_vec)
            n_cl = n_cl.normalized() if n_cl.length > 1e-5 else Vector((0, 0, 1))
            n_ca = (v.co - canopy_center)
            n_ca = n_ca.normalized() if n_ca.length > 1e-5 else Vector((0, 0, 1))
            # Strong canopy-center blend makes the whole conifer read as ONE clean painterly 3-band volume!
            forced = (n_cl * 0.56 + n_ca * 0.44).normalized()
            core_norms.append(forced)

    canopy_mesh = bpy.data.meshes.new(f"{name}_CanopyMesh")
    bm_core.to_mesh(canopy_mesh)
    bm_core.free()
    canopy_mesh.polygons.foreach_set("use_smooth", [True] * len(canopy_mesh.polygons))
    canopy_mesh.update()
    canopy_mesh.normals_split_custom_set_from_vertices([tuple(n) for n in core_norms])
    canopy_mesh.update()

    canopy = bpy.data.objects.new(f"{name}_Canopy", canopy_mesh)
    bpy.context.scene.collection.objects.link(canopy)
    canopy.data.materials.append(m_core)
    canopy.parent = trunk

    # 2. Outer feathery painterly leaf cards hugging the scalloped bough tips (zero hard geometric edges!)
    bm_cards = bmesh.new()
    uv_layer = bm_cards.loops.layers.uv.new("UVMap")
    card_norms = []
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))

    for cx, cy, cz, r, sz in bough_clusters:
        c_vec = Vector((cx, cy, cz))
        cards_per_lobe = 6 if r > 0.5 else 4
        for j in range(cards_per_lobe):
            frac = (j + 0.5) / cards_per_lobe
            y_u = 0.85 - frac * 1.35
            rad_xy = math.sqrt(max(0.0, 1.0 - y_u * y_u))
            theta = golden_angle * (j + 1) + rng.uniform(-0.35, 0.35)
            dir_u = Vector((math.cos(theta) * rad_xy, math.sin(theta) * rad_xy, y_u)).normalized()

            shell_r = r * rng.uniform(0.76, 0.96)
            card_pos = Vector((cx + dir_u.x * shell_r, cy + dir_u.y * shell_r, cz + dir_u.z * shell_r * sz))
            up_ref = Vector((0, 0, 1)) if abs(dir_u.z) < 0.92 else Vector((1, 0, 0))
            tan_u = dir_u.cross(up_ref).normalized()
            tan_v = dir_u.cross(tan_u).normalized()

            roll = rng.uniform(0.0, math.tau)
            cr, sr_ang = math.cos(roll), math.sin(roll)
            ru = (tan_u * cr + tan_v * sr_ang + dir_u * rng.uniform(-0.28, 0.28)).normalized()
            rv = (-tan_u * sr_ang + tan_v * cr + dir_u * rng.uniform(-0.28, 0.28)).normalized()

            half_s = r * rng.uniform(0.46, 0.64)
            corners = [
                card_pos - ru * half_s - rv * half_s,
                card_pos + ru * half_s - rv * half_s,
                card_pos + ru * half_s + rv * half_s,
                card_pos - ru * half_s + rv * half_s,
            ]
            verts = []
            for p in corners:
                verts.append(bm_cards.verts.new(p))
                n_cl = (p - c_vec)
                n_cl = n_cl.normalized() if n_cl.length > 1e-5 else dir_u
                n_ca = (p - canopy_center)
                n_ca = n_ca.normalized() if n_ca.length > 1e-5 else dir_u
                card_norms.append((n_cl * 0.55 + n_ca * 0.45).normalized())
            face = bm_cards.faces.new(verts)
            for loop, uv_co in zip(face.loops, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
                loop[uv_layer].uv = uv_co

    cards_mesh = bpy.data.meshes.new(f"{name}_LeafCardsMesh")
    bm_cards.to_mesh(cards_mesh)
    bm_cards.free()
    cards_mesh.polygons.foreach_set("use_smooth", [True] * len(cards_mesh.polygons))
    cards_mesh.update()
    cards_mesh.normals_split_custom_set_from_vertices([tuple(n) for n in card_norms])
    cards_mesh.update()

    cards_obj = bpy.data.objects.new(f"{name}_LeafCards", cards_mesh)
    bpy.context.scene.collection.objects.link(cards_obj)
    cards_obj.data.materials.append(m_card)
    cards_obj.parent = trunk
    return [trunk, canopy, cards_obj]


def build_palm_tree(name="SM_TreePalm"):
    m_trunk = make_mat("MAT_PalmBark", "#9A744B", roughness=0.9)
    m_frond = make_mat("MAT_PalmGreen", "#49A84A", roughness=0.84, spec=0.1)
    m_coco = make_mat("MAT_CoconutBrown", "#6F4322", roughness=0.85)
    parts = []
    cur = Vector((0, 0, 0))
    for i in range(6):
        tilt = 0.08 + i * 0.06
        parts.append(create_cone(f"seg_{i}", 0.34 - i * 0.03, 0.30 - i * 0.03, 1.35, 8, (cur.x, cur.y, cur.z + 0.65), rot=(0, tilt, 0), mat=m_trunk))
        cur.x += math.sin(tilt) * 1.12
        cur.z += math.cos(tilt) * 1.12
    for i in range(7):
        ang = i * (math.tau / 7.0)
        frond = create_uv_sphere(f"frond_{i}", 1.1, (0, 0, 0), scale=(0.45, 2.1, 0.16), segs=8, rings=5, mat=m_frond)
        frond.location = (cur.x + math.sin(ang) * 1.6, cur.y + math.cos(ang) * 1.6, cur.z + 0.15)
        frond.rotation_euler = Euler((-0.38, 0.0, -ang), "XYZ")
        bpy.context.view_layer.objects.active = frond
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        parts.append(frond)
    for c_ang in (0.2, 2.1, 4.2):
        parts.append(create_uv_sphere(f"coco_{c_ang:.1f}", 0.24, (cur.x + math.cos(c_ang) * 0.32, cur.y + math.sin(c_ang) * 0.32, cur.z - 0.35), segs=7, rings=5, mat=m_coco))
    return join_objects(parts, name)


def build_bush(name="SM_Bush", seed=23):
    # 4 overlapping low-mound foliage cluster spheres (solid inner core + outer painterly leaf cards)
    clusters = [
        (0.0, 0.0, 0.72, 1.08, 0.76),
        (0.88, 0.22, 0.56, 0.84, 0.72),
        (-0.84, -0.24, 0.54, 0.82, 0.72),
        (0.10, -0.58, 0.62, 0.76, 0.74),
    ]
    core_obj, cards_obj = build_radial_foliage_layers(
        name, clusters, seed=seed, card_density=16, core_hex="#408D42", card_hex="#56AA4B"
    )
    cards_obj.parent = core_obj
    return [core_obj, cards_obj]


def build_rock(name="SM_Rock"):
    m_rock = make_mat("MAT_CoastalRock", "#979E9F", roughness=0.95, spec=0.06)
    return join_objects([
        create_uv_sphere("r0", 1.25, (0, 0, 0.55), scale=(1.35, 1.0, 0.65), segs=7, rings=5, mat=m_rock),
        create_uv_sphere("r1", 0.85, (0.95, 0.45, 0.42), scale=(1.1, 0.9, 0.58), segs=7, rings=5, mat=m_rock),
    ], name)


def build_pier(name="SM_Pier"):
    m_wood = make_mat("MAT_PierWood", "#9B6F46", roughness=0.9)
    m_dark = make_mat("MAT_PierPost", "#6B4B30", roughness=0.92)
    parts = []
    for i in range(24):
        parts.append(create_box(f"plank_{i}", (3.8, 0.62, 0.16), (0, -i * 0.72, 1.05), mat=m_wood))
    parts.append(create_box("beam_l", (0.28, 17.5, 0.26), (-1.4, -8.3, 0.85), mat=m_dark))
    parts.append(create_box("beam_r", (0.28, 17.5, 0.26), (1.4, -8.3, 0.85), mat=m_dark))
    for py in (-0.6, -5.2, -10.0, -15.6):
        parts.append(create_cone(f"post_l_{py}", 0.20, 0.17, 4.4, 8, (-1.65, py, -0.5), mat=m_dark))
        parts.append(create_cone(f"post_r_{py}", 0.20, 0.17, 4.4, 8, (1.65, py, -0.5), mat=m_dark))
    return join_objects(parts, name)


def build_sailboat(name="SM_Sailboat"):
    m_hull = make_mat("MAT_BoatWood", "#A56B3E", roughness=0.82)
    m_trim = make_mat("MAT_BoatTrim", "#F4EFE2", roughness=0.85)
    m_sail = make_mat("MAT_BoatSail", "#FFFDF7", roughness=0.72)
    m_mast = make_mat("MAT_PierPost", "#6B4B30", roughness=0.88)
    hull = create_uv_sphere("hull", 2.3, (0, 0, 0.62), scale=(0.76, 1.9, 0.44), segs=12, rings=8, mat=m_hull)
    deck = create_box("deck", (2.4, 5.6, 0.18), (0, 0, 0.94), mat=m_trim)
    mast = create_cone("mast", 0.12, 0.08, 6.4, 8, (0, 0.2, 3.9), mat=m_mast)
    boom = create_cone("boom", 0.08, 0.06, 3.8, 8, (0, -1.6, 2.05), rot=(math.pi / 2, 0, 0), mat=m_mast)
    bm = bmesh.new()
    v0 = bm.verts.new((0.0, 0.15, 6.9))
    v1 = bm.verts.new((0.55, -1.2, 4.2))
    v2 = bm.verts.new((0.0, -3.4, 2.1))
    v3 = bm.verts.new((0.0, 0.15, 2.1))
    bm.faces.new((v0, v1, v3))
    bm.faces.new((v1, v2, v3))
    smesh = bpy.data.meshes.new("sail_geo")
    bm.to_mesh(smesh)
    bm.free()
    sail = bpy.data.objects.new("sail", smesh)
    bpy.context.scene.collection.objects.link(sail)
    sail.data.materials.append(m_sail)
    set_smooth(sail)
    return join_objects([hull, deck, mast, boom, sail], name)


# === Hero Straw-Hat & Flowing Draped Royal-Blue-Cape Traveler ===
def build_draped_cape_part(name, z_top, z_bot, y_top, y_bot, w_top, w_bot, mat):
    """Build a gracefully flared curved vertical cloak panel hanging cleanly down the back (-Y)."""
    bm = bmesh.new()
    cols = 6
    rows = 4
    thickness = 0.04
    grid_front = []
    grid_back = []
    for r in range(rows + 1):
        v = r / rows
        z = z_top + (z_bot - z_top) * v
        y_base = y_top + (y_bot - y_top) * (v ** 1.15)
        w = w_top + (w_bot - w_top) * v
        rf, rb = [], []
        for c in range(cols + 1):
            u = (c / cols) * 2.0 - 1.0  # -1..1
            x = u * w * 0.5
            # Graceful wrap curve around shoulders + soft billow wave
            billow = (1.0 - u * u) * (0.14 + v * 0.10) + math.sin(u * math.pi * 2.0) * 0.025 * v
            y = y_base - billow
            rf.append(bm.verts.new((x, y + thickness * 0.5, z)))
            rb.append(bm.verts.new((x, y - thickness * 0.5, z)))
        grid_front.append(rf)
        grid_back.append(rb)
    for r in range(rows):
        for c in range(cols):
            bm.faces.new((grid_front[r][c], grid_front[r][c + 1], grid_front[r + 1][c + 1], grid_front[r + 1][c]))
            bm.faces.new((grid_back[r][c + 1], grid_back[r][c], grid_back[r + 1][c], grid_back[r + 1][c + 1]))
    # Hem thickness seal along edges
    for c in range(cols):
        bm.faces.new((grid_front[0][c + 1], grid_front[0][c], grid_back[0][c], grid_back[0][c + 1]))
        bm.faces.new((grid_front[rows][c], grid_front[rows][c + 1], grid_back[rows][c + 1], grid_back[rows][c]))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def build_hero_traveler(col):
    m_hat = make_mat("MAT_StrawHat", "#E7CB82", roughness=0.88, spec=0.06)
    m_band = make_mat("MAT_HatBand", "#D05B45", roughness=0.85)
    m_skin = make_mat("MAT_AnimeSkin", "#F5D2B5", roughness=0.72, spec=0.1)
    m_hair = make_mat("MAT_HairDark", "#49372C", roughness=0.82)
    m_cape = make_mat("MAT_RoyalBlueCape", "#3E67B0", roughness=0.82, spec=0.14)
    m_trim = make_mat("MAT_CapeTrim", "#F0D898", roughness=0.78)
    m_crest = make_mat("MAT_CapeCrest", "#F7F8FA", roughness=0.7, emission_strength=0.18)
    m_tunic = make_mat("MAT_TunicCream", "#EDE4CE", roughness=0.88)
    m_pants = make_mat("MAT_PantsBrown", "#7E5E4A", roughness=0.9)
    m_boots = make_mat("MAT_BootsDark", "#4C3729", roughness=0.85)

    arm_data = bpy.data.armatures.new("ARM_HeroTraveler_Data")
    arm = bpy.data.objects.new("ARM_HeroTraveler", arm_data)
    link_to_col(arm, col)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(bname, head, tail, parent=None):
        b = eb.new(bname)
        b.head = head
        b.tail = tail
        if parent:
            b.parent = eb[parent]
        return b

    add_bone("Root", (0, 0, 0.0), (0, 0, 0.25))
    add_bone("Pelvis", (0, 0, 0.88), (0, 0, 1.05), "Root")
    add_bone("Spine", (0, 0, 1.05), (0, 0, 1.38), "Pelvis")
    add_bone("Head", (0, 0, 1.38), (0, 0, 1.72), "Spine")
    add_bone("Arm_L", (-0.24, 0, 1.34), (-0.32, 0, 0.88), "Spine")
    add_bone("Arm_R", (0.24, 0, 1.34), (0.32, 0, 0.88), "Spine")
    add_bone("Leg_L", (-0.11, 0, 0.88), (-0.11, 0, 0.46), "Pelvis")
    add_bone("Shin_L", (-0.11, 0, 0.46), (-0.11, 0.0, 0.05), "Leg_L")
    add_bone("Leg_R", (0.11, 0, 0.88), (0.11, 0, 0.46), "Pelvis")
    add_bone("Shin_R", (0.11, 0, 0.46), (0.11, 0.0, 0.05), "Leg_R")
    add_bone("Cape_01", (0, -0.10, 1.36), (0, -0.22, 0.96), "Spine")
    add_bone("Cape_02", (0, -0.22, 0.96), (0, -0.34, 0.56), "Cape_01")
    bpy.ops.object.mode_set(mode="OBJECT")

    tagged_parts = []
    def add_part(obj, bone_name):
        tagged_parts.append((obj, bone_name))
        return obj

    add_part(create_uv_sphere("torso", 0.21, (0, 0, 1.18), scale=(0.95, 0.72, 1.25), segs=10, rings=7, mat=m_tunic), "Spine")
    add_part(create_uv_sphere("pelvis", 0.19, (0, 0, 0.92), scale=(1.02, 0.76, 0.75), segs=10, rings=6, mat=m_pants), "Pelvis")
    add_part(create_uv_sphere("head", 0.17, (0, 0.01, 1.50), scale=(0.95, 0.95, 1.05), segs=12, rings=8, mat=m_skin), "Head")
    add_part(create_uv_sphere("hair", 0.18, (0, -0.02, 1.53), scale=(1.0, 1.02, 0.92), segs=10, rings=7, mat=m_hair), "Head")
    # Conical straw sunhat
    add_part(create_cone("hat_brim", 0.58, 0.18, 0.14, 20, (0, -0.01, 1.65), rot=(-0.08, 0, 0), mat=m_hat), "Head")
    add_part(create_cone("hat_crown", 0.20, 0.05, 0.19, 16, (0, -0.01, 1.78), rot=(-0.08, 0, 0), mat=m_hat), "Head")
    add_part(create_cone("hat_band", 0.21, 0.19, 0.05, 16, (0, -0.01, 1.71), rot=(-0.08, 0, 0), mat=m_band), "Head")

    # Slender stylized anime limbs
    add_part(create_cone("arm_l", 0.065, 0.05, 0.48, 8, (-0.28, 0, 1.12), rot=(0, 0.14, 0), mat=m_tunic), "Arm_L")
    add_part(create_cone("arm_r", 0.065, 0.05, 0.48, 8, (0.28, 0, 1.12), rot=(0, -0.14, 0), mat=m_tunic), "Arm_R")
    add_part(create_cone("leg_l", 0.085, 0.068, 0.44, 8, (-0.11, 0, 0.68), mat=m_pants), "Leg_L")
    add_part(create_cone("shin_l", 0.065, 0.052, 0.40, 8, (-0.11, 0, 0.26), mat=m_pants), "Shin_L")
    add_part(create_box("boot_l", (0.11, 0.22, 0.11), (-0.11, 0.05, 0.055), mat=m_boots), "Shin_L")
    add_part(create_cone("leg_r", 0.085, 0.068, 0.44, 8, (0.11, 0, 0.68), mat=m_pants), "Leg_R")
    add_part(create_cone("shin_r", 0.065, 0.052, 0.40, 8, (0.11, 0, 0.26), mat=m_pants), "Shin_R")
    add_part(create_box("boot_r", (0.11, 0.22, 0.11), (0.11, 0.05, 0.055), mat=m_boots), "Shin_R")

    # Slightly closer billowing seam + soften upper/lower overlap so cape flows as one continuous cloak
    add_part(build_draped_cape_part("cape_upper", 1.38, 0.90, -0.06, -0.22, 0.56, 0.90, m_cape), "Cape_01")
    add_part(create_uv_sphere("cape_crest", 0.075, (0.0, -0.34, 1.13), scale=(0.95, 0.28, 1.15), segs=10, rings=6, mat=m_crest), "Cape_01")
    add_part(build_draped_cape_part("cape_lower", 0.96, 0.54, -0.20, -0.34, 0.87, 1.18, m_cape), "Cape_02")
    add_part(build_draped_cape_part("cape_hem", 0.56, 0.49, -0.33, -0.36, 1.16, 1.22, m_trim), "Cape_02")

    mesh_objs = []
    for obj, bname in tagged_parts:
        vg = obj.vertex_groups.new(name=bname)
        vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
        mesh_objs.append(obj)

    hero_mesh = join_objects(mesh_objs, "SM_HeroTraveler")
    link_to_col(hero_mesh, col)
    hero_mesh.parent = arm
    arm_mod = hero_mesh.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm

    bpy.context.scene.render.fps = 30
    def key_bone(pbone, frame, rot_xyz):
        pbone.rotation_mode = "XYZ"
        pbone.rotation_euler = Euler(rot_xyz, "XYZ")
        pbone.keyframe_insert(data_path="rotation_euler", frame=frame)

    def make_action(aname, frames, pose_fn):
        act = bpy.data.actions.new(name=aname)
        arm.animation_data_create()
        arm.animation_data.action = act
        for f in frames:
            pose_fn(arm.pose.bones, f)
        track = arm.animation_data.nla_tracks.new()
        track.name = aname
        track.strips.new(aname, 1, act)
        arm.animation_data.action = None
        return act

    def idle_pose(pb, f):
        t = (f - 1) / 30.0 * math.tau
        key_bone(pb["Spine"], f, (0.04 * math.sin(t), 0, 0))
        key_bone(pb["Head"], f, (-0.03 * math.sin(t), 0, 0))
        key_bone(pb["Arm_L"], f, (0.04 * math.sin(t), 0, 0))
        key_bone(pb["Arm_R"], f, (-0.04 * math.sin(t), 0, 0))
        key_bone(pb["Leg_L"], f, (0, 0, 0))
        key_bone(pb["Shin_L"], f, (0, 0, 0))
        key_bone(pb["Leg_R"], f, (0, 0, 0))
        key_bone(pb["Shin_R"], f, (0, 0, 0))
        key_bone(pb["Cape_01"], f, (-0.06 - 0.06 * math.sin(t), 0, 0.04 * math.cos(t)))
        key_bone(pb["Cape_02"], f, (-0.08 - 0.10 * math.sin(t - 0.8), 0, 0.06 * math.cos(t)))

    def run_pose(pb, f):
        t = (f - 1) / 20.0 * math.tau
        s = math.sin(t)
        key_bone(pb["Spine"], f, (0.16, 0, 0.05 * s))
        key_bone(pb["Head"], f, (-0.10, 0, -0.04 * s))
        key_bone(pb["Arm_L"], f, (-0.65 * s, 0, 0))
        key_bone(pb["Arm_R"], f, (0.65 * s, 0, 0))
        key_bone(pb["Leg_L"], f, (0.72 * s, 0, 0))
        key_bone(pb["Shin_L"], f, (-0.65 * max(0.0, -s) - 0.12, 0, 0))
        key_bone(pb["Leg_R"], f, (-0.72 * s, 0, 0))
        key_bone(pb["Shin_R"], f, (-0.65 * max(0.0, s) - 0.12, 0, 0))
        # Negative X tilts lower cape gracefully backward (-Y) trailing behind running hero!
        key_bone(pb["Cape_01"], f, (-0.28 - 0.08 * math.sin(t * 2), 0, 0.08 * s))
        key_bone(pb["Cape_02"], f, (-0.24 - 0.10 * math.cos(t * 2), 0, 0.10 * s))

    def jump_pose(pb, f):
        t = (f - 1) / 16.0 * math.tau
        key_bone(pb["Spine"], f, (0.14, 0, 0))
        key_bone(pb["Head"], f, (-0.08, 0, 0))
        key_bone(pb["Arm_L"], f, (-0.65, 0, -0.2))
        key_bone(pb["Arm_R"], f, (-0.55, 0, 0.2))
        key_bone(pb["Leg_L"], f, (0.55, 0, 0))
        key_bone(pb["Shin_L"], f, (-0.7, 0, 0))
        key_bone(pb["Leg_R"], f, (-0.35, 0, 0))
        key_bone(pb["Shin_R"], f, (-0.45, 0, 0))
        key_bone(pb["Cape_01"], f, (-0.42 - 0.08 * math.sin(t), 0, 0))
        key_bone(pb["Cape_02"], f, (-0.38 - 0.10 * math.cos(t), 0, 0))

    make_action("Idle", [1, 16, 31], idle_pose)
    act_run = make_action("Run", [1, 6, 11, 16, 21], run_pose)
    make_action("Jump", [1, 9, 17], jump_pose)
    arm.animation_data.action = act_run
    bpy.context.scene.frame_set(4)
    return arm, hero_mesh


def export_glb(objs, filepath, animated=False):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=not animated,
        export_skins=animated,
        export_animations=animated,
        export_nla_strips=animated,
        export_materials="EXPORT",
    )
    print(f"[export] {os.path.basename(filepath)} ({os.path.getsize(filepath)/1024:.1f} KB)")


def build_clouds(col):
    """Layered Studio Ghibli cumulus clouds with warm cream tops & soft blue-grey undersides."""
    m_cloud_top = make_mat("MAT_CloudBright", "#F9F4E8", roughness=0.95, spec=0.0, emission_strength=0.18, emission_hex="#FCF8EE")
    m_cloud_mid = make_mat("MAT_CloudShade", "#B8CAE0", roughness=0.95, spec=0.0, emission_strength=0.08, emission_hex="#9EB6D2")

    cloud_clusters = [
        # Wide billowing banks flanking the central snow peak (leaving peak silhouette sharp & dramatic!)
        (-118, 195, 62, 34, 1.2),
        (-74, 200, 74, 38, 1.25),
        (-36, 210, 68, 30, 1.1),
        (38, 212, 70, 32, 1.15),
        (78, 198, 76, 40, 1.28),
        (124, 192, 62, 34, 1.2),
        # Soft mist collar hugging mountain base behind peak
        (0, 195, 42, 34, 0.72),
        # Upper drifting cumulus clouds framing top corners
        (-102, 175, 118, 28, 0.9),
        (106, 178, 122, 26, 0.85),
        # Southern ocean horizon clouds
        (-110, -185, 56, 32, 1.0),
        (95, -190, 62, 34, 1.05),
    ]
    rng = random.Random(42)
    for idx, (cx, cy, cz, r, sy) in enumerate(cloud_clusters):
        parts = []
        for p in range(6):
            ox = rng.uniform(-r * 0.72, r * 0.72)
            oy = rng.uniform(-r * 0.25, r * 0.25)
            oz = rng.uniform(-r * 0.26, r * 0.34)
            pr = r * rng.uniform(0.38, 0.65)
            mat = m_cloud_top if oz >= 0 else m_cloud_mid
            parts.append(create_uv_sphere(f"c_{idx}_{p}", pr, (cx + ox, cy + oy, cz + oz), scale=(1.15, 0.82, sy * 0.72), segs=12, rings=8, mat=mat))
        cobj = join_objects(parts, f"SM_Cloud_{idx}")
        link_to_col(cobj, col)


def scatter_foreground_meadow_tufts(col):
    """Dense lush foreground grass tufts & white/yellow daisies using single fast bmesh."""
    m_grass = make_mat("MAT_GrassBlade", "#76C952", roughness=0.92, spec=0.04)
    m_daisy = make_mat("MAT_DaisyWhite", "#FCFBF2", roughness=0.72, emission_strength=0.14)
    m_yellow = make_mat("MAT_Buttercup", "#F8DA52", roughness=0.72, emission_strength=0.16)

    rng = random.Random(101)
    bm_g = bmesh.new()
    bm_w = bmesh.new()
    bm_y = bmesh.new()

    for i in range(920):
        x = rng.uniform(-34.0, 34.0)
        y_b = rng.uniform(-64.0, -24.0)
        s = tm.sample_terrain(x, y_b)
        if s["path_weight"] > 0.30 or s["is_pond"] or s["is_ocean"]:
            continue
        z = s["height"]
        for k in range(3):
            ox = x + rng.uniform(-0.38, 0.38)
            oy = y_b + rng.uniform(-0.38, 0.38)
            h = rng.uniform(0.42, 0.92)
            w = 0.08
            tilt_x = rng.uniform(-0.18, 0.18)
            tilt_y = rng.uniform(-0.18, 0.18)
            v0 = bm_g.verts.new((ox - w, oy, z - 0.04))
            v1 = bm_g.verts.new((ox + w, oy, z - 0.04))
            v2 = bm_g.verts.new((ox + tilt_x, oy + tilt_y, z + h))
            bm_g.faces.new((v0, v1, v2))
        if rng.random() < 0.42:
            bm_f = bm_w if rng.random() < 0.72 else bm_y
            fr = rng.uniform(0.11, 0.21)
            fz = z + rng.uniform(0.28, 0.46)
            res = bmesh.ops.create_icosphere(bm_f, subdivisions=1, radius=fr)
            for v in res["verts"]:
                v.co.x = x + v.co.x * 1.15
                v.co.y = y_b + v.co.y * 1.15
                v.co.z = fz + v.co.z * 0.38

    for bm, name, mat in ((bm_g, "SM_MeadowTufts", m_grass), (bm_w, "SM_DaisiesWhite", m_daisy), (bm_y, "SM_DaisiesYellow", m_yellow)):
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat)
        link_to_col(obj, col)


def place_instance(template, x, y_b, scale=1.0, rot_z=0.0, col=None, z_offset=0.0):
    if isinstance(template, (list, tuple)):
        root_t = template[0]
        dup_root = root_t.copy()
        dup_root.data = root_t.data
        dup_root.location = (x, y_b, tm.get_height(x, y_b) + z_offset)
        dup_root.rotation_euler = Euler((0, 0, rot_z), "XYZ")
        dup_root.scale = (scale, scale, scale)
        link_to_col(dup_root, col)
        for child_t in template[1:]:
            dup_c = child_t.copy()
            dup_c.data = child_t.data
            dup_c.parent = dup_root
            link_to_col(dup_c, col)
        return dup_root
    dup = template.copy()
    dup.data = template.data
    dup.location = (x, y_b, tm.get_height(x, y_b) + z_offset)
    dup.rotation_euler = Euler((0, 0, rot_z), "XYZ")
    dup.scale = (scale, scale, scale)
    link_to_col(dup, col)
    return dup


def remove_template(template):
    if isinstance(template, (list, tuple)):
        for o in template:
            bpy.data.objects.remove(o, do_unlink=True)
    else:
        bpy.data.objects.remove(template, do_unlink=True)


def setup_world_and_lighting(col_light):
    world = bpy.data.worlds.new("GhibliSky")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hex_rgba("#CBE7F0")
    e_mid = ramp.color_ramp.elements.new(0.18)
    e_mid.color = hex_rgba("#6EB8E6")
    ramp.color_ramp.elements[-1].position = 0.56
    ramp.color_ramp.elements[-1].color = hex_rgba("#4A92D4")

    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 1.15
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Warm directional sunlight sweeping from upper right creating crisp diagonal Ghibli shadows
    sun_data = bpy.data.lights.new(name="LGT_SunKey", type="SUN")
    sun_data.energy = 3.0
    sun_data.color = hex_rgba("#FFF2D2")[:3]
    sun_data.angle = math.radians(2.0)
    sun = bpy.data.objects.new(name="LGT_SunKey", object_data=sun_data)
    sun.location = (65, -35, 78)
    sun.rotation_euler = Euler((math.radians(52), math.radians(16), math.radians(-42)), "XYZ")
    link_to_col(sun, col_light)


def add_camera(name, loc, target, lens=32.0, col=None):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam_data.clip_end = 1500.0
    cam = bpy.data.objects.new(name, cam_data)
    cam.location = loc
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    link_to_col(cam, col)
    return cam


def main():
    scene = clear_scene()
    col_terrain = make_collection("COL_Terrain")
    col_hero = make_collection("COL_Hero")
    col_village = make_collection("COL_Village")
    col_foliage = make_collection("COL_Foliage")
    col_coast = make_collection("COL_Coast")
    col_clouds = make_collection("COL_Sky_Clouds")
    col_light = make_collection("COL_Lighting")
    col_cams = make_collection("COL_Cameras")

    print("[build] Building terrain & water...")
    build_terrain_mesh(col_terrain)
    build_water_planes(col_terrain)

    print("[build] Building & exporting modular GLB assets...")
    cottage_a = build_cottage("SM_CottageA", "a")
    export_glb([cottage_a], os.path.join(MODELS_DIR, "cottage_a.glb"))

    cottage_b = build_cottage("SM_CottageB", "b")
    export_glb([cottage_b], os.path.join(MODELS_DIR, "cottage_b.glb"))

    bell_tower = build_bell_tower("SM_BellTower")
    export_glb([bell_tower], os.path.join(MODELS_DIR, "bell_tower.glb"))

    windmill, wm_blades = build_windmill()
    export_glb([windmill, wm_blades], os.path.join(MODELS_DIR, "windmill.glb"))

    tree_broad = build_broadleaf_tree("SM_TreeBroadleaf", seed=7)
    export_glb(tree_broad, os.path.join(MODELS_DIR, "tree_broadleaf.glb"))

    tree_pine = build_pine_tree("SM_TreePine")
    export_glb(tree_pine, os.path.join(MODELS_DIR, "tree_pine.glb"))

    tree_palm = build_palm_tree("SM_TreePalm")
    export_glb([tree_palm], os.path.join(MODELS_DIR, "tree_palm.glb"))

    bush = build_bush("SM_Bush")
    export_glb(bush, os.path.join(MODELS_DIR, "bush.glb"))

    rock = build_rock("SM_Rock")
    export_glb([rock], os.path.join(MODELS_DIR, "rock.glb"))

    pier = build_pier("SM_Pier")
    export_glb([pier], os.path.join(MODELS_DIR, "pier.glb"))

    sailboat = build_sailboat("SM_Sailboat")
    export_glb([sailboat], os.path.join(MODELS_DIR, "sailboat.glb"))

    hero_arm, hero_mesh = build_hero_traveler(col_hero)
    export_glb([hero_arm, hero_mesh], os.path.join(MODELS_DIR, "hero_traveler.glb"), animated=True)

    # Assemble Full Scene Composition
    hx, hy = -1.2, -49.5
    hero_arm.location = (hx, hy, tm.get_height(hx, hy))
    hero_arm.rotation_euler = Euler((0, 0, -0.06), "XYZ")

    # Village cluster (left midground)
    place_instance(cottage_a, -22.0, 22.0, 1.0, 0.25, col_village)
    place_instance(cottage_b, -30.5, 25.5, 1.05, -0.15, col_village)
    place_instance(cottage_a, -39.0, 20.5, 0.92, 0.55, col_village)
    place_instance(cottage_a, -14.5, 28.0, 0.95, -0.45, col_village)
    place_instance(cottage_b, -46.0, 29.0, 0.9, 0.18, col_village)
    bell_tower.location = (-25.5, 29.5, tm.get_height(-25.5, 29.5))
    bell_tower.rotation_euler = Euler((0, 0, 0.12), "XYZ")
    link_to_col(bell_tower, col_village)

    cottage_a.location = (18.0, 20.0, tm.get_height(18.0, 20.0))
    cottage_a.rotation_euler = Euler((0, 0, -0.35), "XYZ")
    link_to_col(cottage_a, col_village)
    cottage_b.location = (25.5, 15.0, tm.get_height(25.5, 15.0))
    cottage_b.scale = (0.78, 0.78, 0.78)
    cottage_b.rotation_euler = Euler((0, 0, 0.4), "XYZ")
    link_to_col(cottage_b, col_village)

    # Spinning white windmill (right midground knoll)
    windmill.location = (36.0, 16.0, tm.get_height(36.0, 16.0))
    windmill.rotation_euler = Euler((0, 0, 0.22), "XYZ")
    link_to_col(windmill, col_village)
    link_to_col(wm_blades, col_village)
    scene.frame_start = 1
    scene.frame_end = 108
    wm_blades.rotation_mode = "XYZ"
    wm_blades.rotation_euler = Euler((0, 0, 0), "XYZ")
    wm_blades.keyframe_insert(data_path="rotation_euler", frame=1)
    wm_blades.rotation_euler = Euler((0, math.tau * 0.65, 0), "XYZ")
    wm_blades.keyframe_insert(data_path="rotation_euler", frame=108)

    # Broadleaf groves & bushes framing valley
    rng = random.Random(2026)
    broad_spots = [
        (-52, 8, 1.35), (-45, -2, 1.15), (-38, -12, 1.05), (-56, 26, 1.4),
        (-34, 10, 0.95), (-18, 4, 0.88), (-62, -14, 1.3), (-44, -28, 1.12),
        (54, 4, 1.25), (48, -10, 1.15), (60, -18, 1.3), (36, -24, 1.0),
        (68, 22, 1.35), (12, 34, 1.05), (-4, 38, 1.15),
    ]
    for bx, by, bs in broad_spots:
        place_instance(tree_broad, bx, by, bs, rng.uniform(0, math.tau), col_foliage)
    remove_template(tree_broad)

    bush_spots = [
        (-16, -24, 1.3), (-11, -28, 1.0), (14, -26, 1.25), (26, -18, 1.15),
        (-24, -12, 1.2), (4, -12, 0.95), (-36, 16, 1.1), (46, 8, 1.2),
        (32, 6, 1.0), (-20, 12, 1.05), (52, -24, 1.35), (-30, -34, 1.1),
    ]
    for bx, by, bs in bush_spots:
        place_instance(bush, bx, by, bs, rng.uniform(0, math.tau), col_foliage)
    remove_template(bush)

    # Dense lush alpine pine forest belt hugging the base of the rolling green foothills!
    for i in range(210):
        px = rng.uniform(-115.0, 115.0)
        py = rng.uniform(43.0, 65.0)
        ph = tm.get_height(px, py)
        if 7.5 < ph < 22.5:
            place_instance(tree_pine, px, py, rng.uniform(0.78, 1.18), rng.uniform(0, math.tau), col_foliage)
    remove_template(tree_pine)

    # Southern cove palms, long pier extending into turquoise water, sailboat & coastal rocks
    palm_spots = [(-18, -82, 1.05), (-26, -86, 1.2), (16, -84, 1.1), (26, -80, 0.95), (58, -122, 0.95), (-68, -118, 1.0)]
    for px, py, ps in palm_spots:
        place_instance(tree_palm, px, py, ps, rng.uniform(0, math.tau), col_coast)
    bpy.data.objects.remove(tree_palm, do_unlink=True)

    pier.location = (6.0, -96.5, tm.SEA_LEVEL + 0.15)
    pier.rotation_euler = Euler((0, 0, 0.05), "XYZ")
    link_to_col(pier, col_coast)

    sailboat.location = (18.0, -112.0, tm.SEA_LEVEL - 0.12)
    sailboat.rotation_euler = Euler((0, 0, 0.85), "XYZ")
    link_to_col(sailboat, col_coast)

    for rx, ry, rs in [(-34, -84, 1.4), (32, -88, 1.6), (-12, -14, 0.75), (30, -15, 0.85)]:
        place_instance(rock, rx, ry, rs, rng.uniform(0, math.tau), col_coast)
    bpy.data.objects.remove(rock, do_unlink=True)

    scatter_foreground_meadow_tufts(col_foliage)
    build_clouds(col_clouds)
    setup_world_and_lighting(col_light)

    # Pull Hero Camera slightly wider so windmill + full village + hero legs breathe effortlessly!
    cam_hero = add_camera(
        "CAM_Hero",
        (0.0, -59.2, tm.get_height(0.0, -59.2) + 2.65),
        (2.0, 26.0, 19.5),
        lens=27.0,
        col=col_cams,
    )
    cam_coast = add_camera(
        "CAM_Coast",
        (40.0, -56.0, tm.get_height(40.0, -56.0) + 12.0),
        (4.0, -104.0, 2.0),
        lens=28.0,
        col=col_cams,
    )
    cam_show = add_camera(
        "CAM_Showcase",
        (4.5, -60.5, tm.get_height(4.5, -60.5) + 3.0),
        (0.0, 26.0, 19.5),
        lens=31.0,
        col=col_cams,
    )
    cam_show.keyframe_insert(data_path="location", frame=1)
    cam_show.location = (-3.2, -55.0, tm.get_height(-3.2, -55.0) + 2.65)
    cam_show.keyframe_insert(data_path="location", frame=108)
    scene.camera = cam_hero

    scene.render.engine = "BLENDER_EEVEE_NEXT"
    try:
        scene.eevee.taa_render_samples = 16
    except Exception:
        pass
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
        scene.view_settings.exposure = 0.0
    except Exception:
        pass

    try:
        bpy.ops.file.pack_all()
    except Exception:
        pass
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print(f"[save] Saved {BLEND_PATH} ({os.path.getsize(BLEND_PATH)/1024:.1f} KB)")

    if os.environ.get("SKIP_PREVIEW") != "1":
        scene.frame_set(4)
        scene.camera = cam_hero
        scene.render.filepath = os.path.join(PREVIEWS_DIR, "preview_hero.png")
        bpy.ops.render.render(write_still=True)

        scene.camera = cam_coast
        scene.render.filepath = os.path.join(PREVIEWS_DIR, "preview_coast.png")
        bpy.ops.render.render(write_still=True)
        scene.camera = cam_hero

    print("[done] Blender build complete.")


if __name__ == "__main__":
    main()
