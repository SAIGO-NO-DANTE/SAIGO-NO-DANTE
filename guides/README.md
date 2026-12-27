# 개발 가이드

새로 합류했다면 [로컬 실행과 검증](development.md)에서 시작한다. 첫 변경을 하기 전에는 [기능별 코드 위치](architecture.md)와 [기여 방법](../CONTRIBUTING.md)을 확인한다. 화면을 바꿀 때는 [디자인 기준](../DESIGN.md)을 따른다.

## 작업에 맞는 Codex 스킬

이 저장소의 `.agents/skills/`에 있다. Codex에서 프로젝트를 열고 필요한 이름을 요청 앞에 붙이면 된다. 각 링크에서 판단 기준과 검증 방법을 직접 읽을 수 있다.

| 하려는 작업 | 스킬 |
| --- | --- |
| 새 기능의 폴더, 공개 경로, 테스트 위치 결정 | [`$saigo-structure`](../.agents/skills/saigo-structure/SKILL.md) |
| 기존 동작을 유지하면서 코드 이동·중복 제거 | [`$saigo-refactor`](../.agents/skills/saigo-refactor/SKILL.md) |
| 화면, 모바일 입력, ko·en·ja 문구 수정 | [`$saigo-ui`](../.agents/skills/saigo-ui/SKILL.md) |
| API 요청, 권한과 저장 처리 변경 | [`$saigo-api`](../.agents/skills/saigo-api/SKILL.md) |
| Supabase 조회, 마이그레이션과 캐시 갱신 | [`$saigo-data`](../.agents/skills/saigo-data/SKILL.md) |
| 어시스트 캡처·모델·워커 점검 | [`$saigo-assist`](../.agents/skills/saigo-assist/SKILL.md) |
| 공개 안내 정리와 링크 확인 | [`$saigo-docs`](../.agents/skills/saigo-docs/SKILL.md) |
| 회귀 테스트, 빌드와 성능 비교 | [`$saigo-verify`](../.agents/skills/saigo-verify/SKILL.md) |
| 환경 변수와 운영 반영 여부 확인 | [`$saigo-release`](../.agents/skills/saigo-release/SKILL.md) |

예를 들어 `$saigo-structure 기프트 목록에 새 필터를 추가할 때 기존에 쓸 수 있는 훅과 새 테스트를 둘 곳을 찾아 줘.`처럼 요청한다. 도구 없이 작업할 때에도 스킬별 지침은 같은 코드와 테스트를 가리킨다.
