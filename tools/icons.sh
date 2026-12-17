#!/bin/sh
# Renders assets/icon.svg to src/icons/icon-<size>.png (macOS: Quick Look renders the SVG, Pillow resizes).
set -e
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
qlmanage -t -s 512 -o "$tmp" assets/icon.svg >/dev/null
python3 -c "
from PIL import Image, ImageDraw; import sys
im = Image.open(sys.argv[1]).convert('RGBA')
# Quick Look paints a white background: keep only the rounded tile (same shape as in icon.svg).
big = Image.new('L', (2048, 2048), 0)
ImageDraw.Draw(big).rounded_rectangle([64, 64, 1984, 1984], radius=432, fill=255)
im.putalpha(big.resize(im.size, Image.LANCZOS))
for s in (16, 32, 48, 96, 128): im.resize((s, s), Image.LANCZOS).save(f'src/icons/icon-{s}.png')
" "$tmp/icon.svg.png"
rm -rf "$tmp"
echo "icons written to src/icons"
