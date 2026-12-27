# 기능별 코드 위치

이 사이트는 Next.js App Router로 URL을 정하고, 여러 경로에서 쓰는 도메인 로직을 `features/`에 둔다. 새 파일의 위치는 그 동작을 바꿀 때 함께 고쳐야 할 코드가 어디 있는지로 정한다.

## 파일 하나를 추가할 때

| 파일의 책임 | 위치와 예시 |
| --- | --- |
| 화면 진입, 메타데이터, 데이터 조합 | `app/[lang]/<경로>/page.tsx`. 해당 경로에서만 쓰는 작은 화면은 옆의 `_components/` |
| HTTP 요청과 응답 | [덱 API](../app/api/decks/route.ts)와 [플랜 API](../app/api/planner/route.ts) |
| 한 기능의 화면과 입력 상태 | [도감 화면](../features/catalog/components/CatalogBrowser.tsx), [플래너 초안](../features/planner/hooks/usePlanDrafts.ts) |
| 도메인 규칙·계산과 서버 조회 | `features/<기능>/lib/`와 `features/<기능>/server/`. 서버 조회 예시는 [덱 목록](../features/decks/server/list.ts) |
| 공용 UI와 브라우저 동작 | `components/ui`, `components/cards`, [검색 컴포넌트](../components/search/), `hooks/` |
| 기능을 가로지르는 규칙 | 인증은 `lib/auth`, 요청 제한·감사는 `lib/server`, 공용 게시판 입력은 [lib/api/board-params.ts](../lib/api/board-params.ts), 검색은 `lib/search` |
| 언어와 디자인 | `messages/{ko,en,ja}.json`, `lib/i18n/`, [디자인 기준](../DESIGN.md). 한 화면의 CSS 모듈은 해당 화면 옆 |
| 검증 | `tests/features/<기능>/` 등 소스에 대응하는 경로에 `*.test.ts(x)`. 브라우저 시나리오는 `e2e/*.spec.ts` |

## 새 기능과 폴더를 만드는 순서

예를 들어 인격 도감에 필터 하나를 더한다면 기존 `catalog`가 소유한다. [도감 필터](../features/catalog/hooks/useBrowserFilters.ts)에서 URL 읽기·초기화 경로를 확인하고, 순수 판정식은 `features/catalog/lib/`에 둔다. 인격과 E.G.O가 함께 쓰는 표현은 공통 화면을 거치고, 인격에만 해당하는 필드는 호출자가 맡는다.

별도 사용자 작업이 생기면 `features/<소문자-하이픈-이름>/` 아래 필요한 폴더부터 만든다. 컴포넌트는 `PascalCase.tsx`, 훅은 `useSomething.ts`, 일반 함수 파일은 인접한 코드처럼 소문자 하이픈 이름을 쓴다. 새 기능마다 빈 하위 폴더를 미리 만들 필요는 없다.

| 외부에서 필요한 것 | 가져오는 경로 |
| --- | --- |
| 순수 함수·타입 | `@/features/<기능>`에서 공개한 이름 |
| 서버 조회 | `@/features/<기능>/server`에서 공개한 이름 |
| 컴포넌트·훅 | `@/features/catalog/components/BrowserHeader`, `@/features/catalog/hooks/useBrowserFilters`처럼 바로 아래 한 파일 |

다른 기능의 `lib/`나 추가 하위 폴더에 직접 의존하지 않는다. 공용 `components/`, `hooks/`, `lib/`에서는 기능을 가져오지 않는다. 기능이 `app/`을 거꾸로 참조하거나 두 기능이 서로를 가져오면 공통 규칙을 분리하거나 필요한 값을 호출자가 전달한다. 타입과 동적 import도 [의존성 검사](../tests/architecture/imports.ts)에 포함된다.

## 어디부터 읽을까

| 영역 | 담당 기능 | 먼저 살펴볼 흐름 |
| --- | --- | --- |
| 도감·거울 던전 | `catalog`, `mirror-dungeon` | 공개 조회 → 현재 언어 필드 선택 → URL 필터와 카드 목록 |
| 덱·플랜·노트 | `decks`, `planner`, `notes` | 편집 상태 → 로컬 초안 → 검증·게시 → 목록과 상세 캐시 갱신 |
| 계정·커뮤니티 | `account`, `community`, `friends` | 로그인 또는 게스트 식별 → 소유권 확인 → 프로필·게시물·댓글 처리 |
| 스토리·모션·어시스트 | `story`, `motion`, `assist` | 데이터와 에셋 주소 → 필요할 때 렌더러·워커 로드 → 화면 종료 시 해제 |
| 소식·운영·분석·도구 | `news`, `admin`, `meta`, `tools` | 공지·일정, 관리 권한, 집계, 계산기별 데이터와 테스트 |

[프록시](../proxy.ts)가 호스트와 언어, 점검, 요청 제한을 처리한다. 권한은 각 API에서도 확인한다. 세션이 필요 없는 공개 데이터 조회에는 [공용 Supabase 클라이언트](../lib/supabase/public.ts)를 사용한다. 덱 목록처럼 로그인 상태에 따라 결과가 달라지면 [쿠키를 읽는 클라이언트](../lib/supabase/server.ts)와 공유 캐시 조건을 확인한다. [캐시 태그](../lib/constants/cache-tags.ts)에서 게임 동기화와 사용자 게시물 갱신 경로를 구분한다.

## 이동과 검증

`scripts/dev/move-files.mjs`는 한 줄에 옛 경로와 새 경로를 공백으로 구분한 맵을 받는다. `node scripts/dev/move-files.mjs <맵>`으로 영향 범위를 보고 적용할 때만 `--write`를 붙인다. Git이 추적하는 파일을 대상으로 하며 `git mv`를 사용한다. 경로를 조합하는 코드, 파일로 직접 읽는 SQL과 CSS, 테스트의 모의 모듈은 별도로 확인한다.

[검증 명령](development.md)으로 의존 방향과 순환, 초기 로드 크기, 미사용 파일과 회귀를 확인한다. 공개 가이드와 [스킬 목록](README.md)도 바뀐 경로에 맞춘다.
