---
name: saigo-data
description: 최애의 관리자에서 Supabase limbus 조회, SQL 마이그레이션, 생성 타입, Next.js 캐시 태그나 게임 데이터 동기화 영향을 검토할 때 사용한다.
---

# 데이터 변경 추적

조회에 쓰는 스키마와 열, 페이지에 전달되는 필드, 캐시를 깨는 쓰기를 한 묶음으로 찾는다. `lib/db/queries.ts`와 `lib/db/columns.ts`에서 기존 공개 조회를 우선 확인한다.

- 공개 조회는 `lib/supabase/public.ts`의 프로세스 공용 클라이언트를 사용한다. 쿠키가 필요하면 `server.ts`, 권한을 검증한 서버 작업만 `admin.ts`를 사용한다. 개인화 결과가 공용 캐시에 섞이지 않도록 사용자 의존 부분을 분리한다.
- `next.config.ts`의 cacheLife, `lib/constants/cache-tags.ts`와 `app/api/revalidate/route.ts`를 대조한다. 엔티티 상세와 목록이 같은 쓰기 뒤 갱신되는지 확인한다. 게임 동기화 대상과 사용자 게시물 태그는 서로 다르다.
- SQL은 `supabase/migrations/`의 인접 버전과 함수 서명·권한·기존 데이터를 살핀다. 적용된 SQL을 덮어쓰지 않는다. 되돌릴 수 있는 단계와 별도 복구가 필요한 데이터를 설명한다. 파일 작성과 운영 적용은 별개 작업이다.
- 타입은 `scripts/db/schema-snapshot.sql`의 승인된 대상 조회 결과를 저장소 밖에 두고 `scripts/db/gen-types.mjs`의 생성 절차로 갱신한다. 스냅샷과 키를 커밋하지 않는다. 추출기의 `site-sync/`에 영향이 있으면 해당 표·열을 기록한다.

`tests/sql`, `tests/lib/db`, `tests/scripts/db` 중 관련 테스트와 타입 검사를 실행한다. `npm run audit:data`는 연결 대상이 있는 데이터 점검이므로 정적 테스트와 구분한다.
