# 테스트

배포 전에 돌려서 깨진 게 없는지 본다. (사이트에는 안 쓰이는 파일)

## 화면 흐름 테스트 + 화면 비교

```
bash tests/run.sh
```

- `e2e/*.js` — Playwright 로 실제 앱(cal/index.html)을 열어 누르고 확인한다. 진짜 Firebase 대신 `e2e/fake-fs3.js`(Firestore), `fake-auth-g.js`(로그인), `fake-app.js` 를 끼운다.
  - `sh*.js` 공유 일정(참여 링크, 동명이인, 이름 바꾸기, 합치기, 새 기능 안내, `//` 주소)
  - `past` 지난 일정을 바뀐 달만 읽는지, 구글에서 정말 지운 일정만 지우는지 / `gcal-cal`, `gfirst`(처음 설정 창에서 연결), `gl2`, `gdel`, `gchip-run` 구글 캘린더 연동 / `gserver` 서버로 연결 유지(개발 사이트 주소로 열어서 확인) / `guest` 로그인 안 함 / `au2` 새 버전 자동 새로고침 / `wk` 달력 시작 요일(일요일·월요일) / `kb` 키보드가 떠도 창이 그대로인지(아이폰 홈 화면 앱·사파리, 안드로이드 흉내) / `cp` 일정 복사 / `hub` 허브 자주 묻는 질문 / `bk` 대진표(/bracket/) 허브 카드·캘린더 연결·화면 / `ocr` 사진으로 넣기(`npm i tesseract.js @tesseract.js-data/kor` 한 폴더를 `OCR_NM`, 예약 화면 캡처를 `OCR_IMG` 로 주면 돈다. `@tesseract.js-data/eng` 도 깔고 서울시 공공예약 캡처 3장을 `OCR_SEOUL` 로 주면 `ocr-seoul`(두 번째 묶음 5장은 `OCR_SEOUL2` 로 `ocr-seoul2`), 예약 앱 캡처 2장을 `OCR_TWO` 로 주면 `ocr-two`, 동호회 앱 일정 상세 캡처를 `OCR_CLUB` 로(사진 속 개설자·다른 참가자 이름·그 사람 금액을 `OCR_CLUB_HOST`·`OCR_CLUB_OTHER`·`OCR_CLUB_DUE`, 참석자 칸 이름들을 `OCR_CLUB_PEOPLE` 로, 두 번째·세 번째 캡처는 `OCR_CLUB2="사진::내 이름::목록 줄 글"`·`OCR_CLUB3="사진::내 이름::목록 줄 글::참석자 수"` 로) 주면 `ocr-club` 도 돈다. 네이버 예약 상세 캡처를 `OCR_NAVER` 로 주면 `ocr-naver` 도 돈다. 표 모양 예약 내역 캡처 5장(올림픽 세로·서울시 목록 가로·올림픽 가로·결제내역 세로·가로)을 `OCR_OLY` 로 주면 `ocr-oly` 도 돈다. 스매시 캡처 4장(결제 내역·알림톡·매치 상세·매치 결제)을 `OCR_SMASH` 로 주면 `ocr-smash` 도 돈다. `ocr-court` 는 화면을 직접 만들어서 OCR_NM 만 있으면 돈다)
- 각 줄이 `errors []` 이거나 `N ok, 0 fail` 이면 통과.
- 마지막 줄은 주요 화면 스크린샷을 `vis-before/` 와 비교한다. `same` 이면 그대로. 일부러 화면을 바꿨으면 `out/vis-now/` 의 새 사진을 `vis-before/` 로 옮긴다.
- 필요한 것: node, playwright(크로미움), python3 + Pillow. 저장소를 `localhost:8765` 로 띄운다(없으면 run.sh 가 띄움).

## 보안 규칙 테스트 (firestore.rules)

```
cd tests/rules && npm install && npm test
```

Firestore 에뮬레이터(포트 8089)에서 규칙을 확인한다. 캘린더 `40 ok, 0 fail` 과 대진표(`bracket/rules.test.mjs`, 예전 tennis-bracket 저장소에서 옮겨 옴) `# pass 60`, `# fail 0` 이면 통과.
규칙을 바꿨으면 통과한 뒤 이용자가 Firebase 콘솔(운영 tennis-cal-96495, 개발 tenniszip-dev)에 직접 붙여 넣는다.

## 서버 테스트 (functions/)

`run.sh` 첫 줄 `functions` 가 `tests/functions/` 를 돌린다. 진짜 구글·Firestore 대신 가짜를 끼우고 열쇠 보관·새로 받기·연결 끊기를 확인한다. 따로 깔 것은 없다.
