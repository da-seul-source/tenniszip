#!/usr/bin/env bash
# 화면 흐름 테스트 전부 + 화면 비교. 저장소 어디서든: bash tests/run.sh
# 필요: node + playwright(크로미움), python3 + Pillow
# 진짜 Firebase 대신 e2e/fake-*.js 로 바꿔 끼우고, 저장소를 http://localhost:8765 로 띄워서 돈다.
cd "$(dirname "$0")/.."
curl -s -o /dev/null localhost:8765 || { nohup python3 -m http.server 8765 >/dev/null 2>&1 & sleep 1; }
cd tests/e2e
for t in gcal-cal gl2 gdel guest au2 gchip-run sh sh2 sh3 sh4 sh5 sh6 sh7 wk cp; do
  printf "== %s: " $t; timeout 300 node $t.js 2>&1 | grep -E "errors|ERR|Error|rror:|ok, " | tail -1
done
rm -rf ../out/vis-now && node vis.js ../out/vis-now >/dev/null && python3 viscmp.py ../vis-before ../out/vis-now
