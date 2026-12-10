# Oh Right! 디자인 기준 (v1 · 2026-12-10)

화면을 바꾸는 모든 작업의 기준 한 장. 새 요청이 이 문서와 어긋나면 화면보다 이 문서를 먼저 고치는 PR로 처리.
토큰 값의 원본은 `src/styles.css` `:root`, 규칙의 원본은 이 문서. `CLAUDE.md`는 요약과 링크만 둠.

## 0. 판단 순서

- 충돌 시 우선순위: **투약 안전 > 3초 안에 읽힘 > 일관성 > 개성**.
- 사용자 장면: 새벽 3시, 한 손, 어두운 방, 지친 보호자. 조부모·영어가 제2언어인 돌보미 포함.
- 화면마다 답할 질문 하나: "누가, 언제 줬고, 약은 기한 안·제자리에 있나?" 문자 메시지보다 빨라야 함.
- 새 장식보다 기존 결정 재사용. 같은 문제를 두 번 다르게 풀지 않음.
- 근거 없는 취향 변경 금지. 바꿀 때는 이 문서 §10 "결정 기록"에 날짜·이유 한 줄 추가.

## 1. 원칙 다섯

| 원칙 | 뜻 | 근거 |
|---|---|---|
| 약봉투 라벨 하나만 시그니처 | 약 카드는 약국 라벨처럼: 이름 크게, 짧은 필드 라벨만 대문자 | USP 〈17〉 환자 중심 라벨, 캘리포니아 16 CCR §1707.5 |
| 그림과 숫자로 읽힘 | 사실 한 칸 = 아이콘 + 값. 문장 금지 | USP 〈17〉 쉬운 말·숫자 표기, 다국어 보호자 |
| 색은 칠한 마크에만 | 옅은 색 바탕 글씨 금지. 색은 단색 마크·버튼에 | 12-08 테스터 의견("탁함"), Apple Health 약별 색 모양 |
| 움직임은 원인과 결과만 | 상태가 바뀐 순간 한 번, 그다음 정지 | Emil Kowalski 애니메이션 기준, WCAG 2.2.2 |
| 실제 화면이 곧 그림 | 일러스트·3D 대신 실제 앱 UI | 12-09 3D 약병 거절, Rauno Freiberg·Toss 실제 UI 표지 |

## 2. 색

토큰만 사용, 컴포넌트에 raw hex 금지(인쇄 전용 블록 예외). 대비는 2026-12-10 실측.

| 토큰 | 역할 | 라이트 | 다크 | 대비(본문 기준) |
|---|---|---|---|---|
| `--bg` | 페이지(카드보다 한 단계 어둡게) | `#f0f2f0` | `#0b0e0d` | — |
| `--surface` | 카드·리스트 | `#ffffff` | `#171c1a` | — |
| `--text` | 본문 잉크(순수 검정 아님) | `#111a16` | `#e8ece9` | 16:1 이상 |
| `--muted` | 시각·횟수·용량 | `#56615c` | `#9aa59f` | 6.4 / 6.8 (surface) |
| `--brand` | 누르는 것 하나(초록) | `#0b6b4e` | `#6dcfa9` | 6.5 / 9.2 |
| `--brand-soft` | now 패널·톤 버튼 바탕 | `#dcefe6` | `#16302a` | muted 5.4 / 5.5 |
| `--notice-*` | 알림 전용 앰버 | `#fff3cf`/`#4f3b00` | `#2e2711`/`#f0da98` | 9.7 / 10.7 |
| `--danger` | 오류·만료 | `#a33a2a` | `#f08a78` | 6.6 / 7.1 |
| `--p0`~`--p5` | 아이 색 6개(이름 있는 견본) | 흰 글자 4.7~6.5 | 진한 글자 8.3~11 | 모두 AA |

- 강조색은 초록 하나. 앰버는 알림에만. 빨강은 오류·만료에만.
- 아이 색은 마크(`MedIcon`, 배지)에만. 카드·구역 바탕 wash 금지. 색만으로 구분 금지: 이름·이니셜 함께.
- 진한 초록 단색 블록 금지. 초록 면은 now 패널(`--brand-soft`) 하나.
- 밤: 어둡고 따뜻하게, 카드는 그림자 대신 hairline. 두 테마 모두 본문 4.5:1 이상.
- 순수 `#000`/`#fff` 바탕, 색 바탕 위 회색 글씨 금지.

## 3. 글자

- 글꼴 하나: Atkinson Hyperlegible Next(Braille Institute, 저시력 독자용 글자 모양 구분). 둘째 글꼴·디스플레이 서체 금지.
- 기준 크기 `:root` 106.25%(17px). 모든 숫자 `tabular-nums`.
- 위계는 굵기와 크기로. 회색을 더 옅게 해서 위계 만들기 금지(`--muted`는 이미 AA 근처).

| 역할 | 크기 | 굵기 | 대소문자 |
|---|---|---|---|
| 탭 제목(Today 등) | 2.1rem | 800 | 문장형 |
| "얼마 전" 시각(`2h 10m ago`) | 2.4rem | 800 | — |
| 약 이름(카드 머리) | 1.3rem | 800 | 약 고유 표기(Amoxicillin) |
| 섹션 제목(Today, For emergencies) | 1.25rem | 800 | 문장형, 본문 잉크 |
| 본문·값 | 1rem | 400–500 | 문장형 |
| 누가 줬는지·링크 | 1rem | 600 | 이름 그대로 |
| 시각·횟수·용량 | 0.85–1rem | 400–500, `--muted` | — |
| 라벨 필드(`PLAN`, `EXPIRES`, `KEPT AT`) | 0.8rem | 800, 자간 0.05–0.06em, `--muted` | 대문자 |
| 단색 버튼 | 1rem 이상 | 800 | 문장형 |

- 굵기는 네 단계만: 400·500(옅음), 600(사람·링크), 800(약 이름·얼마 전·단색 버튼).
- 최소 크기: 읽어야 하는 글자 0.85rem. 예외는 카드 안 대문자 필드 라벨·보고서 숫자 아래 캡션(0.8rem), 22px 배지 안 이니셜(0.75rem).
- 대문자는 약 카드 안 필드 라벨에만. 화면 제목·칩·버튼·아이 이름·약 이름 대문자 금지(글자 윤곽이 사라져 조부모·제2언어 독자가 느려짐).
- 긴 약 이름은 단어 단위 줄바꿈. 단어 중간 끊김·넘침 금지.

### 숫자·단위(투약 오류 방지)

- 숫자와 단위 사이 non-breaking space: `5 mL`, `200 mg`. (ISMP 오류 유발 표기 목록)
- 끝의 0 금지(`5 mL`, `5.0 mL` 아님), 앞의 0 필수(`0.5 mL`, `.5 mL` 아님). (ISMP)
- 액체 단위는 mL만. tsp·tbsp·cc 추가 금지. (AAP·FDA mL 단독 표기 권고) 현재 단위: mL, mg, tablet, puff.
- 약어 금지: QD, q6h, u. 화면에는 `Every 6 h`처럼 풀어서(코드는 `\u00a0`).
- 시각: `2h 10m ago`, `Dec 6, 2:44 PM`. 문장형 시각 금지.
- Tall Man 표기(predniSONE 등)는 쓰지 않음: 한 가족의 약 몇 개라 혼동 쌍이 드물고, 대문자 섞임이 오히려 윤곽을 흐림. 이름이 비슷한 두 약이 같은 아이에게 있으면 마크 색·종류 그림으로 구분.
- 권장 용량 제시·암시 금지. 경고는 부드럽게(`Logged 3 times today`).

### 타이포그래피

- `…`(말줄임표), 문구 안 둥근 따옴표, 미국식 영어, 문장형 대소문자.
- 같은 것은 같은 말: "care team"(never "care group"), Given, Next, Expires, Undo.

## 4. 간격과 배치

- 4px 격자만: 4, 8, 12, 16, 24, 32. 13·18·20·28px 같은 단발 값 금지.
- 섹션 사이 32px, 섹션 안 12px. 구분은 선보다 여백.
- 한 열의 글·버튼·카드 가장자리는 같은 왼쪽 선. 320px에서 확인.
- 320px 폭, 글자 200%에서 가로 스크롤 없음.
- 주 동작은 엄지 닿는 아래쪽.

## 5. 표면과 컴포넌트

### 표면
- 그룹 표면(Apple Health·Toss): 페이지 위 흰 카드, 리스트는 자기 면 위. 카드 안 카드 금지, 모든 섹션 상자화 금지.
- 페이지 위에 놓이는 폼·팁 묶음은 `.panel` 면 위에. 맨 글자 배치 금지.
- 유리(blur)는 스크롤 위에 뜨는 면에만: 고정 헤더, 탭 막대, 토스트, 시트 뒤 딤. 딤은 어둡게, blur 2px 이하.
- 탭 막대: 가장자리에서 12px 떠 있는 둥근 막대 하나, 거의 불투명.

### 약 카드(홈·보고서)
- 머리: `MedIcon`(종류 그림, 흰색, 아이 색 48px 둥근 사각) → 이름 1.3rem → 다음 줄 용량 → 오른쪽 `›`가 두 줄에 걸침. 머리 아래 hairline.
- 머리를 누르면 상세(계획·알림·Edit). 상세는 흰 그룹 리스트, 한 줄에 사실 하나(옅은 초록 사각 안 그림 + 값).
- 홈 카드 본문: 마지막 투약, 누가, 그 투약에서 내 계획 시각까지 채워지는 가는 선(지나면 앰버), 오늘 횟수, 다음 시각, 맨 아래 전체 폭 Log dose 하나.
- "something else" 약도 단위로 그림을 받음. 그림 없는 카드 없음.
- 같은 마크가 상세 시트·확인 시트·Medicines·History 머리에도.

### 버튼 위계
| 단계 | 쓰임 | 모양 |
|---|---|---|
| 단색 초록 `btn` | 기록하는 단계(Mark as given) | `--brand` 바탕, 800 |
| 톤 `btn-tonal` | 카드의 Log dose 등 화면당 여러 개 | `--brand-soft` 바탕, 초록 글씨 |
| 링크 | 부가 동작 | 600, 초록 |
- 누르는 모든 버튼에 아이콘(Save 체크, Close·Cancel ✕, Next 화살표).
- 버튼 문구는 하는 일(`Log dose`, never `Submit`).

### now 패널(Today, 약 2개 이상)
- `--brand-soft` 위 한 줄 시간선: 누가 준 마지막 투약(채운 체크) → 다음 계획 시각(빈 시계), 각각 아이 배지.
- 다음 = 모든 계획 약 중 가장 가까운 시각(`upNext`). 방금 지난 것 먼저, 한 간격 이상 놓친 것은 빠짐, 그다음 1~2개는 아래 작게.
- 화면의 유일한 큰 숫자 블록이자 유일한 색 블록. 하나 더 추가 금지.

### 비상약
- "For emergencies" 아래. 답은 "기한 안, 제자리": 만료 월, 보관 장소, 최근 사용을 투약만큼 크게.

### 아이·보호자 표시
- 아이: 둥근 사각 이니셜 배지 + 이름. 보호자: 동그라미 + 이름.
- 아이 둘 이상이면 아이별 제목(`.kid-group`, 바탕 wash 없음) 아래 목록, 제목으로 접기. 접혀도 개수와 마지막 투약 표시.
- Today는 기본 접힘 없음. History는 약마다 한 줄·지난 날은 날짜로 접힘. 인쇄는 모두 펼침.

### Welcome
- 전체 폭 `--brand-soft` 표지: 제목 + 증거(실제 앱 카드 두 장 겹침, 뒤 Dan 폰·앞 내 폰의 now 패널 Last given/Next). 일러스트·3D 없음.
- 단계는 흰 그룹 리스트 + 아이콘.

### 알림
- 종류마다 고유 그림 + 얇은 테두리. 왼쪽 색 막대 금지. 앰버 계열만.

### 탭 구조
- 탭 넷 고정: Today, Medicines, History, Team. 다섯째 탭 금지, 새 영역은 넷 중 하나 안으로.
- 탭은 이동만, 동작 금지(Apple HIG). Log dose·Add a medicine은 화면 안 버튼.
- 시트는 탭 막대를 덮음. 스티커 탭·첫 설정·참여 화면은 탭 막대 없음.
- 탭 제목 아래 회색 설명 문장 금지(Today는 아이 한 명일 때 이름만).
- 탭마다 제목 옆 "How it works" 하나: 그림 단계 3~4개, 단계당 한 줄.

## 6. 아이콘

- 한 세트: Lucide(`src/ui/components/Icon.tsx`), 선 2px, 글자 크기에 맞춤. 이모지 아이콘 금지.
- 붙이는 곳: 누르는 버튼 전부, 한눈에 읽는 사실(보관 장소, 만료, 약 종류, 간격·한도, 스티커·QR, 성분), 알림 종류.
- 붙이지 않는 곳: 모든 제목·모든 목록 줄 앞 장식.
- Draw On(`<Icon draw />`, SF Symbols 7): 그 상태가 막 나타났을 때 한 번만(확인 시트 알림, 방금 고른 탭, How it works 단계). 타이머·매 렌더 금지.

## 7. 모션

### 기준 값
| 항목 | 값 | 근거 |
|---|---|---|
| 기본 곡선 `--spring` | `cubic-bezier(0.32, 0.72, 0, 1)` (iOS 감쇠 곡선, 오버슛 없음) | Apple, Emil Kowalski `--ease-drawer` |
| 느린 곡선 `--spring-calm` | `cubic-bezier(0.22, 1, 0.36, 1)` (채워지는 선·자라는 막대) | — |
| 누름 | 손가락 아래 ~120ms, 복귀 ~420ms, scale 0.975 | Emil: 0.95–0.98, 100–160ms |
| 일반 UI | 300ms 이하 | Emil |
| 시트 | 열림 500ms 이하, 닫힘 280ms(`--ease-in`, 화면 밖으로 나가는 것만) | Emil: 모달 200–500ms, M3 가속 퇴장 |
| 이동 거리 | 약 12px | — |
| 확대 | 마크 0.82 이상, 누름 0.975 | Emil: scale(0) 금지 |
| 흐림 | 2px 이하 | Emil |
| 차례 등장 간격 | 30–80ms, 조작을 막지 않음 | Emil |

### 움직여도 되는 순간(이 목록만)
- 카드에 투약이 내려앉음, 다른 폰 기록 도착, 숫자 바뀔 때 굴러감, 시트 열림, 스티커 라벨 찍힘.
- 아직 안 본 투약이 있는 카드의 read-back, now 패널 탭이 가리킨 카드의 테두리 한 번.
- 방금 기록했거나 now 패널이 가리킨 카드: 초록 물결 한 번, 글자 뒤에서, 사라짐.
- 앱 열 때(새로 열기·1분 이상 떠났다 복귀) Today에서만 약 1초: 체크 찍힘, 시각 자리잡기, 마지막 투약→지금까지 선 채움, 카드가 차례로 제자리(위치만, 투명도 변화 없음). 첫 프레임부터 읽힘.
- Today는 모든 목록 응답까지 최대 1.5초 기다렸다 한 번에 표시(튐 방지).
- Welcome 예시(Dan이 한 번 누르면 내 폰에 도착): 스스로 움직이는 유일한 곳, 한 번.
- 탭 이동은 움직임 없음. 탭 아래 페이지로 들어가기(School handoff)만 밀림 + Back.

### 금지
- 튕김·탄성, 이유 없이 떠다님·맥박, 타이머로 반복되는 강조("4초마다"). WCAG 2.2.2: 5초 넘게 움직이면 멈출 방법 필요.
- 로고 스플래시. 첫 프레임은 앱 바탕색(Apple HIG Launching).
- 하루 수십 번 쓰는 동작에 장식 모션(Emil 빈도 규칙).
- `prefers-reduced-motion`에서는 모든 이동 정지.

## 8. 문구

- 사람이 쓴 말. 금지어: Seamlessly, Effortlessly, Elevate, Unlock, Empower, Your journey, We've got you covered, Oops!
- 느낌표는 앱 이름(Oh Right!)에만. 쉼표 대신 쓰는 em dash 금지.
- 오류 문구: 무슨 일이 있었고 다음에 뭘 하면 되는지 한 문장.
- 가족 중립: caregiver, parent, 예시 이름. Mom/Dad 금지.
- PR 전 새 문구 소리 내어 한 번 읽기. 광고·챗봇 같으면 다시 씀.

## 9. 접근성·검증

- 터치 영역 48×48px 이상(Material 48dp, Apple 44pt보다 넉넉하게: 한 손·어둠).
- 대화상자: Esc 닫힘, 포커스 안으로 이동, 닫으면 연 버튼으로 복귀.
- 포커스 링 `--ring` 모든 포커스 요소.
- 두 테마 본문 대비 4.5:1(WCAG AA).
- PR 전: `npm run build`, `npm test`, `npm run test:e2e`(320px layout·axe 포함), 바뀐 화면 캡처(기본 390 라이트·다크, 합치기 직전 320·390 전체).

## 10. 거절한 것(다시 제안 금지)

| 날짜 | 거절한 것 | 이유 |
|---|---|---|
| 12-05 | 대문자 라벨 전부 문장형으로 | 약봉투 라벨 시그니처 상실. 카드 안 필드 라벨만 대문자 유지 |
| 12-05 | 모든 글자 700/800 | 전부 강조돼 읽기 어려움. 굵기 네 단계로 |
| 12-07 | 로고 스플래시 | Apple HIG Launching, 첫 프레임은 앱 화면 |
| 12-08 | 베이지 바탕·아이 색 옅은 띠·kid wash | 탁하고 구분 약함(테스터 의견) |
| 12-09 | 진한 초록 now 패널(흰 글씨) | 너무 무거움. `--brand-soft`로 복귀 |
| 12-09 | 직접 만든 3D 약병·일러스트 표지 | "허접", 싸 보임. 실제 앱 카드 두 장으로 |
| 12-09 | 오버슛 있는 스프링 | 튀어 보임. iOS 감쇠 곡선으로 |
| 상시 | 파스텔 여러 색, 보라·파랑 그라데이션, 네온, 글자 그라데이션 | 의료 도구에 맞지 않음, AI 같음 |
| 상시 | 계속 반짝이거나 반복되는 강조 | 하루면 눈이 무시함, WCAG 2.2.2 |
| 상시 | AI 같은 문구(§8 금지어) | 신뢰 하락 |
| 상시 | 왼쪽 색 막대 카드·알림, 유리 카드, 모든 제목 위 eyebrow 라벨, "큰 숫자+작은 라벨+통계 카드 3개" 기본 배치 | AI가 만든 화면 같음(impeccable 목록) |

### 결정 기록
| 날짜 | 바뀐 것 | 이유 |
|---|---|---|
| 2026-12-10 | v1: CLAUDE.md 규칙을 이 문서로 모음, 숫자·단위 규칙(ISMP) 추가 | 요청마다 방향이 흔들림 |

## 11. 기준과 어긋나는 곳(2026-12-10 점검, 아직 코드 미수정)

`src/styles.css` 기준. 고칠 때는 화면 하나씩.

1. **모션 토큰 이중 정의**: `:root` 두 번째 블록의 `--spring` `linear()`(오버슛 약 1%)·`--t-*`가 세 번째 블록에 덮임. 죽은 값, 오버슛 금지와 충돌. 삭제 대상.
2. **안 쓰는 토큰**: `--marker`(사용 1곳), `--label-band` 베이지 `#e6e0d1`(베이지 금지와 충돌), 값 없는 "now block" 주석.
3. **굵기 700 28곳**: 기본 `h2`·`h3`·`.error`·`.notice-title`·`.btn` 등. 굵기 네 단계(400·500·600·800) 밖.
4. **글자 크기 토큰 없음**: 같은 요소가 앞뒤로 다시 정의됨(`.ago` 2.1rem → 2.4rem, `.label-name`, 섹션 제목 1.15rem → 1.25rem 덮어쓰기). §3 표를 `--fs-*` 토큰으로 옮기면 흔들림 감소.
5. **최소 크기 미달**: `.sticker-hint` 0.65rem + raw `#444`(인쇄 스티커), 배지 이니셜 0.72rem 2곳(`.tl-who .chip`, `.timeline .tl-what > .chip`).
6. **카드 밖 대문자**: `.chart-title`(History 차트 제목), `.kicker-row`(사용처 없음, 삭제 대상).
7. **터치 영역 48px 미만**: `.btn-sm` 40px, 칩 버튼 40px, `.sheet-when .link-btn` 40px, `.tl-actions .btn`·`.kind-other .link-btn`·`.handover-names .chip-btn` 44px.
8. **4px 격자 밖 간격**: 20px(398·425·1683·1708행), 28px(240·962·1265행).
9. **시트 열림 620ms**: 기준 500ms 이하보다 김.
10. **CSS 덧칠 구조**: 1,870줄, 12-09 재설계가 파일 끝에 덮어쓰기로 붙음. 화면별 정리 때 앞쪽 죽은 규칙 함께 제거.

확인 결과 통과: 컴포넌트 raw hex 없음(인쇄 블록 제외), 왼쪽 색 막대 없음, 무한 반복 애니메이션 없음, 이모지 아이콘 없음, 금지어·느낌표 없음(앱 이름 제외), 단위에 tsp·cc 없음, 두 테마 토큰 대비 모두 AA.

## 근거

- 투약 안전: [ISMP 오류 유발 약어·기호·용량 표기 목록](https://home.ecri.org/blogs/ismp-resources/list-of-error-prone-abbreviations) · [ISMP 목록 PDF](https://online.ecri.org/hubfs/ISMP/Resources/ISMP_ErrorProneAbbreviation_List.pdf) · [ISMP Tall Man 표기](https://online.ecri.org/hubfs/ISMP/Resources/ISMP_Look-Alike_Tallman_Letters.pdf) · [FDA Name Differentiation Project](https://www.fda.gov/drugs/medication-errors-related-cder-regulated-drug-products/fda-name-differentiation-project)
- 라벨 가독성: [USP 〈17〉 Prescription Container Labeling](https://usp.org/health-quality-safety/usp-nf-general-chapter-prescription-container-labeling) · [캘리포니아 약사회 환자 중심 라벨 예시(12pt 산세리프)](https://pharmacy.ca.gov/labels.shtml)
- 헬스 앱: [Apple Health Medications(약마다 모양·색)](https://support.apple.com/en-ca/105064)
- 글꼴: [Atkinson Hyperlegible(Braille Institute)](https://github.com/googlefonts/atkinson-hyperlegible)
- 플랫폼: Apple Human Interface Guidelines(Launching, Accessibility, Tab bars, Sheets) · [Material 3 Expressive 연구](https://design.google/library/expressive-material-design-google-research)
- 모션·디테일: [Emil Kowalski 애니메이션 기준](https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md) · [Rauno Freiberg, Invisible Details of Interaction Design](https://rauno.me/craft/interaction-design) · [Vercel Web Interface Guidelines](https://vercel.com/design/guidelines)
- AI 티 목록: Anthropic `frontend-design` 스킬, Paul Bakaus `impeccable`
- 접근성: WCAG 2.2(1.4.3 대비, 2.2.2 멈춤, 2.5.8 목표 크기)
