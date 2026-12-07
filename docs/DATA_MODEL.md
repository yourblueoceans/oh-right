# 데이터 모델 (Firestore 스키마)

Firestore는 표(table) 대신 컬렉션과 문서로 저장합니다. 아래 "테이블"은 컬렉션 하나, "행"은 문서 하나입니다.
필드 이름과 제한은 `firestore.rules`와 `src/data/repo.ts`에서 그대로 옮겼습니다. 둘이 다르면 규칙이 맞습니다.

기준: `main` 2026-12-07 (PR #23까지).

## 컬렉션 경로

```
caregivers/{uid}                    사람 한 명(브라우저 하나)의 이름·면책 동의
invites/{code}                      초대 링크. 코드를 정확히 알 때만 읽힘
transfers/{code}                    기기 옮기기 링크. 15분, 한 번만
feedback/{id}                       테스트 의견. 앱에서는 쓰기만, 콘솔에서 읽음
stickers/{sid}                      스티커. /t/<sid>로 열려야 해서 최상위에 둠
groups/{gid}                        케어팀
  ├─ private/invites                지금 쓰는 초대 코드 (관리자만)
  ├─ joins/{uid}                    어떤 코드로 들어왔는지 (관리자만)
  ├─ members/{uid}                  팀원과 역할
  ├─ patients/{pid}                 아이
  ├─ medications/{mid}              약과 계획
  ├─ doses/{did}                    투약 기록 (지우지 않음)
  └─ handoffs/{hid}                 학교 전달 체크리스트
```

## ERD

```mermaid
erDiagram
  CAREGIVER ||--o| GROUP : "group_id (지금 속한 팀)"
  GROUP ||--|{ MEMBER : "members"
  CAREGIVER ||--o{ MEMBER : "uid = caregiver_id"
  GROUP ||--o{ PATIENT : "patients"
  PATIENT ||--o{ MEDICATION : "patient_id"
  MEDICATION ||--o{ DOSE : "medication_id"
  PATIENT ||--o{ DOSE : "patient_id"
  MEMBER ||--o{ DOSE : "caregiver_id (기록한 사람)"
  MEDICATION ||--o{ STICKER : "medication_id"
  GROUP ||--o{ STICKER : "group_id"
  STICKER |o--o{ DOSE : "sticker_id (스티커로 기록했을 때)"
  PATIENT ||--o{ HANDOFF : "patient_id"
  MEDICATION |o--o{ HANDOFF : "medication_id (약일 때)"
  GROUP ||--o{ INVITE : "group_id"
  GROUP ||--|| GROUP_INVITES : "private/invites"
  GROUP ||--o{ JOIN : "joins"
  GROUP ||--o{ TRANSFER : "group_id"
  GROUP ||--o{ FEEDBACK : "group_id"

  CAREGIVER {
    string uid PK "익명 로그인 uid"
    string display_name "1-20자"
    string disclaimer_version
    timestamp disclaimer_accepted_at
    string group_id FK "없으면 null"
    timestamp created_at
  }
  GROUP {
    string gid PK
    string name "케어팀 이름, 60자"
    bool helper_invites_enabled
    int manager_count "0-2"
    string created_by FK
    timestamp created_at
  }
  MEMBER {
    string uid PK
    string caregiver_id FK "= uid"
    string display_name "1-20자"
    string role "manager | helper"
    timestamp joined_at
  }
  PATIENT {
    string pid PK
    string group_id FK
    string display_name "1-30자"
    int color "0-5, 없으면 null"
    timestamp created_at
  }
  MEDICATION {
    string mid PK
    string group_id FK
    string patient_id FK
    string name "1-60자"
    number dose_amount "0보다 큼"
    string dose_unit "mg mL tablet drop puff pen"
    number interval_hours "선택"
    int max_doses_per_day "선택, 1-48"
    string plan_note "200자"
    bool archived "삭제 대신 숨김"
    string schedule "scheduled | as_needed | null"
    string form "liquid tablet chewable drops inhaler injector other"
    string strength "40자"
    bool emergency
    string expires "YYYY-MM"
    string place "30자"
    string purpose "30자"
    map last_change "누가 언제 무엇을 바꿨는지"
  }
  DOSE {
    string did PK "폰에서 만든 id, 재전송해도 하나"
    string group_id FK
    string patient_id FK
    string medication_id FK
    string medication_name "기록 당시 이름"
    string caregiver_id FK "언제나 본인"
    string caregiver_name
    number dose_amount
    string dose_unit
    timestamp given_at "준 시각"
    timestamp received_at "서버가 받은 시각"
    string source "button | nfc | qr"
    string sticker_id FK "선택"
    string status "given | undone"
    list notices_shown "보여준 soft 알림"
    string note "선택, 200자, 수정 불가"
    timestamp undone_at
    string undone_by
    string undone_by_name
    timestamp restored_at
    string restored_by
    string restored_by_name
    timestamp given_at_before "시각을 옮겼을 때 이전 값"
    timestamp time_changed_at
    string time_changed_by
    string time_changed_by_name
  }
  STICKER {
    string sid PK "10자 이상 무작위"
    string group_id FK
    string medication_id FK
    string patient_id FK
    string label "30자"
    timestamp created_at
  }
  HANDOFF {
    string hid PK
    string group_id FK
    string patient_id FK
    string school_year "2026-27"
    string label "60자"
    string kind "medicine form copy other"
    string medication_id FK "선택"
    string added_by
    timestamp added_at
    bool removed
    string handed_to "학교에서 받은 사람"
    timestamp handed_at
    string handed_by
    string handed_by_name
    timestamp handed_recorded_at
    string undone_by
    string undone_by_name
    timestamp undone_at
  }
  INVITE {
    string code PK "10자 이상"
    string group_id FK
    string group_name
    string role "manager | helper"
    string created_by
    timestamp created_at
  }
  GROUP_INVITES {
    string manager_invite_code
    string helper_invite_code
  }
  JOIN {
    string uid PK
    string invite_code "또는"
    string transfer_code
  }
  TRANSFER {
    string code PK "16자 이상"
    string group_id FK
    string group_name
    string from_uid
    string role
    string display_name
    timestamp created_at "15분 유효"
  }
  FEEDBACK {
    string id PK
    string uid
    string name
    string role
    string group_id FK
    string text "2000자"
    string ua "브라우저 정보 300자"
    int width "화면 폭"
    timestamp created_at
  }
```

## 컬렉션별 요약

| 컬렉션 | 무엇 | 지울 수 있나 | 개인정보 |
| --- | --- | --- | --- |
| `caregivers` | 사람(브라우저) 한 명 | 규칙상 불가 | 이름 |
| `groups` | 케어팀 | 불가 | 팀 이름 |
| `members` | 팀원과 역할 | 나가기·도우미 내보내기로 삭제 | 이름 |
| `patients` | 아이 | 불가 | 아이 이름 |
| `medications` | 약, 계획, 유통기한, 보관 장소 | 불가(archived로 숨김) | 건강 정보 |
| `doses` | 투약 기록 | 불가(취소는 status=undone) | 건강 정보 |
| `handoffs` | 학교에 준 약·서류 | 불가(removed, 되돌림 흔적) | 건강 정보 |
| `stickers` | 스티커 주소 | 관리자 삭제 가능 | 없음(주소에 이름 없음) |
| `invites` | 초대 링크 | 관리자 삭제 가능 | 팀 이름 |
| `transfers` | 기기 옮기기 링크 | 사용하면 삭제 | 이름 |
| `feedback` | 테스트 의견 | 앱에서는 불가, 콘솔에서 | 이름, 브라우저 정보 |

건강 정보(약, 기록, 학교 전달)는 지우는 기능이 아직 없습니다. 정식 출시 전에 "케어팀 삭제"가 필요합니다.

## 앱이 읽는 범위

앱을 열면 아래를 실시간 구독합니다(`subscribeGroup`, `src/data/repo.ts`). Spark 하루 읽기 한도와 관련이 있습니다.

| 구독 | 범위 |
| --- | --- |
| `groups/{gid}` | 문서 1개 |
| `members`, `patients`, `medications`, `handoffs` | 전체 |
| `stickers` | `group_id == gid` |
| `doses` | `given_at` 최신순 300건. History에서 더 보면 추가로 읽음 |

## 인덱스

`firestore.indexes.json`은 비어 있습니다. 지금 쿼리는 단일 필드 정렬만 써서 자동 인덱스로 충분합니다.
