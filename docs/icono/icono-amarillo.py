import sys, os
from PIL import Image, ImageDraw, ImageFilter
root, fuente, prev_out = sys.argv[1], sys.argv[2], sys.argv[3]
AMARILLO = (253, 214, 20)
im = Image.open(fuente).convert("RGB")
sujeto = im.crop((10, 0, 715, 742))  # mico y moto, sin la Giralda
L = int(max(sujeto.size) * 1.16)
base = Image.new("RGB", (L, L), AMARILLO)
base.paste(sujeto, ((L - sujeto.width) // 2, (L - sujeto.height) // 2 + int(L * 0.02)))
# Bordes fundidos con el amarillo para que no se note el recorte
m = Image.new("L", (L, L), 0)
pad = int(L * 0.05)
ImageDraw.Draw(m).rectangle((pad, pad, L - pad, L - pad), fill=255)
m = m.filter(ImageFilter.GaussianBlur(L * 0.03))
cuadro = Image.composite(base, Image.new("RGB", (L, L), AMARILLO), m)

def plano(lado, ocupa=1.0, redondo=False):
    c = Image.new("RGBA", (lado, lado), AMARILLO + (255,))
    t = int(lado * ocupa); s = cuadro.resize((t, t), Image.LANCZOS)
    c.paste(s, ((lado - t) // 2, (lado - t) // 2))
    if redondo:
        mk = Image.new("L", (lado, lado), 0); ImageDraw.Draw(mk).ellipse((0, 0, lado - 1, lado - 1), fill=255)
        o = Image.new("RGBA", (lado, lado), (0, 0, 0, 0)); o.paste(c, (0, 0), mk); return o
    return c

def frente(lado, ocupa):
    c = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    t = int(lado * ocupa); s = cuadro.resize((t, t), Image.LANCZOS).convert("RGBA")
    mk = Image.new("L", (t, t), 0); ImageDraw.Draw(mk).ellipse((0, 0, t - 1, t - 1), fill=255)
    s.putalpha(mk.filter(ImageFilter.GaussianBlur(t * 0.04)))
    c.alpha_composite(s, ((lado - t) // 2, (lado - t) // 2)); return c

res = os.path.join(root, "android/app/src/main/res")
for d, s in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    plano(s).save(f"{res}/mipmap-{d}/ic_launcher.png")
    plano(s, redondo=True).save(f"{res}/mipmap-{d}/ic_launcher_round.png")
    frente(int(s * 108 / 48), 0.64).save(f"{res}/mipmap-{d}/ic_launcher_foreground.png")
open(f"{res}/values/ic_launcher_background.xml", "w").write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FDD614</color>\n</resources>\n')
for dirn in os.listdir(res):
    f = os.path.join(res, dirn, "splash.png")
    if dirn.startswith("drawable") and os.path.exists(f):
        w, h = Image.open(f).size
        sp = Image.new("RGB", (w, h), AMARILLO); t = int(min(w, h) * 0.6)
        sp.paste(cuadro.resize((t, t), Image.LANCZOS), ((w - t) // 2, (h - t) // 2)); sp.save(f)
# Iconos de la web (app instalada y pestaña)
for s in (180, 192, 512):
    plano(s).convert("RGB").save(f"{root}/public/icons/icon-{s}.png")
plano(256).save(f"{root}/src/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
# Vista previa: adaptativo con máscara redonda y cuadrada, y a 48 px
bg = Image.new("RGBA", (432, 432), AMARILLO + (255,)); bg.alpha_composite(frente(432, 0.64))
vis = bg.crop((72, 72, 360, 360)).resize((240, 240), Image.LANCZOS)
p = Image.new("RGBA", (760, 300), (240, 240, 240, 255))
m1 = Image.new("L", (240, 240), 0); ImageDraw.Draw(m1).ellipse((0, 0, 239, 239), fill=255); p.paste(vis, (20, 30), m1)
m2 = Image.new("L", (240, 240), 0); ImageDraw.Draw(m2).rounded_rectangle((0, 0, 239, 239), 56, fill=255); p.paste(vis, (290, 30), m2)
p.paste(vis.resize((48, 48), Image.LANCZOS), (600, 126), m1.resize((48, 48)))
p.convert("RGB").save(prev_out)
