---
name: saigo-docs
description: 최애의 관리자에서 README, 기여·디자인 안내, 공개 가이드와 스킬을 정리하고 파일 이동 후 끊긴 링크를 고칠 때 사용한다.
---

# 문서가 답할 질문 정하기

[기여 안내](../../../CONTRIBUTING.md)와 [개발 가이드](../../../guides/README.md)에서 해당 내용을 한 곳에만 둔다.

- 서비스 소개와 바로 실행할 명령은 README, 협업 순서는 CONTRIBUTING, 디자인 규칙은 DESIGN에 둔다. 새 개발자의 경로 선택과 검증 예시는 `guides/`, 특정 자동화 판단 기준은 `.agents/skills/saigo-*/SKILL.md`에 둔다.
- 비공개 개발 기록을 보관하던 루트 `docs/`는 복원하지 않는다. DB 스냅샷, 사용자 정보, 비밀값과 개인 PC 경로는 공개 문서에 넣지 않는다. 모델 출처 표시는 해당 모델 곁에 둔다.
- 파일을 옮겼다면 이전 경로와 파일명으로 코드, 테스트, 워크플로, 가이드와 스킬을 찾는다. 링크는 문서 위치 기준 상대 경로로 쓴다. 대괄호가 있는 Next 경로는 PowerShell에서 `-LiteralPath`로 확인한다.
- 명령은 `package.json`과 CI, 서버 절차는 `deploy/server`에서 확인한다. 운영 상태를 설명할 때에는 소스가 정의한 동작과 확인한 실행 결과를 구분한다.

`npm test -- tests/docs`를 실행한다. 이름을 바꾼 스킬은 폴더·frontmatter·openai.yaml 기본 요청과 안내의 호출 이름을 함께 바꾼다.
