# 로컬 실행과 검증

[CI](../.github/workflows/ci.yml)는 Node.js 22와 npm을 사용한다. 저장소 루트에서 `npm ci`로 잠금 파일의 의존성을 설치한다.

## 환경 파일

[.env.example](../.env.example)에는 환경 변수 이름과 용도가 있다. 기존 `.env.local`이 없을 때만 예제를 복사하고 개발 환경에 필요한 값을 채운다.

```powershell
if (!(Test-Path -LiteralPath .env.local)) {
  Copy-Item -LiteralPath .env.example -Destination .env.local
}
git check-ignore -v .env.local
```

- 공개 조회에는 `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 사용한다. `SUPABASE_SECRET_KEY`는 서버 전용이다. 로그인에는 별도로 NextAuth와 Google 설정이 필요하다.
- `NEXT_PUBLIC_*` 값은 브라우저에 전달될 수 있다. 배포용 빌드가 주입하는 변수는 [빌드 워크플로](../.github/workflows/deploy-build.yml), 서비스 실행 시 읽는 파일은 [systemd 설정](../deploy/server/standalone.conf)에서 확인한다.
- 운영 설정을 그대로 읽는 로컬 프로세스는 실제 데이터와 알림에 영향을 줄 수 있다. 개발·테스트 대상과 파일 추적 여부를 먼저 확인한다. 운영 백업과 DB 덤프, 키는 저장소 밖에 둔다.

## 실행

일반 화면은 `npm run dev` 후 [한국어 첫 화면](http://localhost:3000/ko)에서 확인한다. 어시스트를 개발한다면 최초 실행 전과 워커 변경 후 다음을 실행한다. 두 명령은 Windows와 Linux에서 같은 경로에 파일을 만든다.

```sh
npm run build:assist-worker
npm run build:assist-ocr
```

배포용 `npm run build`는 시즌 색상 생성과 두 워커 빌드를 포함한다. 로컬에서는 `localhost` 또는 `127.0.0.1`을 쓴다. 다른 호스트로 접속하면 [모델 주소 선택](../features/assist/lib/model-assets.ts)에 따라 원격 데이터를 읽는다.

## 변경 검증

| 확인할 내용 | 명령 |
| --- | --- |
| 폴더 이동, 의존 방향, 문서 링크 | `npm test -- tests/architecture tests/docs tests/scripts/dev` |
| 덱·플랜 API | `npm test -- tests/app/api` |
| 번역 누락 | `npm test -- tests/lib/messages-parity.test.ts tests/messages` |
| 전체 타입과 단위 테스트 | `npm run typecheck` 후 `npm test` |
| 배포 빌드와 초기 화면 전송량 | `npm run build` 성공 후 `npm run perf:budget` |
| 로컬 브라우저 | `npx playwright test e2e/search-deep-links.spec.ts --project=chromium` |

Playwright는 [설정](../playwright.config.ts)에 따라 기본적으로 개발 서버를 실행한다. 로컬에서 배포 빌드를 시험하려면 빌드한 뒤 별도 터미널에서 `npm start`를 먼저 실행해 같은 주소에서 재사용한다. 브라우저 설치와 화면에 필요한 테스트 데이터는 별도다.

## 빌드 중 데이터를 찾지 못할 때

컴파일 뒤 정적 페이지 생성 단계에서는 실제로 데이터를 읽는다. 환경 변수에 대체 문자열만 넣고 빈 DB를 연결하면 다음 단계에서 실패할 수 있다.

- 공지와 스토리 상세는 `generateStaticParams`에 사용할 게시된 공지 ID와 스토리 챕터 ID가 필요하다. 언어별 공지와 스토리 맵의 `index.json` 및 해당 챕터를 확인한다.
- 키워드 화면에는 비어 있지 않은 `game_text_refs`가 필요하다. 커뮤니티 목록은 `discovery_counts_since`와 `discovery_recent_edits` 조회도 실행한다.
- 로컬 데이터가 수정 전과 같게 보이면 읽는 주소와 Next.js의 빌드용 fetch 캐시를 확인한다. 검증을 위해 운영 데이터를 고치지 않는다.

로그인, 실제 도감 조회와 DB 저장까지 검증하려면 연결된 개발 환경이 필요하다. 운영 데이터 조회를 포함하는 `npm run audit:data`는 [별도 워크플로](../.github/workflows/data-integrity.yml)에서 실행한다.
