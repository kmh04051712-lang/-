# 표현노트

영어 글이나 영상에서 표현을 고르고, 이야기 속 빈칸을 채워 익히는 학습 노트입니다. 화면 시안에 실제 기능을 하나씩 연결하고 있습니다.

## 로컬에서 실행하기

[Node.js](https://nodejs.org)가 필요합니다. (Node 26에서 확인)

**Windows:** `start.bat`을 더블클릭합니다. 처음 한 번은 패키지를 설치하고, 준비되면 브라우저가 열립니다. 끄려면 검은 창에서 `Ctrl+C`를 누릅니다.

**터미널:**

```
npx -y pnpm@12.3.4 install --frozen-lockfile
npm run dev
```

그다음 http://localhost:3000 을 엽니다. 설치는 처음 한 번만 하면 됩니다. `npm install` 대신 위 명령을 써야 `pnpm-lock.yaml`에 적힌 버전 그대로 설치됩니다.

## 화면 둘러보기

| 주소 | 내용 |
| --- | --- |
| http://localhost:3000 | 실제 앱. 기능을 하나씩 연결하는 중 |
| http://localhost:3000/transcribe-test | 받아쓰기 시험. Gemini API 키를 넣고 공개 유튜브 영상을 받아써 정확도를 잼 |
| http://localhost:3000/storage-test | 저장 시험. 빈 폴더에 예시 파일을 쓰고 다시 읽어 비교 |
| http://localhost:3000/mockup | 비교용 시안. 오른쪽 아래 "시안 보기" 목록에서 원하는 화면으로 바로 이동 |

시안 코드는 `mockup/`에 따로 복사해 두었으므로, 앱을 고칠 때는 `components/`와 `lib/`만 고칩니다. `components/ui/`와 `app/globals.css`는 둘이 함께 씁니다.

## 시험하기

```
npm run check
```

타입 검사, 자동 시험, 빌드를 차례로 합니다. 따로 하려면 `npm run typecheck`, `npm test`, `npm run build`를 씁니다.

## 아직 연결되지 않은 것

처음 설정, 글과 60분 이하 영상 넣기, 끊긴 대화 안내, 단어 고르기, 이야기 빈칸과 채점, "차이 보기", 복습하기, 내 파일, 단어장, 설정은 고른 폴더의 실제 파일로 움직입니다. 10분이 넘는 영상은 이야기가 바뀌는 곳에서 나눠 차례로 처리합니다. 밈 농도는 아직 저장되지 않아 새로고침하면 매운맛으로 돌아갑니다. 예시 화면의 내용은 `lib/mock-data.ts`의 예시 데이터이고, 새로고침하면 입력한 내용이 초기화됩니다.
