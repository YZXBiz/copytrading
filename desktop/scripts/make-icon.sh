#!/bin/sh
# Rebuilds every copy of the app icon from resources/AppIcon.svg: rsvg-convert draws the 1024 px master, sips makes the other sizes, iconutil packs them.
set -e
cd "$(dirname "$0")/../resources"
set_dir=$(mktemp -d)/AppIcon.iconset
mkdir -p "$set_dir"
rsvg-convert -w 1024 -h 1024 AppIcon.svg -o "$set_dir/icon_512x512@2x.png"
for size in 16 32 128 256 512; do
  sips -z $size $size "$set_dir/icon_512x512@2x.png" --out "$set_dir/icon_${size}x${size}.png" >/dev/null
  sips -z $((size * 2)) $((size * 2)) "$set_dir/icon_512x512@2x.png" --out "$set_dir/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$set_dir" -o AppIcon.icns
cp AppIcon.icns ../../app/Resources/AppIcon.icns
# iOS rounds the corners itself, so the phone's icon is the tile alone, edge to edge.
magick "$set_dir/icon_512x512@2x.png" -crop 824x824+100+100 +repage -background "#17171a" -flatten -resize 512x512 ../public/phone-icon.png
cp "$set_dir/icon_256x256.png" ../../docs/assets/app-icon.png
echo "$set_dir"
