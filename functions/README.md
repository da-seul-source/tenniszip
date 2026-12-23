# tenniszip 서버 (Firebase Functions)

구글 캘린더 연결이 1시간마다 끊기지 않게 한다. 지금은 **개발(tenniszip-dev)에만** 올린다.

- `gcalConnect` 동의 화면에서 받은 1회용 코드를 오래 쓰는 열쇠로 바꿔 `gcalTokens/{uid}` 에 보관
- `gcalToken` 1시간짜리 열쇠를 새로 줌
- `gcalDisconnect` 연결 끊기·탈퇴 때 열쇠 삭제 + 구글에서도 해제

`gcalTokens` 는 firestore.rules 가 아무에게도 열지 않는다(맨 아래 전부 막는 규칙). 서버만 읽고 쓴다.

## 준비 (프로젝트마다 한 번)
1. Blaze 요금제
2. 구글 콘솔 → 사용자 인증 정보 → 웹 클라이언트의 승인된 리디렉션 URI 에 `https://dev.tenniszip.com/cal/gcal.html` 추가
3. Google Calendar API 사용 설정
4. 비밀 키: 구글 콘솔 → 클라이언트 → 웹 클라이언트 → 보안 비밀번호 추가로 **새로 만들어** 복사(기존 키는 가려져서 복사가 안 됨). 처음 올릴 때 `up-dev.sh` 가 물어보면 붙여넣는다
   - 원래 있던 키는 Firebase 로그인이 쓰므로 지우지 않는다
   - 키가 채팅 등에 드러났으면 새로 만들고 드러난 키는 지운다. 이미 올린 뒤라면 `firebase functions:secrets:set GCAL_CLIENT_SECRET --project tenniszip-dev` 로 바꾸고 다시 올린다

## 올리기 (Cloud Shell)
```
bash functions/up-dev.sh
```
폰에서는 붙여넣기가 안 되므로, 비밀 키는 Secret Manager 웹 화면에서 `GCAL_CLIENT_SECRET` 이름으로 만들고, 짧은 두 줄을 손으로 친다: `curl https://dev.tenniszip.com/up -o a` → `bash a` (`up.sh` 가 개발계 배포 때 `/up` 으로 같이 올라가고, dev 브랜치의 서버를 올린다)

무료 체험 결제 계정이면 체험(90일 또는 크레딧 소진)이 끝나기 전에 유료 계정으로 바꿔야 서버가 안 멈춘다.

## 운영에 올릴 때 (순서 지키기)
1. 구글 심사 통과
2. 개인정보처리방침 고치고 미리 알리기(방침 13번: 7일 전, 수집 항목 추가 등은 30일 전). 고칠 곳은 2번(한국어·영어), 3번, 6번, 9번
3. 운영 프로젝트(tennis-cal-96495): Blaze, 지출 한도, Google Calendar API 켜져 있는지, 웹 클라이언트에 `https://tenniszip.com/cal/gcal.html` 추가, 비밀 키 새로 만들어 Secret Manager `GCAL_CLIENT_SECRET` 에 넣기
4. 운영 서버 올리기 (`--project tennis-cal-96495`)
5. `shared/firebase.js` 의 `GCAL_PROD` 를 true → stamp.py → 테스트 → 운영 배포
