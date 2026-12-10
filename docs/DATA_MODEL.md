# 데이터 모델 (Firestore 스키마)

- 기준: `main`, 2026-12-08
- DB: Cloud Firestore(NoSQL 문서 DB). 테이블 대신 컬렉션과 문서 구조. 컬렉션 1개 = 테이블 1개, 문서 1개 = 행 1개로 보면 됨
- 출처: 필드 이름과 제한은 `firestore.rules`, `src/data/repo.ts`에서 옮김. 두 곳이 다르면 규칙이 기준

## 컬렉션 경로

```
caregivers/{uid}                    사용자 1명(브라우저 1개)의 이름, 면책 동의
invites/{code}                      초대 링크. 코드를 정확히 알아야 조회 가능
transfers/{code}                    기기 옮기기 링크. 15분, 1회용
feedback/{id}                       테스트 의견. 앱은 쓰기만, 읽기는 콘솔
stickers/{sid}                      스티커. /t/<sid>로 바로 열려야 해서 최상위
groups/{gid}                        케어팀
  ├─ private/invites                현재 초대 코드 (관리자 전용)
  ├─ joins/{uid}                    합류 기록. 누가 어떤 코드로 (관리자 전용)
  ├─ members/{uid}                  팀원과 역할
  ├─ patients/{pid}                 아이
  ├─ medications/{mid}              약과 복용 계획
  ├─ doses/{did}                    투약 기록 (삭제 없음)
  └─ handoffs/{hid}                 학교 전달 체크리스트
```

## 관계도 1. 투약 기록

- 케어팀 → 아이 → 약 → 투약 기록 순서의 계층 구조
- 기록 1건 = 어떤 약을, 누가, 무엇으로(버튼·NFC·QR) 남겼는지

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#f6f7f9','primaryBorderColor':'#57606a','primaryTextColor':'#1f2328','lineColor':'#57606a','tertiaryColor':'#ffffff','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f6f7f9'}}}%%
erDiagram
  GROUP ||--|{ MEMBER : "팀원"
  GROUP ||--o{ PATIENT : "아이"
  PATIENT ||--o{ MEDICATION : "약"
  MEDICATION ||--o{ DOSE : "기록"
  MEMBER ||--o{ DOSE : "기록한 사람"
  MEDICATION ||--o{ STICKER : "스티커"
  STICKER |o--o{ DOSE : "스티커로 기록"
  PATIENT ||--o{ HANDOFF : "학교 전달"
  MEDICATION |o--o{ HANDOFF : "전달한 약"

  GROUP {
    string gid PK
    string name "케어팀 이름"
    int manager_count "0~2"
  }
  MEMBER {
    string uid PK
    string display_name
    string role "manager | helper"
  }
  PATIENT {
    string pid PK
    string display_name "아이 이름"
    int color "0~5"
  }
  MEDICATION {
    string mid PK
    string patient_id FK
    string name
    number dose_amount
    string dose_unit
    bool emergency
    string expires "YYYY-MM"
  }
  DOSE {
    string did PK
    string medication_id FK
    string caregiver_id FK
    timestamp given_at "투약 시각"
    string source "button | nfc | qr"
    string status "given | undone"
  }
  STICKER {
    string sid PK
    string medication_id FK
  }
  HANDOFF {
    string hid PK
    string patient_id FK
    string handed_to "학교 수령자"
  }
```

## 관계도 2. 팀 출입과 운영

- 초대, 합류, 기기 옮기기, 의견 등 팀 출입과 운영용 컬렉션

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#f6f7f9','primaryBorderColor':'#57606a','primaryTextColor':'#1f2328','lineColor':'#57606a','tertiaryColor':'#ffffff','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f6f7f9'}}}%%
erDiagram
  CAREGIVER ||--o| GROUP : "현재 팀"
  CAREGIVER ||--o{ MEMBER : "같은 uid"
  GROUP ||--|| GROUP_INVITES : "현재 코드"
  GROUP ||--o{ INVITE : "초대 링크"
  GROUP ||--o{ JOIN : "합류 기록"
  JOIN }o--o| INVITE : "사용 코드"
  GROUP ||--o{ TRANSFER : "기기 옮기기"
  GROUP ||--o{ FEEDBACK : "의견"
```

## 컬렉션별 필드

### groups (케어팀)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `name` | string | 60자 |
| `helper_invites_enabled` | bool | 도우미 초대 사용 여부. 생성 시 false |
| `manager_count` | int | 0~2. 팀원 추가·삭제와 같은 배치에서만 변경 |
| `created_by` | string | 만든 사람 uid |
| `created_at` | timestamp | 서버 시각 |
| `deleting_at`, `deleting_by` | timestamp, string | 관리자가 팀 삭제 시작 시 기록. 이후 되돌리기 불가, 이때만 하위 문서 삭제 허용 |

### members (팀원)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `caregiver_id` | string | 문서 id와 같은 uid |
| `display_name` | string | 1~20자. 본인만 변경 가능 |
| `role` | string | `manager` 또는 `helper` |
| `joined_at` | timestamp | 서버 시각 |

### patients (아이)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `group_id` | string | 소속 팀 |
| `display_name` | string | 1~30자 |
| `color` | int | 0~5. 미선택 시 null |
| `created_at` | timestamp | 서버 시각 |

### medications (약)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `group_id`, `patient_id` | string | 소속 팀, 아이 |
| `name` | string | 1~60자 |
| `dose_amount` | number | 0보다 큼 |
| `dose_unit` | string | `mg` `mL` `tablet` `drop` `puff` `pen` |
| `interval_hours` | number | 선택. 0 초과 1000 이하 |
| `max_doses_per_day` | int | 선택. 1~48 |
| `plan_note` | string | 200자 |
| `archived` | bool | 삭제 대신 숨김 |
| `schedule` | string | `scheduled`, `as_needed`, 또는 null |
| `form` | string | `liquid` `tablet` `chewable` `drops` `inhaler` `injector` `other` |
| `strength` | string | 라벨에 적힌 함량, 40자 |
| `emergency` | bool | 비상약(에피펜, 흡입기) |
| `expires` | string | 유통기한 `YYYY-MM` |
| `place` | string | 보관 장소, 30자 |
| `purpose` | string | 용도, 30자 |
| `last_change` | map | 마지막 계획 변경자, 시각, 변경 전 값 |

### doses (투약 기록)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `id` | string | 폰에서 만든 id. 재전송해도 1건만 저장 |
| `group_id`, `patient_id`, `medication_id` | string | 대상 아이와 약 |
| `medication_name` | string | 기록 당시 약 이름 |
| `caregiver_id`, `caregiver_name` | string | 기록한 사람. 항상 본인 |
| `dose_amount`, `dose_unit` | number, string | 투약량 |
| `given_at` | timestamp | 투약 시각 |
| `received_at` | timestamp | 서버 수신 시각 |
| `source` | string | `button` `nfc` `qr` |
| `sticker_id` | string | 스티커로 기록한 경우만 |
| `status` | string | `given` 또는 `undone` |
| `notices_shown` | list | 기록 시 표시한 soft 알림, 최대 4개 |
| `note` | string | 선택, 1~200자. 수정 불가 |
| `undone_at`, `undone_by`, `undone_by_name` | | 취소자, 취소 시각 |
| `restored_at`, `restored_by`, `restored_by_name` | | 복원자, 복원 시각 |
| `given_at_before`, `time_changed_at`, `time_changed_by`, `time_changed_by_name` | | 시각 변경 시 이전 시각, 변경자 |

### handoffs (학교 전달)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `group_id`, `patient_id` | string | 소속 팀, 아이 |
| `school_year` | string | `2026-27` 형식 |
| `label` | string | 1~60자 |
| `kind` | string | `medicine` `form` `copy` `other` |
| `medication_id` | string | 약일 때만 |
| `added_by`, `added_at` | | 목록 추가자, 추가 시각 |
| `removed` | bool | 목록 제외 여부. 전달 전에만 변경 가능 |
| `handed_to`, `handed_at`, `handed_by`, `handed_by_name`, `handed_recorded_at` | | 학교 수령자, 전달 시각, 기록자 |
| `undone_by`, `undone_by_name`, `undone_at` | | 전달 기록 취소자, 취소 시각 |

### 나머지

| 컬렉션 | 필드 |
| --- | --- |
| `caregivers` | `display_name`(1~20자), `disclaimer_version`, `disclaimer_accepted_at`, `group_id`, `created_at` |
| `stickers` | `group_id`, `medication_id`, `patient_id`, `label`(30자), `created_at` |
| `invites` | `group_id`, `group_name`, `role`, `created_by`, `created_at`. 문서 id가 코드(10자 이상) |
| `private/invites` | `manager_invite_code`, `helper_invite_code` |
| `joins` | `invite_code` 또는 `transfer_code` |
| `transfers` | `group_id`, `group_name`, `from_uid`, `role`, `display_name`, `created_at`. 문서 id가 코드(16자 이상), 15분 유효 |
| `feedback` | `uid`, `name`, `role`, `group_id`, `text`(2000자), `ua`(브라우저 정보 300자), `width`, `created_at` |

## 삭제 가능 여부와 개인정보

| 컬렉션 | 내용 | 삭제 | 개인정보 |
| --- | --- | --- | --- |
| `caregivers` | 사용자(브라우저) 1명 | 불가 | 이름 |
| `groups` | 케어팀 | 불가 | 팀 이름 |
| `members` | 팀원과 역할 | 나가기, 도우미 내보내기 | 이름 |
| `patients` | 아이 | 불가 | 아이 이름 |
| `medications` | 약, 계획, 유통기한, 보관 장소 | 불가(숨김만) | 건강 정보 |
| `doses` | 투약 기록 | 불가(취소 흔적 유지) | 건강 정보 |
| `handoffs` | 학교에 전달한 약·서류 | 불가(제외·취소 흔적 유지) | 건강 정보 |
| `stickers` | 스티커 주소 | 관리자 | 없음(주소에 이름 없음) |
| `invites` | 초대 링크 | 관리자 | 팀 이름 |
| `transfers` | 기기 옮기기 링크 | 사용 시 삭제 | 이름 |
| `feedback` | 테스트 의견 | 콘솔에서만 | 이름, 브라우저 정보 |

- 약, 기록, 학교 전달 등 건강 정보 삭제 기능 없음. 정식 출시 전 "케어팀 삭제" 기능 필요

## 앱 실행 시 읽기량

- 앱 실행 시 아래 범위를 실시간 구독(`subscribeGroup`, `src/data/repo.ts`)
- Spark 하루 읽기 한도와 직결

| 구독 | 범위 |
| --- | --- |
| `groups/{gid}` | 문서 1개 |
| `members`, `patients`, `medications`, `handoffs` | 전부 |
| `stickers` | `group_id == gid` |
| `doses` | `given_at` 최신순 300건. History에서 더 보기 시 추가 조회 |

## 인덱스

- `firestore.indexes.json` 비어 있음
- 현재 쿼리는 단일 필드 정렬뿐이라 자동 인덱스로 충분
