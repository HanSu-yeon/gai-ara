/**
 * 2026-12-01 수집 그래프 v3 — HikerAPI(https://api.hikerapi.com) 얇은 클라이언트.
 *
 * Apify에서 옮겨 왔다. Apify 액터는 결과 1건마다 과금하고 무료 플랜이 하루 1,000건이라
 * 참여자 100명에 약 $85가 들었다. HikerAPI는 요청 1번마다 과금하고 요청 한 번에 여러
 * 명을 받아오므로 같은 양이 훨씬 싸다(결정 로그 2026-12-01 항목).
 *
 * 공개 계정만 다루고, Instagram 로그인 쿠키를 받거나 넘기지 않는다. 평문 username과
 * Instagram 숫자 id(pk)는 함수 인자와 반환값으로만 오가고 저장하지 않는다.
 */

const API_BASE = "https://api.hikerapi.com";
/**
 * 팔로워는 한 페이지에 25명이라 비싸고, 팔로잉은 약 200명이라 싸다(2026-12-01 실측).
 * 팔로워가 잘려도 참여자끼리의 맞팔은 팔로잉으로 확인하므로(`ig_following`), 팔로워
 * 상한은 낮게, 팔로잉 상한은 넉넉하게 둔다.
 */
const DEFAULT_MAX_PAGES: Record<"followers" | "following", number> = { followers: 8, following: 20 };
const DEFAULT_COST_PER_REQUEST_USD = 0.001;
const REQUEST_TIMEOUT_MS = 30_000;

export class HikerError extends Error {}

export function isHikerConfigured(): boolean {
  return Boolean(process.env.HIKERAPI_KEY);
}

/** 목록별 최대 페이지 수. 비용 상한이다. 팔로워가 상한을 넘는 계정은 중간 사람과의 맞팔이 일부 빠진다. */
export function maxPages(relation: "followers" | "following"): number {
  const name = relation === "followers" ? "SCRAPE_MAX_FOLLOWER_PAGES" : "SCRAPE_MAX_FOLLOWING_PAGES";
  const parsed = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_PAGES[relation];
}

/** 요청 1번 단가(백만분의 1달러). 요금제마다 달라서 환경 변수로 맞춘다. */
export function costPerRequestMicro(): number {
  const parsed = Number.parseFloat(process.env.HIKER_COST_PER_REQUEST_USD ?? "");
  return Math.round((Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_COST_PER_REQUEST_USD) * 1_000_000);
}

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1500;

/**
 * 시간 초과·네트워크 오류·429·5xx는 잠깐 쉬었다가 다시 시도한다. 깊은 팔로워 페이지에서
 * 가끔 실패해 수집 전체가 날아가는 일이 있었다(2026-12-01 실측, silverovl). 404처럼
 * 다시 해도 같은 결과인 응답은 그대로 돌려준다.
 */
async function hikerGet(path: string, params: Record<string, string>): Promise<{ status: number; body: unknown }> {
  const key = process.env.HIKERAPI_KEY;
  if (!key) throw new HikerError("HIKERAPI_KEY가 설정되지 않았습니다.");
  const url = new URL(`${API_BASE}${path}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);

  let lastError = "unknown";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "x-access-key": key, accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.status === 429 || response.status >= 500) {
        lastError = `status ${response.status}`;
      } else {
        const body = await response.json().catch(() => null);
        return { status: response.status, body };
      }
    } catch (error) {
      lastError = error instanceof Error ? error.name : "fetch error";
    }
    if (attempt < MAX_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
  }
  // 경로와 상태만 남긴다(아이디·커서는 남기지 않는다).
  console.warn(`[hiker] ${path} failed after ${MAX_ATTEMPTS} attempts: ${lastError}`);
  throw new HikerError(`HikerAPI 요청 실패 (${lastError})`);
}

export type ProfileSnapshot = { userId: string; username: string; isPrivate: boolean; followerCount: number };

/**
 * 공개 프로필 1건(요청 1번). 없는 계정이면 null, 그 밖의 오류(한도·장애)는 예외로
 * 올려서 "없는 계정"으로 캐시되지 않게 한다.
 */
export async function fetchProfile(username: string): Promise<ProfileSnapshot | null> {
  const wanted = username.trim().replace(/^@/, "").toLowerCase();
  const { status, body } = await hikerGet("/v2/user/by/username", { username: wanted, safe_int: "true" });
  if (status === 404) return null;
  if (status !== 200) throw new HikerError(`HikerAPI 프로필 조회 실패 (${status})`);

  const user = (body as { user?: { pk?: unknown; id?: unknown; username?: unknown; is_private?: unknown; follower_count?: unknown } } | null)?.user;
  const userId = user?.pk ?? user?.id;
  if (!user || typeof user.username !== "string" || user.username.toLowerCase() !== wanted) return null;
  if (typeof userId !== "string" && typeof userId !== "number") return null;
  return {
    userId: String(userId),
    username: user.username,
    isPrivate: user.is_private === true,
    followerCount: typeof user.follower_count === "number" ? user.follower_count : Number(user.follower_count) || 0,
  };
}

export type Relation = "followers" | "following";

/**
 * 팔로워 또는 팔로잉 목록을 페이지를 넘기며 모은다. HikerAPI 커서는 금방 만료되므로
 * 다음 페이지를 바로 이어서 요청한다. 반환하는 `requests`로 실제 비용을 계산한다.
 * 첫 페이지가 실패하면 예외로 올리고, 뒤쪽 페이지가 실패하면 그때까지 모은 목록을 쓴다.
 */
export async function collectRelationUsernames(
  userId: string,
  relation: Relation,
  pageLimit: number = maxPages(relation),
): Promise<{ usernames: string[]; requests: number }> {
  const usernames: string[] = [];
  let pageId: string | null = null;
  let requests = 0;

  do {
    const params: Record<string, string> = { user_id: userId };
    if (pageId) params.page_id = pageId;
    const { status, body } = await hikerGet(`/g2/user/${relation}`, params);
    requests += 1;
    if (status !== 200) {
      console.warn(`[hiker] ${relation} page ${requests} returned status ${status}`);
      // 첫 페이지부터 안 되면 목록을 못 받은 것이라 실패로 본다. 뒤쪽 페이지는 커서가
      // 만료되거나 Instagram이 목록을 끊어서 404가 날 때가 있다(2026-12-01 실측, page 4).
      // 이때는 이미 모은 사람만 쓴다 — 맞팔이 일부 빠질 뿐 잘못된 연결은 생기지 않는다.
      if (requests === 1) throw new HikerError(`HikerAPI ${relation} 조회 실패 (${status})`);
      break;
    }

    const page = body as { response?: { users?: Array<{ username?: unknown }> }; next_page_id?: unknown } | null;
    for (const user of page?.response?.users ?? []) {
      if (typeof user?.username === "string") usernames.push(user.username);
    }
    pageId = typeof page?.next_page_id === "string" && page.next_page_id.length > 0 ? page.next_page_id : null;
  } while (pageId && requests < pageLimit);

  return { usernames, requests };
}
