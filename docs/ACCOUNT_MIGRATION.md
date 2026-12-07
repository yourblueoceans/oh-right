# 계정 이전 체크리스트 (개인 명의 → 비즈니스 계정)

지금은 저장소, Firebase, 배포 키가 개인 계정에 있습니다. 비즈니스용 계정(예: Small Hours Co. LLC 명의
Google 계정과 GitHub Organization)이 생기면 아래 순서로 옮깁니다.

원칙은 **새로 만들지 않고 소유자만 바꾸는 것**입니다. Firebase 프로젝트 id(`heyohright`)와 저장소를
그대로 두면 데이터 이전, 코드 수정, 스티커 재인쇄가 모두 필요 없습니다.

## 지금 개인 계정에 묶인 것

| 항목 | 현재 | 코드에 적힌 곳 |
| --- | --- | --- |
| GitHub 저장소 | `yourblueoceans/oh-right` (개인, 비공개) | 없음 (README 링크만) |
| Firebase·Google Cloud 프로젝트 | `heyohright`, 개인 Google 계정이 Owner | `src/config.ts`, `.firebaserc`, `.github/workflows/ci-deploy.yml`의 `--project heyohright` |
| 배포 키 | GitHub Secrets `FIREBASE_SERVICE_ACCOUNT` | 워크플로 |
| 도메인 | heyohright.com, Squarespace (처형 구매) | 없음. 앱 주소는 `location.origin`에서 만들어서 도메인이 바뀌어도 코드 수정 없음 |
| Claude 프로젝트·문서 | 개인 claude.ai 계정 | 없음 |

## 순서

```mermaid
flowchart TD
  P["0. 준비<br/>비즈니스 Google 계정, GitHub Organization 만들기"] --> F["1. Firebase<br/>새 계정을 Owner로 추가 → 초대 수락"]
  F --> G["2. GitHub<br/>저장소를 Organization으로 Transfer"]
  G --> K["3. 배포 키 새로 발급<br/>Secrets 교체 → 배포 확인"]
  K --> D["4. 도메인<br/>Squarespace 계정 확인·DNS 연결"]
  D --> R["5. 정리<br/>개인 계정 권한 낮추기 또는 제거"]
```

### 0. 준비

- [ ] 비즈니스 Google 계정 만들기 (Google Workspace를 쓰면 회사 도메인 메일로, 아니면 일반 Gmail도 가능)
- [ ] GitHub에서 Organization 만들기: 오른쪽 위 **+** → **New organization** → Free 플랜
- [ ] 두 계정 모두 2단계 인증 켜기

### 1. Firebase 프로젝트 소유자 바꾸기

- [ ] Firebase 콘솔(개인 계정으로 로그인) → 톱니바퀴 **프로젝트 설정** → **사용자 및 권한** → **구성원 추가**
- [ ] 비즈니스 Google 계정 이메일, 역할 **소유자(Owner)** → 추가. 소유자 역할은 초대 메일을 수락해야 적용됩니다
- [ ] 비즈니스 계정으로 로그인해 프로젝트가 보이는지 확인
- [ ] 프로젝트 id, 데이터, 사용자, 규칙은 그대로입니다. 할 일 없음

참고: [Firebase IAM](https://firebase.google.com/docs/projects/iam/overview)

### 2. GitHub 저장소 옮기기

- [ ] 저장소 → **Settings** → 맨 아래 **Danger Zone** → **Transfer** → 새 Organization 선택
- [ ] 이슈, PR, 커밋 기록, Secrets는 함께 옮겨지고 옛 주소는 새 주소로 자동 연결됩니다
  ([GitHub 문서](https://docs.github.com/en/enterprise-cloud@latest/repositories/creating-and-managing-repositories/transferring-a-repository))
- [ ] 옮긴 뒤 옛 이름으로 새 저장소를 만들지 않기 (자동 연결이 끊김)
- [ ] 개발자는 Organization 멤버로 초대하고 권한(Read / Write) 지정
- [ ] 로컬 사본은 `git remote set-url origin <새 주소>`
- [ ] README의 저장소 주소 수정
- [ ] Claude 프로젝트 설정의 저장소 연결을 새 주소로 바꾸기, Claude GitHub App을 Organization에 설치

### 3. 배포 키 교체

옛 키는 개인 계정 시절에 만든 것이라 새로 발급하고 옛 키를 지웁니다.

- [ ] Firebase 콘솔(비즈니스 계정) → **프로젝트 설정** → **서비스 계정** → **새 비공개 키 생성**
- [ ] GitHub 저장소 → **Settings → Secrets and variables → Actions** → `FIREBASE_SERVICE_ACCOUNT` **Update** → 새 JSON 붙여넣기
- [ ] **Actions → Test and deploy → Run workflow**로 배포가 초록인지 확인
- [ ] Google Cloud 콘솔 → **IAM 및 관리자 → 서비스 계정** → firebase-adminsdk → **키** 탭에서 옛 키 삭제
- [ ] 서비스 계정 역할(Firebase Admin, Service Usage Consumer)은 그대로인지 확인

### 4. 도메인

- [ ] heyohright.com이 들어 있는 Squarespace 계정이 누구 명의인지 확인. 처형 명의면 그대로 둬도 됩니다
- [ ] 연결 작업(Firebase Hosting → **커스텀 도메인 추가** → Squarespace DNS에 레코드 입력)은 계정 이전과 별개로 언제든 가능
- [ ] 스티커 대량 인쇄는 도메인 연결 뒤에

### 5. 정리

- [ ] Firebase: 개인 계정을 소유자에서 편집자 또는 제거
- [ ] GitHub: 개인 계정은 Organization 멤버로 남기거나 제거
- [ ] `docs/RUNBOOK.md` "한눈에" 표의 계정 소유 줄 수정

## 옮기지 않아도 되는 것

- Firestore 데이터와 사용자: 프로젝트를 그대로 쓰므로 그대로입니다.
- 앱 코드: 프로젝트 id를 바꾸지 않으면 수정 없음.
- 스티커와 초대 링크: 주소가 그대로입니다.

## 프로젝트 id까지 바꾸고 싶다면 (권장하지 않음)

새 Firebase 프로젝트를 만들면 Spark에서는 데이터 내보내기·가져오기를 콘솔에서 할 수 없어 스크립트가 필요하고,
익명 로그인 사용자는 옮길 수 없어 모두 다시 초대해야 합니다. 코드에서는 위 표의 세 곳을 바꿉니다.
