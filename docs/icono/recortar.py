"""Recorta el mico en moto del fondo azul #0040FF y lo exporta a WebP de 96 y 192 px de alto.
Uso: python3 recortar.py mico-moto-1.png <carpeta de salida>"""
import sys
import numpy as np
from PIL import Image, ImageFilter

fuente, salida = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(fuente).convert("RGB")).astype(np.float32)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
# Cuánto «azul de fondo» tiene cada píxel: 1 en el fondo, 0 en el dibujo, con un borde suave.
azul = np.clip((b - np.maximum(r, g) - 40) / 90, 0, 1)
alfa = 1 - azul
# Quita el halo azul de los bordes: el azul no puede pasar del mayor de rojo y verde más un margen.
b2 = np.where(alfa < 1, np.minimum(b, np.maximum(r, g) + 25), b)
rgba = np.dstack([r, g, b2, alfa * 255]).astype(np.uint8)
img = Image.fromarray(rgba, "RGBA")
a = img.getchannel("A").filter(ImageFilter.MedianFilter(3))
img.putalpha(a)
img = img.crop(a.point(lambda v: 255 if v > 24 else 0).getbbox())
print("recorte", img.size)
for alto in (96, 192):
    ancho = round(img.width * alto / img.height)
    img.resize((ancho, alto), Image.LANCZOS).save(f"{salida}/mico-moto-{alto}.webp", quality=92, method=6)
    print(alto, ancho)
