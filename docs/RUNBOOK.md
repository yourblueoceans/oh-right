# 운영 문서 (Runbook)

서비스를 운영하다 생기는 일과 그때 할 일을 순서대로 적었습니다. 콘솔 메뉴 이름은 2026년 12월 한국어 Firebase 콘솔 기준입니다.

`main` 기준, 2026-12-08.

## 기본 정보

| 항목 | 값 |
| --- | --- |
| 서비스 주소 | https://heyohright.web.app (heyohright.com은 아직 연결 전) |
| Firebase 프로젝트 | `heyohright`, Spark 무료 요금제 |
| 저장소 | https://github.com/yourblueoceans/oh-right (비공개) |
| 배포 | `main`에 합치면 GitHub Actions "Test and deploy"가 테스트하고 Hosting과 규칙을 배포 |
| 배포 키 | GitHub Secrets의 `FIREBASE_SERVICE_ACCOUNT` (firebase-adminsdk 서비스 계정 키) |
| 계정 명의 | 지금은 개인 명의. 옮기는 방법은 [ACCOUNT_MIGRATION.md](ACCOUNT_MIGRATION.md) |

## 배포

```mermaid
flowchart LR
  classDef dev fill:#eceae4,stroke:#5b665f,stroke-width:1.5px,color:#18211d
  classDef check fill:#e4ede8,stroke:#1e5b4c,stroke-width:1.5px,color:#18211d
  classDef gate fill:#ffffff,stroke:#1e5b4c,stroke-width:2px,color:#18211d
  classDef live fill:#fff3cf,stroke:#c99212,stroke-width:2px,color:#4f3b00

  B["작업 브랜치"]:::dev --> PR["Pull Request"]:::dev
  PR --> T["테스트<br/>단위 · 규칙 · E2E · 빌드"]:::check
  T -->|"초록이면"| M{{"main에 합치기"}}:::gate
  M --> T2["같은 테스트 한 번 더"]:::check
  T2 --> D["firebase deploy<br/>hosting + 규칙"]:::live
  D --> L(["heyohright.web.app"]):::live
```

1. PR 테스트가 초록일 때만 합칩니다.
2. 합친 뒤에는 저장소 **Actions** 탭에서 "Test and deploy"가 초록인지 꼭 봅니다. 빨간색이면 배포되지 않은 상태입니다.
3. 폰에 새 버전이 안 보이면 앱(탭)을 완전히 닫았다가 다시 엽니다. PWA가 예전 파일을 캐시에 들고 있어서 그렇습니다.

### 되돌리기

- **앱 화면**: 문제가 된 PR을 GitHub에서 **Revert**하고, 만들어진 PR을 합치면 자동으로 다시 배포됩니다.
- **급할 때**: Firebase 콘솔 → **빌드 → Hosting** → 출시 기록에서 이전 버전을 **롤백**합니다. 이때 규칙은 그대로 남으니, 규칙을 바꾼 PR이었다면 Revert를 써야 합니다.
- **규칙만**: Firebase 콘솔 → **빌드 → Firestore Database → 규칙** 탭 → 이전 버전 선택 → 게시. 다음 배포 때 저장소 내용으로 다시 덮이니 저장소도 같이 고칩니다.

## 로컬 개발

```bash
npm install
npm run emulators      # 터미널 1: 로컬 Firestore·Auth 에뮬레이터 (실제 데이터와 무관)
npm run dev:emu        # 터미널 2: http://localhost:5173
npm test               # 단위 테스트
npm run test:rules     # 규칙 테스트
npm run test:e2e       # 보호자 두 명 E2E, 320px 레이아웃, 접근성
```

Node 22와 Java 17 이상이 필요합니다. 새로 온 개발자도 실제 프로젝트 권한 없이 에뮬레이터만으로 전부 돌려 볼 수 있습니다.

## 자주 생기는 일

### 관리자 자리 풀기

관리자가 폰을 잃어버렸거나 브라우저 저장소가 지워져서 관리자 자리가 막혔을 때 씁니다.

1. 남은 관리자에게 팀 이름과 사라진 사람의 이름을 받습니다.
2. Firebase 콘솔 → **빌드 → Firestore Database → 데이터**로 갑니다.
3. `groups`에서 팀 이름(`name`)으로 문서를 찾아 id(`gid`)를 적어 둡니다.
4. `groups/{gid}/members`에서 사라진 사람(`display_name`, `role: manager`)의 문서를 찾아 id(`uid`)를 적고 문서를 지웁니다.
5. `groups/{gid}` 문서의 `manager_count`를 1 줄입니다.
6. `groups/{gid}/joins/{uid}` 문서가 있으면 지웁니다.
7. 남은 관리자가 Team 탭에서 새 관리자 초대 링크를 보냅니다.

기록(`doses`)은 건드리지 않습니다. 누가 줬는지는 기록 안에 이름으로 남아 있습니다.

### 테스터 의견 읽기

Firebase 콘솔 → **Firestore Database → 데이터 → `feedback`**에서 봅니다. 앱 안에서는 규칙으로 막혀 있어 읽을 수 없습니다.

### 사용량 확인 (Spark 한도)

Firebase 콘솔 → **Firestore Database → 사용량** 탭에서 봅니다. 하루 읽기 50,000회나 쓰기 20,000회를 넘으면
그날은 읽기·쓰기가 거부되고, [태평양 시간 자정쯤(한국 시간 오후 4~5시)에 한도가 다시 채워집니다](https://firebase.google.com/docs/firestore/quotas).
새벽에 몇 시간 동안 기록을 못 할 수도 있다는 뜻이라, 한도에 닿기 전에 미리 줄여야 합니다.
읽기는 대부분 앱을 열 때 기록 300건을 구독하는 데서 나옵니다. 하루 읽기가 25,000회(절반)를 넘기 시작하면 구독 범위부터 줄입니다.

### 앱이 로딩에서 멈출 때

- 카톡 같은 인앱 브라우저에서 열었다면 앱이 Safari나 Chrome으로 열라고 안내합니다. 안내대로 엽니다.
- 위의 사용량 탭에서 Spark 한도를 넘지 않았는지 봅니다.
- 그래도 안 되면 브라우저 개발자 도구 콘솔에 `permission-denied`가 있는지 봅니다. 대부분 팀에서 빠진 사람입니다.

## 백업과 복구

Spark 요금제에서는 Firestore 예약 백업과 콘솔 내보내기를 쓸 수 없습니다([Blaze 필요](https://firebase.google.com/docs/firestore/backups)).
그래서 지금은 기록이 잘못 지워지거나 바뀌어도 되돌릴 방법이 없습니다.

| 방법 | 비용 | 판단 |
| --- | --- | --- |
| 지금처럼 백업 없음 | 0 | 테스트용 가상 데이터라 괜찮음. 실제 가족 데이터를 받기 전에는 안 됨 |
| GitHub Actions가 주 1회 서비스 계정으로 읽어서 암호화 파일로 보관 | 0 | Spark를 유지할 수 있음. 대신 건강 정보 사본이 생겨서 보관 위치, 암호 키 관리, 처리방침 기재가 필요 |
| Blaze로 바꾸고 예약 백업 | 백업 용량만큼 소액 | 가장 간단하고 복원도 콘솔에서 됨. 결제 카드를 등록해야 함 |

아직 정하지 않았습니다. 실제 가족 데이터를 받기 전에 정합니다.

## 장애나 유출이 의심될 때

1. 무엇이 언제부터 안 되는지, 누가 영향을 받는지 먼저 적습니다.
2. 다른 팀 데이터가 보이거나 규칙에 문제가 있어 보이면 바로 규칙을 이전 버전으로 되돌립니다.
3. 실제 사용자의 건강 정보가 동의 없이 밖으로 나갔다면, FTC 건강정보 유출 통지 규칙에 따라 60일 안에 사용자와 FTC에 알려야 할 수 있습니다. 바로 사업 책임자와 변호사에게 알립니다.
4. 고친 다음 원인과 재발 방지책을 PR 설명이나 이 문서에 남깁니다.
