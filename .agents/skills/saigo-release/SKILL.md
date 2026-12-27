---
name: saigo-release
description: 최애의 관리자에서 Lightsail 환경 파일, GitHub Actions 빌드, 서비스 배포 버전과 롤백 상태를 확인할 때 사용한다.
---

# 환경과 배포 상태 확인

[실행 안내](../../../guides/development.md), `.github/workflows/deploy-build.yml`과 `deploy/server/`에서 빌드 시 값과 실행 시 값을 구분한다.

1. `.env.example`은 이름 목록이다. 실제 파일은 `git check-ignore -v .env.local`과 `git ls-files -- .env.local`로 제외·추적 여부를 확인한다. 운영 설정을 개발 서버가 자동으로 읽게 할지는 요청에 맞춰 결정한다.
2. 운영 설정을 가져오라는 요청이면 승인된 해당 인스턴스에서 systemd의 EnvironmentFiles와 실제 링크 목적지를 먼저 확인한다. `standalone.conf`의 원본은 `~/saigo/env.production`이고 `deploy.sh`가 앱에 `.env.production.local` 링크를 만든다. 같은 원본은 한 번만 전송한다. 로컬에서 접근 권한을 제한하고 기존 파일과 충돌하지 않게 보관한다. 값·파일 내용·키는 채팅이나 로그로 출력하지 않는다. 파일 일치 여부와 변수 이름 차이만 보고한다.
3. 버전 확인은 목표 커밋, Actions의 `site-<SHA>` 산출물, 서버의 `app/REVISION`과 서비스 상태를 차례로 대조한다. Actions 성공만으로 배포 완료를 판단할 수 없다. `auto-deploy.sh`의 대기·실패 처리와 `deploy.sh`의 `/ko` 응답 검사·복원 분기를 확인한다.
4. 운영 반영, 접근 규칙 변경, 재시작과 수동 롤백은 해당 변경이 요청된 경우에만 수행한다. 확인 중 실패한 버전을 발견하면 현재 서비스 상태와 원인을 정리하고 같은 배포를 반복하지 않는다.

## 값 없이 파일 대조하기

저장소 루트에서 `node .agents/skills/saigo-release/scripts/check-env.mjs <파일>`을 실행한다. [검사 도구](scripts/check-env.mjs)는 Node의 dotenv 파서로 파일을 읽고 예제 기준으로 누락되거나 비어 있는 이름을 보여 준다. 예제에 없는 항목은 개수만 표시한다. 선택 변수와 빌드에서만 주입하는 값도 있으므로 차이가 곧 장애를 뜻하지는 않는다. 연결 상태나 키의 유효성은 검사하지 않는다.
