# 데이터 모델 (Firestore 스키마)

Firestore에는 테이블이 없고 컬렉션과 문서가 있습니다. 아래에서는 컬렉션 하나를 테이블 하나, 문서 하나를 행 하나로 보면 됩니다.
필드 이름과 제한은 `firestore.rules`와 `src/data/repo.ts`에서 그대로 옮겼습니다. 두 곳이 다르면 규칙이 맞습니다.

`main` 기준, 2026-12-08.

## 컬렉션 경로

```
caregivers/{uid}                    사람 한 명(브라우저 하나)의 이름과 면책 동의
invites/{code}                      초대 링크. 코드를 정확히 알아야만 읽힘
transfers/{code}                    기기 옮기기 링크. 15분 안에 한 번만
feedback/{id}                       테스트 의견. 앱은 쓰기만 하고 읽기는 콘솔에서
stickers/{sid}                      스티커. /t/<sid>로 바로 열려야 해서 최상위에 둠
groups/{gid}                        케어팀
  ├─ private/invites                지금 쓰는 초대 코드 (관리자만)
  ├─ joins/{uid}                    누가 어떤 코드로 들어왔는지 (관리자만)
  ├─ members/{uid}                  팀원과 역할
  ├─ patients/{pid}                 아이
  ├─ medications/{mid}              약과 복용 계획
  ├─ doses/{did}                    투약 기록 (지우지 않음)
  └─ handoffs/{hid}                 학교 전달 체크리스트
```

## 관계도 1. 투약 기록의 중심

케어팀 아래에 아이, 약, 기록이 차례로 매달립니다. 기록 한 건은 어떤 약을, 누가, 무엇으로(버튼·NFC·QR) 남겼는지를 가리킵니다.

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4ede8','primaryBorderColor':'#1e5b4c','primaryTextColor':'#18211d','lineColor':'#5b665f','tertiaryColor':'#ffffff','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f4f8f5'}}}%%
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
    timestamp given_at "준 시각"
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
    string handed_to "학교에서 받은 사람"
  }
```

## 관계도 2. 들어오기와 운영

초대, 기기 옮기기, 의견처럼 사람이 팀에 들어오고 나가는 데 쓰는 컬렉션입니다.

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4ede8','primaryBorderColor':'#1e5b4c','primaryTextColor':'#18211d','lineColor':'#5b665f','tertiaryColor':'#ffffff','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f4f8f5'}}}%%
erDiagram
  CAREGIVER ||--o| GROUP : "지금 속한 팀"
  CAREGIVER ||--o{ MEMBER : "같은 uid"
  GROUP ||--|| GROUP_INVITES : "지금 코드"
  GROUP ||--o{ INVITE : "초대 링크"
  GROUP ||--o{ JOIN : "들어온 기록"
  JOIN }o--o| INVITE : "사용한 코드"
  GROUP ||--o{ TRANSFER : "기기 옮기기"
  GROUP ||--o{ FEEDBACK : "의견"
```

## 컬렉션별 필드

### groups (케어팀)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `name` | string | 60자 |
| `helper_invites_enabled` | bool | 도우미 초대를 켰는지. 만들 때는 false |
| `manager_count` | int | 0~2. 팀원 추가·삭제와 같은 배치에서만 바뀜 |
| `created_by` | string | 만든 사람 uid |
| `created_at` | timestamp | 서버 시각 |

### members (팀원)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `caregiver_id` | string | 문서 id와 같은 uid |
| `display_name` | string | 1~20자. 본인만 바꿀 수 있음 |
| `role` | string | `manager` 또는 `helper` |
| `joined_at` | timestamp | 서버 시각 |

### patients (아이)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `group_id` | string | 소속 팀 |
| `display_name` | string | 1~30자 |
| `color` | int | 0~5, 고르지 않았으면 null |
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
| `archived` | bool | 지우지 않고 숨김 |
| `schedule` | string | `scheduled`, `as_needed`, 또는 null |
| `form` | string | `liquid` `tablet` `chewable` `drops` `inhaler` `injector` `other` |
| `strength` | string | 라벨에 적힌 함량, 40자 |
| `emergency` | bool | 비상약(에피펜, 흡입기) |
| `expires` | string | 유통기한 `YYYY-MM` |
| `place` | string | 보관 장소, 30자 |
| `purpose` | string | 무슨 약인지, 30자 |
| `last_change` | map | 마지막으로 계획을 바꾼 사람, 시각, 바꾸기 전 값 |

### doses (투약 기록)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `id` | string | 폰에서 만든 id. 다시 보내도 하나만 남음 |
| `group_id`, `patient_id`, `medication_id` | string | 무엇을 줬는지 |
| `medication_name` | string | 기록할 때의 약 이름 |
| `caregiver_id`, `caregiver_name` | string | 누가 줬는지. 언제나 본인 |
| `dose_amount`, `dose_unit` | number, string | 준 양 |
| `given_at` | timestamp | 준 시각 |
| `received_at` | timestamp | 서버가 받은 시각 |
| `source` | string | `button` `nfc` `qr` |
| `sticker_id` | string | 스티커로 기록했을 때만 |
| `status` | string | `given` 또는 `undone` |
| `notices_shown` | list | 기록할 때 보여 준 soft 알림, 최대 4개 |
| `note` | string | 선택, 1~200자. 나중에 고칠 수 없음 |
| `undone_at`, `undone_by`, `undone_by_name` | | 취소한 사람과 시각 |
| `restored_at`, `restored_by`, `restored_by_name` | | 되살린 사람과 시각 |
| `given_at_before`, `time_changed_at`, `time_changed_by`, `time_changed_by_name` | | 시각을 옮겼을 때 이전 시각과 옮긴 사람 |

### handoffs (학교 전달)

| 필드 | 형식 | 제한·설명 |
| --- | --- | --- |
| `group_id`, `patient_id` | string | 소속 팀, 아이 |
| `school_year` | string | `2026-27` 형식 |
| `label` | string | 1~60자 |
| `kind` | string | `medicine` `form` `copy` `other` |
| `medication_id` | string | 약일 때만 |
| `added_by`, `added_at` | | 목록에 넣은 사람과 시각 |
| `removed` | bool | 목록에서 뺐는지. 전달 전에만 바꿀 수 있음 |
| `handed_to`, `handed_at`, `handed_by`, `handed_by_name`, `handed_recorded_at` | | 학교에서 받은 사람, 전달 시각, 기록한 사람 |
| `undone_by`, `undone_by_name`, `undone_at` | | 전달 기록을 되돌린 사람과 시각 |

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

## 지울 수 있는 것과 개인정보

| 컬렉션 | 무엇 | 지울 수 있나 | 개인정보 |
| --- | --- | --- | --- |
| `caregivers` | 사람(브라우저) 한 명 | 없음 | 이름 |
| `groups` | 케어팀 | 없음 | 팀 이름 |
| `members` | 팀원과 역할 | 나가기, 도우미 내보내기 | 이름 |
| `patients` | 아이 | 없음 | 아이 이름 |
| `medications` | 약, 계획, 유통기한, 보관 장소 | 없음(숨김만) | 건강 정보 |
| `doses` | 투약 기록 | 없음(취소해도 흔적 남음) | 건강 정보 |
| `handoffs` | 학교에 준 약과 서류 | 없음(빼기, 되돌리기 흔적 남음) | 건강 정보 |
| `stickers` | 스티커 주소 | 관리자 | 없음(주소에 이름이 없음) |
| `invites` | 초대 링크 | 관리자 | 팀 이름 |
| `transfers` | 기기 옮기기 링크 | 쓰면 지워짐 | 이름 |
| `feedback` | 테스트 의견 | 콘솔에서만 | 이름, 브라우저 정보 |

약, 기록, 학교 전달 같은 건강 정보를 지우는 기능이 아직 없습니다. 정식 출시 전에 "케어팀 삭제"를 만들어야 합니다.

## 앱을 열 때 읽는 양

앱을 열면 아래를 실시간으로 구독합니다(`subscribeGroup`, `src/data/repo.ts`). Spark 하루 읽기 한도와 직접 연결되는 부분입니다.

| 구독 | 범위 |
| --- | --- |
| `groups/{gid}` | 문서 1개 |
| `members`, `patients`, `medications`, `handoffs` | 전부 |
| `stickers` | `group_id == gid` |
| `doses` | `given_at` 최신순 300건. History에서 더 보면 추가로 읽음 |

## 인덱스

`firestore.indexes.json`은 비어 있습니다. 지금 쿼리는 필드 하나로만 정렬해서 자동 인덱스로 충분합니다.
