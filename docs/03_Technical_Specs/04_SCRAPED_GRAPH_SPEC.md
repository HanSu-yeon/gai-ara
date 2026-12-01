# 수집 그래프 v3: 로그인 없이 아이디 두 개로 길 찾기
> Created: 2026-12-01
> Last Updated: 2026-12-01

## 범위와 상태

구현 완료(2026-12-01), dev 브랜치에서 생성·참여·수집·재계산까지 확인했다.
production 마이그레이션과 배포는 아직 하지 않았다. `AGENTS.md` §1 원칙 1·3·5는
이 문서에 맞춰 고쳤다. 독립 검증에서 나온 비용 장부·동시성·멈춘 작업 문제는
같은 날 고쳤다(§7.2). 결정 근거는
[00_PRODUCT_DECISION_LOG.md](../01_Concept_Design/00_PRODUCT_DECISION_LOG.md)
2026-12-01 "수집 그래프 v3" 항목 참고.

## 1. 한 줄 요약

사용자는 로그인하지 않는다. 대상 아이디로 챌린지를 만들고, 참여자는 자기 아이디만
입력한다. 서버는 입력된 공개 계정의 맞팔을 HikerAPI로 수집해 하나의 전역 그래프에
쌓고, 참여자에서 대상까지 가장 짧은 거리를 찾는다. 참여자와 수집 계정이 늘수록 더
먼 길도 찾게 된다.

## 2. 이전 설계에서 바뀌는 것

| 항목 | 이전(v2, 2026-09-15 협업형 챌린지) | v3(이 문서) |
| :-- | :-- | :-- |
| 신원 | 카카오·구글 로그인 | 없음. 인스타 아이디 해시가 곧 노드 |
| edge 소스 | 지인 링크 확인 + ZIP 맞팔(양쪽 모두 참여자일 때만) | 수집한 계정의 맞팔 전원(가입 여부 무관) |
| 데이터 입수 | 사용자가 ZIP 업로드 | 서버가 공개 계정을 HikerAPI로 수집 |
| 챌린지 공개 | 운영자가 `is_public`을 켠 것만 목록 노출 | 모든 챌린지를 목록에 노출 |
| 1:1 거리 확인 | `/r` 개인 링크 | 참여자 1명짜리 챌린지로 통합 |
| 본인 확인 | 바이오 코드(2026-12-01 제안, 미배포) | 하지 않음 |

## 3. 사용자 시나리오

### 3.1 챌린지 만들기

1. `/create`에서 대상의 표시 이름과 인스타 아이디를 입력한다. 원하면 내 아이디도
   함께 입력한다(그러면 만들기와 참여가 한 번에 된다).
2. 서버가 대상 계정을 수집한다. 비공개거나 없는 계정이면 만들 수 없다고 안내한다.
3. 같은 대상의 챌린지가 이미 있으면 새로 만들지 않고 그 챌린지로 보낸다
   (대상당 챌린지 1개, 기존 `target_hash` 유니크 제약 유지).
4. `/t/{token}`이 생기고 공개 목록(`/challenges`)에 바로 올라간다.

### 3.2 참여하기

1. `/t/{token}`에서 "나도 연결 보태기"를 누르고 내 인스타 아이디를 입력한다.
2. 서버가 내 계정을 수집한다(최근 30일 안에 수집한 적이 있으면 재사용).
   진행 중에는 "확인하고 있어요" 화면을 보여주고 상태를 주기적으로 묻는다.
3. 수집이 끝나면 내 해시를 이 챌린지의 참여자로 넣고 거리를 다시 계산한다.
4. 내 계정이 비공개면 수집할 수 없다고 안내한다. 참여자로는 넣지 않는다.

### 3.3 결과 보기

- "아직 찾는 중" 또는 "N다리의 길 발견"과 참여자 수만 보여준다.
- 중간 사람은 어떤 형태로도 드러내지 않는다. 시작점이 된 참여자도 드러내지 않는다.
- 내가 참여한 직후라면 "내 연결로 N다리"처럼 내 기준 거리를 함께 보여줄 수 있다
  (방금 입력한 사람에게만, 응답 1회).

## 4. 그래프 모델

### 4.1 노드와 edge

- 노드: 인스타 username의 HMAC 해시(`hashInstagramUsername`, 기존 pepper 그대로).
- edge: 수집한 계정 X에 대해, followers(X) ∩ following(X)에 있는 모든 Y와 X 사이.
  방향 없음.
- 수집하지 않은 계정끼리의 관계는 모른다. 즉 edge 하나를 알려면 양 끝 중 한 명은
  수집돼 있어야 한다.

### 4.2 다리 수와 필요한 수집

| 거리 | 필요한 수집 | 예 |
| :-- | :-- | :-- |
| 1 | 참여자 또는 대상 | 참여자와 대상이 서로 맞팔 |
| 2 | 참여자와 대상 | 둘의 맞팔에 공통인 사람이 있음 |
| 3~4 | 위 + 길 중간의 1명 | 중간 사람이 다른 챌린지 참여자 |
| 5~6 | 위 + 길 중간의 2명 | |

참여자가 늘고 다른 챌린지에서 수집된 계정이 쌓일수록 3다리 이상도 찾게 된다.
대상·중간 사람이 비공개이거나, 대상의 맞팔이 매우 적으면(연예인·인플루언서) 끝내
찾지 못할 수 있다. 이 난이도 차이는 의도한 것이다.

### 4.3 최단 거리 계산

- 시작 집합(챌린지 참여자 해시 전체)과 대상 해시에서 양방향 BFS.
- 한 단계 확장은 `ig_mutuals`의 두 컬럼 인덱스로 이웃을 조회한다. 수집되지 않은
  노드는 수집된 계정과의 edge만 가지므로 확장 크기가 수집 계정 수에 묶인다.
- 최대 탐색 거리 6. 넘으면 "아직 찾는 중".
- 계산 시점: 수집 작업이 끝날 때 모든 챌린지를 다시 계산해
  `target_challenges.result_distance`에 저장한다. 새 계정의 맞팔이 어느 챌린지의
  다리가 될지 모르기 때문이다. 화면은 저장된 결과를 읽는다. 챌린지 수가 커지면
  영향받는 챌린지만 고르도록 바꾼다.
- 수집 흐름: 프로필 확인(요청 1번)은 응답 전에 끝내고, 팔로워·팔로잉 페이지 수집과
  저장은 응답을 보낸 뒤 Next.js `after()`에서 한다. 화면은 `progress`로 상태만 묻는다.
  함수가 중간에 끝나 5분 넘게 멈춘 작업은 실패로 정리하고 다시 참여하게 한다.
- 재수집으로 맞팔이 끊겨 길이 사라질 수 있다. 결과는 항상 현재 그래프 기준으로 하고,
  "한 번 찾은 기록"은 따로 남기지 않는다(결정 필요, §9).

## 5. 데이터 모델

평문 username은 어디에도 저장하지 않는다. 대상 표시용 마스킹 값만 예외다
(기존 `target_instagram_username_masked` 그대로).

```text
ig_accounts
  hash            text PK
  status          public | private | not_found | opted_out
  scraped_at      timestamptz null      -- 마지막 성공 수집 시각
  mutual_count    int null

ig_mutuals                               -- 수집 결과. owner가 수집된 계정
  owner_hash      text                   -- FK 없음(opt-out 시 직접 지운다)
  mutual_hash     text
  UNIQUE (owner_hash, mutual_hash)
  INDEX (mutual_hash)

scrape_jobs                              -- 수집 작업이자 비용 장부
  id              uuid PK               -- 클라이언트는 이 id로 상태를 묻는다
  account_hash    text
  challenge_id    uuid null             -- ON DELETE SET NULL(장부는 남는다)
  role            target | member
  followers_run_id, following_run_id text null
  status          starting | running | ingesting | done | failed
  cost_micro_usd  int                    -- 예약 시 최대 비용, 끝나면 실제 비용
  requester_ip_hash text                 -- 요청 제한용, 헤더 없으면 'unknown'
  created_at, claimed_at, finished_at

target_challenges                        -- 기존 테이블 재사용(토큰 유지)
  + creator_participant_id null 허용
  + result_distance int null, result_computed_at

challenge_members                        -- 시작점(인스타 해시)
  challenge_id, account_hash, joined_at
  UNIQUE (challenge_id, account_hash)
```

구현 메모: 기존 `target_challenges`를 그대로 써서 기존 공유 링크가 계속 열린다.
기존 대상은 평문 아이디가 없어 수집할 수 없지만, 다른 사람의 맞팔에 대상이 있으면
여전히 이어질 수 있다. 같은 대상으로 누가 다시 만들면 그때 대상이 수집된다.

- 재수집 시 그 계정의 `ig_mutuals` 행을 통째로 교체한다(기존 `syncInstagramMutuals`와
  같은 방식).
- `opted_out` 계정은 수집하지 않고, 관련 `ig_mutuals` 행(owner든 mutual이든)을 지운다.

## 6. API

| 엔드포인트 | 요청 | 응답 |
| :-- | :-- | :-- |
| `POST /api/challenges` | `{ displayName, targetUsername, myUsername? }` | `{ status: created \| duplicate, token, displayName, join? }` |
| `POST /api/challenges/{token}/join` | `{ myUsername }` | `JoinProgress` |
| `POST /api/challenges/{token}/progress` | `{ jobIds }` | `JoinProgress` (`running` / `done` / `rejected` / `failed`) |
| `GET /api/challenges/{token}` | | `{ displayName, targetMasked, status, distance, participantCount }` |
| `POST /api/opt-out` | `{ username }` | `{ ok: true }` |

- 공개 목록 `/challenges`는 기존처럼 서버 컴포넌트가 DB를 직접 읽는다. 목록 API는
  만들지 않는다.
- 어떤 응답에도 다른 계정의 username·해시, 수집 여부, 참여자 목록을 넣지 않는다.
  `failed`의 `reason`은 입력한 계정 자신에 대한 것(`private`, `not_found`)만 준다.
- HikerAPI 호출은 `apps/web/lib/hiker.ts`, 수집·캐시·제한·재계산은
  `apps/web/lib/scrape-service.ts`, 최단 거리는 `apps/web/lib/scraped-graph.ts`.

## 7. 비용과 남용 방지

### 7.1 비용

HikerAPI는 요청 1번마다 과금한다(요금제별 $0.0006~$0.02, `HIKER_COST_PER_REQUEST_USD`).
계정 1개 = 프로필 1번 + 팔로워·팔로잉 페이지 수. 페이지당 인원은 실제 키로 확인 필요.

처음 쓴 Apify는 결과 1건당 $0.00085라 보통 계정 하나에 약 $0.85, 100명에 약 $85였고,
무료 플랜은 하루 1,000건에서 결과 0건을 "성공"으로 돌려줬다. 그래서 바꿨다.

- 30일 캐시로 같은 계정은 한 달에 한 번만 수집한다.
- 상한 `SCRAPE_MAX_PAGES`(기본 20, 팔로워·팔로잉 각각). 넘는 계정은 일부 맞팔이 빠진다.

### 7.2 남용 방지

로그인이 없으므로 누구나 아무 아이디나 넣을 수 있다. 비용 폭주와 특정인 추적을 막는
장치가 필요하다.

- IP 해시 기준 하루 신규 수집 5회(`SCRAPE_DAILY_PER_IP`). 프로필만 확인하고 끝난
  요청(비공개·없음)도 센다. IP 헤더가 없으면 하나로 묶어 같이 제한한다.
- 한도 확인과 예약은 전역 advisory lock 안에서 한 줄로 처리한다. HikerAPI를 부르기
  전에 최대 비용으로 `scrape_jobs` 행을 넣으므로, 동시 요청이 함께 한도를 통과하지
  못한다. 챌린지를 지워도 장부 행은 남는다.
- 돈은 들지 않지만 재계산을 일으키는 참여·opt-out은 IP당 메모리 한도를 둔다
  (`lib/rate-limit.ts`, 서버리스에서는 인스턴스마다 따로 센다).
- `starting`·`ingesting`에서 5분 넘게 멈춘 작업은 정리하거나 다시 집는다.
- 전체 하루 예산 상한(`SCRAPE_DAILY_BUDGET_USD`). 넘으면 새 수집은 "오늘은 마감됐어요"로
  안내하고, 캐시된 계정으로만 참여를 받는다.
- 결과는 거리 숫자뿐이고 중간 사람을 보여주지 않는다.
- 본인 확인을 하지 않으므로 "내 아이디" 칸에 남의 아이디를 넣을 수 있다. 그러면
  그 계정의 맞팔이 동의 없이 그래프에 들어가고(§8), 참여 응답으로 아래가 드러난다.
  모두 입력한 공개 계정에 대한 것이고 맞팔 목록 자체가 공개 정보라 허용했다.
  - 그 계정과 대상의 거리, 둘 다 수집됐을 때 공통 맞팔 수
  - 바로 `done`이 오면 최근 30일 안에 수집된 계정이라는 사실
  - `opted_out` 사유(그 계정이 빼달라고 했다는 사실)
  더 줄여야 하면 공통 맞팔 수를 빼고 응답 시간을 고르게 맞춘다.

## 8. 개인정보와 법적 위험

이 설계는 가입하지 않은 사람의 관계 데이터를 동의 없이 수집·축적한다. 출시 전에
법률 검토가 필요하다.

- 해시는 가명처리일 뿐이다. 인스타 아이디는 추측 가능한 값이라 pepper를 가진
  쪽은 되돌릴 수 있다. 개인정보로 취급한다.
- 수집 대상과 처리자(HikerAPI)를 개인정보 처리방침에 적는다.
- 누구나 자기 계정을 빼달라고 요청할 수 있는 `opt-out` 화면을 둔다. 요청 즉시 관련
  edge를 지우고 다시 수집하지 않는다.
- 모든 챌린지가 공개되므로, 일반인을 대상으로 만든 챌린지도 목록에 표시 이름과
  마스킹 아이디가 뜬다. 대상 본인이 챌린지 삭제를 요청할 수 있어야 하고(opt-out에
  포함), 신고로 운영자가 내릴 수 있어야 한다.
- 수집 데이터 보존 기간: 마지막 수집 후 90일이 지나면 그 계정의 `ig_mutuals`를
  지운다(결정 필요, §9).
- Instagram 약관상 자동 수집은 허용되지 않는다. 액터가 막히면 서비스 핵심이 멈춘다.

## 9. 결정 사항과 남은 결정

구현하면서 아래 기본값으로 진행했다. 바꾸려면 이 절과 코드를 함께 고친다.

1. 기존 기능: 지우지 않고 메인 흐름에서만 뺐다. 홈과 `/create`는 로그인 없이
   열리고, 헤더의 "마이페이지"는 기본으로 숨겼다. `/login`, `/upload`, `/result`,
   `/r`, `/me`는 코드로 남아 있다.
2. 기존 데이터: 지인 확인 edge와 `follows`는 v3 그래프에 옮기지 않았다. 기존
   챌린지 행과 토큰은 그대로 쓰고, 기존 로그인 참여자는 v3 참여자 수에 세지 않는다.
3. 하루 예산: 기본 $10(`SCRAPE_DAILY_BUDGET_USD`).
4. 한 번 찾은 길: 기록하지 않는다. 항상 현재 그래프 기준.

아직 정하지 않은 것:

5. 수집 데이터 보존 기간(제안 90일, 미구현).
6. 법률 검토 시점(출시 전 권장).
7. 기존 로그인 기반 화면과 테이블을 실제로 지울지.

## 10. 구현 순서(제안)

1. 스키마 마이그레이션(신규 테이블, 기존 데이터 백업 후).
2. 수집 작업: `scrape_jobs` + HikerAPI 수집(`after()`) + 30일 캐시.
3. 그래프 계산: 양방향 BFS + `target_challenges.result_distance` 갱신.
4. API와 화면: `/create`, `/t/{token}` 참여, 공개 목록 전체 노출.
5. 남용 방지: IP 제한, 하루 예산.
6. opt-out 화면과 처리방침.
