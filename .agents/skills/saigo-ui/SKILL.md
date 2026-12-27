---
name: saigo-ui
description: 최애의 관리자의 도감, 보드, 편집기 등 UI와 다국어 문구를 구현하거나 검토할 때 사용한다. 레이아웃, 입력 동작과 클라이언트 번역 범위를 함께 다룬다.
---

# 화면과 언어

[디자인 기준](../../../DESIGN.md)의 해당 항목과 실제 옆 화면을 먼저 대조한다. 페이지 안에서 컴포넌트·스타일·데이터를 따로 찾는다.

- 같은 게임 데이터 표현은 기존 카드와 토큰을 재사용한다. 예를 들어 인격은 `components/cards/IdentityFrameCard.tsx`, 편성은 `features/decks/components/FormationBoard.tsx`에서 출발한다. 특정 화면 스타일은 옆의 CSS 모듈로 한정한다.
- 로딩 전후에 같은 공간을 예약한다. 라벨이 긴 영문이나 일본어에서 잘림, 가로 스크롤, 고정 내비게이션과의 겹침을 본다. 검색은 한글 조합, 키보드 선택, 탭 전환, 뒤로 가기도 확인한다.
- 공개 문구는 `messages/{ko,en,ja}.json`의 같은 키에 넣는다. 클라이언트에서만 번역이 빠지면 `lib/i18n/client-messages.ts`의 SECTION_MESSAGES와 섹션 레이아웃의 SectionMessages를 확인한다. 게임 레코드의 언어별 필드는 `lib/i18n/strip-locales.ts` 흐름을 따른다.
- 서버에서 불러온 목록을 그대로 로컬 상태에 복사하지 않는다. 공유할 필터는 URL, 편집 중 상태는 해당 화면의 훅, 새로고침 이후 남길 초안은 기존 저장 형식을 우선한다.

관련 `tests/components`, `tests/features`, `tests/messages`를 돌린다. 실제 화면은 1440px와 390px에서 세 언어의 정상·빈 화면·오류와 터치 및 포커스 복귀를 점검한다. 렌더링할 데이터가 없으면 확인하지 못한 상태를 밝힌다.
