#!/usr/bin/env bash
# 화면 흐름 테스트 전부 + 화면 비교. 저장소 어디서든: bash tests/run.sh
# 필요: node + playwright(크로미움), python3 + Pillow
# 진짜 Firebase 대신 e2e/fake-*.js 로 바꿔 끼우고, 저장소를 http://localhost:8765 로 띄워서 돈다.
cd "$(dirname "$0")/.."
curl -s -o /dev/null localhost:8765 || { nohup python3 -m http.server 8765 >/dev/null 2>&1 & sleep 1; }
printf "== functions: "; node --test tests/functions/*.test.js 2>&1 | grep -E "^. (pass|fail) " | awk '{print $NF}' | paste -sd" " | awk '{print $1" ok, "$2" fail"}'
cd tests/e2e
for t in gcal-cal gfirst gl2 gdel guest au2 gchip-run gserver sh sh2 sh3 sh4 sh5 sh6 sh7 wk cp bk hub th past ppl fr set kb rec; do
  printf "== %s: " $t; timeout 300 node $t.js 2>&1 | grep -E "errors|ERR|Error|rror:|ok, " | tail -1
done
# 사진으로 넣기: tesseract.js 와 한글 인식 파일이 있는 node_modules 를 OCR_NM 으로 주면 돈다 (사진은 OCR_IMG)
[ -n "$OCR_NM" ] && [ -n "$OCR_IMG" ] && { printf "== ocr: "; timeout 300 node ocr.js /tmp/ocr-out 1 "$OCR_IMG" 2>&1 | tail -1; printf "== ocr-fail: "; [ -n "$OCR_FAIL_IMG" ] && timeout 300 node ocr-fail.js /tmp/ocrf-out 1 "$OCR_FAIL_IMG" 2>&1 | tail -1; }
# 서울시 공공예약 화면 3장 (OCR_SEOUL 에 사진 3개를 공백으로)
[ -n "$OCR_NM" ] && [ -n "$OCR_SEOUL" ] && { printf "== ocr-seoul: "; timeout 400 node ocr-seoul.js /tmp/ocrs-out 1 $OCR_SEOUL 2>&1 | tail -1; }
[ -n "$OCR_NM" ] && [ -n "$OCR_SEOUL2" ] && { printf "== ocr-seoul2: "; timeout 500 node ocr-seoul2.js /tmp/ocrs2-out 1 $OCR_SEOUL2 2>&1 | tail -1; }
[ -n "$OCR_NM" ] && { printf "== ocr-court: "; timeout 300 node ocr-court.js /tmp/ocrc-out 1 2>&1 | tail -1; }
# 예약 앱 캡처 2장 (OCR_TWO 에 사진 2개를 공백으로)
[ -n "$OCR_NM" ] && [ -n "$OCR_TWO" ] && { printf "== ocr-two: "; timeout 400 node ocr-two.js /tmp/ocr2-out 1 $OCR_TWO 2>&1 | tail -1; }
[ -n "$OCR_NM" ] && [ -n "$OCR_CLUB" ] && { printf "== ocr-club: "; timeout 800 node ocr-club.js /tmp/ocrk-out 1 $OCR_CLUB 2>&1 | tail -1; }
[ -n "$OCR_NM" ] && [ -n "$OCR_NAVER" ] && { printf "== ocr-naver: "; timeout 300 node ocr-naver.js /tmp/ocrn-out 1 $OCR_NAVER 2>&1 | tail -1; }
[ -n "$OCR_NM" ] && [ -n "$OCR_OLY" ] && { printf "== ocr-oly: "; timeout 900 node ocr-oly.js /tmp/ocro-out 1 $OCR_OLY 2>&1 | tail -1; }
[ -n "$OCR_NM" ] && [ -n "$OCR_SMASH" ] && { printf "== ocr-smash: "; timeout 900 node ocr-smash.js /tmp/ocrs-out 1 $OCR_SMASH 2>&1 | tail -1; }
rm -rf ../out/vis-now && node vis.js ../out/vis-now >/dev/null && python3 viscmp.py ../vis-before ../out/vis-now
