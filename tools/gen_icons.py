#!/usr/bin/env python3
"""Genera los iconos PNG de la PWA (letras "LED" en estilo panel de puntos)."""
import struct
import zlib
from pathlib import Path

BG = (5, 8, 10)
DIM = (18, 36, 28)
BRIGHT = (0, 255, 136)

# Fuente 3x5 para las letras L, E, D
GLYPHS = {
    'L': ["100", "100", "100", "100", "111"],
    'E': ["111", "100", "110", "100", "111"],
    'D': ["110", "101", "101", "101", "110"],
}


def png_bytes(w, h, pixels):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))

    raw = b''.join(b'\x00' + bytes(pixels[y]) for y in range(h))
    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9))
            + chunk(b'IEND', b''))


def lit_cells():
    """Celdas encendidas (col, fila) del rótulo LED, 11 columnas x 5 filas."""
    cells = set()
    col = 0
    for ch in "LED":
        for r, row in enumerate(GLYPHS[ch]):
            for c, bit in enumerate(row):
                if bit == '1':
                    cells.add((col + c, r))
        col += 4
    return cells


def render(size, cols=16):
    cell = size / cols
    lit = lit_cells()
    # Rótulo centrado: 11 columnas x 5 filas
    offx = (size - 11 * cell) / 2
    offy = (size - 5 * cell) / 2

    centers = []  # (cx, cy, color, radio)
    for i in range(-4, 16):
        for j in range(-8, 14):
            cx = offx + (i + 0.5) * cell
            cy = offy + (j + 0.5) * cell
            if not (-cell < cx < size + cell and -cell < cy < size + cell):
                continue
            if (i, j) in lit:
                centers.append((cx, cy, BRIGHT, cell * 0.40))
            else:
                centers.append((cx, cy, DIM, cell * 0.30))

    pixels = [bytearray() for _ in range(size)]
    for y in range(size):
        row = pixels[y]
        for x in range(size):
            r, g, b = BG
            for cx, cy, col, rad in centers:
                if abs(x - cx) > rad + 1 or abs(y - cy) > rad + 1:
                    continue
                d = ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) ** 0.5
                if d <= rad:
                    r, g, b = col
                elif d <= rad + 1:  # borde suavizado
                    f = rad + 1 - d
                    r = int(r + (col[0] - r) * f)
                    g = int(g + (col[1] - g) * f)
                    b = int(b + (col[2] - b) * f)
            row += bytes((r, g, b, 255))
    return png_bytes(size, size, pixels)


def main():
    out = Path(__file__).resolve().parent.parent / 'icons'
    out.mkdir(exist_ok=True)
    for name, size, cols in [
        ('icon-180.png', 180, 16),
        ('icon-192.png', 192, 16),
        ('icon-512.png', 512, 16),
        ('maskable-512.png', 512, 20),  # más margen para la zona segura
    ]:
        (out / name).write_bytes(render(size, cols))
        print('OK', name)


if __name__ == '__main__':
    main()
