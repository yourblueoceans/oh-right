# 계정 이전 체크리스트 (개인 명의 → 비즈니스 계정)

- 현황: 저장소, Firebase, 배포 키 모두 개인 계정 소유
- 대상: 비즈니스 계정(예: Small Hours Co. LLC 명의 Google 계정, GitHub Organization) 생성 후
- 원칙: 새로 만들지 않고 **소유자만 변경**. Firebase 프로젝트 id(`heyohright`)와 저장소를 유지하면 데이터 이전, 코드 수정, 스티커 재인쇄 모두 불필요

## 개인 계정에 묶인 항목

| 항목 | 현재 | 코드 내 위치 |
| --- | --- | --- |
| GitHub 저장소 | `yourblueoceans/oh-right` (개인, 비공개) | 없음 (README 링크만) |
| Firebase·Google Cloud 프로젝트 | `heyohright`, 개인 Google 계정 소유 | `src/config.ts`, `.firebaserc`, `.github/workflows/ci-deploy.yml`의 `--project heyohright` |
| 배포 키 | GitHub Secrets `FIREBASE_SERVICE_ACCOUNT` | 워크플로 |
| 도메인 | heyohright.com, Squarespace (사업 책임자 구매) | 없음. 앱 내 주소는 `location.origin` 기준이라 도메인 변경 시 코드 수정 없음 |
| Claude 프로젝트·문서 | 개인 claude.ai 계정 | 없음 |

## 순서

```mermaid
flowchart LR
  classDef box fill:#ffffff,stroke:#57606a,stroke-width:1px,color:#1f2328
  classDef key fill:#ffffff,stroke:#1f2328,stroke-width:2.5px,color:#1f2328
  classDef opt fill:#f6f7f9,stroke:#8c959f,stroke-width:1px,stroke-dasharray:4 3,color:#57606a

  P["0 준비<br/>비즈니스 Google 계정<br/>GitHub Organization"]:::box
  F["1 Firebase<br/>새 계정 소유자 추가<br/>초대 수락"]:::box
  G["2 GitHub<br/>저장소 Transfer"]:::box
  K["3 배포 키<br/>재발급 · Secrets 교체<br/>이전 키 삭제"]:::key
  D["4 도메인<br/>명의 확인 · DNS 연결"]:::opt
  R["5 정리<br/>개인 계정 권한<br/>축소 또는 제거"]:::box
  P --> F --> G --> K --> R
  P -.->|"별도 진행 가능"| D
```

- 굵은 테두리(3 배포 키): 빠뜨리면 다음 배포 실패
- 점선(4 도메인): 다른 단계와 무관, 아무 때나 진행 가능

### 0. 준비

- [ ] 비즈니스 Google 계정 생성. Google Workspace면 회사 도메인 메일, 아니면 일반 Gmail도 가능
- [ ] GitHub Organization 생성: 오른쪽 위 **+** → **New organization** → Free 플랜
- [ ] 두 계정 모두 2단계 인증 설정

### 1. Firebase 프로젝트 소유자 변경

- [ ] 개인 계정으로 Firebase 콘솔 로그인 → 톱니바퀴 **프로젝트 설정** → **사용자 및 권한** → **구성원 추가**
- [ ] 비즈니스 Google 계정 이메일 입력, 역할 **소유자(Owner)** 지정. 초대 메일 수락 후 적용
- [ ] 비즈니스 계정으로 로그인해 프로젝트 표시 여부 확인
- [ ] 프로젝트 id, 데이터, 사용자, 규칙은 변경 없음. 추가 작업 없음

참고: [Firebase IAM](https://firebase.google.com/docs/projects/iam/overview)

### 2. GitHub 저장소 이전

- [ ] 저장소 → **Settings** → 맨 아래 **Danger Zone** → **Transfer** → 새 Organization 선택
- [ ] 이슈, PR, 커밋 기록, Secrets 함께 이전. 옛 주소 접속 시 새 주소로 자동 연결
  ([GitHub 문서](https://docs.github.com/en/enterprise-cloud@latest/repositories/creating-and-managing-repositories/transferring-a-repository))
- [ ] 이전 후 옛 이름으로 새 저장소 생성 금지. 생성 시 자동 연결 끊김
- [ ] 개발자는 Organization 멤버로 초대, Read 또는 Write 권한 부여
- [ ] 각자 로컬 사본에서 `git remote set-url origin <새 주소>`
- [ ] README의 저장소 주소 수정
- [ ] Claude 프로젝트 설정의 저장소 연결 변경, Claude GitHub App을 Organization에 설치

### 3. 배포 키 교체

- 이유: 현재 키는 개인 계정 시절 발급분. 재발급 후 이전 키 삭제

- [ ] 비즈니스 계정으로 Firebase 콘솔 → **프로젝트 설정** → **서비스 계정** → **새 비공개 키 생성**
- [ ] GitHub 저장소 → **Settings → Secrets and variables → Actions** → `FIREBASE_SERVICE_ACCOUNT` **Update** → 새 JSON 붙여넣기
- [ ] **Actions → Test and deploy → Run workflow** 실행, 배포 성공 확인
- [ ] Google Cloud 콘솔 → **IAM 및 관리자 → 서비스 계정** → firebase-adminsdk → **키** 탭에서 이전 키 삭제
- [ ] 서비스 계정 역할(Firebase Admin, Service Usage Consumer) 유지 여부 확인

### 4. 도메인

- [ ] heyohright.com이 있는 Squarespace 계정 명의 확인. 사업 책임자 명의면 그대로 유지
- [ ] 도메인 연결(Firebase Hosting → **커스텀 도메인 추가** → Squarespace DNS에 레코드 입력)은 계정 이전과 무관하게 진행 가능
- [ ] 스티커 대량 인쇄는 도메인 연결 후

### 5. 정리

- [ ] Firebase: 개인 계정을 소유자에서 편집자로 낮추거나 제거
- [ ] GitHub: 개인 계정을 Organization 멤버로 유지하거나 제거
- [ ] `docs/RUNBOOK.md` "기본 정보" 표의 계정 명의 수정

## 이전 불필요 항목

- Firestore 데이터와 사용자: 같은 프로젝트 계속 사용
- 앱 코드: 프로젝트 id 유지 시 수정 없음
- 스티커와 초대 링크: 주소 변경 없음

## 프로젝트 id까지 변경 시 (비권장)

- Spark에서는 콘솔 내보내기·가져오기 불가. 데이터 이전 스크립트 별도 작성 필요
- 익명 로그인 사용자 이전 불가. 전원 재초대 필요
- 코드 수정 위치: 위 표의 세 곳
