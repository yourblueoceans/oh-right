# 아키텍처

Oh Right!에는 따로 운영하는 서버가 없습니다. 폰에서 돌아가는 앱(React PWA)이 Firestore를 직접 읽고 쓰고,
누가 무엇을 할 수 있는지는 `firestore.rules` 한 파일이 서버 쪽에서 막습니다.
Firebase는 무료 Spark 요금제 안에서 Hosting, Firestore, 익명 로그인만 씁니다. Cloud Functions, 푸시 알림, Storage는 쓰지 않습니다.

`main` 기준, 2026-12-08.

## 전체 구성

```mermaid
flowchart LR
  classDef phone fill:#e4ede8,stroke:#1e5b4c,stroke-width:1.5px,color:#18211d
  classDef store fill:#ffffff,stroke:#1e5b4c,stroke-width:1px,stroke-dasharray:4 3,color:#18211d
  classDef fb fill:#fff3cf,stroke:#c99212,stroke-width:1.5px,color:#4f3b00
  classDef rules fill:#fbe3dd,stroke:#a33a2a,stroke-width:2px,color:#5a1d12
  classDef gh fill:#eceae4,stroke:#5b665f,stroke-width:1.5px,color:#18211d
  classDef ext fill:#e3ecf7,stroke:#2c64a8,stroke-width:1.5px,color:#13325a

  Sticker(["NFC·QR 스티커<br/>/t/&lt;id&gt;"]):::ext
  Calendar(["폰 캘린더<br/>.ics 알림"]):::ext

  subgraph Phone["보호자 폰 · 브라우저 또는 홈 화면 앱"]
    direction TB
    UI["화면<br/>src/ui"]:::phone
    Domain["계산 로직<br/>src/domain"]:::phone
    Repo["저장소 계층<br/>src/data/repo.ts"]:::phone
    Outbox[("outbox<br/>localStorage")]:::store
    Cache[("오프라인 캐시<br/>IndexedDB")]:::store
    UI --> Domain
    UI --> Repo
    Repo --> Outbox
    Repo --> Cache
  end

  subgraph Firebase["Firebase · heyohright · Spark 무료"]
    direction TB
    Hosting["Hosting<br/>heyohright.web.app"]:::fb
    Auth["익명 로그인"]:::fb
    Rules{{"firestore.rules<br/>권한 검사"}}:::rules
    FS[("Cloud Firestore")]:::fb
    Rules --- FS
  end

  subgraph GitHub["GitHub · yourblueoceans/oh-right"]
    direction TB
    Code["코드"]:::gh
    CI["Actions<br/>테스트 → 배포"]:::gh
    Code --> CI
  end

  Sticker -->|"① 탭하면 주소가 열림"| UI
  Hosting -->|"② 앱 파일"| UI
  Repo -->|"③ 로그인"| Auth
  Cache <==>|"④ 실시간 구독·쓰기"| Rules
  UI -.->|"알림 파일"| Calendar
  CI -->|"main에 합치면 배포"| Hosting
  CI -->|"규칙 배포"| Rules

  style Phone fill:#f4f8f5,stroke:#1e5b4c,stroke-width:2px
  style Firebase fill:#fffaf0,stroke:#c99212,stroke-width:2px
  style GitHub fill:#f6f5f2,stroke:#9aa29d,stroke-width:1px
```

초록은 폰 안, 노랑은 Firebase, 빨강 테두리는 모든 읽기·쓰기가 반드시 지나가는 권한 검사, 파랑은 앱 밖에 있는 것입니다.
굵은 화살표(④)가 이 앱의 핵심 경로입니다.

## 두 폰 사이에 기록이 전달되는 과정

```mermaid
sequenceDiagram
  autonumber
  box rgb(228,237,232) 보호자 A 폰
    participant A as 앱
    participant OB as outbox
  end
  box rgb(255,243,207) Firebase
    participant R as 권한 규칙
    participant FS as Firestore
  end
  box rgb(228,237,232) 보호자 B 폰
    participant B as 앱
  end
  A->>OB: 기록을 폰에 먼저 저장
  A->>R: doses/{id} 쓰기 요청
  R->>R: 팀원인지, 본인 이름인지 확인
  R->>FS: 통과하면 저장
  FS-->>A: 저장 확인, outbox에서 지움
  FS-->>B: 실시간 구독으로 전달 (목표 3초)
  Note over A,OB: 오프라인이면 2번이 미뤄집니다.<br/>다음에 앱을 열 때 outbox에 남은 기록을 같은 id로 다시 보냅니다.
```

같은 id로 다시 보내도 기록은 하나만 남습니다. 규칙이 서버 수신 시각(`received_at`)만 바뀌는 재전송을 허용하기 때문입니다.

## 폴더 구성

| 위치 | 하는 일 |
| --- | --- |
| `src/ui/screens/` | 화면. Welcome, Setup, Join, Move, Today(Home), Medicines, History(Report), Team(Settings), 시터용 안내 한 장(SitterGuide), School, 스티커 |
| `src/ui/components/` | 여러 화면이 같이 쓰는 부품. 확인 시트, 약 입력 폼, 탭 막대, How it works, 아이콘(Lucide) |
| `src/ui/router.ts` | 주소에 맞는 화면 고르기. `/join/<code>`, `/move/<code>`, `/t/<sticker>`, `/home`, `/medicines`, `/report`, `/team`, `/team/sitter`, `/school` |
| `src/domain/` | 화면이나 DB와 상관없는 계산. soft 알림, 시간 표시, 보고서 집계, .ics, 학교 전달, 인앱 브라우저 감지. 단위 테스트가 붙어 있음 |
| `src/data/repo.ts` | Firestore 읽기·쓰기는 전부 여기서 함. 화면은 이 파일의 함수만 부름. 백엔드를 바꾸면 이 파일만 고치면 됨 |
| `src/data/outbox.ts` | 탭한 기록을 서버가 받았다고 할 때까지 localStorage에 보관 |
| `src/data/firebase.ts` | Firebase 초기화. 에뮬레이터 연결, 인앱 브라우저에서는 메모리 캐시 |
| `src/config.ts` | Firebase 웹 설정(공개값이라 비밀 아님), 면책 문구와 버전 |
| `firestore.rules` | 권한 규칙. 자세한 표는 [PERMISSIONS.md](PERMISSIONS.md) |
| `tests/rules/` | 규칙 테스트(에뮬레이터) |
| `e2e/` | Playwright 테스트. 브라우저 여러 개로 보호자 두 명을 흉내 내고, 320px 화면과 접근성(axe)도 검사 |
| `.github/workflows/ci-deploy.yml` | PR마다 테스트, `main`에 합치면 테스트 후 배포 |

## 이렇게 정한 이유

| 결정 | 이유 | 나중에 바꾸려면 |
| --- | --- | --- |
| 서버 없이 규칙으로 권한 관리 | Spark 무료 요금제를 지키려고. 서버가 없으니 관리할 것도 적음 | 서버 로직이 필요해지면 Blaze 요금제 + Cloud Functions |
| 익명 로그인 + 초대 링크 | 할머니나 시터가 가입 없이 바로 기록할 수 있게 | 다음 작업은 이메일 계정 연결(uid는 그대로 유지) |
| 기록은 지우지 않음 | 누가 언제 줬는지가 이 앱의 핵심이라 취소해도 흔적을 남김 | 개인정보 때문에 데이터 삭제 기능은 따로 필요 |
| 앱이 용량을 제안하지 않음 | 의료 조언 책임을 지지 않고 FDA 규제 범위 밖에 있으려고 | 바꾸지 않음 |
| 알림은 캘린더 .ics | 푸시 알림은 서버(Blaze)가 있어야 해서 | Blaze 전환 후 서버 푸시 |
| 스티커는 주소(URL) | iPhone은 웹 NFC를 못 써서 NFC와 QR에 같은 주소를 넣음 | 도메인을 바꾸면 스티커를 다시 인쇄해야 함 |

## 알려진 한계

- 익명 로그인은 브라우저마다 다른 사람으로 잡힙니다. Safari, 홈 화면 앱, 카톡 인앱 브라우저가 서로 다른 사람이 됩니다. 지금은 기기 옮기기 링크(`/move/<code>`)로 버팁니다.
- iPhone Safari는 7일 동안 열지 않은 사이트의 저장소를 지울 수 있습니다. 그러면 로그인 정보도 같이 사라집니다.
- 앱을 열 때마다 최근 기록 300건을 구독하는데, 이 양이 Spark 하루 읽기 한도(5만 회)를 갉아먹습니다.
- Spark에서는 Firestore 예약 백업을 쓸 수 없습니다. 대안은 [RUNBOOK.md](RUNBOOK.md)에 있습니다.
