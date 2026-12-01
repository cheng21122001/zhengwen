#!/bin/sh
# 从 tools/icon.html 截出各尺寸圆形图标（透明底）。需要本机有 Chrome 和 Songti SC 字体。
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP=$(mktemp -d)
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 \
  --window-size=1024,1024 --screenshot="$TMP/icon-1024.png" "file://$PWD/tools/icon.html" 2>/dev/null
for s in 512 192; do sips -z $s $s "$TMP/icon-1024.png" --out "icons/icon-$s.png" >/dev/null; done
sips -z 180 180 "$TMP/icon-1024.png" --out icons/apple-touch-icon.png >/dev/null
cp "$TMP/icon-1024.png" "${ICON_1024_OUT:-/dev/null}"
rm -rf "$TMP"
echo done
