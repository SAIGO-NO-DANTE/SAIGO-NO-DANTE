---
name: saigo-verify
description: 최애의 관리자에서 기능 변경, 리팩터링 또는 PR을 검증할 때 사용한다. Vitest, 아키텍처 검사, Next 빌드, 성능 예산과 Playwright 범위를 고른다.
---

# 변경에 맞는 검증

[실행 안내](../../../guides/development.md)와 `.github/workflows/ci.yml`을 기준으로 변경 전후를 같은 조건에서 비교한다.

- 동작 변경은 공개 함수, 응답이나 렌더링 결과를 관찰하는 회귀 테스트로 시작한다. 버그라면 수정 전 같은 이유로 실패하는지 확인한다. 리팩터링만 하는 경우에는 기존 동작을 보존하는 기준을 먼저 확보한다.
- Vitest는 `tests/**/*.test.{ts,tsx}`를 Node에서 실행한다. `npm test -- tests/features/planner`처럼 관련 폴더부터 돌린다. 파일 이동에는 `tests/architecture`와 `tests/docs`를 포함한다. Git에 없는 파일을 놓치지 않도록 `git status --short`도 확인한다.
- 전체 검증은 `npm run typecheck`, `npm test`, `npm run build`가 기준이다. 빌드가 성공한 뒤 `npm run perf:budget`을 실행한다. 예산을 넘으면 해당 페이지가 정적으로 가져오는 모듈과 `perf-budget.json`의 기준을 보고 원인을 설명한다.
- `playwright.config.ts`의 기본 서버는 개발 서버다. 프로덕션 빌드를 확인하려면 먼저 로컬에서 `npm start`를 띄우고 같은 주소로 브라우저 검사를 돌린다. 데이터 수정이 포함된 시나리오는 격리한 테스트 환경에서만 실행한다.

결과는 실행 명령, 통과·실패 개수, 검증에 쓴 환경과 아직 확인하지 못한 동작으로 나눈다. 테스트 통과를 위해 예산이나 실패 조건부터 완화하지 않는다.
