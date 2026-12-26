"""Headless Cycles L4 GPU render script executed inside Google Colab.

Renders:
  1. hero_reference_view.png (1920x1080, denoised Cycles GPU)
  2. island_coast_overlook.png (1920x1080, denoised Cycles GPU)
  3. frames/frame_####.png (108 frames @ 1280x720 for 4.5s @ 24fps MP4 via ffmpeg)
"""
import os
import sys
import bpy

OUT_DIR = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/content/out"
os.makedirs(OUT_DIR, exist_ok=True)
FRAMES_DIR = os.path.join(OUT_DIR, "frames")
os.makedirs(FRAMES_DIR, exist_ok=True)

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "GPU"
scene.cycles.use_denoising = True
try:
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
except Exception:
    pass

# Enable OPTIX (preferred on L4) or CUDA fallback
prefs = bpy.context.preferences.addons["cycles"].preferences
configured = False
for backend in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = backend
        prefs.get_devices()
        gpu_devices = [d for d in prefs.devices if d.type == backend]
        if gpu_devices:
            for d in prefs.devices:
                d.use = (d.type == backend)
            print(f"[colab_render] Enabled Cycles backend={backend} with {len(gpu_devices)} GPU(s)")
            configured = True
            break
    except Exception as exc:
        print(f"[colab_render] Backend {backend} unavailable: {exc}")

if not configured:
    print("[colab_render] WARNING: No GPU backend detected, using CPU fallback.")
    scene.cycles.device = "CPU"

try:
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.08
except Exception:
    pass

scene.render.image_settings.file_format = "PNG"

# 1. Hero Reference View (1920x1080, 64 denoised samples)
scene.frame_set(4)
scene.camera = bpy.data.objects["CAM_Hero"]
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.cycles.samples = 64
scene.render.filepath = os.path.join(OUT_DIR, "hero_reference_view.png")
print("[colab_render] Rendering hero_reference_view.png...")
bpy.ops.render.render(write_still=True)

# 2. Island Coast Overlook (1920x1080, 64 denoised samples)
scene.camera = bpy.data.objects["CAM_Coast"]
scene.render.filepath = os.path.join(OUT_DIR, "island_coast_overlook.png")
print("[colab_render] Rendering island_coast_overlook.png...")
bpy.ops.render.render(write_still=True)

# 3. 4.5s Showcase Animation (108 frames @ 24fps, 1280x720, 28 denoised samples)
scene.camera = bpy.data.objects["CAM_Showcase"]
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.fps = 24
scene.cycles.samples = 28
scene.frame_start = 1
scene.frame_end = 108
scene.render.filepath = os.path.join(FRAMES_DIR, "frame_")
print("[colab_render] Rendering 108 animation frames...")
bpy.ops.render.render(animation=True)
print("[colab_render] All renders complete.")
