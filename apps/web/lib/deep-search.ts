import { eq } from "drizzle-orm";
import { getDb, scrapeJobs } from "@gai-ara/db";
import { computeMutuals } from "@gai-ara/ig-parser";
import { collectRelationUsernames, costPerRequestMicro, fetchProfile } from "./hiker";
import { hashInstagramUsername } from "./instagram-identity";
import { computeDistance, recomputeAllChallenges, reserveScrape, saveConfirmedMutual } from "./scrape-service";

/**
 * 2026-12-01 혼자보기 3다리 검사 — 기본은 꺼져 있다(`DEEP_SEARCH_ENABLED=true`로 켠다).
 *
 * 1~2다리 안에 길이 없을 때만 돈다. 구조는 A - x - y - B(모두 맞팔):
 * - x: A의 맞팔 친구(A의 팔로워 ∩ 팔로잉)
 * - y 후보: x가 팔로우하고 B도 팔로우하는 사람
 * - y의 팔로잉 하나로 "y가 x를 팔로우"와 "y가 B를 팔로우"를 함께 확인한다.
 * 세 연결이 모두 맞팔이면 x-y, y-B를 확인된 맞팔(`ig_confirmed_mutuals`)로 저장하고 거리를
 * 다시 계산한다. A-x는 A를 수집할 때 이미 `ig_mutuals`에 들어 있다.
 *
 * 입력하지 않은 사람(x, y)의 팔로잉은 확인용으로만 읽고 저장하지 않는다. 결과로 남는 것은
 * 해시 쌍뿐이고 화면에는 거리만 나온다. 요청 수 상한(`DEEP_SEARCH_MAX_REQUESTS`, 기본 500)을 넘지 않고,
 * 시작 전에 상한만큼 비용을 예약한다.
 *
 * 2026-12-01 실측: ssssu_h - whats._.mean(팔로워 14만)은 2다리 안에서는 없었고, 이 방식으로
 * 200번 요청 안에 3다리 길 3개를 찾았다.
 */
// 2026-12-01 실측: 팔로잉을 3페이지(약 600명)만 보면 중간 후보와 맞팔 확인이 잘려 200번을
// 써도 못 찾았다(실험은 전체를 봐서 찾았다). Standard(요청당 $0.001)에서는 넉넉히 본다.
const DEFAULT_MAX_REQUESTS = 500;
const FOLLOWING_PAGES = 10;
// 라우트 시간(300초) 안에, 그리고 기다림을 줄이려고 12개씩 동시에 돈다(HikerAPI 한도 초당 15).
// 동시 실행이 늘면 상한 여유분도 늘어나므로 상한을 500으로 둔다(실제로는 약 370번에서 멈춘다).
const CONCURRENCY = 12;

export function isDeepSearchEnabled(): boolean {
  return process.env.DEEP_SEARCH_ENABLED === "true";
}

function maxRequests(): number {
  const parsed = Number.parseInt(process.env.DEEP_SEARCH_MAX_REQUESTS ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_REQUESTS;
}

const norm = (username: string) => username.trim().replace(/^@/, "").toLowerCase();

/**
 * 3다리 검사 자리를 예약한다. 예산이 모자라면 null(검사하지 않는다). 예약은 응답 전에
 * 하고, 돌려준 job id를 클라이언트가 함께 기다린다.
 */
export async function reserveDeepSearch(input: {
  challengeId: string;
  memberHash: string;
  requesterIpHash: string;
}): Promise<string | null> {
  const reservation = await reserveScrape({
    hash: input.memberHash,
    challengeId: input.challengeId,
    role: "deep",
    requesterIpHash: input.requesterIpHash,
    costMicroUsd: maxRequests() * costPerRequestMicro(),
    status: "running",
  });
  return "jobId" in reservation ? reservation.jobId : null;
}

async function finishDeepJob(jobId: string, status: "done" | "failed", requests: number): Promise<void> {
  await getDb()
    .update(scrapeJobs)
    .set({ status, finishedAt: new Date(), costMicroUsd: requests * costPerRequestMicro() })
    .where(eq(scrapeJobs.id, jobId));
}

/** 작은 동시 실행 풀. 요청 수 상한은 호출부의 `budget()`이 막는다. */
async function eachLimited<T>(items: T[], worker: (item: T) => Promise<void>, budget: () => boolean): Promise<void> {
  let index = 0;
  const run = async () => {
    while (index < items.length && budget()) {
      const item = items[index++]!;
      await worker(item);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, run));
}

/**
 * `after()` 안에서 두 계정 수집이 끝난 뒤 부른다. 3다리 안에 이미 길이 있으면 요청 없이
 * 끝낸다. 실패해도 예외를 밖으로 던지지 않는다(작업 상태로 남긴다).
 */
export async function runDeepSearch(jobId: string, memberUsername: string, targetUsername: string): Promise<void> {
  const memberHash = hashInstagramUsername(memberUsername);
  const targetHash = hashInstagramUsername(targetUsername);
  let requests = 0;
  const cap = maxRequests();
  // 동시에 4개씩 돌기 때문에, 진행 중인 작업이 끝까지 가도 상한을 넘지 않게 여유를 둔다.
  const budget = () => requests < cap - CONCURRENCY * (1 + FOLLOWING_PAGES);

  try {
    const current = await computeDistance([memberHash], targetHash);
    // 이미 3다리 이내 길을 알고 있으면(앞선 검사로 저장된 맞팔 등) 다시 찾지 않는다.
    if (current !== null && current <= 3) {
      await finishDeepJob(jobId, "done", 0);
      return;
    }

    const [me, target] = await Promise.all([fetchProfile(memberUsername), fetchProfile(targetUsername)]);
    requests += 2;
    if (!me || !target || me.isPrivate || target.isPrivate) {
      await finishDeepJob(jobId, "done", requests);
      return;
    }
    const [myFollowers, myFollowing, targetFollowing] = await Promise.all([
      collectRelationUsernames(me.userId, "followers"),
      collectRelationUsernames(me.userId, "following"),
      collectRelationUsernames(target.userId, "following"),
    ]);
    requests += myFollowers.requests + myFollowing.requests + targetFollowing.requests;
    const targetFollows = new Set(targetFollowing.usernames.map(norm));
    const myMutuals = computeMutuals(myFollowers.usernames, myFollowing.usernames).filter(
      (x) => x !== norm(targetUsername) && x !== norm(memberUsername),
    );

    // 1단계: x의 팔로잉에서 B도 팔로우하는 후보 y를 모은다.
    const candidates = new Map<string, Set<string>>();
    await eachLimited(
      myMutuals,
      async (x) => {
        const profile = await fetchProfile(x);
        requests += 1;
        if (!profile || profile.isPrivate) return;
        const following = await collectRelationUsernames(profile.userId, "following", FOLLOWING_PAGES);
        requests += following.requests;
        for (const raw of following.usernames) {
          const y = norm(raw);
          if (y === norm(memberUsername) || y === norm(targetUsername) || !targetFollows.has(y)) continue;
          if (!candidates.has(y)) candidates.set(y, new Set());
          candidates.get(y)!.add(x);
        }
      },
      budget,
    );

    // 2단계: 연결된 x가 많은 후보부터 y의 팔로잉으로 맞팔을 확인한다.
    const ordered = [...candidates.entries()].sort((a, b) => b[1].size - a[1].size);
    let found = 0;
    await eachLimited(
      ordered,
      async ([y, xs]) => {
        const profile = await fetchProfile(y);
        requests += 1;
        if (!profile || profile.isPrivate) return;
        const following = await collectRelationUsernames(profile.userId, "following", FOLLOWING_PAGES);
        requests += following.requests;
        const theirs = new Set(following.usernames.map(norm));
        if (!theirs.has(norm(targetUsername))) return;
        const linked = [...xs].filter((x) => theirs.has(x));
        if (linked.length === 0) return;
        const yHash = hashInstagramUsername(y);
        await saveConfirmedMutual(yHash, targetHash);
        for (const x of linked) await saveConfirmedMutual(hashInstagramUsername(x), yHash);
        found += 1;
      },
      budget,
    );

    if (found > 0) await recomputeAllChallenges();
    await finishDeepJob(jobId, "done", requests);
  } catch (error) {
    console.warn(`[deep] search failed: ${error instanceof Error ? error.message : "unknown"}`);
    await finishDeepJob(jobId, "failed", requests);
  }
}
