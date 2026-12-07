# 운영 문서 (Runbook)

서비스를 돌리면서 생기는 일과 처리 순서입니다. 콘솔 메뉴 이름은 2026-12 한국어 Firebase 콘솔 기준입니다.

기준: `main` 2026-12-07 (PR #23까지).

## 한눈에

| 항목 | 값 |
| --- | --- |
| 서비스 주소 | https://heyohright.web.app (도메인 heyohright.com 연결 전) |
| Firebase 프로젝트 | `heyohright`, Spark 무료 요금제 |
| 저장소 | https://github.com/yourblueoceans/oh-right (비공개) |
| 배포 | `main`에 합치면 GitHub Actions "Test and deploy"가 테스트 후 Hosting과 규칙을 배포 |
| 배포 비밀키 | GitHub Secrets `FIREBASE_SERVICE_ACCOUNT` (firebase-adminsdk 서비스 계정 키) |
| 계정 소유 | 지금은 개인 명의. 옮기는 법은 [ACCOUNT_MIGRATION.md](ACCOUNT_MIGRATION.md) |

## 배포

```mermaid
flowchart LR
  B["작업 브랜치"] --> PR["Pull Request"]
  PR --> T["Actions: 단위·규칙·E2E 테스트, 빌드"]
  T -->|통과| M["main에 합치기"]
  M --> T2["Actions: 다시 테스트"]
  T2 --> D["firebase deploy<br/>hosting + firestore:rules"]
  D --> L["heyohright.web.app"]
```

1. PR의 테스트가 초록이어야 합칩니다.
2. 합친 뒤 저장소 **Actions** 탭에서 "Test and deploy"가 초록인지 꼭 확인합니다. 빨간색이면 배포가 안 된 것입니다.
3. 폰에서 새 버전이 안 보이면 앱(탭)을 완전히 닫고 다시 엽니다. PWA가 이전 파일을 캐시합니다.

### 되돌리기

- 앱 화면: 문제가 된 PR을 GitHub에서 **Revert** → 그 PR을 합치면 자동 배포됩니다.
- 급할 때: Firebase 콘솔 → **빌드 → Hosting** → 출시 기록에서 이전 버전 **롤백**. 규칙은 되돌아가지 않으니 규칙을 바꾼 PR이면 Revert를 씁니다.
- 규칙만: Firebase 콘솔 → **빌드 → Firestore Database → 규칙** 탭 → 이전 버전 선택 → 게시. 다음 배포 때 저장소 내용으로 덮이므로 저장소도 같이 고칩니다.

## 로컬 개발

```bash
npm install
npm run emulators      # 터미널 1: 로컬 Firestore·Auth 에뮬레이터 (실제 데이터와 무관)
npm run dev:emu        # 터미널 2: http://localhost:5173
npm test               # 단위 테스트
npm run test:rules     # 규칙 테스트
npm run test:e2e       # 두 보호자 E2E, 320px 레이아웃, 접근성
```

Node 22, Java 17 이상이 필요합니다. 새 개발자는 실제 프로젝트 권한 없이 에뮬레이터로 전부 재현할 수 있습니다.

## 자주 생기는 일

### 관리자 자리 풀기

관리자가 폰을 잃어버리거나 브라우저 저장소가 지워져 관리자 자리가 막혔을 때입니다.

1. 남은 관리자에게 팀 이름과 사라진 사람 이름을 받습니다.
2. Firebase 콘솔 → **빌드 → Firestore Database → 데이터**.
3. `groups`에서 팀 이름(`name`)으로 문서를 찾고 그 id(`gid`)를 적습니다.
4. `groups/{gid}/members`에서 사라진 사람(`display_name`, `role: manager`) 문서를 찾아 id(`uid`)를 적고 문서를 삭제합니다.
5. `groups/{gid}` 문서의 `manager_count`를 1 줄입니다.
6. `groups/{gid}/joins/{uid}` 문서가 있으면 삭제합니다.
7. 남은 관리자가 Team 탭에서 새 관리자 초대 링크를 보냅니다.

기록(`doses`)은 그대로 둡니다. 누가 줬는지는 이름이 기록 안에 남아 있습니다.

### 테스터 의견 읽기

Firebase 콘솔 → **Firestore Database → 데이터 → `feedback`**. 앱에서는 읽을 수 없습니다(규칙으로 막음).

### 사용량 확인 (Spark 한도)

Firebase 콘솔 → **Firestore Database → 사용량** 탭. 하루 읽기 50,000회, 쓰기 20,000회를 넘으면
그날 남은 시간 동안 읽기·쓰기가 거부되고, 한도는
[태평양 시간 자정쯤(한국 시간 오후 4~5시) 다시 채워집니다](https://firebase.google.com/docs/firestore/quotas).
새벽에 기록을 못 하는 몇 시간이 생길 수 있다는 뜻이므로, 한도에 닿기 전에 줄이는 것이 중요합니다.
읽기의 대부분은 앱을 열 때 기록 300건을 구독하는 데서 나옵니다. 하루 읽기가 25,000회(절반)를 넘기 시작하면
구독 범위를 줄이는 작업을 먼저 합니다.

### 앱이 "로딩 중"에서 멈춤

- 카톡 등 인앱 브라우저면 앱이 Safari·Chrome으로 열라는 안내를 띄웁니다. 그 안내대로 엽니다.
- Spark 한도 초과인지 위 사용량 탭에서 확인합니다.
- 그래도 안 되면 브라우저 개발자 도구 콘솔의 `permission-denied` 오류를 확인합니다. 대개 팀에서 빠진 사람입니다.

## 백업과 복구

Spark 요금제에서는 Firestore 예약 백업과 콘솔 내보내기를 쓸 수 없습니다
([Blaze 필요](https://firebase.google.com/docs/firestore/backups)). 지금 기록은 되돌릴 방법이 없습니다.

| 방법 | 비용 | 장단점 |
| --- | --- | --- |
| 지금처럼 없음 | 0 | 테스트용 가상 데이터라 허용. 실제 가족을 받기 전에는 안 됨 |
| GitHub Actions가 주 1회 서비스 계정으로 읽어 암호화 파일로 보관 | 0 | Spark 유지. 건강 정보 사본이 생기므로 보관 위치·암호 키 관리와 처리방침 기재가 필요 |
| Blaze 전환 + 예약 백업 | 백업 용량만큼 소액 | 가장 간단하고 복원도 콘솔에서. 결제 카드 등록 필요 |

결정 전입니다. 실제 가족 데이터를 받기 전에 정합니다.

## 장애·유출이 의심될 때

1. 무엇이 언제부터 안 되는지, 누가 영향을 받는지 적습니다.
2. 유출 의심(다른 팀 데이터가 보임, 규칙 오류)이면 바로 규칙을 이전 버전으로 되돌립니다.
3. 실제 사용자 건강 정보가 동의 없이 나갔다면 FTC 건강정보 유출 통지 규칙상 60일 안에 사용자와 FTC 통지가 필요할 수 있습니다. 바로 처형과 변호사에게 알립니다.
4. 고친 뒤 원인과 재발 방지를 PR 설명이나 이 문서에 남깁니다.
