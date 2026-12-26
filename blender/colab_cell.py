import os, re, shutil, subprocess, sys, traceback, urllib.request

DRIVE_DIR = "/content/drive/MyDrive/ghibli_island_renders"
OUT_DRIVE = os.path.join(DRIVE_DIR, "out")
OUT_LOCAL = "/content/out"

def run(cmd, check=True):
    print(">>", cmd, flush=True)
    res = subprocess.run(cmd, shell=True)
    if check and res.returncode != 0:
        raise RuntimeError(f"Command failed ({res.returncode}): {cmd}")
    return res.returncode

status_lines = []
try:
    print("=== [1/6] Checking GPU ===", flush=True)
    smi = subprocess.check_output("nvidia-smi", shell=True, text=True)
    print(smi, flush=True)
    status_lines.append("GPU:\n" + smi.splitlines()[8] if len(smi.splitlines()) > 8 else "GPU OK")

    print("=== [2/6] Mounting Google Drive ===", flush=True)
    if not os.path.exists(DRIVE_DIR):
        from google.colab import drive
        drive.mount("/content/drive", force_remount=False)
    blend_path = os.path.join(DRIVE_DIR, "ghibli_island.blend")
    script_path = os.path.join(DRIVE_DIR, "colab_render.py")
    assert os.path.exists(blend_path), f"Missing {blend_path}"
    assert os.path.exists(script_path), f"Missing {script_path}"
    os.makedirs(OUT_DRIVE, exist_ok=True)
    os.makedirs(OUT_LOCAL, exist_ok=True)

    print("=== [3/6] Installing Blender 4.5 headless & ffmpeg ===", flush=True)
    run("apt-get -qq update && DEBIAN_FRONTEND=noninteractive apt-get -qq install -y libxrender1 libxi6 libxkbcommon0 libsm6 libgl1 libxxf86vm1 libxfixes3 libgomp1 ffmpeg > /dev/null")
    if not os.path.exists("/tmp/blender/blender"):
        html = urllib.request.urlopen("https://download.blender.org/release/Blender4.5/").read().decode("utf-8", "ignore")
        versions = sorted(set(re.findall(r"blender-(4\.5\.\d+)-linux-x64\.tar\.xz", html)), key=lambda s: [int(x) for x in s.split(".")])
        assert versions, "Could not find Blender 4.5 Linux release"
        ver = versions[-1]
        url = f"https://download.blender.org/release/Blender4.5/blender-{ver}-linux-x64.tar.xz"
        print(f"Downloading {url}...", flush=True)
        run(f"curl -sL -o /tmp/blender.tar.xz '{url}'")
        os.makedirs("/tmp/blender", exist_ok=True)
        run("tar -xf /tmp/blender.tar.xz -C /tmp/blender --strip-components=1")
    run("/tmp/blender/blender --version")

    print("=== [4/6] Running Cycles L4 Render ===", flush=True)
    run(f"/tmp/blender/blender --background '{blend_path}' --python '{script_path}' -- '{OUT_LOCAL}'")

    print("=== [5/6] Encoding 4.5s MP4 Showcase ===", flush=True)
    mp4_local = os.path.join(OUT_LOCAL, "ghibli_showcase_4.5s.mp4")
    run(f"ffmpeg -y -framerate 24 -i '{OUT_LOCAL}/frames/frame_%04d.png' -c:v libx264 -pix_fmt yuv420p -crf 19 -movflags +faststart '{mp4_local}'")

    print("=== [6/6] Saving deliverables to Google Drive & verifying ===", flush=True)
    deliverables = ["hero_reference_view.png", "island_coast_overlook.png", "ghibli_showcase_4.5s.mp4"]
    for name in deliverables:
        src = os.path.join(OUT_LOCAL, name)
        dst = os.path.join(OUT_DRIVE, name)
        assert os.path.exists(src) and os.path.getsize(src) > 0, f"Output missing/empty: {src}"
        shutil.copy2(src, dst)
        os.sync()
        sz = os.path.getsize(dst)
        assert sz > 0, f"Drive copy empty: {dst}"
        msg = f"OK {name} = {sz} bytes"
        print(msg, flush=True)
        status_lines.append(msg)

    status_lines.append("RESULT=SUCCESS")
except Exception as exc:
    err = traceback.format_exc()
    print("ERROR:\n", err, flush=True)
    status_lines.append("RESULT=ERROR\n" + err)
finally:
    try:
        os.makedirs(OUT_DRIVE, exist_ok=True)
        with open(os.path.join(OUT_DRIVE, "STATUS.txt"), "w", encoding="utf-8") as f:
            f.write("\n".join(status_lines) + "\nUNASSIGN_CALLED=TRUE\n")
        os.sync()
    except Exception:
        pass
    print("=== Releasing Colab GPU runtime now ===", flush=True)
    os.sync()
    from google.colab import runtime
    runtime.unassign()
