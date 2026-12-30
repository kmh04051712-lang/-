# 표현노트

영어 글이나 영상에서 표현을 고르고, 이야기 속 빈칸을 채워 익히는 학습 노트입니다. 기록은 Neon DB에 저장하고, 아이디로 로그인해 여러 기기에서 이어서 씁니다.

## 로컬에서 실행하기

[Node.js](https://nodejs.org)가 필요합니다. (Node 26에서 확인)

**Windows:** `start.bat`을 더블클릭합니다. 처음 한 번은 패키지를 설치하고, 준비되면 브라우저가 열립니다. 끄려면 검은 창에서 `Ctrl+C`를 누릅니다.

**터미널:**

```
npx -y pnpm@12.3.4 install --frozen-lockfile
npm run dev
```

처음에는 `.env.local`도 필요합니다. `vercel.cmd env pull .env.local`로 받고, 없는 값은 [DB 계획](docs/08-db.md) 5장을 보고 채웁니다. 내 컴퓨터에서는 늘 개발용 DB를 쓰므로 배포한 앱의 기록이 보이지 않습니다.

그다음 http://localhost:3000 을 엽니다. 설치는 처음 한 번만 하면 됩니다. `npm install` 대신 위 명령을 써야 `pnpm-lock.yaml`에 적힌 버전 그대로 설치됩니다.

## 화면 둘러보기

| 주소 | 내용 |
| --- | --- |
| http://localhost:3000 | 표현노트 앱 |
| http://localhost:3000/transcribe-test | 받아쓰기 시험. 앱에 로그인한 뒤 공개 유튜브 영상을 받아써 정확도를 잼 |

## 시험하기

```
npm run check
```

타입 검사, 자동 시험, 빌드를 차례로 합니다. 따로 하려면 `npm run typecheck`, `npm test`, `npm run build`를 씁니다.

## 배포하기

```
vercel.cmd --prod
```

[Vercel CLI](https://vercel.com/docs/cli)로 이 폴더의 지금 파일을 올립니다. GitHub에 푸시하는 것만으로는 배포되지 않습니다. 새 컴퓨터에서는 먼저 `vercel.cmd login`과 `vercel.cmd link`를 합니다. 올리지 않을 파일은 `.vercelignore`에 적습니다. `.gitignore`만으로는 `.emv`가 빠지지 않으니 지우지 않습니다.

## 지금 상태

계획한 기능은 모두 실제 데이터로 움직입니다. 새 디자인을 확정해 Vercel에 배포했고, https://expression-note.vercel.app 에서 누구나 쓸 수 있습니다. Google 계정과 API 키 없이 아이디만으로 씁니다(D47). 기록을 폴더 대신 Neon DB에 저장하도록 바꿨고([DB 계획](docs/08-db.md)), 새 버전을 배포했습니다. 남은 것은 배포한 주소에서 저장과 AI 요청을 써 보고, 직접 듣고 읽는 확인입니다. 순서는 [스프린트 계획](docs/05-sprint-plan.md)에, 배포한 뒤 확인할 것은 [docs/06-manual-checks.md](docs/06-manual-checks.md)에, 시험 결과는 [PRD](docs/04-prd.md) 11장에 있습니다.
