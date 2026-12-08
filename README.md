# Oh Right!

- 개요: 보호자 1명이 버튼이나 NFC·QR 스티커로 투약 기록 → 3초 안에 다른 보호자 폰에 표시되는 PWA(설치형 웹앱) 프로토타입
- 구조: 3-tier 서버리스. React 19 + TypeScript PWA(표현), Firebase Hosting·Authentication·Security Rules(애플리케이션), Cloud Firestore(데이터). 상세는 [ARCHITECTURE.md](docs/ARCHITECTURE.md)

- 상태(2026-12-08): 주요 기능 포함 프로토타입, https://heyohright.web.app 배포. 테스터 3명과 사용성 테스트 중. 실제 가족 데이터는 미수집
- 화면: 하단 탭 4개(Today, Medicines, History, Team). 디자인 규칙은 [CLAUDE.md](CLAUDE.md)

## 문서

| 문서 | 내용 |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 3-tier 구성도, 기술 스택, 두 폰 사이 기록 전달 순서, 폴더 구성, 설계 결정 |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | Firestore 컬렉션, 관계도(ERD), 컬렉션별 필드와 제한 |
| [docs/PERMISSIONS.md](docs/PERMISSIONS.md) | 관리자, 도우미, 팀 밖 사람의 권한 |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | 배포·되돌리기, 관리자 자리 풀기, 사용량, 백업, 장애 대응 |
| [docs/ACCOUNT_MIGRATION.md](docs/ACCOUNT_MIGRATION.md) | 개인 계정 → 비즈니스 계정 이전 체크리스트 |
| [docs/spec.md](docs/spec.md) | 1차 명세서 v0.1 (2026-11-26). 이후 변경 사항은 위 문서들에 반영 |

- 그림은 Mermaid 코드. GitHub에서 바로 그림으로 표시

## 주의

- Firebase는 무료 Spark 요금제만 사용. 결제 카드 등록, Blaze 전환, Cloud Functions 등 유료 전제 기능 사용 금지
- 사용 서비스: Firestore, 익명 로그인, Hosting
- 실제 환자 정보 입력 금지. 가상 데이터로만 테스트

## 구조

| 위치 | 내용 |
| --- | --- |
| `src/domain/` | 순수 로직: soft 알림(too_soon, over_daily, dose_differs, also_logged), 시간 표시, ID |
| `src/data/repo.ts` | 데이터 접근 계층: `recordDose`, `undoDose`, `subscribeGroup`, 초대·합류·나가기 등. 화면은 이 파일만 호출 |
| `src/ui/` | 화면: Welcome, Setup, Join, Move, Today(Home), Medicines, History(Report), Team(Settings), SitterGuide, School, 스티커 |
| `firestore.rules` | 권한 규칙. 관리자 최대 2명, 도우미는 기록만, 기록 삭제 금지, 취소는 관리자만 |
| `tests/rules/` | 보안 규칙 테스트 (에뮬레이터) |
| `e2e/` | 휴대폰 2대를 흉내 낸 Playwright 테스트 (에뮬레이터) |

## 로컬 실행 (개발자용)

- 필요 환경: Node 22, Java 17 이상

```bash
npm install
npm run emulators      # 터미널 1: 로컬 Firestore·Auth 에뮬레이터 (실제 프로젝트와 무관)
npm run dev:emu        # 터미널 2: http://localhost:5173 (에뮬레이터에 연결)
npm run dev            # 또는 실제 heyohright 프로젝트에 연결
```

테스트:

```bash
npm test               # 단위 테스트 (알림·시간·중복 방지)
npm run test:rules     # 보안 규칙 테스트
npm run test:e2e       # 두 브라우저로 3초 동기화·오프라인·도우미 등 재현
```

## 배포 (Firebase Hosting → https://heyohright.web.app)

- `main` 반영 시 GitHub Actions가 테스트 후 앱과 보안 규칙 자동 배포
- 최초 1회 설정(완료됨, 새 프로젝트일 때만 필요):

1. Firebase 콘솔(https://console.firebase.google.com) → heyohright → 왼쪽 메뉴 **빌드 → Hosting** → **시작하기** → 이후 단계는 모두 **다음**/**콘솔로 이동**(명령어 실행 불필요)
2. 톱니바퀴 **프로젝트 설정 → 서비스 계정** 탭 → **새 비공개 키 생성** → **키 생성**. JSON 파일 다운로드. 비밀번호와 같으므로 외부 업로드 금지
3. GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret**. Name에 `FIREBASE_SERVICE_ACCOUNT`, Secret에 2번 파일 내용 전체 붙여넣기 → **Add secret**
4. 저장소 **Actions** 탭 → **Test and deploy** → **Run workflow**. 성공(초록 체크) 시 https://heyohright.web.app 반영

수동 배포(개발자): `npx firebase login && npm run build && npx firebase deploy --only hosting,firestore:rules`

## 스티커 만들기

1. 앱 **Medicines** 탭 → **Stickers** → 약 선택 → **Add sticker**
2. **QR link**의 QR 이미지를 스티커 앞면에 인쇄(**Print** 버튼). 주소 끝 `?via=qr`
3. **NFC link**(`?via=nfc`) 복사 → 무료 앱 "NFC Tools"로 NTAG213 스티커에 기록: Write → Add a record → URL/URI → 붙여넣기 → Write → 스티커에 휴대폰 대기
4. 스티커 주소에 약·아이 이름 없음. 케어팀 멤버가 아니면 아무 정보도 안 보임

- 주의: 현재 주소는 임시 도메인(heyohright.web.app). 정식 도메인 확정 시 스티커 재제작 필요 → 대량 제작은 도메인 확정 후(명세서 Q9)

## 알려진 한계 (실기기 확인 필요)

- **iPhone (Q3)**: 스티커는 Safari로 열림. 홈 화면 앱과 Safari는 로그인이 별도. 다른 브라우저·폰으로 옮길 때는 초대 링크 대신 **Team → Use Oh Right! on another phone or browser → Make a move link**로 만든 링크(15분, 1회용) 사용. 같은 사람·같은 역할 유지, 관리자 수 불변, 원래 브라우저는 팀에서 제외. 장기 해결책 후보: 이메일 링크 로그인(Q7)
- **Android (Q10)**: 설치한 앱으로 스티커가 바로 열리는지 확인 필요
- 기기 변경이나 브라우저 데이터 삭제 시 팀 접근 상실(익명 로그인, Q7). 재초대 필요. 관리자였다면 남은 관리자가 먼저 자리 해제 필요
- Debug 패널의 지연 기록은 새로 고침 시 초기화
