<div align="center">

<a href="https://saigo-no-dante.com"><img src="public/icons/icon.svg" width="112" height="112" alt="최애의 관리자 로고"></a>

# 최애의 관리자

**SAIGO NO DANTE**

림버스 컴퍼니 팬 데이터베이스 · 덱 빌더 · 거울 던전 플래너

<a href="https://saigo-no-dante.com/ko"><b>사이트 열기</b></a> · <a href="https://saigo-no-dante.com/ko">한국어</a> · <a href="https://saigo-no-dante.com/en">English</a> · <a href="https://saigo-no-dante.com/ja">日本語</a>

<br>

![Next.js](https://img.shields.io/badge/Next.js-16-000?style=flat-square&logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ecf8e?style=flat-square&logo=supabase&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?style=flat-square&logo=tailwindcss&logoColor=white)

<br>

<a href="https://saigo-no-dante.com/ko"><img src="https://lpgqcleszdlldneiwgep.supabase.co/storage/v1/object/public/limbus-assets/readme/pc-home.webp" width="100%" alt="최애의 관리자 첫 화면"></a>

</div>

## 무엇을 하는 사이트인가

| 영역 | 내용 |
|---|---|
| **도감** | 수감자·인격·E.G.O, 스킬과 패시브(동기화 단계별), 키워드, 스킬 모션 |
| **거울 던전** | E.G.O 기프트·조합식·테마팩·이벤트, 기프트 체크 모드 |
| **스토리 · 소식** | 장별 스테이지 지도와 등장 적, 월별 소식 캘린더 |
| **덱 · 플래너** | 덱 작성과 공유, 거울 던전 공략 플랜, 노트 편집기, 추천과 분석 |
| **커뮤니티** | 덱·플랜 게시판, 시리즈, 친구 코드, 공개 프로필, 댓글 알림 |
| **도구** | 메타 분석, 보유 현황, 랜덤 편성, 합·피해량·경험치·광기 계산기, 어시스트 모드(화면 인식) |
| **운영** | 공지(팝업·Discord), 문의, 관리자 화면, 개발자 API(`/api/v1`) |

## 화면

<table>
  <tr>
    <td width="50%"><a href="https://saigo-no-dante.com/ko/sinners"><img src="https://lpgqcleszdlldneiwgep.supabase.co/storage/v1/object/public/limbus-assets/readme/pc-identity.webp" alt="인격 상세"></a><br><sub><b>인격 상세</b> · 스킬, 패시브, 동기화 단계별 수치</sub></td>
    <td width="50%"><a href="https://saigo-no-dante.com/ko/mirror-dungeon"><img src="https://lpgqcleszdlldneiwgep.supabase.co/storage/v1/object/public/limbus-assets/readme/pc-mirror-dungeon.webp" alt="거울 던전 기프트"></a><br><sub><b>거울 던전</b> · 기프트 475개, 테마팩, 이벤트</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="https://saigo-no-dante.com/ko/planner/community"><img src="https://lpgqcleszdlldneiwgep.supabase.co/storage/v1/object/public/limbus-assets/readme/pc-plan-detail.webp" alt="거울 던전 공략 플랜"></a><br><sub><b>공략 플랜</b> · 편성, 층별 계획, 기프트 목표</sub></td>
    <td width="50%"><a href="https://saigo-no-dante.com/ko/motion/skills"><img src="https://lpgqcleszdlldneiwgep.supabase.co/storage/v1/object/public/limbus-assets/readme/pc-motion.webp" alt="스킬 모션"></a><br><sub><b>스킬 모션</b> · 인격·E.G.O 스킬 연출 재생</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="https://saigo-no-dante.com/ko/meta"><img src="https://lpgqcleszdlldneiwgep.supabase.co/storage/v1/object/public/limbus-assets/readme/pc-meta.webp" alt="인격 메타 분석"></a><br><sub><b>메타 분석</b> · 게시된 덱·플랜의 편성과 키워드 집계</sub></td>
    <td width="50%" align="center"><img src="https://lpgqcleszdlldneiwgep.supabase.co/storage/v1/object/public/limbus-assets/readme/phone-home.webp" width="40%" alt="휴대폰 첫 화면">&nbsp;&nbsp;<img src="https://lpgqcleszdlldneiwgep.supabase.co/storage/v1/object/public/limbus-assets/readme/phone-identity.webp" width="40%" alt="휴대폰 인격 상세"><br><sub><b>휴대폰</b> · 같은 화면을 좁은 폭에 맞춰</sub></td>
  </tr>
</table>

## 기술 스택

- **프레임워크**: Next.js 16 App Router(Cache Components·PPR), React 19, TypeScript
- **데이터**: Supabase(Postgres `limbus` 스키마, Storage), SWR, Zustand
- **UI**: Tailwind CSS 4, Motion, Radix Dialog, next-intl(ko/en/ja)
- **인증**: NextAuth(Google)
- **테스트**: Vitest, Playwright
- **운영**: AWS Lightsail 서울 + Cloudflare Tunnel, GitHub Actions 빌드 배포, Sentry

## 빠르게 시작하기

```bash
npm ci
cp .env.example .env.local   # 값 채우기: .env.example의 설명을 본다
npm run dev                  # http://localhost:3000
```

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm test` | 단위 테스트(Vitest) |
| `npm run typecheck` | 타입 검사 |
| `npm run build` | 배포용 빌드(어시스트 워커 포함) |
| `npx playwright test` | E2E. 기본 설정은 개발 서버를 실행하고 로컬에 같은 주소의 서버가 있으면 재사용 |
| `npm run audit:data` | 게임 데이터 무결성 검사 |

## 폴더 구조

```text
.agents/skills/     작업별 Codex 스킬
guides/             로컬 실행, 폴더 설계와 검증 안내
app/[lang]/        공개 페이지(ko/en/ja): 조회와 화면 조합
app/api/           API 라우트: 요청·인증·입력 검증
features/          기능별 코드(컴포넌트, 계산, 서버 조회, 테스트는 tests/ 아래)
components/        여러 기능이 쓰는 UI (ui/ 공용 부품, cards/ 여러 기능이 같이 쓰는 카드)
lib/               여러 기능이 쓰는 계산, DB 조회(db·supabase), 번역(i18n)
hooks/             브라우저 상태와 생명주기
messages/          ko·en·ja 번역
styles/            전역·컴포넌트 CSS
public/            게임 에셋·글꼴·아이콘·서비스 워커
supabase/          스키마 마이그레이션과 되돌리기 SQL
scripts/           에셋 추출, 데이터, 추천·어시스트 평가, maintenance/(일회성 복구·이전)
tests/  e2e/       Vitest 단위 테스트, Playwright E2E
deploy/server/     서버 배포 스크립트
```


## 문서

| 문서 | 내용 |
|---|---|
| [개발 가이드](guides/README.md) | 처음 실행하기, 기능별 코드 위치, 작업별 스킬과 검증 방법 |
| [기여 방법](CONTRIBUTING.md) | 브랜치, 계획, 테스트, 커밋, PR, 병합 확인 |
| [디자인 기준](DESIGN.md) | 색, 글꼴, 게임 에셋, 공용 컴포넌트, 움직임 |

게임 데이터를 DB·Storage에 반영하는 동기화 코드는 추출 도구 저장소([limbus-asset-extractor](https://github.com/SAIGO-NO-DANTE/limbus-asset-extractor))의 `site-sync/`에 있습니다.

## 알아 두기

- 원본 게임 자료와 운영 DB 백업은 저장소에 두지 않고 따로 보존합니다.
- 로컬에서 실행·빌드가 되는 것과 운영 서비스에 반영된 것은 다릅니다. 반영 여부는 배포 기록으로 확인합니다.
- 비공식 팬 사이트입니다. Limbus Company와 게임 에셋의 저작권은 Project Moon에 있습니다.
