#!/usr/bin/env python3
"""Rasterize recorded canvas ops (tools/shot.mjs) to a JPEG screenshot.
Usage: node tools/shot.mjs cover | python3 tools/raster.py screenshots/1-cover.jpg
"""
import json, math, re, sys
from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 720
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_R = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

def parse_color(c, alpha=1.0):
    if isinstance(c, dict):  # gradient: use middle stop as flat approximation base
        stops = c["stops"]
        return ("grad", c["grad"], stops)
    if c.startswith("rgba"):
        parts = [float(v) for v in re.findall(r"[\d.]+", c)]
        return (int(parts[0]), int(parts[1]), int(parts[2]), int(parts[3] * 255 * alpha))
    if c.startswith("#"):
        h = c[1:]
        if len(h) == 3:
            h = "".join(ch * 2 for ch in h)
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), int(255 * alpha))
    return (0, 0, 0, int(255 * alpha))

def lerp_color(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(4))

def xform(pt, t):
    return (t[0]*pt[0] + t[2]*pt[1] + t[4], t[1]*pt[0] + t[3]*pt[1] + t[5])

def path_points(path, t):
    pts, cur = [], None
    tx, ty = 0, 0
    for seg in path:
        kind = seg[0]
        if kind == "M":
            cur = (seg[1] + tx, seg[2] + ty); pts.append(cur)
        elif kind == "L":
            cur = (seg[1] + tx, seg[2] + ty); pts.append(cur)
        elif kind == "A2":
            _, x1, y1, x2, y2, r = seg
            x1, y1, x2, y2 = x1 + tx, y1 + ty, x2 + tx, y2 + ty
            # approximate rounded corner with quadratic samples cur -> (x1,y1) -> toward (x2,y2)
            if cur is None:
                cur = (x1, y1); pts.append(cur); continue
            d1 = math.hypot(x1 - cur[0], y1 - cur[1]) or 1
            d2 = math.hypot(x2 - x1, y2 - y1) or 1
            rr = min(r, d1, d2)
            p0 = (x1 - (x1 - cur[0]) / d1 * rr, y1 - (y1 - cur[1]) / d1 * rr)
            p2 = (x1 + (x2 - x1) / d2 * rr, y1 + (y2 - y1) / d2 * rr)
            pts.append(p0)
            for i in range(1, 9):
                u = i / 8
                x = (1 - u) ** 2 * p0[0] + 2 * (1 - u) * u * x1 + u ** 2 * p2[0]
                y = (1 - u) ** 2 * p0[1] + 2 * (1 - u) * u * y1 + u ** 2 * p2[1]
                pts.append((x, y))
            cur = p2
        elif kind == "ARC":
            _, x, y, r, a0, a1 = seg
            steps = max(12, int(abs(a1 - a0) * r / 4))
            for i in range(steps + 1):
                a = a0 + (a1 - a0) * i / steps
                pts.append((x + tx + r * math.cos(a), y + ty + r * math.sin(a)))
            cur = pts[-1]
        elif kind == "ELL":
            _, x, y, rx, ry, a0, a1 = seg
            for i in range(73):
                a = a0 + (a1 - a0) * i / 72
                pts.append((x + tx + rx * math.cos(a), y + ty + ry * math.sin(a)))
            cur = pts[-1]
        elif kind == "Z":
            if pts:
                pts.append(pts[0])
    return [xform(p, t) for p in pts]

def main():
    ops = json.load(sys.stdin)
    out = sys.argv[1]
    img = Image.new("RGB", (W, H), (43, 22, 8))
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    fonts = {}
    def get_font(size, bold):
        key = (size, bold)
        if key not in fonts:
            fonts[key] = ImageFont.truetype(FONT if bold else FONT_R, max(8, int(size)))
        return fonts[key]
    for op in ops:
        alpha = op.get("alpha", 1.0)
        style0 = op.get("style")
        translucent = alpha < 0.999 or (isinstance(style0, str) and style0.startswith("rgba"))
        if translucent:
            layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            draw = ImageDraw.Draw(layer)
        else:
            layer = None
            draw = ImageDraw.Draw(overlay)
        t = op.get("t", [1, 0, 0, 1, 0, 0])
        if op["op"] == "rect":
            style = parse_color(op["style"], alpha)
            x, y, w, h = op["x"], op["y"], op["w"], op["h"]
            if isinstance(style, tuple) and style and style[0] == "grad":
                _, (gx0, gy0, gx1, gy1), stops = style
                cols = [(o, parse_color(c, alpha)) for o, c in stops]
                for row in range(int(y), int(y + h)):
                    u = (row - gy0) / max(1, (gy1 - gy0))
                    col = cols[-1][1]
                    for (o0, c0), (o1, c1) in zip(cols, cols[1:]):
                        if o0 <= u <= o1:
                            col = lerp_color(c0, c1, (u - o0) / max(1e-6, o1 - o0)); break
                    draw.line([xform((x, row), t), xform((x + w, row), t)], fill=col)
            else:
                draw.polygon([xform(q, t) for q in [(x,y),(x+w,y),(x+w,y+h),(x,y+h)]], fill=style)
        elif op["op"] in ("fill", "stroke"):
            pts = path_points(op["path"], t)
            if len(pts) < 2:
                continue
            style = parse_color(op["style"], alpha)
            if isinstance(style, tuple) and style and style[0] == "grad":
                style = parse_color(style[2][len(style[2]) // 2][1], alpha)
            if op["op"] == "fill":
                draw.polygon(pts, fill=style)
            else:
                draw.line(pts, fill=style, width=max(1, int(op.get("width", 1))), joint="curve")
        elif op["op"] == "text":
            m = re.search(r"(bold\s+)?([\d.]+)px", op["font"])
            size = float(m.group(2)) if m else 20
            font = get_font(size, bool(m and m.group(1)))
            style = parse_color(op["style"], alpha)
            if isinstance(style, tuple) and style and style[0] == "grad":
                style = (255, 255, 255, 255)
            anchor = {"center": "mm", "left": "lm", "right": "rm"}.get(op.get("align", "center"), "mm")
            pos = xform((op["x"], op["y"]), t)
            ang = math.degrees(math.atan2(t[1], t[0]))
            if abs(ang) < 0.5:
                draw.text(pos, op["s"], font=font, fill=style, anchor=anchor)
            else:
                tw = int(draw.textlength(op["s"], font=font)) + 8
                layer2 = Image.new("RGBA", (tw, int(size * 2)), (0,0,0,0))
                ld = ImageDraw.Draw(layer2)
                ax = {"center": tw/2, "left": 4, "right": tw-4}.get(op.get("align","center"), tw/2)
                anch = {"center":"mm","left":"lm","right":"rm"}.get(op.get("align","center"),"mm")
                ld.text((ax, size), op["s"], font=font, fill=style, anchor=anch)
                layer2 = layer2.rotate(ang, resample=Image.BICUBIC, center=(ax, size))
                (layer if layer is not None else overlay).alpha_composite(layer2, (int(pos[0]-ax), int(pos[1]-size)))
        if layer is not None:
            overlay.alpha_composite(layer)
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    img.save(out, quality=82)
    print(out, img.size)

if __name__ == "__main__":
    main()
