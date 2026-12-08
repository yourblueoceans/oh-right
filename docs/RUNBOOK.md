# 운영 문서 (Runbook)

- 기준: `main`, 2026-12-08
- 내용: 운영 중 발생하는 상황별 조치 절차
- 콘솔 메뉴 이름: 2026년 12월 한국어 Firebase 콘솔 기준

## 기본 정보

| 항목 | 값 |
| --- | --- |
| 서비스 주소 | https://heyohright.web.app (heyohright.com 연결 전) |
| Firebase 프로젝트 | `heyohright`, Spark 무료 요금제 |
| 저장소 | https://github.com/yourblueoceans/oh-right (비공개) |
| 배포 | `main` 반영 시 GitHub Actions "Test and deploy"가 테스트 후 Hosting·규칙 배포 |
| 배포 키 | GitHub Secrets `FIREBASE_SERVICE_ACCOUNT` (firebase-adminsdk 서비스 계정 키) |
| 계정 명의 | 개인 명의. 이전 절차는 [ACCOUNT_MIGRATION.md](ACCOUNT_MIGRATION.md) |

## 배포

```mermaid
flowchart LR
  classDef box fill:#ffffff,stroke:#57606a,stroke-width:1px,color:#1f2328
  classDef gate fill:#ffffff,stroke:#1f2328,stroke-width:2.5px,color:#1f2328
  classDef live fill:#f6f7f9,stroke:#2457a6,stroke-width:2px,color:#1f2328

  B["작업 브랜치"]:::box --> PR["Pull Request"]:::box
  PR --> T["테스트<br/>단위 · 규칙 · E2E · 빌드"]:::box
  T -->|"통과 시"| M{{"main 반영"}}:::gate
  M --> T2["같은 테스트 재실행"]:::box
  T2 --> D["firebase deploy<br/>hosting + 규칙"]:::box
  D --> L(["heyohright.web.app"]):::live
```

1. PR 테스트 통과 시에만 `main` 반영
2. 반영 후 저장소 **Actions** 탭에서 "Test and deploy" 성공 여부 확인. 실패(빨강)면 배포 안 된 상태
3. 폰에 새 버전이 안 보이면 앱(탭)을 완전히 닫고 다시 열기. PWA가 이전 파일을 캐시하기 때문

### 되돌리기

- 앱 화면: 문제 PR을 GitHub에서 **Revert** → 생성된 PR 반영 시 자동 재배포
- 긴급: Firebase 콘솔 → **빌드 → Hosting** → 출시 기록에서 이전 버전 **롤백**. 규칙은 되돌아가지 않으므로 규칙을 바꾼 PR이면 Revert 사용
- 규칙만: Firebase 콘솔 → **빌드 → Firestore Database → 규칙** 탭 → 이전 버전 선택 → 게시. 다음 배포 때 저장소 내용으로 덮어쓰므로 저장소도 함께 수정

## 로컬 개발

```bash
npm install
npm run emulators      # 터미널 1: 로컬 Firestore·Auth 에뮬레이터 (실제 데이터와 무관)
npm run dev:emu        # 터미널 2: http://localhost:5173
npm test               # 단위 테스트
npm run test:rules     # 규칙 테스트
npm run test:e2e       # 보호자 두 명 E2E, 320px 레이아웃, 접근성
```

- 필요 환경: Node 22, Java 17 이상(CI는 21)
- 실제 프로젝트 권한 없이 에뮬레이터만으로 전체 실행 가능

## 상황별 조치

### 관리자 자리 풀기

- 상황: 관리자가 폰 분실, 브라우저 저장소 삭제 등으로 관리자 자리가 막힘

1. 남은 관리자에게 팀 이름, 사라진 사람 이름 확인
2. Firebase 콘솔 → **빌드 → Firestore Database → 데이터**
3. `groups`에서 팀 이름(`name`)으로 문서 검색, 문서 id(`gid`) 기록
4. `groups/{gid}/members`에서 사라진 사람(`display_name`, `role: manager`) 문서 검색, 문서 id(`uid`) 기록 후 삭제
5. `groups/{gid}` 문서의 `manager_count` 1 감소
6. `groups/{gid}/joins/{uid}` 문서가 있으면 삭제
7. 남은 관리자가 Team 탭에서 새 관리자 초대 링크 발송

- 주의: 기록(`doses`)은 수정하지 않음. 기록 안에 기록자 이름이 남아 있음

### 테스터 의견 확인

- 위치: Firebase 콘솔 → **Firestore Database → 데이터 → `feedback`**
- 앱 안에서는 규칙상 읽기 불가

### 사용량 확인 (Spark 한도)

- 위치: Firebase 콘솔 → **Firestore Database → 사용량** 탭
- 한도: 하루 읽기 50,000회, 쓰기 20,000회
- 초과 시: 그날 읽기·쓰기 거부. [태평양 시간 자정(한국 시간 오후 4~5시)에 초기화](https://firebase.google.com/docs/firestore/quotas)
- 위험: 새벽에 몇 시간 동안 기록 불가 가능. 한도 전에 미리 줄여야 함
- 기준: 읽기 대부분은 앱 실행 시 기록 300건 구독에서 발생. 하루 읽기 25,000회(절반) 초과가 보이면 구독 범위부터 축소

### 앱이 로딩에서 멈춤

- 카톡 등 인앱 브라우저: 앱의 안내대로 Safari나 Chrome으로 열기
- 사용량 탭에서 Spark 한도 초과 여부 확인
- 그래도 안 되면 브라우저 개발자 도구 콘솔에서 `permission-denied` 확인. 대부분 팀에서 빠진 사용자

## 백업과 복구

- 현황: Spark 요금제는 Firestore 예약 백업, 콘솔 내보내기 불가([Blaze 필요](https://firebase.google.com/docs/firestore/backups))
- 영향: 기록이 잘못 삭제·변경되면 복구 수단 없음

| 방법 | 비용 | 검토 |
| --- | --- | --- |
| 현재처럼 백업 없음 | 0 | 테스트용 가상 데이터라 당장은 문제없음. 실제 가족 데이터 수집 전에는 불가 |
| GitHub Actions가 주 1회 서비스 계정으로 읽어 암호화 파일로 보관 | 0 | Spark 유지 가능. 단, 건강 정보 사본이 생기므로 보관 위치, 암호 키 관리, 처리방침 기재 필요 |
| Blaze 전환 후 예약 백업 | 백업 용량만큼 소액 | 가장 간단, 콘솔에서 복원 가능. 결제 카드 등록 필요 |

- 결정: 미정. 실제 가족 데이터 수집 전 결정

## 장애·유출 의심 시

1. 증상, 시작 시각, 영향 범위(사용자) 먼저 기록
2. 다른 팀 데이터 노출 등 규칙 문제가 의심되면 즉시 규칙을 이전 버전으로 복구
3. 실제 사용자 건강 정보가 동의 없이 외부로 나갔다면 FTC 건강정보 유출 통지 규칙(HBNR)상 60일 이내 사용자·FTC 통지 의무 가능. 즉시 사업 책임자와 변호사에게 보고
4. 조치 후 원인과 재발 방지책을 PR 설명이나 이 문서에 기록
