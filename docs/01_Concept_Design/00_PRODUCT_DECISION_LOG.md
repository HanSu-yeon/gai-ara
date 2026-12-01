# Product Decision Log

제품 가설과 변경 이유, 검증 지표, 재검토 조건을 기록한다. 구현 상태만 설명하는 문서가
아니며, 새 데이터가 쌓이면 기존 결정을 수정하거나 뒤집을 수 있다.

## 2026-12-01 — 혼자보기 3다리 검사 (구현, 기본 꺼짐)

### 결정

1. 일회성 실험에서 ssssu_h - whats._.mean은 2다리 안에는 없었지만 3다리 길이 3개 있었다.
   혼자보기(첫 화면 빠른 확인)에서 2다리 안에 길이 없으면 3다리까지 찾는다.
2. Start 요금제에서는 1회 약 $4라 `DEEP_SEARCH_ENABLED`로 꺼 두고, Standard로 올린 뒤 켠다.
3. 공개 챌린지에는 넣지 않는다(참여자가 쌓이는 그래프와 2다리 확인으로 찾는다).
4. 찾은 맞팔은 해시 쌍으로만 저장하고, 중간 사람은 화면에 드러내지 않는다.

### 대가

입력하지 않은 사람(친구의 친구)의 팔로잉까지 확인용으로 읽는다. 1회 최대 200번 요청.

## 2026-12-01 — 큰 계정 모드와 대상과의 2다리 확인 (구현, dev 검증)

### 문제

팔로워 14만 명인 대상(`whats._.mean`)은 팔로워를 200명만 받으니 맞팔이 0명으로 잡혀,
참여자가 많아도 대상까지 길이 생기지 않았다. 공개 챌린지 대상은 대부분 이런 큰 계정이다.

### 결정

1. 팔로워가 3,000명을 넘으면 팔로워 목록을 받지 않고 팔로잉만 전부 받는다(비용도 줄어
   해당 계정은 5번 요청으로 끝났다).
2. 참여자를 수집할 때 참여자의 맞팔 친구 중 대상이 팔로우하는 사람을 최대 10명 골라,
   그 사람의 팔로잉에 대상이 있는지 확인한다. 있으면 확인된 맞팔(`ig_confirmed_mutuals`)로
   저장해 2다리 길로 쓴다. dev에서 실제로 한 건을 찾아냈다.
3. 확인한 사람의 팔로잉은 저장하지 않고, 확인된 맞팔 한 쌍만 해시로 남긴다. 90일 뒤 지우고
   opt-out 시 지운다.
4. 3다리 이상을 실시간으로 넓게 찾는 기능은 Standard 요금제 이후로 미룬다.

### 대가

참여자가 입력하지 않은 사람(맞팔 친구)의 팔로잉을 확인 목적으로 잠깐 읽는다. 한 번에
최대 10명이고, 결과로 남는 것은 해시 한 쌍뿐이다.

## 2026-12-01 — 카카오 애드핏 배너 (구현, 광고 단위 ID 대기)

### 결정

1. 카카오 애드핏 웹 배너를 붙인다(`apps/web/components/AdfitBanner.tsx`). 광고 단위 ID가
   없으면(승인 전) 아무것도 그리지 않는다.
2. 위치: 첫 화면에서 확인을 누른 뒤 기다리는 동안, 결과 화면에서 수집을 기다리는 동안
   (320x200, `DAN-XYgiH1K9RAZdwkgG`), 결과 아래(320x100, `DAN-VvN2iVz1UOgOru22`).
3. "광고를 봐야 결과가 열리는" 방식은 하지 않는다. 웹 애드핏은 배너만 있고(리워드·전면
   광고는 앱 SDK 전용), 노출을 강제·유도하면 부정 트래픽으로 볼 수 있다. 수집에 원래
   수십 초가 걸리므로 기다리는 화면의 광고가 같은 역할을 한다.

### 남은 일

- 애드핏 제휴 신청 → 승인 → 광고 단위 생성 → 배포 후 매체 심사(1~2영업일).
- 개인정보 처리방침에 카카오 광고(제3자 광고) 내용을 추가한다.

## 2026-12-01 — 혼자보기 30일, 수집 데이터 90일 뒤 자동 삭제 (구현)

### 결정

1. 혼자보기 챌린지(결과 링크)는 만든 지 30일이 지나면 지운다. 맞팔 데이터는 남으므로
   같은 확인을 다시 하면 바로 결과가 나온다.
2. 수집 데이터(맞팔·팔로잉 해시)는 마지막 수집 후 90일이 지나면 지운다. 비공개·없음
   기록과 비용 장부도 90일 뒤 지운다. opt-out 기록은 계속 남긴다.
3. 매일 03시(KST) Vercel Cron이 `/api/cron/retention`을 부른다. `CRON_SECRET`이 맞지
   않으면 거절한다. 공개 챌린지는 지우지 않는다.

## 2026-12-01 — 첫 화면을 입력칸 두 개로 단순화 (구현, dev 검증)

### 결정

1. 첫 화면은 "나랑 이 사람, 몇 다리?"와 입력칸 두 개(내 아이디, 궁금한 사람 아이디),
   버튼 하나만 둔다. 누르면 혼자보기 챌린지가 만들어지고 결과 화면으로 간다.
2. 공개 챌린지는 아래 작은 링크로만 들어간다(구경하기 `/challenges`, 만들기 `/create`).
   `/create`는 공개 챌린지 전용이 됐다.
3. 대상 이름은 받지 않고 마스킹된 아이디를 이름으로 쓴다. 평문 아이디를 이름 칸에
   넣으면 DB에 평문이 남기 때문이다.
4. 인스타 뷰어 사이트의 단순한 구조는 따르되, "익명으로 몰래 보기" 분위기와 입력칸 위
   광고는 따르지 않는다. 이 서비스는 결과를 친구에게 공유하는 쪽이다.

## 2026-12-01 — 참여자끼리의 맞팔은 팔로잉 목록으로 확정 (구현)

### 상태

채택, 구현 완료. 실제 효과는 다음 수집부터 확인한다.

### 문제

결제해 보니 HikerAPI 단가가 요청당 약 $0.021로, 예상($0.001)의 20배였다. 비용의
대부분은 팔로워 목록(페이지당 25명)이고 팔로잉 목록(페이지당 약 200명)은 싸다.
팔로워 상한을 낮추면 비용은 줄지만 맞팔이 빠진다.

### 결정

1. 팔로워 상한을 8페이지(200명)로 낮추고, 팔로잉은 20페이지로 넉넉히 받는다.
2. 수집한 계정의 팔로잉 목록을 해시로 저장한다(`ig_following`). 둘 다 수집된 두
   계정이 서로의 팔로잉에 있으면 맞팔로 확정해 `ig_mutuals`에 넣는다. 참여자끼리의
   맞팔은 팔로워가 잘려도 놓치지 않는다.
3. 맞팔 원칙은 그대로다. 팔로잉 목록 자체(한쪽 방향)는 edge로 쓰지 않는다.
4. opt-out한 계정은 다른 계정을 수집할 때 맞팔·팔로잉 목록에 다시 들어가지 않게 거른다
   (이 작업 중 발견한 버그 수정).

### 대가

한쪽 방향 팔로우 정보를 새로 저장한다. 해시로만 저장하고, opt-out 시 함께 지운다.

## 2026-12-01 — 챌린지를 "공개 챌린지"와 "혼자보기"로 분리 (구현, dev 검증)

### 상태

채택, 구현 완료. dev 브랜치에서 혼자보기 생성·결과·목록 미노출을 확인했다.
같은 날 "모든 챌린지 공개" 결정을 일부 되돌린다.

### 문제

모든 챌린지를 공개하면 "나랑 이 친구 몇 다리?" 같은 개인적인 확인까지 공개 목록에
올라간다. 이런 확인은 여러 사람의 참여가 필요 없고, 일반인 대상이 목록에 뜨는 것도
불필요한 노출이다.

### 결정

1. `target_challenges.visibility`(`public` | `private`)를 둔다. 기본은 `private`
   (혼자보기)이고, 공개 챌린지는 만드는 사람이 직접 골라야 한다.
2. 혼자보기는 내 아이디가 필수이고, 목록에 오르지 않으며, 같은 대상으로 여러 개
   만들 수 있다. 공개 챌린지는 대상당 1개(부분 유니크 인덱스)이고 대상 확인 뒤
   목록에 오른다.
3. 두 종류 모두 같은 전역 그래프를 쓴다.
4. 2026-12-01 이전 챌린지(production 15개)는 마이그레이션에서 `public`으로 채워
   지금처럼 공개 목록에 남긴다. 되돌릴지는 따로 정한다.

## 2026-12-01 — 수집 제공자를 Apify에서 HikerAPI로 교체 (구현, 실키 미검증)

### 상태

채택. 코드 교체 완료(`apps/web/lib/hiker.ts`), 실제 키로는 아직 돌려보지 않았다.

### 문제

1. 비용: Apify 팔로워 액터는 결과 1건당 과금($0.00085)이라 보통 계정 하나에 약 $0.85,
   참여자 100명에 약 $85가 든다.
2. 무료 플랜 한도: API 호출은 하루 1,000건까지이고, 넘으면 결과 0건을 "성공"으로
   돌려줘서 맞팔인 두 계정이 "길 없음"으로 나왔다(실제 테스트에서 발생).

### 결정

1. 요청 1번마다 과금하는 HikerAPI로 바꾼다. 요청 한 번에 여러 명을 받아오므로 같은 양이
   훨씬 싸다(100명 기준 수 달러 수준으로 추정, 실키로 확인 필요).
2. HikerAPI는 동기 API라 실행 대기가 없다. 프로필 확인은 응답 전에, 목록 수집은 응답
   뒤 `after()`에서 한다. Apify run id 컬럼은 없앴다.
3. 아직 배포 전이라 마이그레이션 0018·0019를 하나(`0018_known_vindicator.sql`)로 합쳤다.
   로컬 개발 DB는 새 브랜치 `dev-v3`(production에서 분기)로 옮겼다.

### 알려진 위험

- Instagram 약관 문제는 Apify와 같다. HikerAPI가 막히면 수집이 멈춘다.
- 처리자가 HikerAPI로 바뀌므로 개인정보 처리방침에도 그렇게 적어야 한다.

## 2026-12-01 — 모든 챌린지 공개, 운영자 챌린지 삭제 (적용 완료)

### 상태

적용 완료. v3 설계와 별개로 현재 서비스에 바로 반영했다.

### 결정

1. 모든 챌린지를 `/challenges` 공개 목록에 올린다. `target_challenges.is_public`
   기본값을 true로 바꾸고(`0017_nostalgic_cammi.sql`, production에는 직접 적용),
   기존 비공개 챌린지 14개를 공개로 전환했다. 2026-09-15 "홈 공개 챌린지 목록"의
   운영자 전용 공개 정책을 대체한다.
2. 운영자가 만든 챌린지 2개(부승관, 뭐랭하맨)를 삭제했다. 삭제 전 행과 공개 여부
   변경 전 상태는 로컬 `.backups/`에 남겼다(git 미추적).
3. `/create` 안내 문구를 "공개 목록에 올라가서 누구나 볼 수 있어요"로 바꿨다.

### 알려진 위험

- 기존 14개 챌린지는 "기본적으로 공개 목록에 뜨지 않는다"는 안내를 보고 만든 것이다.
  만든 사람에게 따로 알리지 않고 공개로 바꿨다.
- 일반인 대상 챌린지도 표시 이름과 마스킹 아이디로 목록에 뜬다. 대상 본인의 삭제
  요청 경로가 아직 없다.

## 2026-12-01 — 수집 그래프 v3: 로그인 없이 아이디 두 개로 길 찾기 (구현, dev 검증)

### 상태

채택, 구현 완료. dev 브랜치에서 생성·참여·수집·재계산까지 확인했고, production
마이그레이션(`0018_zippy_ezekiel_stane.sql`)과 배포는 아직이다. 아래 "Apify로 공개
계정의 맞팔을 서버에서 수집" 항목을 대체한다. 상세 설계와 구현하며 정한 기본값은
[04_SCRAPED_GRAPH_SPEC.md](../03_Technical_Specs/04_SCRAPED_GRAPH_SPEC.md) §9.

### 근거 데이터

2026-12-01 기준 가입자 37명, 지인 확인 edge 3건, ZIP 가져오기 1명, 챌린지 15개 모두
참여자 1명·공유 0회. 그래프에 edge가 거의 없어 모든 챌린지가 "찾는 중"에 머물렀고,
결과가 없으니 공유도 일어나지 않았다. 병목은 데이터 입력 단계라고 판단했다.

### 문제

ZIP 업로드와 로그인, 지인 링크를 거쳐야 그래프가 자라는 구조라 참여 장벽이 높다.
사용자는 "내 아이디와 상대 아이디만 넣으면 알아서 찾아주는" 경험을 원한다.

### 결정(제안)

1. 로그인을 없앤다. 인스타 아이디 해시가 그래프의 노드다.
2. 대상과 참여자의 공개 계정을 Apify로 수집하고, 수집한 계정의 맞팔 전원을 edge로
   쌓는다. 상대가 가입했는지는 따지지 않는다.
3. 실시간 수집은 입력된 계정만 한다. 3다리 이상은 그동안 쌓인 그래프로 찾는다
   (조회마다 수백 계정을 긁으면 1회 $100 이상이라 불가).
4. 모든 챌린지를 공개 목록에 올린다. 2026-09-15 "홈 공개 챌린지 목록"의 운영자
   `is_public` 제한은 폐기한다.
5. 운영자가 만든 기존 챌린지는 삭제한다(대상·범위 확인 후 백업하고 진행).
6. 결과는 거리와 상태만 보여주고 중간 사람은 드러내지 않는다.

### 바뀌는 원칙

`AGENTS.md` §1의 원칙 1(서버로 원본 미전송), 3(외부 계정 탐색 금지), 5(edge는 양쪽
참여자만)를 이 설계에 맞게 다시 쓴다. 원칙 2(평문 미저장), 4(경로 비노출),
6(위치 미수집)은 유지한다.

### 알려진 위험

- 가입하지 않은 사람의 관계 데이터를 동의 없이 축적한다. 출시 전 법률 검토 필요.
- 로그인이 없어 누구나 아무 두 사람 사이 거리를 조회할 수 있다. IP 제한, 하루 예산
  상한, opt-out으로 줄인다.
- 일반인 대상 챌린지도 공개 목록에 뜬다. 대상 본인의 삭제 요청 경로가 필요하다.
- Instagram 약관과 충돌하고, 액터가 막히면 핵심 기능이 멈춘다.

## 2026-12-01 — Apify로 공개 계정의 맞팔을 서버에서 수집 (대체됨, 미배포)

### 상태

위 "수집 그래프 v3" 항목으로 대체. 코드는 커밋하지 않은 채 삭제했고,
`apps/web/lib/apify.ts`만 v3에서 재사용한다. 아래 내용은 기록으로만 남긴다.

### 문제

ZIP 가져오기는 Accounts Center에서 내보내기를 요청하고, 준비될 때까지 기다리고,
다시 내려받아 올려야 한다. 이 과정이 너무 번거로워 맞팔 edge가 거의 쌓이지 않는다.

### 결정

1. **공개 계정은 아이디만으로 연결한다.** 서버가 Apify 액터로 팔로워·팔로잉 목록을
   수집하고, followers ∩ following(맞팔)만 해시로 저장한다
   (`/api/instagram-connect/{start,verify,status}`).
2. **본인 확인은 바이오 코드로 한다.** 서버가 발급한 코드를 프로필 소개에 넣으면,
   스크래핑한 바이오에서 그 코드를 확인한 뒤에만 계정을 본인 것으로 등록한다.
   계정 주인만 바이오를 고칠 수 있다는 점이 소유 증명이다. 이 확인 없이 아이디만
   받으면 타인 계정으로 맞팔 edge를 만들 수 있다.
3. **비공개 계정은 이 경로를 쓰지 않는다.** 사용자 Instagram 쿠키나 비밀번호는
   받지 않는다. 비공개 계정은 기존 ZIP 가져오기를 그대로 쓴다.
4. **ZIP 경로는 유지한다.** 비공개 계정과 스크래퍼 장애 때의 대체 경로다.
5. **진행 상태는 DB에 남기지 않는다.** 코드·아이디·Apify run id는 서버 비밀값으로
   서명한 티켓에 담아 클라이언트가 들고 다닌다.

### 바뀌는 원칙

- **원칙 1(원본을 서버로 보내지 않음)**: 아이디 연동 경로에서는 공개 계정의
  팔로워·팔로잉 평문 목록이 Apify를 거쳐 서버 메모리에 잠깐 들어온다. 저장·로그는
  하지 않고, 맞팔 해시만 남긴다. ZIP 경로는 여전히 브라우저에서만 처리한다.
- **원칙 3(외부 계정 탐색 금지)**: 서버가 외부 스크래퍼로 Instagram 계정을 읽는다.
  다만 대상은 바이오 코드로 소유가 확인된 본인 계정 하나뿐이고, 임의 계정을
  조회하거나 목록을 돌려주는 API는 여전히 만들지 않는다.
- **새 외부 처리자**: Apify와 액터 개발자가 사용자 아이디와 공개 관계 목록을 처리한다.
  개인정보 처리방침에 반영이 필요하다.

### 알려진 위험

- Instagram 약관상 자동 수집은 허용되지 않는다. 액터가 막히거나 사라질 수 있어 액터
  ID를 환경 변수로 바꿀 수 있게 했다.
- 수집 결과는 1건당 과금된다(조사 시점 약 $0.00085/건). `APIFY_MAX_RELATIONS`
  (기본 1000)가 비용 상한이며, 이보다 큰 계정은 일부 맞팔이 빠진다.
- 인증 배지·비즈니스 계정은 팔로워 목록이 약 25명에서 끊길 수 있다고 액터가 안내한다.
- 같은 확인 코드로 verify를 여러 번 누르면 수집이 중복 실행된다.

### 재검토 조건

- 액터 실패율이 높거나 수집 결과가 실제 맞팔과 크게 다르면 ZIP을 다시 기본 경로로 둔다.
- 사용자당 비용이 감당할 수준을 넘으면 상한을 낮추거나 이 경로를 닫는다.

### 관련 구현

- `apps/web/lib/apify.ts`, `apps/web/lib/instagram-connect.ts`
- `apps/web/app/api/instagram-connect/`
- `apps/web/components/InstagramConnectFlow.tsx`

## 2026-09-19 — 타겟 챌린지: masked Instagram username 공개 표시 (구현 완료)

### 상태

채택, 구현 완료.

### 문제

챌린지 생성자 본인도 "내가 등록해도 진짜 그 사람이 맞는지 헷갈린다"는
문제가 있었고, 이어서 챌린지 참여자도 `/t/{token}`에서 "내가 생각하는 그
사람을 대상으로 한 챌린지가 맞는지" 확인할 수 있어야 한다는 요구로 범위가
확장됐다. `displayName`만으로는 검증된 인물명이 아니라서(오타·별명 허용,
§4.9) 대상을 확신하기 어렵다.

### 결정

1. **raw Instagram username 미저장 원칙(`AGENTS.md` §1 원칙 2)은 그대로
   유지한다.** 대신 마스킹된 표시용 값만 별도 컬럼
   (`target_challenges.target_instagram_username_masked`, nullable, unique
   제약 없음)에 저장한다. `target_instagram_username_hash`(HMAC)는
   복원 불가능하므로 이 값을 해시로부터 계산할 수 없다 — 반드시 생성
   시점에 정규화된 raw username으로부터 별도 계산해 저장해야 한다.
2. **마스킹 규칙**(`maskInstagramUsername`,
   `apps/web/lib/instagram-identity.ts`): 정규화된(trim·`@`제거·소문자화)
   username 길이에 따라 노출 글자 수만 다르고, 가운데는 실제 길이와
   무관하게 항상 고정 4글자 `****`를 쓴다 — 원본 길이를 유추할 수 없게
   한다. 길이 1~3은 첫 1글자, 4~6은 첫 2글자, 7~9는 첫 2글자+끝 1글자,
   10 이상은 첫 3글자+끝 2글자를 노출한다(예: `pledis_boos` →
   `ple****os`). `@` 접두사를 붙인다.
3. **`GET /api/challenges/{token}` 공개 응답에만 masked 값을 노출한다.**
   `POST /api/challenges` 중복 생성 응답, `POST /api/challenges/{token}/join`
   응답(`challengeProgressSchema` 공유)에는 추가하지 않는다 — join
   엔드포인트에 username 관련 필드가 새어나가지 않아야 한다.
4. **identity matching·검색·lookup에는 절대 쓰지 않는다.** masked 값은
   UI 표시 전용이며, 이 값 기반의 챌린지 검색·필터·자동완성 기능은
   만들지 않는다 — username 검색·lookup API 금지 원칙(`AGENTS.md` §1
   원칙 3)은 그대로 유지된다.
5. `/t/{token}`의 "찾았다"·"찾는 중" 두 분기 모두 `displayName` 바로
   아래 masked username을 작은 회색 텍스트로 단독 표시한다("Instagram ·"
   같은 설명 접두어 없이). 과거에 생성돼 이 값이 NULL인 챌린지는 이
   영역 자체를 렌더링하지 않는다.

### 유지하는 원칙

- raw Instagram username은 어떤 테이블에도 저장하지 않는다.
- masked 값으로부터 원본 길이·정확한 문자를 유추할 수 없어야 한다
  (고정 개수 마스크).
- masked 값은 표시 전용이며 검색·lookup·매칭에 쓰지 않는다.
- join 응답 등 username과 무관한 엔드포인트에는 이 필드를 섞지 않는다.

### 재검토 조건

- masked 값만으로도 대상을 오인하는 사례가 반복되면 노출 규칙(글자 수)을
  조정한다 — 새 컬럼이나 원본 저장 방식으로 바꾸지 않는다.

### 관련 문서

- [01_DB_SCHEMA.md §4.9](../03_Technical_Specs/01_DB_SCHEMA.md) —
  `target_challenges.target_instagram_username_masked`.
- [02_API_SPECS.md §8.2](../03_Technical_Specs/02_API_SPECS.md) —
  `GET /api/challenges/{token}` 응답 확장.

### 관련 구현

- `packages/db/src/schema.ts`의 `targetChallenges.targetInstagramUsernameMasked`,
  `packages/db/migrations/0016_youthful_microchip.sql`
- `apps/web/lib/instagram-identity.ts`의 `maskInstagramUsername`
  (`apps/web/lib/instagram-identity.test.ts`)
- `apps/web/app/api/challenges/route.ts`(생성 시 계산·저장),
  `apps/web/lib/challenges.ts`의 `createChallenge`/`getChallengeByToken`
- `packages/shared/src/schemas.ts`의 `challengePublicInfoSchema`
- `apps/web/app/api/challenges/[token]/route.ts`(공개 응답에 포함)
- `apps/web/components/TargetChallengeScreen.tsx`(`TargetMaskedUsername`)

## 2026-09-16 — 로그인 제공자에 Google 추가 (카카오 단일 제공자 결정의 재검토 조건 충족)

### 상태

채택, 구현 진행.

### 문제

2026-09-13 결정 7·재검토 조건(본 문서 962행, 994행)은 로그인을 카카오
단일 제공자로 좁히는 것을 의도된 콜드 스타트 전략으로 명시했고, "해외
사용자 확보가 실제 목표가 되는 시점"을 재검토 트리거로 못박았다. 그
전까지 Google 등 다른 제공자를 추가하는 것은 이 문서 기준으로 결정
위반이었다(`docs/04_Logic_Progress/00_BACKLOG.md:441`도 동일하게
"Google 등 다른 제공자는 추가하지 않는다"를 구현 전제조건으로 명시).
이제 해외 확장이 실제 목표로 확정되어, 재검토 조건이 충족됐다.

### 결정

1. 로그인 제공자로 Google을 카카오와 함께 추가한다. 카카오 단일 제공자
   원칙(2026-09-13 결정 7)은 폐기하지 않고, "해외 확장 전까지 유지"라는
   조건이 이제 지났다고 갱신한다 — 카카오 지원 자체를 없애는 결정은
   아니다.
2. DB 스키마는 이미 provider-agnostic하다(`oauth_accounts` 테이블의
   `provider` + `provider_account_id` 복합키, `packages/db/src/schema.ts`) —
   마이그레이션 없이 `provider = "google"` 행을 추가하는 방식으로
   확장한다. 표시 이름과 로그인 식별자를 분리하는 원칙(2026-09-13 결정
   8)과 로그인 계정 ID·이메일·전화번호를 노출하지 않는 원칙은 제공자에
   관계없이 그대로 적용한다.
3. 동일 인물이 카카오와 Google 양쪽으로 각각 로그인하면 서로 다른
   participant로 취급한다(계정 병합 기능은 이번 결정 범위 밖) — 기존
   카카오 participant 식별 방식(`findOrCreateKakaoParticipant`)과 같은
   패턴으로 Google 전용 조회/생성 경로를 추가하되, 두 provider를 하나의
   participant로 합치는 로직은 만들지 않는다.

### 관련 문서

- 이 결정으로 아래 문서의 "카카오만 제공한다" 서술이 갱신 대상이 된다:
  `docs/04_Logic_Progress/00_BACKLOG.md:84`, `:441`,
  `docs/02_UI_Screens/02_INVITE_GRAPH_CONCEPT.md:23`, `:120`,
  `docs/03_Technical_Specs/03_INVITE_GRAPH_V2_SPEC.md` §4 "카카오 단일
  제공자 결정".
- 본 문서 2026-09-13 항목 결정 7·재검토 조건(962행, 994행)

## 2026-09-16 — "건너건너 이어지는 중간 사람의 정보는 공개되지 않아요" 안심 문구 (구현 완료)

### 상태

채택, 구현 완료.

### 문제

중간 연결자의 identity를 절대 노출하지 않는다는 원칙(`AGENTS.md` §1 원칙
4)은 처음부터 지키고 있었지만, 그 사실이 코드 주석에만 있었고 실제로
사용자가 참여를 결정하는 화면(`/upload`, `/t/{token}`의 "나도 연결
보태기")에는 한 번도 보인 적이 없었다. 반대로 회원가입 화면의 "길의
마지막 연결자가 되면 이 이름이 챌린지에 표시될 수 있어요"는 노출 위험을
경고하는 문구라, 균형을 맞추는 안심 문구 없이 이것만 먼저 보면 오히려
참여를 더 망설이게 만들 수 있다. "사생활이 걱정돼서 아예 연결을 보태지
않는 사람도 있을 것"이라는 가설에서 나온 결정이다.

### 결정

1. `/upload`의 두 화면(챌린지에서 진입하는 intro 화면, 기본 업로드
   화면), `/t/{token}`의 "나도 연결 보태기" 두 분기(데이터가 이미 있는
   경우/없는 경우), 그리고 홈(`/`)의 "생각보다 가까울지도 몰라요" 카드
   모두에 "건너건너 이어지는 중간 사람의 정보는 공개되지 않아요."를
   짧은 캡션으로 추가한다. 홈 카드에서는
   본문보다 확실히 작고 연한 글자로 둔다 — 이 카드의 핵심 주장("생각보다
   가까울지도 몰라요")을 방해하지 않으면서, 아직 아무것도 결정하지 않은
   첫 방문자에게도 이 원칙을 가장 먼저 보여준다. 같은 김에 홈 카드의
   본문도 "여럿이 아는 관계를 하나씩 보태면 → 아는 사이가 모이면 /
   궁금한 사람까지 이어지는 길을 찾을 수 있어요 → 건너건너 이어질 수
   있어요"로 다듬어 브랜드 표현("건너건너")과 맞춘다. 기존 "서로 팔로우하는
   사람만 연결에 사용해요." 류의 데이터-사용 안내와는 별개의 문장으로
   둔다 — 하나는 "무엇을 쓰는지", 하나는 "내 신원이 드러나는지"에 대한
   답이라 서로 다른 질문에 답한다.
2. **"중간에 있는 사람"과 "마지막 연결자"는 이 문구에서 서로 다른
   범주로 구분해 다룬다.** "중간 사람"은 target 바로 직전이 아닌 모든
   구간을 가리키고, 이 구간은 예외 없이 항상 익명이다(동의 여부와
   무관, 우회 경로 없음). target 바로 직전(마지막 연결자)은 이 문구가
   다루는 대상이 아니다 — 그 경우는 회원가입 때 이미 별도로 고지하고
   동의를 받은 사람의 표시 이름만 최대 3명까지 조건부로 보일 수 있다는
   기존 규칙을 그대로 유지한다. 두 문구는 모순이 아니라 서로 다른
   구간에 대한 서로 다른 진실을 말한다.
3. 개인정보처리방침(`/privacy`)에 같은 약속을 "2. 연결 정보의 공개"
   절로 정식 추가한다 — 화면 카피와 법적 문서가 서로 다른 말을 하는
   불일치를 만들지 않기 위해서다. 같은 절에서 Instagram 업로드 관련
   처리(맞팔만 사용, 원본 파일 미저장, 아이디는 해시로 처리)도
   처음으로 명시한다 — 실제 핵심 기능인데 방침에는 지금까지 전혀
   언급이 없던 공백이었다.

### 관련 구현

- `apps/web/components/InstagramImportFlow.tsx`
- `apps/web/components/TargetChallengeScreen.tsx`
- `apps/web/app/privacy/page.tsx`
- `apps/web/app/page.tsx`(홈 "생각보다 가까울지도 몰라요" 카드)
- `apps/web/app/globals.css`(`.landing-basis-privacy-note`)

## 2026-09-15 — target 본인의 자기 챌린지 참여로 인한 거짓 "찾았다" 방지 (구현 완료)

### 상태

채택, 구현 완료.

### 문제

target이 실제로 참여자가 되면(자기 Instagram을 연동해서 그래프 노드가 됨)
`computeChallengeReachability`는 target 기준 BFS로 `distances`를 계산하고,
그 챌린지의 start-set(`challenge_participants`) 각각의 거리 중 최솟값을
찾는다. 그런데 target 본인이 궁금해서 자기 챌린지에 "나도 연결 보태기"를
눌러 스스로 start-set에 들어가면, BFS 정의상 `distances.get(target) === 0`
이라 이 0이 그대로 최단거리로 잡힌다. 실제로는 아무도 진짜 경로를 찾지
않았는데 화면에는 "바로 아는 사이! 찾았다"가 뜬다 — 거짓 양성이다.

(참고: "target의 친구가 참여했는데 나는 안 이어져 있어도 챌린지가
`found`로 뜨는 것"은 이것과 다른 얘기이고 버그가 아니다 — 협업형 챌린지의
정의 자체가 "참여자 전체 중 최단거리 1명 기준"이다. 이번 항목은 오직
target 본인이 자기 자신을 거리 0으로 만드는 경우만 다룬다.)

### 결정

`computeChallengeReachability`가 target 기준 최단거리를 찾을 때, target
자신의 participant id는 start-set 후보에서 제외한다
(`apps/web/lib/graph-service.ts`의 `minDistanceFrom`에 `excludeId` 추가).
target을 거쳐 가는 **다른** 참여자의 실제 경로는 그대로 인정한다 — target
자신의 그래프상 edge를 지우는 게 아니라, "target → target 자신"이라는
자기 자신에 대한 트리비얼한 0만 무시한다. 같은 함수를 재사용하는
`computeViewerChallengeDistance`(뷰어 개인 거리)에도 자동으로 적용돼서,
target 본인이 자기 챌린지를 열어봐도 스스로에게 "0다리"라는 무의미한
숫자를 보여주지 않는다.

target이 아직 참여자가 아닌 경우(external leaf 후보 분기)는 애초에
target 자신이 그래프 노드가 아니므로 이 문제가 생기지 않는다 — 이 수정은
target이 참여자가 된 경우에만 해당한다.

### 관련 구현

- `apps/web/lib/graph-service.ts`(`computeChallengeReachability`,
  `minDistanceFrom`)

## 2026-09-15 — 홈 공개 챌린지 목록, 그리고 global start-set 제안 기각 (구현 완료)

### 상태

채택, 구현 완료. 같은 날 검토했던 "global start-set" 변경은 **기각**.

### 문제

1. 홈(화면 01)에 처음 온 사람은 "누구를 찾을지" 직접 떠올려서 `/create`에
   입력해야만 서비스를 경험할 수 있다. 남들이 이미 찾고 있는 대상을 눌러
   바로 참여해볼 수 있는 입구가 없었다.
2. 동시에 "챌린지 progress를 challenge별 start-set이 아니라 global trusted
   graph 전체(= edge를 하나 이상 가진 participant 전원) 기준으로 계산하자"는
   제안이 나왔다. 관계 데이터가 항상 global이라는 사실(이미 그렇다)과
   start-set이 challenge별이라는 사실이 섞여 보인 데서 나온 제안이다.

### 결정

1. **start-set은 계속 challenge별(`challenge_participants`)로 둔다 — global
   start-set 제안은 기각한다.** start-set을 "edge를 하나 이상 가진
   participant 전원"으로 두면 최단거리가 **항상 1로 붕괴**하기 때문이다:
   target이 그래프에 붙어 있다는 것은 곧 target과 직접 연결된 노드가
   존재한다는 뜻이고, 그 노드는 정의상 edge를 가졌으므로 그 자신이
   start-set 멤버가 된다(external Instagram target의 맞팔 leaf 후보도
   마찬가지로 0 + 1 = 1). 그러면 `found`는 "누군가 target과 직접 아는
   사이인가"라는 이진 판정이 되고, "N다리"라는 제품의 핵심 개념과
   `distance-copy`·마지막 연결자 fan-out이 전부 의미를 잃는다.
2. **관계 데이터(edge)는 지금도, 앞으로도 global이다.** 어느 챌린지
   화면에서 보탰든 trusted edge는 전역 그래프(`getAllEdges()`)에 들어가고,
   탐색은 그 전역 그래프 위에서 일어난다 — 중간 노드가 그 챌린지에
   참여했을 필요는 없다. 따라서 A가 부승관 챌린지에서 보탠 연결이
   장원영 챌린지 경로의 중간 edge로 쓰일 수 있다. 이 부분은 이미 구현돼
   있어 코드 변경이 없다. 최종 구조는 **global trusted graph +
   challenge별 start-set + challenge별 target**이다.
3. **홈에 "이 사람까지 진짜 이어질까?" 공개 챌린지 섹션을 추가한다.**
   보조 카피는 "아는 사이가 모여 건너건너 이어져요.". 항목은 이름 한 줄 +
   상태 한 줄이고, 상태는 두 가지뿐이다 — `{participantCount}명 참여 ·
   찾는 중` / `{N}다리 발견`. "닿는 길", "연결망", "네트워크", "경로 탐색"
   같은 표현은 목록 UI에서 쓰지 않는다. 항목 전체를 누르면 기존
   `/t/{token}`으로 가고, 별도 참여 화면은 만들지 않는다.
   **진행 중인 챌린지 목록을 볼 수 있는 곳은 `/challenges` 한 곳뿐이다** —
   홈은 목록을 직접 그리지 않고, 같은 제목·보조 카피와 함께 "진행 중인
   챌린지 보기 →" 버튼만 둔다. 목록이 여러 화면에 흩어지면 홈이
   대시보드처럼 보이고 각 화면의 목적이 흐려지기 때문이다. 공개된 챌린지가
   하나도 없으면 홈의 이 섹션은 아예 그리지 않는다(빈 화면으로 보내는
   버튼을 만들지 않는다).
4. **모든 user-created 챌린지를 자동 공개하지 않는다.** `target_challenges.is_public`
   (신규 컬럼, 기본값 false)을 운영자가 직접 켠 챌린지만 노출한다.
   사용자용 공개/비공개 설정 UI는 만들지 않는다 — 일반인 대상 챌린지가
   의도치 않게 공개 디렉터리에 올라갈 경로 자체를 코드에 두지 않기 위해서다.
5. **목록을 노출하는 공개 API 라우트를 만들지 않는다.** 홈과
   `/challenges`의 서버 컴포넌트가 DB를 직접 읽어 렌더링한다.
   검색·필터·카테고리·랭킹·무한스크롤·인기 검색어·target 자동완성은
   만들지 않는다 — `/challenges`는 "공개로 지정된 챌린지를 한 화면에 쭉
   보여주는" 것 이상을 하지 않는다. cookies/headers를 쓰지 않아 기본값으로
   두면 빌드 시점에 정적으로 굳어버리므로 `dynamic = "force-dynamic"`을
   명시한다. 운영자만 공개를 켤 수 있으므로 이
   목록이 통제 없이 커지지 않는다.
6. **found 챌린지도 목록에서 빼지 않는다.** 전역 그래프에 새 관계가
   추가되면 더 짧은 거리나 새로운 마지막 연결자가 나올 수 있으므로,
   길을 한 번 찾았다고 챌린지가 끝나지 않는다.
7. **`participantCount`는 실제 start-set 크기다.** `challenge_participants`
   행 수 그대로이고, 그 사람들이 곧 그 챌린지 탐색의 시작점이다 —
   "312명 참여"는 장식용 숫자가 아니다.
8. **`/create`에는 공개 챌린지 목록을 보여주지 않는다.** 자기 챌린지를
   만드는 화면에 남의 챌린지를 섞으면 화면의 목적이 흐려진다. 목록을
   보여주는 화면은 `/challenges` 하나뿐이다.
9. **`/challenges` 진입점은 `BrandHeader` 우측 끝에 상시로 둔다**
   ("챌린지 구경"). 홈 랜딩에만 두면 기존 사용자가 발견하지 못한다.
   `home`("처음으로")이 이미 우측을 쓰는 화면과 `/challenges` 자신에서는
   생략한다.
10. **홈(`/`)에서 로그인+표시 이름을 마친 세션을 `/create`로 보내던
    리다이렉트를 없앴다.** 헤더 로고가 항상 `/`를 가리키는데 `/`에 머물 수
    없어서 답답하고, 랜딩에만 있는 것들(공개 챌린지 입구,
    개인정보처리방침)에 기존 사용자가 도달할 방법이 사라지는 문제가
    있었다. 대신 세션 상태에 따라 메인 CTA의 목적지만 바꾼다 — 이미
    준비된 사용자는 `/login`을 거치지 않고 곧장 `/create`로 간다.
11. **`/t/{token}`에 "나는 몇 다리인지"(`viewerDistance`)를 함께 보여준다.**
    챌린지 전체의 진행 상황("우리가 길을 찾았는가", start-set 기준)과 뷰어
    개인의 거리는 서로 다른 질문이고 둘 다 의미가 있다 — 이 제품의 원래
    후킹("혹시 나도 유명인이랑 건너건너 아는 사이일까?")에 답하는 건 후자다.
    별도 엔드포인트를 만들지 않고 기존 공개 조회 응답에 필드 하나로 싣는다.
    로그인한 뷰어에게만 채우고, 길이 없거나 비로그인이면 null이라 화면에
    아무것도 그리지 않는다 — "당신은 아직 이어지지 않았어요" 같은 문구는
    쓰지 않는다(실패처럼 읽히고, 다음 행동은 어차피 바로 아래 CTA가 안내한다).
12. **공유 링크는 챌린지 링크(`/t/{token}`) 하나로 통일한다.** 이 제품이
    확인하고 싶은 건 "지인인지"가 아니라 "궁금한 사람까지 이어지는지"이므로,
    `/result`에서 지인 확인 링크(`/connect`)와 거리 확인 공유 링크(`/r`)를
    만드는 바텀시트를 없앴다. 두 화면과 API는 삭제하지 않았다 — 이미 링크를
    받은 사람은 그대로 동작한다. `/result`의 두 번째 행동은 `/create`로 보낸다.
13. **`/me`(내 챌린지)를 만든다.** 만든 뒤 `/t/{token}`을 벗어나면 토큰을
    다시 찾을 방법이 없었고, 참여한 챌린지의 진행 상황도 다시 볼 수 없었으며,
    `/result`는 메인 플로우에 진입점이 없어 고아 상태였다. 헤더 우측 끝
    "내 챌린지"가 어느 화면에서나 이 화면으로 돌아오는 길이다.
14. **로그인 후 기본 목적지를 홈(`/`)으로 바꾼다.** 기존에는 `/result`와
    `/connect`로 흩어졌다. `/me`가 returnTo 허용목록에 빠져 있어 로그아웃
    상태에서 "내 챌린지"를 누르면 로그인 뒤 엉뚱한 화면으로 가던 버그도
    함께 고쳤다 — 로그인을 요구하는 화면을 새로 만들면 `normalizeReturnTo`의
    허용목록에 반드시 추가한다.
15. **사용자용 공개/비공개 설정 UI는 이번에도 만들지 않는다**(재확인,
    2026-09-15). 챌린지 대상은 유명인으로 한정되지 않고 누구든 될 수
    있으므로, 만들 때 켤 수 있는 체크박스 하나만 있어도 동의한 적 없는
    일반인의 이름이 발견 화면에 올라간다. 목록이 비어 보이는 문제는
    운영자가 공개 대상을 직접 켜서 해결한다.

### 측정(GA4 커스텀 이벤트)

페이지뷰·체류·이탈은 `layout.tsx`의 gtag 기본 설정이 이미 잡는다. 공개
챌린지 발견 퍼널은 그것만으로 끊기므로(예: `/t/{token}` 페이지뷰만으로는
공개 목록에서 왔는지 공유 링크로 왔는지 알 수 없다) 아래 이벤트를 추가했다.

| 이벤트 | 시점 | 파라미터 |
| :-- | :-- | :-- |
| `challenge_list_open` | `/challenges`로 진입 | `source`: `home` / `my_page` |
| `challenge_open` | 목록에서 챌린지 항목 클릭 | `source`: `list` |
| `my_page_open` | 헤더 "마이페이지" 클릭 | — |
| `challenge_contribute_click` | "나도 연결 보태기"/"아는 사람 더 가져오기" 클릭 | `source`: `challenge` / `rejoin` |
| `challenge_share` | 챌린지 공유/복사 **완료** | `status`: `searching` / `found` |

`challenge_contribute_click`이 따로 필요한 이유는 기존 `challenge_join`이
업로드를 **끝냈을 때만** 찍히기 때문이다 — 버튼을 누르고 `/upload`에서
이탈한 사람이 그 사이에 통째로 사라진다. `challenge_share`는 공유 시트를
취소하면 보내지 않는다("눌렀다"가 아니라 "실제로 공유까지 갔다"만 센다).

식별 정보는 어떤 파라미터에도 넣지 않는다 — 챌린지 토큰조차 보내지 않고,
어느 화면에서 눌렀는지(`source`)까지만 보낸다. 서버 컴포넌트 안에서도
클릭을 집계할 수 있도록 얇은 클라이언트 래퍼(`TrackedLink`)를 하나만 두고,
각 화면을 클라이언트 컴포넌트로 바꾸지 않는다.

### 챌린지별 공유 횟수는 GA가 아니라 DB에 쌓는다(2026-09-15 추가 결정)

"어느 챌린지가 몇 번 공유됐는지"를 알고 싶다는 요청에서 시작했다. GA4의
`challenge_share`는 위 표대로 챌린지 식별자를 전혀 담지 않으므로 전체
합산만 알 수 있고 챌린지별로는 구분할 수 없다 — 의도적으로 그렇게
설계했으니, 이걸 깨고 토큰이나 `displayName`을 이벤트 파라미터에 실어
보내는 방향은 채택하지 않았다. 비공개 챌린지의 `display_name`은 일반인
이름일 수 있고, 그러면 그 이름이 구글(GA) 서버로 그대로 넘어간다.

대신 `target_challenges.share_count`(신규 컬럼)를 두고, 공유가 실제로
완료됐을 때(`POST /api/challenges/{token}/share`, 로그인 불필요) 서버에서
1 증가시킨다. **운영자 전용 지표다** — `challengePublicResultSchema`를
비롯해 어떤 공개 API 응답에도 이 값을 싣지 않는다. 화면에 "12회 공유됨"
같은 걸 보여주려는 게 아니라, 운영자가 SQL로 직접 조회해서만 보는
용도이기 때문이다(`SELECT display_name, share_count FROM
target_challenges ORDER BY share_count DESC;`). 사용자용 조회 API나 관리자
대시보드는 만들지 않았다 — `is_public` 토글과 같은 운영 패턴(직접 SQL)을
그대로 따른다.

### 노출 범위(추가로 공개되는 개인정보 없음)

공개 목록이 내보내는 값은 이미 `/t/{token}` 공유 링크가 보여주는 것과 정확히
같다 — 챌린지 토큰, 운영자가 공개로 지정한 대상 이름, 참여자 수, status,
distance. participantId·중간 경로 identity·동의 없는 displayName·raw
Instagram username·Instagram 해시·내부 그래프 노드 id·전체 shortest path는
목록에도, 그 어떤 응답에도 포함되지 않는다.

### 성능

공개 목록(최대 5개)의 progress는 요청 시점에 계산한다.
`computeChallengeProgressBatch`가 전역 edge 조회와 `buildGraph`를 **한 번만**
수행하고 그래프를 재사용하며, 챌린지마다 남는 비용은 start-set 조회 한 번과
target 기준 BFS 한 번뿐이다(시작점이 몇 명이든 BFS는 target 쪽에서 한 번만
돈다). MVP 규모에서 충분하므로 progress 캐시나 백그라운드 잡은 도입하지
않는다 — 캐시가 없어서 누군가 연결을 보태면 다음 방문부터 바로 반영된다.

### 재검토 조건

- `/challenges`가 한 화면에 담기 어려울 만큼 길어지면 그때 페이지네이션을
  검토한다(무한스크롤은 만들지 않는다).
- 공개 목록의 progress 계산이 홈 응답 시간에 드러나기 시작하면 그때
  캐시를 도입한다.
- 사용자가 직접 자기 챌린지를 공개하고 싶다는 요구가 실제로 나오면,
  일반인 대상 노출 위험을 다시 검토한 뒤에만 설정 UI를 만든다.

### 관련 구현

- `apps/web/components/PublicChallengeList.tsx`
- `apps/web/app/challenges/page.tsx`
- `apps/web/app/page.tsx`
- `apps/web/components/Brand.tsx` (`BrandHeader`의 `explore`)
- `apps/web/lib/challenges.ts` (`listPublicChallenges`)
- `apps/web/lib/graph-service.ts` (`computeChallengeProgressBatch`)
- `apps/web/lib/distance-copy.ts` (`formatChallengeListStatus`)
- `packages/db/src/schema.ts` (`target_challenges.is_public`)
- `packages/db/migrations/0014_loose_adam_destine.sql`

## 2026-09-15 — 마지막 연결자 닉네임 조건부 공개 (구현 완료)

### 상태

채택, 구현 완료.

### 결정

1. **found 상태에서 target 바로 직전(1홉) participant("마지막 연결자")는
   조건부로 닉네임을 공개할 수 있다.** 중간(2홉 이상) participant의
   identity는 여전히 절대 공개하지 않는다 — 이 원칙은 바뀌지 않았다.
2. **동일 minimum distance를 만드는 마지막 연결자가 여럿이면 전부
   센다.** 한 명을 임의로 고르지 않는다. target이 실제 participant면
   `getAllEdges()` 기반 BFS-DAG 역전파로, target이 아직 participant가
   아니면(external Instagram leaf) minimum distance를 달성하는 leaf
   candidate 전부를 대상으로 계산한다(`apps/web/lib/graph-service.ts`의
   `findLastConnectors`/`computeChallengeReachability`). 동일 participant가
   여러 shortest path에 걸쳐 있어도 중복 없이 한 번만 센다.
3. **닉네임 공개는 사전 동의가 있는 participant에 한한다.**
   `participants.publicConnectorNameConsentAt`(신규 컬럼) — 이름을
   처음 설정하는 순간에만 채워진다(화면 02가 "길의 마지막 연결자가
   되면 이 이름이 챌린지에 표시될 수 있어요"라는 고지를 보여준 뒤의
   제출이 곧 동의). **이 기능 도입 전에 이미 이름을 설정한 기존
   participant는 이 문구를 본 적이 없으므로 값이 계속 NULL로 남고,
   소급 공개되지 않는다.** 기존 사용자를 위한 별도 재동의 화면은 이번
   범위에 넣지 않는다 — 필요해지면 추후 검토.
4. **동의 여부와 무관하게 "마지막 연결자 수"는 실제 그래프 계산값
   그대로 보여준다.** 닉네임 공개 여부가 챌린지 결과 자체를 바꾸지
   않는다. 동의 안 한 사람도 숫자에는 포함되고, 이름만 "익명"으로
   빠진다.
5. **공개 이름은 최대 3명까지만 노출한다**(390px 화면 기준). 나머지는
   "외 N명"으로 뭉뚱그린다 — 처음에는 "공개했지만 안 보이는 사람"과
   "애초에 비공개인 사람"을 구분해서 보여줬는데(예: "민지 · 수연 외
   공개 1명 · 익명 1명"), 실사용 확인 결과 한 화면에 정보가 너무 많아
   바로 이해되지 않아서 그냥 "민지 · 수연 외 2명"으로 단순화했다
   (`apps/web/lib/last-connector-copy.ts`) — 구분 정보 자체는 거짓이
   아니었지만 가독성이 우선이라고 판단했다.
6. **"OO가 target의 실제 지인이다" 같은 단정적 표현은 쓰지 않는다.**
   confirmed acquaintance와 Instagram mutual이 같은 trusted graph에
   함께 있으므로, 어느 쪽 관계인지 구분하지 않고 중립적으로 "연결"이라고만
   표현한다.
7. **public API는 participantId, 비동의 displayName, 전체 shortest
   path, intermediate identity, Instagram 원문/해시, 내부 그래프
   식별자 중 무엇도 내려보내지 않는다.** `GET /api/challenges/{token}`
   응답은 `lastConnectorCount`(그래프 계산값 그대로) /
   `consentedLastConnectorCount`(동의한 사람 수, API에는 남겨두되 UI는
   더 이상 쓰지 않음) / `visibleLastConnectorNames`(동의 + 상한 3명
   필터링 끝난 이름만)만 추가로 담는다.

### 유지하는 원칙

- 중간(2홉 이상) participant identity는 여전히 절대 공개하지 않는다.
- 동의 없는 participant의 displayName은 어떤 응답에도 나타나지 않는다.
- 기존 participant는 소급 공개되지 않는다(옵트인 없이는 항상 익명).
- 관계를 "실제 지인"이라고 과장하지 않는다.

### 재검토 조건

- 기존 사용자가 나중에 공개에 동의하고 싶어 하는 수요가 확인되면,
  현재 온보딩/라우팅 구조에서 가장 간단한 재동의 UX(예: `/result`에
  설정 링크 추가)를 검토한다 — 지금은 이름 편집 화면 자체가 없어서
  범위가 커진다.
- 상한 3명이 너무 적다/많다는 피드백이 쌓이면 숫자만 조정한다.

### 관련 문서

- [01_DB_SCHEMA.md §2](../03_Technical_Specs/01_DB_SCHEMA.md) —
  `participants.public_connector_name_consent_at`.
- [02_API_SPECS.md §8.2](../03_Technical_Specs/02_API_SPECS.md) —
  `GET /api/challenges/{token}` 응답 확장.

### 관련 구현

- `packages/db/src/schema.ts`의 `participants.publicConnectorNameConsentAt`,
  `packages/db/migrations/0013_true_ogun.sql`
- `apps/web/lib/participants.ts`의 `setDisplayName`(최초 설정 시에만
  동의 기록), `getConsentedDisplayNames`
- `apps/web/lib/graph-service.ts`의 `findLastConnectors`,
  `computeChallengeReachability`, `computeChallengePublicResult`
- `packages/shared/src/schemas.ts`의 `challengePublicResultSchema`
- `apps/web/lib/last-connector-copy.ts`(`formatLastConnectors`)
- `apps/web/components/TargetChallengeScreen.tsx`(found 화면에 표시),
  `apps/web/components/LoginScreen.tsx`(동의 고지 문구)
- `apps/web/app/privacy/page.tsx`(일반적인 수준의 고지 문구 추가)

## 2026-09-15 — 협업형 챌린지: 개인 Path Check가 아니라 "우리가 함께 찾는 길"로 최종 확정 (구현 완료, 아래 두 항목을 대체)

### 상태

채택, 구현 완료. 바로 아래 두 항목("타겟 챌린지 결과 화면", "Path Check를 공유형
'타겟 챌린지'로 확장")이 설계했던 **뷰어 개인 기준** 모델을 이 항목이 대체한다 —
그 두 항목의 "타겟 챌린지를 만든다"는 큰 방향(사용자가 직접 대상을 지정, opaque
token 공유, 존재 여부 비노출)은 그대로 유지하지만, 결과가 "나는 대상까지 N다리"가
아니라 "우리가 모은 연결에서 대상까지 가는 길을 찾았는가"로 바뀐다.

### 문제

바로 아래 항목까지의 설계는 `/t/{token}`을 열면 그 사람이 로그인해서 "자기 기준"
Path Check를 실행하는 화면이었다. 이 모델은 두 가지가 아쉬웠다: (1) 한 사람이
확인하고 끝나는 1회성 조회라 "여러 사람이 함께 참여해서 점점 더 가까워진다"는
바이럴 루프가 생기지 않는다. (2) "나는 이 사람까지 N다리"라는 결과가 각 조회자마다
따로 계산되므로, 챌린지라는 단어가 뜻하는 "공동의 목표"가 실제로는 없다.

### 결정

1. **`/t/{token}`은 챌린지 전체의 공동 진행 상황을 보여준다.** 뷰어가 누구인지와
   무관하게, 이 챌린지에 참여한 사람들(start-set) 전체를 놓고 대상까지 가는 최단
   경로를 발견했는지 계산한다. "아직 찾는 중"과 "N다리의 길 발견" 두 상태뿐이다.
2. **참여(participation)는 page view가 아니라 명시적 행동이다.** `/t/{token}`을
   열어보는 것만으로는 아무 일도 일어나지 않는다 — "나도 연결 보태기" 버튼을 눌러야
   `challenge_participants`(신규 테이블, `challengeId`+`participantId`
   UNIQUE)에 행이 생긴다. 이미 갖고 있는 confirmed acquaintance/Instagram
   mutual 관계 전체를 그 순간부터 이 챌린지의 시작점으로 써도 된다는 멤버십일
   뿐, 새 edge를 만들지 않는다.
3. **traversal은 여전히 전역 trusted graph 전체를 쓴다.** start-set에 없는 중간
   노드가 이 챌린지에 참여했을 필요는 없다 — 이미 검증된 관계(confirmed
   acquaintance + Instagram mutual, `getAllEdges()`)를 인위적으로 제한하지
   않는다. 챌린지 생성자는 `POST /api/challenges` 트랜잭션 안에서 자동으로 첫
   참여자가 된다.
4. **edge 판정 규칙은 절대 느슨해지지 않는다.** "저 이 사람 알아요" 자기 신고,
   일방적 팔로우만으로 edge 인정, 대상 본인에게 가입/확인을 요구하는 구조는
   추가하지 않는다. 톱 연예인처럼 일반 참여자와 맞팔이 거의 없는 대상은 실제로
   길을 못 찾을 수 있고, 인플루언서·지역 유명인처럼 실제 교류가 있는 대상은 더
   쉽게 발견될 수 있다 — 이 난이도 차이 자체가 챌린지의 재미이지 버그가 아니다.
5. **target을 "연예인"으로 한정하지 않는다.** 제품 카피·데이터 모델 모두 "궁금한
   사람"을 기준으로 하고, 유명인 사전 DB를 두지 않는다. `target_challenges`
   스키마는 이미 이렇게 설계돼 있었다(주석의 "예: 연예인"은 예시일 뿐 제약이
   아니었다) — 이번 결정으로 카피/UX 차원에서도 명시적으로 확정한다.
6. **계산 방식 — target/leaf 쪽에서 BFS, start-set은 조회만.** `bfsDistances`
   (single-source, `packages/graph` 변경 없음)를 target participant(또는
   external leaf 후보, 보통 1~2명) 쪽에서 한 번(또는 후보 수만큼) 돌리고,
   start-set 참여자들의 거리를 조회해 최솟값을 취한다 — 무방향 그래프라 어느
   방향에서 BFS를 돌려도 결과는 같고, target/leaf 쪽 수가 보통 start-set보다
   적으므로 이 방향이 항상 더 싸다. start-set마다 개별 BFS를 돌리는 multi-source
   BFS를 새로 구현하지 않는다.
7. **결과는 저장하지 않고 매 요청마다 재계산한다.** 새 participant가 참여하거나
   새 trusted edge가 생기면 다음 조회부터 자동으로 반영된다(더 짧은 경로가
   나오면 자동 갱신) — 무효화 로직이 필요 없다. 기존 `/api/me/result`,
   `/api/r/{token}/result`와 같은 패턴이다.
8. **공개 결과 화면의 path identity는 전부 익명화한다 — 시작점 포함.** `/r`의
   "뷰어의 direct 상대는 실명" 규칙(`referralPathNodeSchema`)보다 보수적이다 —
   챌린지 결과는 불특정 다수가 보는 공개 공유 surface이기 때문이다. 서버는
   `distance` 정수 하나만 내려준다(`challengeProgressSchema`) — 개별 노드
   id/이름 배열 자체를 클라이언트로 보내지 않는다. 클라이언트(`ChallengePathStrip`)는
   그 숫자만으로 "우리 ─ ○ ─ ○ ─ ○ ─ {target}" 형태를 그린다. 압축 규칙: 중간자
   3명 이하는 전부 개별 원, 4명 이상이면 "시작 직후 1명 + 압축 칩(+N) + target
   직전 1명"만 개별로 남긴다 — target 직전 노드는 경로가 아무리 길어도 압축
   칩에 흡수되지 않는다(경로의 구조 자체는 identity 없이도 드러나야 한다).
9. **"아직 못 찾음"은 실패 화면이 아니다.** 카피는 항상 "아직 찾고 있어요 +
   사람들이 연결을 보태면 새로운 길이 발견될 수도 있어요" 톤을 유지한다 —
   대상에 따라 영영 발견되지 않을 수도 있다는 것을 정상적인 챌린지 상태로
   취급한다.
10. **개인 뷰어 기준 엔드포인트(`POST /api/challenges/{token}/check`,
    `challengeResultSchema`)는 폐기한다.** 설계만 있었고 구현되지 않았다 —
    `challengeProgressSchema`(`status: "searching"|"found"`, `distance`)로
    대체한다.
11. **동일 target으로는 챌린지를 중복 생성하지 않는다(2026-09-15 추가
    결정).** 판정 기준은 `displayName`이 아니라 정규화된 username의
    해시(`target_instagram_username_hash`)다 — `target_challenges`에 이
    컬럼 UNIQUE 제약을 추가했다. 이미 같은 target을 가리키는 챌린지가
    있으면 `POST /api/challenges`가 `status: "duplicate"`(기존 `token`,
    기존 `displayName`)를 돌려준다 — **호출자를 조용히 자동 합류시키지
    않는다.** 클라이언트가 "이미 이 사람을 찾고 있는 챌린지가 있어요"
    화면을 먼저 보여주고, 사용자가 "챌린지에 합류하기"를 명시적으로 눌러야
    `POST /api/challenges/{token}/join`이 호출된다. displayName은 최초
    생성 시점 값을 그대로 유지한다 — 이번에 제출한 값은 버려진다. 이번
    MVP에서는 "새 챌린지 만들기" 대안을 제공하지 않는다 — 같은 target에
    대한 참여가 여러 챌린지로 쪼개지는 것을 원천적으로 막는다.

### 유지하는 원칙

- 원본 ZIP·followers 전체 목록은 서버로 전송하지 않는다.
- 평문 username은 저장하지 않는다.
- 대상의 존재 여부·가입 여부·challenge start-set 참여자 목록은 어떤 응답에도
  노출하지 않는다.
- 사람 검색 디렉터리·자동완성·prefix 검색·challenge 전체 목록 API는 만들지 않는다.
- 타겟 본인 인증(이 계정이 실제로 그 사람 소유인지)은 이번 범위에서 다루지
  않는다 — `displayName`은 검증된 인물명이 아니라는 전제를 유지한다.

### 재검토 조건

- rate limit(`02_API_SPECS.md` §8.6, 챌린지 생성 분당 5회/시간당 30회)은
  구현 완료(`apps/web/lib/rate-limit.ts`, 2026-09-15). 알려진 한계(멀티
  인스턴스 배포 시 인스턴스마다 메모리 분리)는 그대로 남아 있다 — 실제
  배포 환경이 멀티 인스턴스로 확정되거나 대량 스캔이 관찰되면 영속
  카운터로 전환한다.
- 참여 현황("127명이 함께 연결을 보탰어요" 같은 집계) 표시는 여전히 이번
  범위에 없다 — `challenge_participants` 테이블이 이미 존재하므로, 필요해지면
  `SELECT COUNT(*)`만으로 바로 가능하다(추가 스키마 불필요).
- `/invite/{token}`(지인 링크 확인)을 챌린지 맥락에서 열었을 때 원래 챌린지로
  복귀시키는 것은 이번 범위에서 다루지 않는다 — acquaintance link 하나가 여러
  챌린지에서 재사용될 수 있어 토큰 하나에 "어느 챌린지에서 왔는지"를 안전하게
  같이 실어 보낼 표준 자리가 없다(중첩 `returnTo` 검증 규칙이 필요해진다). `/connect`,
  `/upload`는 `returnTo`로 이미 복귀를 지원한다.

### 관련 문서

- [AGENTS.md](../../AGENTS.md) §0, §1 원칙 3 — 이번 결정 반영.
- [01_DB_SCHEMA.md §4.11](../03_Technical_Specs/01_DB_SCHEMA.md) — `challenge_participants` 스키마.
- [02_API_SPECS.md §8](../03_Technical_Specs/02_API_SPECS.md) — 구현된 3개 엔드포인트 계약으로 재작성.

### 관련 구현

- `packages/db/src/schema.ts`의 `challengeParticipants`,
  `packages/db/migrations/0011_oval_invaders.sql`
- `apps/web/lib/challenges.ts`(`joinChallenge`, `getChallengeParticipantIds`,
  생성자 auto-join을 포함한 `createChallenge`)
- `apps/web/lib/graph-service.ts`의 `computeChallengeProgress`
- `apps/web/app/api/challenges/route.ts`, `.../[token]/route.ts`,
  `.../[token]/join/route.ts`
- `packages/shared/src/schemas.ts`의 `challengeProgressSchema`
- `apps/web/app/create/`, `apps/web/app/t/[token]/`,
  `apps/web/components/CreateChallengeScreen.tsx`,
  `apps/web/components/TargetChallengeScreen.tsx`,
  `apps/web/components/ChallengePathStrip.tsx`
- `apps/web/lib/return-to.ts`(`/t/{token}`, `/create` allowlist 추가),
  `apps/web/app/upload/page.tsx`·`InstagramImportFlow.tsx`·`upload/guide/*`
  (`returnTo` passthrough), `apps/web/app/page.tsx`(홈 CTA → `/create`)
- `apps/web/lib/rate-limit.ts`(챌린지 생성 rate limit, §8.6)
- `packages/db/src/schema.ts`의 `targetChallenges.targetHashUnique`,
  `packages/db/migrations/0012_married_slipstream.sql`(UNIQUE 제약 추가)
- `apps/web/lib/challenges.ts`의 `createChallenge`(중복 감지),
  `packages/shared/src/schemas.ts`의 `createChallengeResultSchema`,
  `apps/web/components/CreateChallengeScreen.tsx`(중복 화면)

## 2026-09-15 — 타겟 챌린지 결과 화면: 전체 그래프 대신 "거리 숫자 + 압축 path" 중심 UX (대체됨 — 위 "협업형 챌린지" 항목이 최종 결정)

### 상태

채택. 화면 구조·카피 설계 확정, 구현 전(`/t/{token}` 자체가 아직 코드에
없다 — §8 API 계약도 미구현).

### 문제

`/result`가 이미 참여자 중심 미니 그래프(`MiniConnectionGraph`)를 쓰고
있어서, `/t/{token}`도 같은 방식으로 "전체 그래프"를 보여주고 싶은 유혹이
있다. 하지만 두 화면의 목적이 다르다: `/result`는 "내가 지금 어디서
출발하는지"를 보여주는 자기중심 지도이고, `/t/{token}`은 "이 사람 한
명까지 몇 다리인지"라는 단일 결과를 보여주는 화면이다. 그래프가 커지면
(수십~수백 노드) `/t/{token}`에 전체 그래프를 그리는 건 모바일에서 복잡하고,
"네트워크 분석 서비스"처럼 보이고, 중간 노드가 많아질수록 개인정보 노출
표면도 넓어지고, 무엇보다 챌린지의 핵심("몇 다리인가")이 그래프에 묻힌다.

### 결정

1. **`/t/{token}`은 전체 그래프를 시각화하지 않는다.** 그래프(`getAllEdges()`
   + `packages/graph`)는 서버에서 거리를 "계산"하는 용도로만 쓰고, 클라이언트에는
   ①대상 ②나와 대상 사이의 거리 ③(있다면) 아주 단순화된 path만 내려준다.
   `MiniConnectionGraph`나 그와 유사한 force-layout/전체 노드 시각화를
   `/t/{token}`에 새로 만들지 않는다 — D3·Three.js 등 그래프 라이브러리도
   추가하지 않는다.
2. **"N다리" 숫자가 화면의 시각적 hero다.** 결과 화면에서 가장 크고 먼저
   보이는 요소는 거리 숫자이지 path 그림이 아니다. path는 숫자를 뒷받침하는
   보조 요소로, 화면 아래쪽에 작게 둔다.
3. **path는 필요할 때만, 항상 가로 한 줄로 보여준다.** 세로 확장·zoom/pan·
   가로 스크롤 UI를 만들지 않는다 — 390px 안에 항상 한 줄로 들어와야 한다.
   짧은 경로(중간자 3명 이하)는 전부 그대로 보여준다. 그보다 길면(4명
   이상) 압축한다: **앞 2명 + "+N" 칩(나머지 수) + 마지막 1명**만 개별
   노드로 그리고, 그 사이는 전부 하나의 압축 칩으로 뭉갠다 — 두 끝(나,
   대상)은 절대 압축하지 않는다. 예:
   - 중간자 3명 이하: `나 ─ ○ ─ ● ─ ○ ─ {대상}`(전부 표시)
   - 중간자 4명 이상: `나 ─ ○ ─ ● ─ +N ─ ○ ─ {대상}`(가운데 뭉침)
   기존 `/r`이 쓰는 `ConnectionPath.tsx`(여러 줄로 감싸는 방식)는 건드리지
   않는다 — 이 압축 규칙은 `/t/{token}` 전용 새 컴포넌트로 구현한다(가칭
   `ChallengePathStrip`). 마스킹 규칙은 기존과 동일하게 유지한다: 나=실명,
   대상=챌린지 `displayName`, 뷰어의 direct 상대=실명 가능, 그 외 중간자는
   전부 익명 원(○) — 압축 칩 안에 뭉친 사람들은 애초에 개별 식별자 자체를
   클라이언트로 내려보내지 않는다(추가 익명화 효과).
4. **참여 현황(집계 숫자)은 이번 라운드에 넣지 않는다.** "127명이
   확인했어요" 같은 문구는 매력적이지만, 지금 스키마(`target_challenges`
   단독)로는 계산할 방법이 없다 — 누가 언제 이 챌린지를 확인했는지 기록하는
   행이 어디에도 없다. 존재하지 않는 숫자를 화면에 가짜로 채우지 않는다
   (§ 아래 "스키마/구현 갭" 참고). "현재 발견된 가장 가까운 결과" 같은
   좀 더 민감한 집계는 이번 라운드에 아예 설계하지 않는다 — 특정
   participant의 identity를 간접적으로라도 좁혀낼 수 있는지 별도 검토가
   필요하다.
5. **`/result`와 `/t/{token}`의 시각적 역할을 분리한다.** `/result` =
   "내 연결의 출발점"(기존 미니 그래프 유지, 이번 결정과 무관), `/t` =
   "특정 대상까지의 결과"(그래프 없음, 숫자+압축 path 중심). 하나를 다른
   하나로 재사용하지 않는다.
6. **공유 카드로 확장하기 쉬운 구조를 의식한다.** 결과 화면 자체를 "타겟
   이름 + 큰 거리 숫자 + 짧은 path" 중심으로 만들어두면, 나중에 이미지
   공유 카드를 붙일 때 지금 레이아웃을 거의 그대로 캡처할 수 있다 — 이번
   라운드에 이미지 카드 자체를 만들지는 않는다.

### 화면 구조·카피 (390px 기준, 설계)

**A. 로그인 전 challenge landing** (`/t/{token}`, 미확인 상태 — 홈 랜딩의
"혹시 나도 유명인이랑..." 훅과 같은 패턴, 대상 이름으로 개인화):

```
[로고]
혹시 나도 {displayName}이랑
건너건너 아는 사이일까?

아는 사람을 따라가다 보면
생각보다 가까울지도 몰라요.

[확인해보기]
```
"확인해보기" 클릭 시 미로그인이면 기존 `returnTo` 패턴으로 로그인 →
표시 이름 설정 → `/t/{token}`으로 복귀(ReferralLanding의 대기 확인
패턴과 동일하게 구현 가능 — 새 메커니즘 불필요).

**B. Connected**

```
[로고]
{displayName}까지
{distance-1}다리!          ← distance<=1이면 "이미 바로 아는 사이!"

나 ─ ○ ─ ● ─ +N ─ ○ ─ {displayName}   ← ChallengePathStrip, 필요할 때만 압축

생각보다 가까운데요?

[결과 공유하기]
다른 사람으로 만들어보기 →
```
"결과 공유하기"는 기존 `/r`의 `handleShare`(Web Share API, 실패 시 복사)
패턴 재사용. "다른 사람으로 만들어보기 →"는 `/create`로 이동.

**C. Not connected** (`not_connected` — `not_found`/`unreachable` 내부
구분은 사용자에게 노출하지 않는다, §8.3):

```
[로고]
아직 {displayName}까지
이어지는 길을 찾지 못했어요.

사람들이 각자 아는 사람을 보태면
새로운 길이 발견될 수도 있어요.

[내 연결 더 보태기 →]
이 챌린지 친구에게 보내기 →
```
"내 연결 더 보태기"는 `/result`에 이미 있는 "더 많은 길 만들기" bottom
sheet(아는 사람과 연결하기 / 인스타에서 아는 사람 가져오기)를 그대로
재사용한다 — `/t/{token}` 전용으로 새로 만들지 않는다. 단, 이 화면에서
인스타 가져오기로 들어갔다면 완료 후 `/result`가 아니라 **원래 보던
`/t/{token}`으로 복귀**해야 한다(사용자의 목적이 "업로드"가 아니라
"이 사람까지 몇 다리인지 확인하는 것"이므로) — `/upload`가 이미 갖고
있는 `returnTo` 확장 지점을 그대로 쓰면 된다(§ 아래 "구현 시 참고").
"이 챌린지 친구에게 보내기"는 `/t/{token}` 링크 자체를 공유한다 — 결과
공유(위 B)와는 다른 대상(결과가 아니라 챌린지 자체)이므로 별도 문구로
구분한다.

### 스키마/구현 갭 (지금 가능한 것 vs 추가 구현 필요한 것)

**지금 스키마로 바로 가능**:
- A/B/C 세 화면의 카피·상태 분기 전부 — `challengeResultSchema`의
  `status`/`distance`만으로 충분하다.
- Path 압축 표시 — `computeChallengeResult`가 돌려주는 path 배열 길이로
  클라이언트가 압축 여부를 판단하면 된다(서버가 이미 압축해서 내려줄
  수도 있고, 클라이언트가 배열을 받아 압축해도 된다 — 마스킹은 서버가
  이미 끝낸 상태이므로 어느 쪽이든 개인정보 노출 차이는 없다).

**추가 구현 필요**:
- 참여 현황(예: "127명이 확인했어요")은 `target_challenges` 단독으로는
  계산 불가 — `referral_visits`와 같은 형태의 새 테이블(가칭
  `challenge_checks`: `id`, `challenge_id`, `viewer_participant_id`,
  `status`, `distance`, `checked_at`, `(challenge_id, viewer_participant_id)`
  유니크로 재확인 시 중복 집계 방지)이 필요하다. **이번 라운드에는
  추가하지 않는다** — 필요하다고 확정되면 다음 라운드에서 스키마
  추가와 함께 다시 검토한다.
- "현재 발견된 가장 가까운 결과"는 위 테이블이 있어도 별도로 "노출해도
  되는 집계인가"를 검토해야 한다(예: 참여자가 매우 적은 챌린지에서는
  최솟값 자체가 특정 개인의 결과와 사실상 동일해질 수 있다) — 이번
  라운드에서는 설계하지 않는다.
- `ChallengePathStrip` 컴포넌트, `/upload`의 `returnTo` 파라미터를
  `/t/{token}`까지 받아들이도록 하는 확장(`normalizeReturnTo`의 허용
  목록에 `/t/{token}` 패턴 추가 포함) — 둘 다 코드 미작성.

### 재검토 조건

- 참여 현황을 실제로 넣기로 결정하면, `challenge_checks` 테이블 추가와
  함께 이 항목을 갱신한다.
- path 압축 임계값(중간자 3명)이 실사용에서 너무 이르다/늦다는 피드백이
  쌓이면 숫자만 조정한다 — 압축 방식 자체(앞 2명 + 칩 + 뒤 1명)는
  유지한다.

### 관련 문서

- [02_API_SPECS.md §8](../03_Technical_Specs/02_API_SPECS.md#8-path-check-타겟-챌린지--username을-정확히-아는-경우에만-거리-확인-설계-확정-미구현) —
  API 계약(이 문서가 다루는 화면이 소비하는 데이터).
- [01_DB_SCHEMA.md §4.9](../03_Technical_Specs/01_DB_SCHEMA.md#49-타겟-챌린지-target_challenges--2026-09-14) —
  `target_challenges` 스키마.

### 관련 구현

없음 — `/t/{token}` 라우트·컴포넌트·`ChallengePathStrip` 전부 미작성.

## 2026-09-14 — Path Check를 공유형 "타겟 챌린지"로 확장 (아래 항목을 대체)

### 상태

채택. 바로 아래 "Instagram username Path Check" 항목(개인용, 비공유)을
대체한다 — 그 항목은 같은 날 먼저 검토됐지만 제품 방향과 맞지 않아
구현되지 않았고, 이 항목이 최종 결정이다. 문서·API 계약 설계까지 완료,
구현 전.

### 문제

바로 아래 항목의 "개인용 Path Check만 허용"(공유 링크 없음, 결과를 본인만
봄) 설계는 "범용 검색 API를 만들지 않는다"는 원칙과의 충돌은 피했지만,
제품이 실제로 원하는 바이럴 구조("내가 궁금한 사람 하나를 정해서, 그
사람까지 몇 다리인지 여러 사람이 같이 확인해보는 챌린지")를 만들 수 없다.
개인용 조회로는 한 사람이 확인하고 끝나고, 공유·재확인·다음 챌린지로
이어지는 루프가 없다.

### 결정

1. **"정확한 username 직접 입력"이라는 경계는 그대로 유지한다.** 로그인
   사용자가 이미 알고 있는 Instagram username을 직접 타이핑해서 넣는
   것만 입력으로 받는다 — 검색창도, 자동완성도, 추천 목록도 없다. 서버는
   받는 즉시 정규화 후 `hashInstagramUsername()`으로 해싱하고, 원문은
   요청 처리 도중에만 살아 있다가 버려진다(로그·DB·analytics 어디에도
   남기지 않는다).
2. **그 입력을 "1회성 개인 조회"가 아니라 "재사용 가능한 challenge
   resource"로 만든다.** 사용자가 `displayName`(챌린지에 보여줄, 검증되지
   않은 표시 이름)과 함께 타겟을 지정하면, 서버는 그 타겟의 해시를
   `target_challenges` 행 하나로 저장하고 예측 불가능한 opaque token을
   발급한다. 이후 누구든 `/t/{token}`으로 들어와 "자기 기준"으로 같은
   타겟까지의 Path Check를 반복할 수 있다 — 매번 새로 만들 필요 없이
   토큰 하나를 여러 명이 공유해서 쓴다.
3. **이것은 범용 계정 검색 API가 아니다 — 여전히 금지하는 것.** 사람/계정을
   찾아내는 디렉터리, 자동완성, prefix 검색, 전체·인기 계정 목록, "이
   계정이 존재하는지/가입했는지" 자체를 알려주는 조회, challenge 목록·전체
   탐색 API. `/t/{token}`은 token을 이미 아는 사람만 여는 리소스이지,
   token 없이 아무 계정이나 찾아보는 진입점이 아니다.
4. **존재 여부·가입 여부는 여전히 노출하지 않는다.** `/t/{token}`이
   공개적으로 보여주는 건 챌린지 작성자가 입력한 `displayName`과 그 챌린지
   고유 카피뿐이다 — 대상의 Instagram username 원문, 대상이 실제 참여자인지
   (`participants.instagramUsernameHash` 매칭) 아니면 아직 참여 전인 맞팔
   상대(`follows` leaf)일 뿐인지는 어떤 응답에도 구분해서 내보내지 않는다.
   Path Check 결과도 바로 아래 항목과 동일하게 `connected`(거리 포함)/
   `not_connected`(그 외 전부) 두 상태로만 합친다.
5. **`displayName`은 검증된 인물명이 아니다.** Instagram API·profile
   scraping으로 이름을 자동으로 가져오거나 검증하지 않는다 — 챌린지를 만든
   사람이 붙인 표시 이름일 뿐이라는 걸 UI 카피에서도 분명히 한다.
6. **재사용 가능한 challenge라서 생기는 새 남용 경로(반복 생성으로 스캔)를
   막는다.** challenge "생성"이 곧 "이 username에 대해 조회를 하나
   연다"는 뜻이므로, 개인용 설계 때보다 오히려 이 경로를 더 신경 써야 한다
   — 한 계정이 서로 다른 username으로 challenge를 빠르게 반복 생성하면
   사실상 무제한 조회 오라클이 된다. `creatorParticipantId` 기준 rate
   limit(분당/시간당 상한)을 challenge 생성에 건다 — 상세는
   `02_API_SPECS.md` §8.6.
7. **`target_challenges` 테이블을 새로 만든다.** 바로 아래 항목의 "새 테이블
   금지, 인덱스 1개만" 제약은 이 결정으로 폐기한다 — 공유 가능한 challenge
   resource 자체가 요구사항이므로 상태를 어딘가에 저장해야 한다. 저장 필드는
   `id`, `token`, `displayName`, `targetInstagramUsernameHash`,
   `creatorParticipantId`, `createdAt`뿐이다 — Instagram username 원문은
   저장하지 않는다. `follows.followee_identity_hash` 단일 컬럼 인덱스(§4.8)는
   이 결정에서도 그대로 필요하다.

### 재검토 조건

- challenge 생성 rate limit에도 불구하고 실제 스캔 시도가 관찰되면, 더 낮은
  한도나 영속 저장소 기반 카운터로 전환한다.
- "존재 여부를 구분 안 함"이 실제 사용자에게 혼란을 준다는 피드백이 쌓이면
  (예: 오타로 인한 not_connected와 진짜 안 이어진 not_connected를 구분하고
  싶어함), 클라이언트 사이드 형식 검증만 강화하고 서버 응답 구분은
  유지한다(바로 아래 항목과 동일).

### 유지하는 원칙

- 범용 사람 검색(디렉터리, 자동완성, prefix 검색, 전체/인기 계정 목록,
  challenge 전체 목록)은 여전히 금지한다.
- 두 사람 사이의 경로가 아니라 거리만(그것도 `connected`/`not_connected`
  상태로만) 반환한다.
- 평문 username은 저장하지 않는다.
- 대상의 참여자 여부·가입 여부는 어떤 응답에도 노출하지 않는다.

### 관련 문서

- [AGENTS.md](../../AGENTS.md) §1 원칙 3 — "정확한 username 직접 입력 → HMAC
  → 본인 경로 확인 또는 opaque challenge 생성" 허용, 계정 탐색·존재 확인은
  금지로 재작성.
- [개발 원칙](../03_Technical_Specs/00_DEVELOPMENT_PRINCIPLES.md) §3 원칙 3 —
  동일 개정.
- [01_DB_SCHEMA.md](../03_Technical_Specs/01_DB_SCHEMA.md) §4.8 — `target_challenges`
  테이블 설계 추가.
- [02_API_SPECS.md](../03_Technical_Specs/02_API_SPECS.md) §8 — challenge 생성/
  조회/Path Check 3개 엔드포인트로 계약 재작성.

### 관련 구현

없음 — 이번 라운드도 설계까지만 진행한다(`target_challenges` 스키마와
마이그레이션은 미리 만들어 적용해뒀다 — 데이터는 없는 빈 테이블).

## 2026-09-14 — Instagram username Path Check: 범용 검색 금지 원칙에 좁은 예외를 추가 (대체됨)

### 상태

**대체됨 — 위 "Path Check를 공유형 '타겟 챌린지'로 확장" 항목이 최종
결정이다.** 아래 내용은 그 결정에 이르기까지의 중간 검토 기록으로 남겨둔다.

### 문제

이전 턴에서 검토한 "on-demand Instagram username 검색" 설계는 기존 "검색
가능한 범용 조회 API를 만들지 않는다"는 원칙(`AGENTS.md` §1 원칙 3,
`00_DEVELOPMENT_PRINCIPLES.md` §3 원칙 3)과 정면으로 충돌한다고 지적됐다.
이 충돌을 해소하지 않고는 구현에 들어갈 수 없었다.

### 결정

1. **기능 범위를 "탐색"이 아니라 "Path Check"로 한정한다.** 사용자가 정확히
   알고 있는 Instagram username을 직접 입력해 "나와 이 계정 사이에 이어지는
   길이 있는가"만 확인하는 기능으로 좁힌다. 사람/계정을 찾아내는 디렉터리,
   자동완성, prefix 검색, 전체 계정 목록, 인기 계정 목록은 이 예외에 포함되지
   않으며 여전히 금지한다.
2. **원칙 3에 좁은 예외를 추가한다.** "검색 가능한 범용 조회 API를 만들지
   않는다"는 원칙은 유지하되, "로그인 사용자가 정확한 username을 직접 입력 →
   해싱 → 기존 그래프·`follows` 데이터로 거리만 계산" 형태의 단일 목적
   엔드포인트 1개는 예외로 허용한다.
3. **성공 여부만 노출하고, 존재 여부는 노출하지 않는다.** 서버 내부적으로는
   "그래프에 아예 없음"과 "그래프에는 있지만 도달 불가"를 구분해 계산해도,
   사용자 응답은 `connected`(거리 있음)와 `not_connected`(그 외 전부, 사유
   불문) 두 상태로만 합친다. 대상이 가입자인지 Instagram 맞팔로만 존재하는
   leaf인지도 응답에서 구분하지 않는다 — "이 계정이 가이 알아? 어딘가에
   존재한다"는 사실 자체가 노출되지 않게 하기 위함이다.
4. **로그인 필수, 원문 미저장.** 검색은 세션 있는 참여자만 호출할 수 있고,
   입력한 username 원문은 DB·analytics·application log·에러 트래킹
   breadcrumb 어디에도 남기지 않는다 — 요청 처리 중 메모리에서만 쓰고 즉시
   `hashInstagramUsername()`으로 변환한다.
5. **DB 변경은 인덱스 1개로 제한한다.** 새 external account 테이블을 만들지
   않는다. `follows.followee_identity_hash` 단일 컬럼 인덱스만 추가한다 —
   구체적인 계약은 `02_API_SPECS.md` §8, 인덱스는 `01_DB_SCHEMA.md` §4.8 참고.

### 재검토 조건

- 대량 스캔 시도가 실제로 관찰되면 rate limit을 in-memory에서 영속 저장소
  기반으로 전환하는 걸 재검토한다(`02_API_SPECS.md` §8.6).
- "not_connected로 뭉뚱그리는" 응답이 실제 UX에서 혼란을 준다는 피드백이
  쌓이면(예: 사용자가 "오타인지 진짜 안 이어진 건지" 반복 재입력을 한다면),
  오타 여부만 별도로 클라이언트 사이드 형식 검증으로 줄이는 걸 검토한다 —
  서버 응답 구분은 여전히 유지한다.

### 유지하는 원칙

- 범용 사람 검색(디렉터리, 자동완성, prefix 검색, 전체/인기 계정 목록)은
  여전히 금지한다 — 이번 예외는 "정확한 단일 username 직접 입력"에만
  한정된다.
- 두 사람 사이의 경로가 아니라 거리만(그것도 `connected`/`not_connected`
  상태로만) 반환한다.
- 평문 username은 저장하지 않는다.

### 관련 문서

- [AGENTS.md](../../AGENTS.md) §1 원칙 3 — 이번 결정에 맞춰 개정.
- [개발 원칙](../03_Technical_Specs/00_DEVELOPMENT_PRINCIPLES.md) §3 원칙 3 — 동일 개정.
- [01_DB_SCHEMA.md](../03_Technical_Specs/01_DB_SCHEMA.md) — §4.8 인덱스 설계
  추가, §1/§3/§4를 2026-09-14 시점 실제 스키마에 맞춰 재작성.
- [02_API_SPECS.md](../03_Technical_Specs/02_API_SPECS.md) §8 — Path Check
  API contract 신설.

### 관련 구현

없음 — 이번 라운드는 설계까지만 진행한다.

## 2026-09-14 — Instagram 맞팔을 지인 확인과 함께 shortest-path edge 소스로 재도입

### 상태

채택, 구현 완료. `POST /api/instagram-import`, `follows` 테이블 재정의, `getAllEdges()`의
두 source 통합까지 이미 배포돼 있다. 이 항목은 코드보다 뒤늦게 문서를 맞추는
결정이다 — `AGENTS.md`는 이미 이 내용을 반영해 작성돼 있었지만, 이 결정 로그와
`00_DEVELOPMENT_PRINCIPLES.md`는 2026-09-13 시점 그대로였다.

### 문제

2026-09-13 결정의 "재검토 조건"은 "Instagram 연동을 다시 붙일 경우 연결 후보를 찾는
보조 수단으로만 쓰고, 맞팔 기반 edge와 지인 확인 기반 edge를 하나의 그래프에 섞지
않는다"고 명시했다. 그런데 지인 링크 확인만으로는 그래프 밀도가 자라는 속도가 느려
"몰랐는데 연결돼 있었네"를 첫 방문에서 체감시키기 어려웠고, 이미 Instagram 맞팔이라는
객관적 사실로 아는 사이임이 확인되는 관계까지 매번 별도로 지인 링크를 주고받게 하는
것은 불필요한 마찰이라고 판단했다.

### 결정

1. **두 edge source를 하나의 그래프에서 함께 쓴다.** `acquaintance_confirmations`
   (지인 링크 확인)와 `follows`(Instagram 맞팔, 상대도 실제 참여자로 확인된 경우만)
   둘 다 shortest-path 계산에 포함한다. 2026-09-13 "재검토 조건"의 "섞지 않는다"
   조항은 이 결정으로 **폐기·대체**한다.
2. **Instagram mutual은 followers ∩ following 교집합으로만 생성한다.** 일방적
   팔로우/팔로잉은 edge 후보에도 포함하지 않는다 — `packages/ig-parser`의
   `computeMutuals`가 브라우저에서 이 교집합만 계산해 서버로 넘긴다.
3. **두 source 사이에 신뢰 수준 구분을 두지 않는다.** MVP 규모에서는 둘 다 "실제로
   아는 사이"라는 사실을 나타낸다고 보고, BFS/거리 계산에서 가중치나 우선순위를
   두지 않는다(`apps/web/lib/participants.ts`의 `getAllEdges()`가 `UNION`으로 합침).
4. **거리·경로 비노출 원칙은 그대로 유지한다.** edge source가 늘어난 것과 무관하게,
   두 사람 사이의 거리만 반환하고 중간 연결자는 노출하지 않는다(`AGENTS.md` §1 원칙 4).

### 재검토 조건

- 허위/광고성 맞팔이나 스팸성 계정이 실제 문제로 관찰되면, instagram_mutual을 다시
  "후보 발견 전용"으로 낮추는 걸 재검토한다.
- 두 source의 신뢰 수준이 실제로 다르다는 사용자 피드백이 쌓이면(예: "이 사람과는
  진짜 아는 사이가 아닌데 연결로 나온다"), edge에 source 구분 필드를 추가해 별도
  가중치를 주는 걸 검토한다.

### 유지하는 원칙

- 원본 데이터(ZIP, followers 전체 목록)는 서버로 전송하지 않는다.
- 평문 username은 저장하지 않는다 — 해시만 저장한다.
- 두 사람 사이의 경로가 아니라 거리만 반환한다.

### 관련 문서

- [AGENTS.md](../../AGENTS.md) §0, §1 원칙 5 — 이미 이 결정을 반영해 작성돼 있었다
  (문서가 코드를 따라가지 못한 게 아니라, 이 결정 로그가 `AGENTS.md`를 따라가지
  못하고 있었다).
- [개발 원칙](../03_Technical_Specs/00_DEVELOPMENT_PRINCIPLES.md) §3 원칙 5 — 이번
  결정에 맞춰 개정.
- [01_DB_SCHEMA.md](../03_Technical_Specs/01_DB_SCHEMA.md) §3-4 — `follows`를
  "비활성 보존"으로, `pair_invites`를 활성 edge 소스로 설명하는 부분이 현재 스키마
  (`packages/db/src/schema.ts`)와 맞지 않는다. 이번 결정과 별개로 스키마 실제
  상태에 맞춘 재작성이 필요하다(범위가 커서 이번 갱신에는 포함하지 않음).

### 관련 구현

- `apps/web/lib/participants.ts`의 `getAllEdges()`
- `apps/web/app/api/instagram-import/route.ts`
- `packages/ig-parser`(`computeMutuals`)
- `packages/db/src/schema.ts`의 `follows` 재정의

## 2026-09-13 — Instagram 기반 맞팔 그래프를 지인 확인 기반 그래프로 전환

### 상태

채택. 지인 링크 accept가 edge를 만드는 최소 슬라이스는 구현됐다. 소셜 로그인,
표시 이름, 재사용 지인 링크를 포함한 전체 여정은 구현 전이다.

### 문제

Instagram 내보내기 대기(2026-09-12 결정으로 완화했음에도 최소 몇 분~며칠)가 여전히
첫 경험의 진입장벽이었고, 참여자가 아무도 없는 상태에서는 그래프가 비어 있어 핵심
재미("몰랐는데 연결돼 있네")를 첫 방문에서 보여줄 수 없었다. 대안으로 검토한 "휴대폰
주소록 업로드"는 개인정보보호법상 제3자(주소록 속 타인) 전화번호를 동의 없이 서버로
전송하는 문제가 있어 기각했다 — 전화번호처럼 값 공간이 좁은 입력은 단순 해시만으로는
가명처리로 충분하지 않다.

### 결정

1. **관계의 정의를 바꾼다.** "서로 신고한 Instagram 맞팔"이 아니라 "지인 전용 초대
   링크를 통해 상대가 직접 확인한 관계"만 그래프의 edge로 인정한다. Instagram 팔로우
   데이터는 MVP 범위에서 제외한다(완전 폐기가 아니라 후순위로 미룸).
2. **링크를 두 종류로 분리한다.**
   - 지인 링크(생성): 한 사람이 만든 링크를 실제 지인 여러 명에게 재사용해서 보낸다.
     링크를 받은 사람이 "실제로 아는 사이인가요?"에 응답하면 두 참여자 사이에 edge가
     생긴다. 확인된 관계는 현재의 친밀도가 아니라 서로 아는 사이였다는 사실을
     나타낸다. MVP에서는 개별 관계 해제 기능을 제공하지 않는다. 계정 삭제와 허위
     연결 대응은 관계 해제 기능과 구분한다.
     후속 결정으로 확인 가능 인원 상한과 만료 기간은 제거했다. 링크는 계속 재사용하며,
     필요할 때 소유자가 폐기할 수 있는 구조만 유지한다.
   - 공개(탐색) 링크: 몇 번을, 몇 명이 방문해도 edge를 만들지 않는다. 이미 존재하는
     그래프에서 두 사람 사이의 최단 거리만 조회한다.
3. **중간 연결자는 여전히 비공개다.** 결과에는 거리(다리 수)만 보여주고, 경로 위의
   사람은 이름은커녕 존재 자체도 숫자(점 개수)로만 표현한다.
4. **콜드 스타트는 "완전히 풀어야 할 문제"가 아니라 "그래프가 자랄 때까지 사용자를
   붙잡는 설계"로 다룬다.** 전 국민 대상으로 시작하지 않고, 서로 관계가 겹칠 가능성이
   높은 단일 커뮤니티(동아리·직장·학교 등)에서 먼저 밀도를 만든다. 연결을 못 찾은
   방문자에게는 실패 화면 대신 "아직 닿지 않았어요 + 내 인맥 시작하기"를 보여줘
   실패한 방문자를 그래프 구축자로 전환한다.
5. **재방문 동기는 그래프 그림이 아니라 숫자다.** "1다리 4명 · 2다리 11명 · 3다리
   22명"처럼 도달 범위 숫자를 성장시켜 재방문 이유를 만든다. LinkedIn류 네트워크
   그래프처럼 보이면 안 되며, 1촌 몇 명만 캐릭터(감귤)로 보여주고 나머지는 숫자로
   압축한다.
6. **포지셔닝을 "인맥관리 서비스"가 아니라 "세상이 좁은지 확인하는 인터넷 실험"으로
   못박는다.** 화면 문구에서 "인맥", "네트워크"류 어휘를 피하고 "발견", "연결됐어요",
   "세상 진짜 좁다" 같은 실험/발견형 어휘를 쓴다. 결과 공유 카드를 서비스 화면과
   동시에 설계한다 — 사람들이 처음 만나는 화면은 홈이 아니라 커뮤니티에 돌아다니는
   결과 공유 이미지일 가능성이 높기 때문이다.
7. **동일 사용자를 하나의 그래프 노드로 식별한다.** 로그인은 카카오만 제공한다 —
   카카오는 사실상 한국에서만 쓰여서, 로그인 수단을 이것 하나로 좁히는 것 자체가
   콜드 스타트 전략(전 세계가 아니라 한 국가·커뮤니티에서 먼저 밀도를 만드는 것)과
   맞고, OAuth 연동을 하나만 구현하면 되는 이점도 있다. 로그인 제공자의 고유 계정
   ID를 내부 participant에 연결한다. 해외 확장이 실제로 필요해지면 그때 Google 등
   다른 제공자를 추가로 검토한다(재검토 조건 참고).
   **[2026-09-16 갱신]** 재검토 조건이 충족되어 Google을 추가한다 — 아래
   "2026-09-16 — 로그인 제공자에 Google 추가" 항목 참고.
8. **표시 이름과 로그인 식별자를 분리한다.** 사용자가 직접 정한 이름 또는 닉네임은
   직접 연결된 사람과 본인 화면, 사용자가 만든 공개 링크에서만 보여준다. 로그인 계정
   ID, 이메일, 전화번호는 화면·검색·그래프 결과에 노출하지 않는다.
9. **위치와 전체 그래프 시각화는 후순위로 미룬다.** 첫 MVP에서는 edge 생성과 거리
   발견의 반복만 검증하며 도시 등 위치 데이터를 수집하지 않는다.

### 첫 검증 목표

`가입자 수`가 아니라 **"모르는 두 사람 사이의 첫 3촌(또는 그 이상) 연결 발견"**을
성공 기준으로 삼는다. 5~10명 규모로, 모두가 서로 아는 하나의 무리가 아니라 일부만
겹치는 두세 무리로 시작하고, 최소 하나의 교차 연결은 실제 지인 관계로 의도적으로
확보해 표본 부족으로 우연히 다리가 하나도 안 생기는 상황을 피한다. 관찰 기준은 세 가지다.

- 설명 없이 초대 링크 열기 → 확인이 끝나는가.
- 직접 아는 친구를 연결한 뒤, 다른 사람과의 거리가 궁금해지는가.
- 결과를 보고 진행자 요청 없이 스스로 다음 사람을 데려오려 하는가.

### 재검토 조건

- 서비스 규모가 커지거나 가짜 연결이 실제 문제로 관찰되면, 지인 링크의 "한쪽 확인"을
  "양쪽 확인"으로 강화하는 것을 재검토한다.
- Instagram 연동을 다시 붙일 경우, "연결 후보를 찾는 보조 수단"으로만 쓰고 edge
  확정 기준은 지인 링크 확인 방식으로 통일한다 — 맞팔 기반 edge와 지인 확인 기반
  edge를 하나의 그래프에 섞지 않는다.
- 관찰 기준 중 "친구는 추가하지만 다른 사람과의 거리는 궁금해하지 않는다"가
  관찰되면, 온보딩이 아니라 핵심 재미 가설 자체가 아직 검증되지 않은 것으로 판단한다.
- 해외 사용자 확보가 실제 목표가 되는 시점이 오면, 로그인 제공자를 카카오 외에도
  확장하는 것을 재검토한다. 그 전까지는 카카오 단일 제공자를 유지해 베타가 저절로
  한국 인구로 좁혀지는 효과를 활용한다.
  **[2026-09-16 충족]** 해외 확장이 실제 목표로 확정되어 Google을 추가했다 —
  "2026-09-16 — 로그인 제공자에 Google 추가" 항목 참고.

### 유지하는 원칙

- 원본 개인정보(연락처, Instagram ZIP 등)를 대량으로 서버에 올리는 방식은 쓰지 않는다.
- 검색 가능한 범용 조회 API를 만들지 않는다.
- 두 사람 사이의 경로가 아니라 거리만 반환한다.

### 관련 문서

- [AGENTS.md](../../AGENTS.md) §1 원칙 5 (이번 결정에 맞춰 개정)
- [개발 원칙](../03_Technical_Specs/00_DEVELOPMENT_PRINCIPLES.md) §3 원칙 5 (동일 개정)
- [초대/탐색 그래프 화면 개념](../02_UI_Screens/02_INVITE_GRAPH_CONCEPT.md)

### 관련 구현

- 지인 링크 accept 기반 edge 생성 최소 슬라이스 구현 완료.
- 카카오 로그인, 표시 이름, 재사용 지인 링크는 구현 전.

## 2026-09-12 — Instagram 데이터 가져오기를 기대 형성 뒤로 이동

### 상태

채택, 구현 완료. 실제 사용자 퍼널 검증 전.

### 문제

서비스의 핵심 재미는 초대한 사람과 몇 다리로 연결되는지 바로 확인하는 데 있다. 기존
흐름은 그 기대를 충분히 보여주기 전에 Instagram 데이터 ZIP을 요구했다.

```text
기존: 설명 → Instagram 데이터 요청 → 대기 → ZIP 찾기 → 업로드
변경: 초대와 연결 예시 → 내 연결 알아보기 → 받은 파일 선택 → 결과
```

Instagram 아이디만으로 일반 사용자의 전체 팔로워·팔로잉 목록을 안정적으로 가져올 수
있는 공식 API는 전제로 삼지 않는다. 비공식 스크래핑도 제품 기반으로 사용하지 않는다.
정확한 participant-only 그래프를 유지하려면 참여자가 제공한 following 데이터가 여전히
필요하다.

### 결정

1. ZIP 업로드는 유지하되 첫 화면에서 `ZIP 파일 업로드`라고 부르지 않는다.
2. 초대 화면에서는 초대한 사람과 몇 다리인지 궁금하게 만드는 예시를 먼저 보여준다.
   예시는 실제 결과가 아니라는 점을 명시하고 중간 참여자의 이름은 결과로 공개하지 않는다.
3. 사용자가 `내 연결 알아보기`를 누른 뒤 `인스타 데이터 가져오기`와 파일 선택 UI를
   보여준다. 파일은 압축을 풀지 않고 그대로 선택하게 한다.
4. `어디서 받나요?`를 누르면 같은 화면 안에 4단계 안내를 펼친다. 파일 선택 상태와
   초대 맥락을 잃지 않게 한다.
5. 공식 Accounts Center의 [정보 다운로드 화면](https://accountscenter.instagram.com/info_and_permissions/dyi?source=external&account_type=1&format=JSON&date_range=ALL_TIME)을
   새 창으로 연다. Google 검색 중간 URL은 목적지가 불투명하고 만료될 수 있어 제품 링크로
   저장하지 않는다. Instagram 계정, JSON, 전체 기간을 딥링크 파라미터로 미리 지정한다.
   Meta가 화면 구조나 URL을 바꿀 경우에 대비해 수동 안내도 유지한다.
6. 진행 중인 경로만 브라우저에 최대 7일 저장해 같은 브라우저에서 이어갈 수 있게 한다.
   ZIP, Instagram 아이디, 초대 토큰을 GA 이벤트 속성으로 보내지 않으며 파일 자체도
   브라우저 저장소에 저장하지 않는다.
7. 내보내기 링크를 연 뒤 별도 대기 화면을 만들지 않는다. 파일 생성과 완료 알림은
   Instagram이 담당하므로, 가이 알아?는 바로 ZIP 선택 화면을 보여주고 재방문 시 원래
   초대 맥락으로 돌아간다. iPhone과 Android에서는 각 운영체제의 기본 다운로드 폴더
   위치를 안내한다.
8. 준비 완료 알림만으로 ZIP이 기기에 저장되지는 않는다. 사용자는 Accounts Center에
   다시 들어가 준비된 내보내기를 내려받아야 하므로, 파일 선택 화면에
   `인스타에서 준비된 파일 받기` 링크를 항상 제공한다.
9. 복귀 UI 상태와 퍼널 측정 상태를 분리한다. `fileStepOpenedAt`은 파일 선택 단계 복귀에,
   `exportOpenedAt`은 실제 Accounts Center 링크를 연 뒤 경과 시간 측정에만 사용한다.
10. 독립 가이드 방문만으로는 복귀 상태를 만들지 않는다. 방문 시각은 페이지 메모리에만
    유지하고, 사용자가 Instagram 열기나 파일 선택을 실행했을 때 진행 상태와 함께 저장한다.

### 측정할 퍼널

```text
start_click
→ download_guide_open
→ instagram_export_open
→ instagram_export_reopen
→ import_resume_click
→ file_selected
→ upload_success
→ referral_link_create
→ invite_upload_success
```

`source`는 `direct`, `referral`, `pair`로 구분한다. `file_selected`에는 파일 형식이
유효한지, 내보내기 화면 및 가이드를 연 뒤 경과한 초만 기록한다. Instagram export는 준비에 여러 방문이
걸릴 수 있으므로 같은 세션 전환율만으로 판단하지 않는다.

### 성공 기준과 다음 결정

- `start_click → file_selected`에서 큰 이탈이 생기면 파일 선택 UI보다 Instagram export
  자체가 핵심 진입장벽이라고 판단한다.
- `file_selected → upload_success`에서 큰 이탈이 생기면 export 형식 변화, ZIP 파서 오류,
  계정 추론 UX를 먼저 고친다.
- 초대 유입의 `invite_upload_success`가 계속 낮으면 ZIP을 선택 기능으로 내리고 양쪽
  사용자가 관계를 독립적으로 확인하는 `self-confirmed edge` 실험을 검토한다.
- 수동 확인 edge를 도입하더라도 자동 검증된 관계와 동일한 신뢰도로 표시하지 않는다.
- 업로드 전 공유 링크 생성은 참여자 식별과 링크 소유권을 새로 설계해야 하므로 현재
  구현에 포함하지 않는다. 대기 구간 이탈이 크면 익명 임시 링크 방식으로 별도 실험한다.

### 유지하는 데이터 원칙

- 브라우저는 ZIP 전체에서 following 데이터만 찾아 읽는다.
- 원본 ZIP과 followers 데이터는 서버에 보내거나 저장하지 않는다.
- 참여자끼리 서로의 following에 포함된 경우에만 맞팔 edge를 만든다.
- 사용자에게 중간 연결자나 실제 경로를 공개하지 않고 거리만 보여준다.

### 관련 구현

- `apps/web/components/ImportOnboarding.tsx`
- `apps/web/components/UploadFlow.tsx`
- `apps/web/lib/import-progress.ts`
- `apps/web/lib/analytics.ts`
- `apps/web/test/README.md`
