# 계정 이전 체크리스트 (개인 명의 → 비즈니스 계정)

저장소, Firebase, 배포 키가 지금은 모두 개인 계정에 있습니다. 비즈니스 계정(예: Small Hours Co. LLC 명의의
Google 계정과 GitHub Organization)이 생기면 아래 순서대로 옮깁니다.

새로 만들지 않고 **소유자만 바꾸는 게** 원칙입니다. Firebase 프로젝트 id(`heyohright`)와 저장소를 그대로 두면
데이터를 옮길 필요도, 코드를 고칠 필요도, 스티커를 다시 인쇄할 필요도 없습니다.

## 지금 개인 계정에 묶여 있는 것

| 항목 | 지금 상태 | 코드에 적힌 곳 |
| --- | --- | --- |
| GitHub 저장소 | `yourblueoceans/oh-right` (개인, 비공개) | 없음 (README 링크만) |
| Firebase·Google Cloud 프로젝트 | `heyohright`, 개인 Google 계정이 소유자 | `src/config.ts`, `.firebaserc`, `.github/workflows/ci-deploy.yml`의 `--project heyohright` |
| 배포 키 | GitHub Secrets `FIREBASE_SERVICE_ACCOUNT` | 워크플로 |
| 도메인 | heyohright.com, Squarespace (사업 책임자가 구매) | 없음. 앱 안의 주소는 `location.origin`으로 만들어서 도메인이 바뀌어도 코드는 그대로 |
| Claude 프로젝트·문서 | 개인 claude.ai 계정 | 없음 |

## 순서

```mermaid
flowchart LR
  classDef prep fill:#eceae4,stroke:#5b665f,stroke-width:1.5px,color:#18211d
  classDef fb fill:#fff3cf,stroke:#c99212,stroke-width:1.5px,color:#4f3b00
  classDef gh fill:#e4ede8,stroke:#1e5b4c,stroke-width:1.5px,color:#18211d
  classDef key fill:#fbe3dd,stroke:#a33a2a,stroke-width:2px,color:#5a1d12
  classDef dom fill:#e3ecf7,stroke:#2c64a8,stroke-width:1.5px,color:#13325a

  P["0 준비<br/>비즈니스 Google 계정<br/>GitHub Organization"]:::prep
  F["1 Firebase<br/>새 계정을 소유자로 추가<br/>초대 수락"]:::fb
  G["2 GitHub<br/>저장소를 Organization으로<br/>Transfer"]:::gh
  K["3 배포 키<br/>새로 발급해 Secrets 교체<br/>옛 키 삭제"]:::key
  D["4 도메인<br/>Squarespace 명의 확인<br/>DNS 연결"]:::dom
  R["5 정리<br/>개인 계정 권한<br/>낮추거나 제거"]:::prep
  P --> F --> G --> K --> R
  P -.->|"언제든 따로"| D
```

빨간 칸(배포 키)은 빠뜨리면 다음 배포가 실패하는 단계입니다. 도메인은 다른 단계와 상관없이 아무 때나 할 수 있습니다.

### 0. 준비

- [ ] 비즈니스 Google 계정 만들기. Google Workspace를 쓰면 회사 도메인 메일로, 아니면 일반 Gmail도 됩니다
- [ ] GitHub Organization 만들기: 오른쪽 위 **+** → **New organization** → Free 플랜
- [ ] 두 계정 모두 2단계 인증 켜기

### 1. Firebase 프로젝트 소유자 바꾸기

- [ ] 개인 계정으로 Firebase 콘솔에 로그인 → 톱니바퀴 **프로젝트 설정** → **사용자 및 권한** → **구성원 추가**
- [ ] 비즈니스 Google 계정 이메일을 넣고 역할을 **소유자(Owner)**로 추가. 소유자는 초대 메일을 수락해야 적용됩니다
- [ ] 비즈니스 계정으로 로그인해서 프로젝트가 보이는지 확인
- [ ] 프로젝트 id, 데이터, 사용자, 규칙은 바뀌지 않으니 따로 할 일은 없습니다

참고: [Firebase IAM](https://firebase.google.com/docs/projects/iam/overview)

### 2. GitHub 저장소 옮기기

- [ ] 저장소 → **Settings** → 맨 아래 **Danger Zone** → **Transfer** → 새 Organization 선택
- [ ] 이슈, PR, 커밋 기록, Secrets가 함께 옮겨지고 옛 주소로 들어오면 새 주소로 자동 연결됩니다
  ([GitHub 문서](https://docs.github.com/en/enterprise-cloud@latest/repositories/creating-and-managing-repositories/transferring-a-repository))
- [ ] 옮긴 뒤 옛 이름으로 새 저장소를 만들지 않기. 만들면 자동 연결이 끊깁니다
- [ ] 개발자는 Organization 멤버로 초대하고 Read 또는 Write 권한 주기
- [ ] 각자 로컬 사본에서 `git remote set-url origin <새 주소>`
- [ ] README에 적힌 저장소 주소 고치기
- [ ] Claude 프로젝트 설정의 저장소 연결을 새 주소로 바꾸고, Claude GitHub App을 Organization에 설치

### 3. 배포 키 교체

지금 키는 개인 계정일 때 만든 것이라 새로 발급하고 예전 키는 지웁니다.

- [ ] 비즈니스 계정으로 Firebase 콘솔 → **프로젝트 설정** → **서비스 계정** → **새 비공개 키 생성**
- [ ] GitHub 저장소 → **Settings → Secrets and variables → Actions** → `FIREBASE_SERVICE_ACCOUNT` **Update** → 새 JSON 붙여넣기
- [ ] **Actions → Test and deploy → Run workflow**를 돌려 배포가 초록인지 확인
- [ ] Google Cloud 콘솔 → **IAM 및 관리자 → 서비스 계정** → firebase-adminsdk → **키** 탭에서 예전 키 삭제
- [ ] 서비스 계정 역할(Firebase Admin, Service Usage Consumer)이 그대로 있는지 확인

### 4. 도메인

- [ ] heyohright.com이 들어 있는 Squarespace 계정이 누구 명의인지 확인. 사업 책임자 명의라면 그대로 둬도 됩니다
- [ ] 도메인 연결(Firebase Hosting → **커스텀 도메인 추가** → Squarespace DNS에 레코드 입력)은 계정 이전과 상관없이 언제든 할 수 있습니다
- [ ] 스티커 대량 인쇄는 도메인을 연결한 다음에

### 5. 정리

- [ ] Firebase: 개인 계정을 소유자에서 편집자로 낮추거나 빼기
- [ ] GitHub: 개인 계정을 Organization 멤버로 남기거나 빼기
- [ ] `docs/RUNBOOK.md` "기본 정보" 표의 계정 명의 줄 고치기

## 옮기지 않아도 되는 것

- Firestore 데이터와 사용자: 같은 프로젝트를 계속 쓰니 그대로입니다.
- 앱 코드: 프로젝트 id를 바꾸지 않으면 고칠 곳이 없습니다.
- 스티커와 초대 링크: 주소가 바뀌지 않습니다.

## 프로젝트 id까지 바꾸려면 (권장하지 않음)

새 Firebase 프로젝트를 만들면 Spark에서는 콘솔로 데이터를 내보내고 가져올 수 없어서 스크립트를 따로 짜야 합니다.
익명 로그인 사용자도 옮길 수 없으니 모두 다시 초대해야 합니다. 코드에서는 위 표에 적힌 세 곳을 고칩니다.
