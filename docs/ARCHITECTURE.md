# 아키텍처

Oh Right!는 서버 코드가 없는 PWA입니다. 화면(React)이 Firebase SDK로 Firestore에 직접 읽고 쓰고,
누가 무엇을 할 수 있는지는 전부 `firestore.rules`가 막습니다. Firebase는 무료 Spark 요금제만 씁니다
(Hosting, Firestore, 익명 로그인). Cloud Functions, 푸시 알림, Storage는 없습니다.

기준: `main` 2026-12-07 (PR #23까지).

## 전체 그림

```mermaid
flowchart LR
  subgraph Phone["보호자 폰 (브라우저 또는 홈 화면 앱)"]
    UI["화면<br/>src/ui"]
    Domain["순수 로직<br/>src/domain"]
    Repo["저장소 계층<br/>src/data/repo.ts"]
    Outbox["outbox<br/>localStorage ohr.outbox.v1"]
    Cache["Firestore 오프라인 캐시<br/>IndexedDB"]
    UI --> Domain
    UI --> Repo
    Repo --> Outbox
    Repo --> Cache
  end

  Sticker["NFC/QR 스티커<br/>/t/&lt;id&gt;?via=nfc|qr"] -->|탭하면 주소 열림| UI
  Calendar["휴대폰 캘린더<br/>.ics 파일"]
  UI -->|알림 내려받기| Calendar

  subgraph Firebase["Firebase 프로젝트 heyohright (Spark 무료)"]
    Hosting["Hosting<br/>heyohright.web.app"]
    Auth["Authentication<br/>익명 로그인"]
    FS[("Cloud Firestore")]
    Rules["firestore.rules<br/>권한 규칙"]
    Rules --- FS
  end

  Hosting -->|앱 파일| Phone
  Repo -->|로그인| Auth
  Cache <-->|실시간 구독·쓰기| FS

  subgraph GitHub["GitHub yourblueoceans/oh-right"]
    Code["코드"]
    CI["Actions: Test and deploy"]
    Code --> CI
  end
  CI -->|main 합치면 hosting + rules 배포| Hosting
  CI --> Rules
```

## 두 폰 사이에 기록이 전달되는 순서

```mermaid
sequenceDiagram
  participant A as 보호자 A 폰
  participant OB as A의 outbox (localStorage)
  participant FS as Firestore
  participant B as 보호자 B 폰
  A->>OB: 1. 기록을 먼저 폰에 저장 (앱이 닫혀도 남음)
  A->>FS: 2. groups/{gid}/doses/{id} 쓰기
  FS-->>FS: 3. firestore.rules 검사 (멤버인지, 본인 이름인지)
  FS-->>A: 4. 저장 확인 → outbox에서 지움
  FS-->>B: 5. 실시간 구독(onSnapshot)으로 전달, 목표 3초 이내
  Note over A,FS: 오프라인이면 2번이 미뤄짐. 다음 실행 때 outbox에 남은 것을 같은 id로 다시 보냄
```

같은 id로 다시 보내도 기록은 하나만 남습니다(규칙이 `received_at`만 바뀌는 재전송을 허용).

## 폴더별 역할

| 위치 | 역할 |
| --- | --- |
| `src/ui/screens/` | 화면. Welcome, Setup, Join, Move, Home(Today), Medicines, Report(History), Settings(Team), School, StickerScreen |
| `src/ui/components/` | 공통 부품. 확인 시트, 약 입력 폼, 탭 막대, How it works, 아이콘(Lucide 한 곳) |
| `src/ui/router.ts` | 주소 → 화면. `/join/<code>`, `/move/<code>`, `/t/<sticker>`, `/home`, `/medicines`, `/report`, `/team`, `/school` |
| `src/domain/` | 화면·DB와 무관한 계산. soft 알림, 시간 표시, 보고서 집계, .ics, 학교 전달, 인앱 브라우저 감지. 단위 테스트 있음 |
| `src/data/repo.ts` | Firestore 읽기·쓰기를 모두 여기서. 화면은 이 함수만 부름. 백엔드를 바꾸면 이 파일만 바뀜 |
| `src/data/outbox.ts` | 탭한 기록을 저장 확인 전까지 localStorage에 보관 |
| `src/data/firebase.ts` | Firebase 초기화. 에뮬레이터 모드, 인앱 브라우저는 메모리 캐시 |
| `src/config.ts` | Firebase 웹 설정(공개값, 비밀 아님), 면책 문구와 버전 |
| `firestore.rules` | 권한 규칙. [PERMISSIONS.md](PERMISSIONS.md) |
| `tests/rules/` | 규칙 테스트(에뮬레이터) |
| `e2e/` | Playwright. 브라우저 여러 개로 두 보호자를 흉내, 320px 레이아웃, 접근성(axe) |
| `.github/workflows/ci-deploy.yml` | PR마다 테스트, `main`이면 테스트 후 배포 |

## 주요 결정과 이유

| 결정 | 이유 | 바꾸려면 |
| --- | --- | --- |
| 서버 없음, 규칙으로 권한 | Spark 무료 유지. 서버가 없으니 운영할 것도 적음 | 서버 로직이 필요하면 Blaze + Cloud Functions |
| 익명 로그인 + 초대 링크 | 할머니·시터가 가입 없이 바로 기록 | 이메일 계정 연결(같은 uid 유지)이 다음 작업 |
| 기록은 지우지 않음 | 누가 언제 줬는지가 제품의 핵심. 취소도 흔적을 남김 | 데이터 삭제 기능은 별도로 필요(개인정보) |
| 앱이 용량을 제안하지 않음 | 의료 조언 책임, FDA 규제 범위 밖 유지 | 바꾸지 않음 |
| 알림은 캘린더 .ics | 푸시는 서버가 필요(Blaze) | 서버 푸시는 Blaze 이후 |
| 스티커 = URL | iPhone은 웹 NFC를 못 씀. NFC와 QR이 같은 주소 | 도메인이 바뀌면 스티커 다시 인쇄 |

## 알려진 한계

- 익명 로그인은 브라우저마다 다른 사람입니다. Safari와 홈 화면 앱, 카톡 인앱 브라우저가 서로 다른 사람으로 보입니다. 임시로 "기기 옮기기" 링크(`/move/<code>`)를 씁니다.
- iPhone Safari는 7일간 안 연 사이트의 저장소를 지울 수 있습니다. 그러면 로그인이 사라집니다.
- 앱을 열 때 최근 기록 300건을 구독합니다. Spark 하루 읽기 한도(5만)에 영향이 있습니다.
- Spark에는 Firestore 예약 백업이 없습니다. [RUNBOOK.md](RUNBOOK.md) 참고.
