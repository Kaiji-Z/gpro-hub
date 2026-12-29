#!/usr/bin/env python3
"""Generate Tauri 2 macOS icon assets (PNG, ICNS, ICO) with Pillow + iconutil."""
import os
import shutil
import subprocess
import tempfile
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "src-tauri", "icons")
os.makedirs(OUT_DIR, exist_ok=True)


def draw_icon(size: int = 1024) -> Image.Image:
    scale = 2
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    margin = int(s * 0.0625)
    radius = int(s * 0.215)
    # Dark obsidian squircle canvas
    draw.rounded_rectangle(
        [margin, margin, s - margin, s - margin],
        radius=radius,
        fill=(15, 19, 26, 255),
        outline=(255, 255, 255, 38),
        width=max(2, int(s * 0.008)),
    )

    # Crisp 2x2 Bento command grid motif
    gap = int(s * 0.062)
    pad = int(s * 0.215)
    tile = (s - 2 * pad - gap) // 2
    tr = int(tile * 0.22)

    tiles = [
        (pad, pad, (241, 245, 249, 255)),                         # Top-left: crisp slate-100
        (pad + tile + gap, pad, (59, 130, 246, 255)),             # Top-right: calm blue
        (pad, pad + tile + gap, (36, 44, 58, 255)),               # Bottom-left: graphite
        (pad + tile + gap, pad + tile + gap, (16, 185, 129, 255)),# Bottom-right: emerald
    ]
    for x, y, color in tiles:
        draw.rounded_rectangle([x, y, x + tile, y + tile], radius=tr, fill=color)

    return img.resize((size, size), Image.Resampling.LANCZOS)


master = draw_icon(1024)
master.save(os.path.join(OUT_DIR, "icon.png"))
master.resize((32, 32), Image.Resampling.LANCZOS).save(os.path.join(OUT_DIR, "32x32.png"))
master.resize((128, 128), Image.Resampling.LANCZOS).save(os.path.join(OUT_DIR, "128x128.png"))
master.resize((256, 256), Image.Resampling.LANCZOS).save(os.path.join(OUT_DIR, "128x128@2x.png"))

# Multi-size ICO
master.save(
    os.path.join(OUT_DIR, "icon.ico"),
    format="ICO",
    sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)

# macOS ICNS via iconutil
with tempfile.TemporaryDirectory() as tmp:
    iconset = os.path.join(tmp, "icon.iconset")
    os.makedirs(iconset, exist_ok=True)
    sizes = [16, 32, 128, 256, 512]
    for sz in sizes:
        master.resize((sz, sz), Image.Resampling.LANCZOS).save(
            os.path.join(iconset, f"icon_{sz}x{sz}.png")
        )
        master.resize((sz * 2, sz * 2), Image.Resampling.LANCZOS).save(
            os.path.join(iconset, f"icon_{sz}x{sz}@2x.png")
        )
    icns_path = os.path.join(OUT_DIR, "icon.icns")
    if shutil.which("iconutil"):
        subprocess.run(["iconutil", "-c", "icns", iconset, "-o", icns_path], check=True)
    else:
        raise RuntimeError("macOS iconutil not found")

print(f"Generated Tauri icons in {OUT_DIR}")
