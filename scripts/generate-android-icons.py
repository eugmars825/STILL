"""Generate branded STILL launcher icons and dark night-safe splash PNGs."""

from pathlib import Path
import math
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"

BG_ICON = (13, 17, 26, 255)      # #0D111A
BG_SPLASH = (10, 10, 12, 255)    # #0A0A0C
MOON_COLOR = (246, 244, 239, 255)  # #F6F4EF
AMBER_DOT = (224, 142, 75, 255)  # #E08E4B
RING_FAINT = (242, 168, 75, 42)


def draw_still_mark(img: Image.Image, cx: float, cy: float, unit: float) -> None:
    """Draw crescent moon + two sound arcs + amber LED dot centered around (cx, cy)."""
    # Scale relative to 64x64 reference viewBox where emblem spans roughly x=23..53.5, y=18.5..45.5
    # Visual center in 64x64 is around (38, 32)
    scale = unit / 64.0
    ox = cx - 38.0 * scale
    oy = cy - 32.0 * scale

    # Crescent moon rendered on a transparent layer via outer minus inner circle
    moon_layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    md = ImageDraw.Draw(moon_layer)
    outer_cx, outer_cy, outer_r = ox + 36.5 * scale, oy + 32.0 * scale, 13.5 * scale
    md.ellipse(
        (outer_cx - outer_r, outer_cy - outer_r, outer_cx + outer_r, outer_cy + outer_r),
        fill=MOON_COLOR,
    )
    cut_cx, cut_cy, cut_r = ox + 43.2 * scale, oy + 32.0 * scale, 11.8 * scale
    md.ellipse(
        (cut_cx - cut_r, cut_cy - cut_r, cut_cx + cut_r, cut_cy + cut_r),
        fill=(0, 0, 0, 0),
    )
    img.alpha_composite(moon_layer)

    # Sound arcs + warm amber dot
    arc_layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ad = ImageDraw.Draw(arc_layer)

    arc_cx, arc_cy = ox + 39.0 * scale, oy + 32.0 * scale
    for radius_ref, width_ref, alpha in ((9.4, 2.2, 178), (14.6, 2.0, 102)):
        r = radius_ref * scale
        w = max(1, int(round(width_ref * scale)))
        bbox = (arc_cx - r, arc_cy - r, arc_cx + r, arc_cy + r)
        ad.arc(bbox, start=-44, end=44, fill=(246, 244, 239, alpha), width=w)
        # Round endcaps
        for deg in (-44, 44):
            rad = math.radians(deg)
            ex = arc_cx + r * math.cos(rad)
            ey = arc_cy + r * math.sin(rad)
            cap_r = w / 2.0
            ad.ellipse((ex - cap_r, ey - cap_r, ex + cap_r, ey + cap_r), fill=(246, 244, 239, alpha))

    dot_cx, dot_cy, dot_r = ox + 40.5 * scale, oy + 32.0 * scale, 2.85 * scale
    ad.ellipse(
        (dot_cx - dot_r, dot_cy - dot_r, dot_cx + dot_r, dot_cy + dot_r),
        fill=AMBER_DOT,
    )
    img.alpha_composite(arc_layer)


def make_launcher_square(size: int) -> Image.Image:
    ss = size * 4
    canvas = Image.new("RGBA", (ss, ss), BG_ICON)
    draw = ImageDraw.Draw(canvas)
    pad = int(ss * 0.08)
    draw.ellipse((pad, pad, ss - pad, ss - pad), outline=RING_FAINT, width=max(2, ss // 96))
    draw_still_mark(canvas, ss * 0.5, ss * 0.5, ss * 1.15)
    return canvas.resize((size, size), Image.Resampling.LANCZOS)


def make_launcher_round(size: int) -> Image.Image:
    ss = size * 4
    square = make_launcher_square(ss)
    mask = Image.new("L", (ss, ss), 0)
    md = ImageDraw.Draw(mask)
    md.ellipse((0, 0, ss - 1, ss - 1), fill=255)
    out = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    out.paste(square, (0, 0), mask)
    return out.resize((size, size), Image.Resampling.LANCZOS)


def make_launcher_foreground(size: int) -> Image.Image:
    ss = size * 4
    canvas = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    # Keep artwork cleanly inside Android Adaptive Icon 66/108 safe zone
    draw_still_mark(canvas, ss * 0.5, ss * 0.5, ss * 0.84)
    return canvas.resize((size, size), Image.Resampling.LANCZOS)


def make_splash(width: int, height: int) -> Image.Image:
    canvas = Image.new("RGBA", (width, height), BG_SPLASH)
    draw = ImageDraw.Draw(canvas)
    min_dim = min(width, height)
    badge_r = int(min_dim * 0.16)
    cx, cy = width // 2, height // 2
    draw.ellipse(
        (cx - badge_r, cy - badge_r, cx + badge_r, cy + badge_r),
        fill=BG_ICON,
        outline=(242, 168, 75, 58),
        width=max(2, min_dim // 240),
    )
    draw_still_mark(canvas, cx, cy, badge_r * 2.1)
    return canvas.convert("RGB")


def main() -> None:
    mipmap_specs = {
        "mipmap-mdpi": (48, 108),
        "mipmap-hdpi": (72, 162),
        "mipmap-xhdpi": (96, 216),
        "mipmap-xxhdpi": (144, 324),
        "mipmap-xxxhdpi": (192, 432),
    }

    for folder, (legacy_px, fg_px) in mipmap_specs.items():
        d = RES / folder
        d.mkdir(parents=True, exist_ok=True)
        make_launcher_square(legacy_px).save(d / "ic_launcher.png")
        make_launcher_round(legacy_px).save(d / "ic_launcher_round.png")
        make_launcher_foreground(fg_px).save(d / "ic_launcher_foreground.png")

    splash_specs = {
        "drawable": (480, 320),
        "drawable-port-mdpi": (320, 480),
        "drawable-port-hdpi": (480, 800),
        "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600),
        "drawable-port-xxxhdpi": (1280, 1920),
        "drawable-land-mdpi": (480, 320),
        "drawable-land-hdpi": (800, 480),
        "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960),
        "drawable-land-xxxhdpi": (1920, 1280),
    }

    for folder, (w, h) in splash_specs.items():
        d = RES / folder
        d.mkdir(parents=True, exist_ok=True)
        make_splash(w, h).save(d / "splash.png", optimize=True)

    old_grid = RES / "drawable" / "ic_launcher_background.xml"
    if old_grid.exists():
        old_grid.unlink()

    print("Generated STILL Android launcher icons and dark splash screens.")


if __name__ == "__main__":
    main()
