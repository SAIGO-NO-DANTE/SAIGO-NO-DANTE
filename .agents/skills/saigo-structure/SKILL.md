---
name: saigo-structure
description: 최애의 관리자에서 새 화면이나 기능을 추가하고 파일을 배치할 때 사용한다. 경로 선택, 의존 방향, 공개 진입점과 테스트 위치를 정한다.
---

# 기능을 넣을 곳 고르기

[폴더 안내](../../../guides/architecture.md)에서 비슷한 기능을 찾고 호출하는 쪽부터 읽는다. 예컨대 인격 필터라면 `app/[lang]/sinners/identities/page.tsx`와 `features/catalog/hooks/useBrowserFilters.ts`를 같이 본다.

1. URL·메타데이터·페이지 조합은 `app/[lang]`, HTTP 계약은 `app/api`에 둔다. 해당 경로만의 화면은 가까운 `_components`를 쓸 수 있다. 도메인 로직을 라우트에서 꺼내면 기존 `features/<기능>`에 먼저 맞춘다.
2. 새 기능은 별도 사용자 작업과 의존 방향이 있을 때 이름을 소문자 하이픈으로 짓는다. 실제로 쓰는 파일의 상위 폴더만 만든다. 함수와 타입만 있으면 `lib`부터 시작한다.
3. 외부에는 순수 로직을 `index.ts`, 서버 전용 작업을 `server/index.ts`로 내보낸다. UI와 훅은 `@/features/catalog/components/BrowserHeader`, `@/features/catalog/hooks/useBrowserFilters`처럼 바로 아래 한 파일로 가져온다. 다른 기능의 내부 경로와 CSS를 가져오지 않는다.
4. 공용 `components/`, `lib/`, `hooks/`가 기능을 가져와야 한다면 필요한 데이터나 콜백을 받도록 바꾼다. 공용으로 올릴 때에는 기존 호출자들이 같은 의미와 변경 이유를 갖는지 확인한다.
5. 관련 테스트를 `tests/` 아래 대응하는 경로에 둔다. `npm test -- tests/architecture`로 순환·미사용 파일·초기 로드 의존성을 검사한다. 검사 일부는 Git 목록을 쓰므로 새 파일도 검사에 들어갔는지 본다.

특정 화면에서만 쓰는 함수가 이미 해당 훅을 통해 공개되는지도 확인한다. [덱 목록 훅](../../../features/decks/hooks/useDeckListFilters.ts)은 목록 전용 코드가 다른 페이지의 첫 다운로드에 포함되지 않도록 그 파일에서 직접 공개한다.
