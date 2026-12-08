# 아키텍처

- 기준: `main`, 2026-12-08
- 구조: 서버리스(BaaS). 웹 서버·WAS·DB 서버를 직접 운영하지 않고 Firebase 관리형 서비스 사용
- 요금제: Firebase Spark(무료). Hosting, Authentication, Cloud Firestore만 사용. Cloud Functions, 푸시 알림, Storage 미사용

## 3-tier 구성

일반적인 3-tier(표현·애플리케이션·데이터)로 나누면 아래와 같음.
애플리케이션 계층에 직접 만든 서버가 없고, WAS가 하던 권한 검사·입력 검증을 Firestore Security Rules가 맡는 점이 일반 3-tier와 다름.

| 계층 | 구성 요소 | 기술 | 역할 |
| --- | --- | --- | --- |
| 1. 표현 (Client) | 보호자 폰의 PWA | React 19, TypeScript 7, Vite 8, vite-plugin-pwa(Service Worker) | 화면, 시간·알림 계산(`src/domain`), 오프라인 기록 |
| | 클라이언트 저장소 | IndexedDB(Firestore 영구 캐시), localStorage(outbox) | 인터넷이 끊겨도 기록, 재전송 대기 |
| | 데이터 접근 | Firebase JS SDK 13, `src/data/repo.ts` | Firestore 읽기·쓰기, 실시간 구독 |
| 2. 애플리케이션 | Firebase Hosting | Google CDN, HTTPS | 앱 파일(HTML·JS·CSS) 배포 |
| | Firebase Authentication | 익명 로그인 | 사용자 식별(uid) |
| | Firestore Security Rules | `firestore.rules` (Rules 언어) | 권한 검사, 필드·값 검증, 서버 시각 강제 |
| 3. 데이터 | Cloud Firestore | NoSQL 문서 DB, 실시간 리스너 | 케어팀·아이·약·투약 기록 저장 (컬렉션 13개) |
| 운영 | GitHub, GitHub Actions | Node 22, Vitest, Playwright, Firebase Emulator, firebase-tools | 테스트 후 Hosting·규칙 자동 배포 |

![3-tier 구성도](images/architecture.svg)

- 굵은 파란 선: 투약 기록 경로(핵심)
- 굵은 테두리: 모든 읽기·쓰기가 반드시 거치는 권한 검사
- 점선 상자: 폰 안의 저장소, 앱 밖 요소
- 그림 원본: `docs/images/svggen.py` (수정 후 `python3 docs/images/svggen.py` 실행)

## 기술 스택

| 구분 | 기술 | 버전 | 용도 |
| --- | --- | --- | --- |
| 언어 | TypeScript | 7.0 | 앱 전체 |
| | CSS | | 디자인 토큰(`src/styles.css`), 라이트·다크 모드 |
| | Firestore Rules 언어 | rules_version 2 | 권한 규칙 |
| 프론트엔드 | React | 19.3 | 화면 |
| | Vite | 8.3 | 개발 서버, 빌드 |
| | vite-plugin-pwa | 2.0 | Service Worker, 홈 화면 설치 |
| | lucide-react | 1.88 | 아이콘 |
| | qrcode, nanoid | 1.5, 6.0 | 스티커 QR, 문서 id |
| 백엔드(BaaS) | Firebase JS SDK | 13.4 | Firestore, Authentication |
| | Cloud Firestore | | 데이터베이스 |
| | Firebase Hosting | | 웹 호스팅 |
| 테스트 | Vitest | 5.1 | 단위 테스트, 규칙 테스트 |
| | @firebase/rules-unit-testing | 6.0 | 규칙 테스트(에뮬레이터) |
| | Playwright, axe-core | 1.63, 4.14 | E2E(보호자 두 명), 320px 레이아웃, 접근성 |
| 운영 | GitHub Actions | | CI/CD |
| | firebase-tools | 15.37 | 에뮬레이터, 배포 |
| 실행 환경 | Node.js | 22 | 빌드·테스트 |
| | Java | 21 (CI), 17 이상 | Firebase 에뮬레이터 |

## 두 폰 사이 기록 전달 순서

![두 폰 사이 기록 전달 순서](images/sync.svg)

- 오프라인이면 2번 보류. 다음 실행 때 outbox에 남은 기록을 같은 id로 재전송
- 같은 id로 재전송해도 기록은 1건만 남음. 규칙이 서버 수신 시각(`received_at`)만 다른 재전송을 허용
- 에뮬레이터 기준 약 0.15초. 실제 폰 두 대로 20회 측정은 아직 안 함

## 폴더 구성

| 위치 | 내용 |
| --- | --- |
| `src/ui/screens/` | 화면. Welcome, Setup, Join, Move, Today(Home), Medicines, History(Report), Team(Settings), 시터용 안내(SitterGuide), School, 스티커 |
| `src/ui/components/` | 공통 부품. 확인 시트, 약 입력 폼, 탭 막대, How it works, 아이콘(Lucide) |
| `src/ui/router.ts` | 주소별 화면 선택. `/join/<code>`, `/move/<code>`, `/t/<sticker>`, `/home`, `/medicines`, `/report`, `/team`, `/team/sitter`, `/school` |
| `src/domain/` | 화면·DB와 무관한 계산. soft 알림, 시간 표시, 보고서 집계, .ics, 학교 전달, 인앱 브라우저 감지. 단위 테스트 포함 |
| `src/data/repo.ts` | Firestore 읽기·쓰기 전담. 화면은 이 파일의 함수만 호출. 백엔드 교체 시 이 파일만 수정 |
| `src/data/outbox.ts` | 서버 저장 확인 전까지 기록을 localStorage에 보관 |
| `src/data/firebase.ts` | Firebase 초기화. 에뮬레이터 연결, 인앱 브라우저는 메모리 캐시 |
| `src/config.ts` | Firebase 웹 설정(공개값, 비밀 아님), 면책 문구, 버전 |
| `firestore.rules` | 권한 규칙. 상세 표는 [PERMISSIONS.md](PERMISSIONS.md) |
| `tests/rules/` | 규칙 테스트(에뮬레이터) |
| `e2e/` | Playwright 테스트. 브라우저 여러 개로 보호자 두 명 재현, 320px 화면, 접근성(axe) |
| `.github/workflows/ci-deploy.yml` | PR마다 테스트, `main` 반영 시 테스트 후 배포 |

## 설계 결정

| 결정 | 이유 | 바꿀 때 |
| --- | --- | --- |
| 자체 서버 없이 규칙으로 권한 관리 | Spark 무료 유지. 운영할 서버 없음 | 서버 로직 필요 시 Blaze + Cloud Functions |
| 익명 로그인 + 초대 링크 | 조부모·시터가 가입 없이 바로 기록 | 다음 단계로 이메일 계정 연결(uid 유지) |
| 기록 삭제 없음 | "누가 언제 줬는지"가 핵심. 취소해도 흔적 유지 | 개인정보용 데이터 삭제 기능은 별도로 필요 |
| 용량 제안 없음 | 의료 조언 책임 회피, FDA 규제 범위 밖 유지 | 변경 계획 없음 |
| 알림은 캘린더 .ics | 서버 푸시는 Blaze 필요 | Blaze 전환 후 서버 푸시 |
| 스티커는 URL | iPhone은 웹 NFC 불가. NFC·QR에 같은 주소 | 도메인 변경 시 스티커 재인쇄 |

## 알려진 한계

- 익명 로그인은 브라우저마다 별도 사용자. Safari, 홈 화면 앱, 카톡 인앱 브라우저가 각각 다른 사람으로 인식됨. 현재는 기기 옮기기 링크(`/move/<code>`)로 대응
- iPhone Safari는 7일간 열지 않은 사이트의 저장소를 지울 수 있음. 이 경우 로그인 정보도 삭제됨
- 앱 실행 시 최근 기록 300건 구독. Spark 하루 읽기 한도(5만 회)의 대부분이 여기서 발생
- Spark에서는 Firestore 예약 백업 불가. 대안은 [RUNBOOK.md](RUNBOOK.md#백업과-복구)
