# Oh Right!

보호자 한 명이 버튼이나 NFC·QR 스티커로 투약을 기록하면 3초 안에 다른 보호자 폰에도 뜨는 PWA(설치형 웹앱) 프로토타입입니다. 백엔드는 Firebase Cloud Firestore입니다.

- 상태(2026-12-08): 주요 기능이 들어간 프로토타입으로 https://heyohright.web.app 에 배포돼 있습니다. 테스터 3명과 사용성 테스트 중이고, 실제 가족 데이터는 아직 받지 않습니다.
- 화면: 아래쪽 탭 4개(Today, Medicines, History, Team). 디자인 규칙은 [CLAUDE.md](CLAUDE.md)에 있습니다.

## 문서

| 문서 | 내용 |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 전체 구성도, 두 폰 사이 기록 전달 과정, 폴더 구성, 이렇게 정한 이유 |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | Firestore 컬렉션, 관계도(ERD), 컬렉션별 필드와 제한 |
| [docs/PERMISSIONS.md](docs/PERMISSIONS.md) | 관리자, 도우미, 팀 밖 사람이 할 수 있는 일 |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | 배포와 되돌리기, 관리자 자리 풀기, 사용량, 백업, 장애 대응 |
| [docs/ACCOUNT_MIGRATION.md](docs/ACCOUNT_MIGRATION.md) | 개인 계정에서 비즈니스 계정으로 옮기는 체크리스트 |
| [docs/spec.md](docs/spec.md) | 1차 명세서 v0.1 (2026-11-26). 그 뒤에 바뀐 내용은 위 문서들에 있음 |

그림은 Mermaid로 그려서 GitHub에서 바로 그림으로 보입니다.

## 주의

Firebase는 무료 Spark 요금제로만 사용합니다. 결제 카드 등록, Blaze 요금제 전환, Cloud Functions 등 유료 전제 기능은 쓰지 않습니다. 이 앱은 Firestore, 익명 로그인, Hosting만 씁니다. 실제 환자 정보는 넣지 말고 가상 데이터로만 테스트합니다.

## 구조

| 위치 | 내용 |
| --- | --- |
| `src/domain/` | 순수 로직: soft 알림(too_soon, over_daily, dose_differs, also_logged), 시간 표시, ID |
| `src/data/repo.ts` | 저장소 계층: `recordDose`, `undoDose`, `subscribeGroup`, 초대·합류·나가기 등. 화면은 이것만 호출 |
| `src/ui/` | 화면: Welcome, Setup, Join, Move, Today(Home), Medicines, History(Report), Team(Settings), School, 스티커 |
| `firestore.rules` | 권한 규칙. 관리자 최대 2명, 도우미는 기록만, 기록 삭제 금지, 취소는 관리자만 |
| `tests/rules/` | 보안 규칙 테스트 (에뮬레이터) |
| `e2e/` | 휴대폰 2대를 흉내 낸 Playwright 테스트 (에뮬레이터) |

## 로컬 실행 (개발자용)

Node 22와 Java 17 이상이 필요합니다.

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

`main`에 머지되면 GitHub Actions가 테스트 후 앱과 보안 규칙을 자동 배포합니다. 처음 한 번만 아래 설정이 필요합니다.

1. Firebase 콘솔(https://console.firebase.google.com) → heyohright → 왼쪽 메뉴 **빌드 → Hosting** → **시작하기**를 누르고, 나오는 단계는 모두 **다음**/**콘솔로 이동**으로 넘깁니다(명령어는 실행하지 않아도 됩니다).
2. 톱니바퀴 **프로젝트 설정 → 서비스 계정** 탭 → **새 비공개 키 생성** → **키 생성**. JSON 파일이 내려받아집니다. 이 파일은 비밀번호와 같으니 다른 곳에 올리지 마세요.
3. GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret**. Name에 `FIREBASE_SERVICE_ACCOUNT`, Secret에 2번 파일을 메모장으로 열어 내용 전체를 붙여넣고 **Add secret**.
4. 저장소 **Actions** 탭 → **Test and deploy** → **Run workflow**. 초록 체크가 뜨면 https://heyohright.web.app 에서 열립니다.

수동 배포(개발자): `npx firebase login && npm run build && npx firebase deploy --only hosting,firestore:rules`

## 스티커 만들기

1. 앱 **Medicines** 탭 아래 **Stickers**에서 약을 고르고 **Add sticker**.
2. **QR link**의 QR 이미지를 스티커 앞면에 인쇄합니다(**Print** 버튼). 주소 끝이 `?via=qr`입니다.
3. **NFC link**(`?via=nfc`)를 복사해 무료 앱 "NFC Tools"로 NTAG213 스티커에 기록합니다: Write → Add a record → URL/URI → 붙여넣기 → Write → 스티커에 휴대폰 대기.
4. 스티커 주소에는 약·아이 이름이 들어가지 않고, 그룹 멤버가 아니면 아무 정보도 보이지 않습니다.

주의: 지금 주소는 임시 도메인(heyohright.web.app)입니다. 정식 도메인을 정하면 스티커를 다시 만들어야 하므로 대량 제작은 도메인 확정 뒤에 합니다(명세서 Q9).

## 알려진 한계 (실기기 확인 필요)

- **iPhone (Q3)**: 스티커는 Safari로 열리는데, 홈 화면에 설치한 앱과 Safari는 로그인이 따로입니다. 다른 브라우저나 휴대폰으로 옮길 때는 초대 링크 대신 **Settings → Use Oh Right! on another phone or browser → Make a move link** 로 만든 링크(15분, 1회용)를 여세요. 같은 사람·같은 역할로 이어지고, 관리자 자리는 늘지 않으며, 원래 브라우저는 그룹에서 빠집니다. 장기 해결책 후보: 이메일 링크 로그인(Q7).
- **Android (Q10)**: 설치한 앱으로 스티커가 바로 열리는지 확인 필요.
- 기기를 바꾸거나 브라우저 데이터를 지우면 그룹 접근을 잃습니다(익명 로그인, Q7). 다시 초대받아야 하며, 관리자였다면 남은 관리자가 먼저 자리를 비워야 합니다.
- Debug 패널의 지연 기록은 화면을 새로 고치면 초기화됩니다.
