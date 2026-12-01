import { createHmac } from "node:crypto";
import { after } from "next/server";
import { and, eq, gte, inArray, isNotNull, lt, or, sql } from "drizzle-orm";
import {
  challengeMembers,
  getDb,
  igAccounts,
  igConfirmedMutuals,
  igFollowing,
  igMutuals,
  scrapeJobs,
  targetChallenges,
} from "@gai-ara/db";
import { computeMutuals } from "@gai-ara/ig-parser";
import { collectRelationUsernames, costPerRequestMicro, fetchProfile, maxPages } from "./hiker";
import { hashInstagramUsername } from "./instagram-identity";
import { shortestDistance, type NeighborFetcher } from "./scraped-graph";
import { groupDistances, MIN_PARTICIPANTS, shouldPublishGroups } from "./distance-groups";

/**
 * 2026-12-01 수집 그래프 v3 — 수집 작업, 캐시, 비용·요청 제한, 거리 재계산.
 * 설계: `docs/03_Technical_Specs/04_SCRAPED_GRAPH_SPEC.md`. 수집은 HikerAPI(`./hiker`).
 *
 * 흐름: 한도 확인·예약 → 프로필 확인(요청 1번, 응답 전에 끝남) → 응답을 보낸 뒤
 * `after()`에서 팔로워·팔로잉 페이지를 넘기며 모으고 맞팔 해시만 저장한다.
 *
 * 평문 username과 Instagram 숫자 id는 이 파일의 함수 인자로만 들어오고, 해시와
 * HikerAPI 호출에만 쓴 뒤 버린다. 로그·DB·응답 어디에도 남기지 않는다.
 *
 * 비용 통제는 `scrape_jobs`를 장부로 쓴다. HikerAPI를 부르기 전에 전역 advisory
 * lock 안에서 한도를 확인하고 최대 비용으로 예약 행을 넣는다. 그래서 동시 요청이
 * 함께 한도를 통과하지 못하고, 프로필만 확인하고 끝난 요청도 장부에 남는다.
 * 챌린지가 지워져도 장부 행은 남는다(`challenge_id`는 SET NULL).
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const SCRAPE_CACHE_MS = 30 * DAY_MS;
const UNAVAILABLE_RECHECK_MS = 7 * DAY_MS;
/** 같은 계정을 이미 모으는 중이면 새로 모으지 않고 그 결과를 기다린다. */
const RUN_REUSE_MS = 10 * 60 * 1000;
/**
 * `starting`·`running`에서 이보다 오래 멈춘 작업은 죽은 것으로 보고 실패 처리한다.
 * `after()`는 라우트의 maxDuration 안에서만 돌기 때문에 그보다 넉넉히 잡는다.
 */
const STUCK_MS = 5 * 60 * 1000;
const DEEP_STUCK_MS = 12 * 60 * 1000;
const DB_CHUNK = 5000;
/** 예산 확인과 예약을 한 줄로 세우는 전역 advisory lock 키. */
const BUDGET_LOCK_KEY = 74_203_101;
/** IP 헤더가 없는 요청은 하나로 묶어 같이 제한한다(제한을 건너뛰지 않는다). */
const UNKNOWN_IP = "unknown";

export type RejectReason = "private" | "not_found" | "opted_out" | "budget" | "rate_limited" | "upstream";

export type EnsureResult =
  | { kind: "ready"; hash: string }
  | { kind: "job"; hash: string; jobId: string; work?: () => Promise<void> }
  | { kind: "rejected"; hash: string; reason: RejectReason };

function dailyBudgetMicro(): number {
  const parsed = Number.parseFloat(process.env.SCRAPE_DAILY_BUDGET_USD ?? "");
  return Math.round((Number.isFinite(parsed) && parsed > 0 ? parsed : 10) * 1_000_000);
}

function dailyPerIp(): number {
  const parsed = Number.parseInt(process.env.SCRAPE_DAILY_PER_IP ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3;
}

/**
 * 팔로워가 이보다 많은 계정은 팔로워 목록을 받지 않는다(큰 계정 모드). 최근 팔로워 몇
 * 백 명 안에는 실제 맞팔 친구가 거의 없어서 돈만 들고 맞팔이 0으로 잡힌다(2026-12-01,
 * 팔로워 14만 계정 실측). 대신 팔로잉을 전부 받고, 맞팔은 상대 쪽 팔로잉으로 확인한다.
 */
const BIG_ACCOUNT_FOLLOWERS = 3000;
/** 참여자 한 명을 수집할 때 대상과의 2다리를 직접 확인하는 맞팔 친구 수 상한. */
const BRIDGE_CHECK_CAP = 10;
/** 확인할 친구의 팔로잉을 몇 페이지까지 볼지(페이지당 약 200명). */
const BRIDGE_FOLLOWING_PAGES = 3;

/** 프로필 1번 + 팔로워·팔로잉 최대 페이지 + 대상과의 2다리 확인 최대치. */
function maxJobCostMicro(): number {
  const bridge = BRIDGE_CHECK_CAP * (1 + BRIDGE_FOLLOWING_PAGES);
  return (1 + maxPages("followers") + maxPages("following") + bridge) * costPerRequestMicro();
}

/** 주어진 해시 중 본인이 빼달라고 한 계정. 다른 계정을 수집할 때 다시 들어오지 않게 거른다. */
async function optedOutAmong(hashes: string[]): Promise<Set<string>> {
  const result = new Set<string>();
  for (let i = 0; i < hashes.length; i += DB_CHUNK) {
    const rows = await getDb()
      .select({ hash: igAccounts.hash })
      .from(igAccounts)
      .where(and(inArray(igAccounts.hash, hashes.slice(i, i + DB_CHUNK)), eq(igAccounts.status, "opted_out")));
    for (const row of rows) result.add(row.hash);
  }
  return result;
}

/** 요청 제한용 IP 식별자. 평문 IP는 저장하지 않는다. 헤더가 없으면 공용 값. */
export function hashRequesterIp(headers: Headers): string {
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip");
  const pepper = process.env.IDENTITY_PEPPER;
  if (!ip || !pepper) return UNKNOWN_IP;
  return createHmac("sha256", pepper).update(`gai-ara/requester-ip/v1:${ip}`).digest("hex");
}

async function upsertAccountStatus(hash: string, status: "public" | "private" | "not_found"): Promise<void> {
  await getDb()
    .insert(igAccounts)
    .values({ hash, status, checkedAt: new Date() })
    .onConflictDoUpdate({
      target: igAccounts.hash,
      set: { status, checkedAt: new Date() },
      // 본인이 빼달라고 한 계정은 다시 상태를 바꾸지 않는다.
      setWhere: sql`${igAccounts.status} <> 'opted_out'`,
    });
}

/**
 * 한도를 잠금 안에서 확인하고, 통과하면 최대 비용으로 예약 행을 넣는다.
 * 프로필 확인만 하고 끝나는 요청도 장부에 남으므로 IP 한도에 함께 센다.
 */
export async function reserveScrape(input: {
  hash: string;
  challengeId: string;
  role: "target" | "member" | "deep";
  requesterIpHash: string;
  /** 예약할 최대 비용. 기본은 계정 하나 수집의 최대 비용. */
  costMicroUsd?: number;
  /** 예약 행의 시작 상태. 3다리 검사는 바로 `running`으로 넣는다. */
  status?: "starting" | "running";
}): Promise<{ jobId: string } | { reason: "budget" | "rate_limited" }> {
  const reserve = input.costMicroUsd ?? maxJobCostMicro();
  const since = new Date(Date.now() - DAY_MS);
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${BUDGET_LOCK_KEY})`);
    const [{ count } = { count: 0 }] = await tx
      .select({ count: sql<number>`count(*)`.mapWith(Number) })
      .from(scrapeJobs)
      .where(and(eq(scrapeJobs.requesterIpHash, input.requesterIpHash), gte(scrapeJobs.createdAt, since), sql`${scrapeJobs.costMicroUsd} > 0`));
    if (count >= dailyPerIp()) return { reason: "rate_limited" as const };

    const [{ spent } = { spent: 0 }] = await tx
      .select({ spent: sql<number>`coalesce(sum(${scrapeJobs.costMicroUsd}), 0)`.mapWith(Number) })
      .from(scrapeJobs)
      .where(gte(scrapeJobs.createdAt, since));
    if (spent + reserve > dailyBudgetMicro()) return { reason: "budget" as const };

    const [job] = await tx
      .insert(scrapeJobs)
      .values({
        accountHash: input.hash,
        challengeId: input.challengeId,
        role: input.role,
        status: input.status ?? "starting",
        costMicroUsd: reserve,
        requesterIpHash: input.requesterIpHash,
      })
      .returning({ id: scrapeJobs.id });
    return { jobId: job!.id };
  });
}

async function failJob(jobId: string, costMicroUsd?: number): Promise<void> {
  await getDb()
    .update(scrapeJobs)
    .set({ status: "failed", finishedAt: new Date(), ...(costMicroUsd === undefined ? {} : { costMicroUsd }) })
    .where(eq(scrapeJobs.id, jobId));
}

/**
 * 계정이 그래프에 들어갈 준비가 됐는지 확인하고, 필요하면 수집을 시작한다.
 * - 30일 안에 수집한 공개 계정: 바로 `ready`(멤버면 즉시 챌린지에 넣는다)
 * - 최근 비공개·없음으로 확인된 계정: HikerAPI를 부르지 않고 `rejected`
 * - 같은 계정을 지금 모으는 중: 비용 없는 대기 작업을 만들어 그 결과를 함께 받는다
 * - 그 밖: 예약 → 프로필 확인 → 공개면 응답 뒤(`after()`) 목록 수집 → `job`
 *
 * 라우트 핸들러 안에서만 호출한다(`after()`가 요청 범위를 필요로 한다).
 */
export async function ensureAccount(input: {
  username: string;
  challengeId: string;
  role: "target" | "member";
  requesterIpHash: string;
  /**
   * true면 수집을 바로 `after()`에 걸지 않고 `work`로 돌려준다. 대상과 내 계정을 함께
   * 넣을 때 대상을 먼저 수집해야 내 맞팔 친구와 대상의 2다리를 확인할 수 있어서다.
   */
  deferWork?: boolean;
}): Promise<EnsureResult> {
  const db = getDb();
  const hash = hashInstagramUsername(input.username);
  const now = Date.now();

  const [account] = await db.select().from(igAccounts).where(eq(igAccounts.hash, hash)).limit(1);
  if (account?.status === "opted_out") return { kind: "rejected", hash, reason: "opted_out" };
  if (account?.status === "public" && account.scrapedAt && now - account.scrapedAt.getTime() < SCRAPE_CACHE_MS) {
    if (input.role === "member") {
      await db.insert(challengeMembers).values({ challengeId: input.challengeId, accountHash: hash }).onConflictDoNothing();
      // 새 edge는 없고 이 챌린지의 시작점만 늘었으므로 이 챌린지만 다시 계산한다.
      await recomputeChallenge(input.challengeId);
    }
    return { kind: "ready", hash };
  }
  if (
    (account?.status === "private" || account?.status === "not_found") &&
    now - account.checkedAt.getTime() < UNAVAILABLE_RECHECK_MS
  ) {
    return { kind: "rejected", hash, reason: account.status };
  }

  const [inFlight] = await db
    .select({ id: scrapeJobs.id })
    .from(scrapeJobs)
    .where(and(eq(scrapeJobs.accountHash, hash), eq(scrapeJobs.status, "running"), sql`${scrapeJobs.costMicroUsd} > 0`, gte(scrapeJobs.createdAt, new Date(now - RUN_REUSE_MS))))
    .limit(1);
  if (inFlight) {
    const [job] = await db
      .insert(scrapeJobs)
      .values({ accountHash: hash, challengeId: input.challengeId, role: input.role, status: "running", costMicroUsd: 0, requesterIpHash: input.requesterIpHash })
      .returning({ id: scrapeJobs.id });
    return { kind: "job", hash, jobId: job!.id };
  }

  const reservation = await reserveScrape({ hash, challengeId: input.challengeId, role: input.role, requesterIpHash: input.requesterIpHash });
  if ("reason" in reservation) return { kind: "rejected", hash, reason: reservation.reason };
  const { jobId } = reservation;

  let profile;
  try {
    profile = await fetchProfile(input.username);
  } catch {
    await failJob(jobId, costPerRequestMicro());
    return { kind: "rejected", hash, reason: "upstream" };
  }
  if (!profile || profile.isPrivate) {
    const status = profile ? "private" : "not_found";
    await upsertAccountStatus(hash, status);
    await failJob(jobId, costPerRequestMicro());
    return { kind: "rejected", hash, reason: status };
  }
  await upsertAccountStatus(hash, "public");
  await db.update(scrapeJobs).set({ status: "running" }).where(eq(scrapeJobs.id, jobId));

  const { userId, followerCount } = profile;
  const work = () => collectAndIngest(jobId, hash, userId, followerCount);
  if (input.deferWork) return { kind: "job", hash, jobId, work };
  after(work);
  return { kind: "job", hash, jobId };
}

/**
 * 응답을 보낸 뒤 실행된다. 팔로워·팔로잉을 모아 맞팔 해시만 저장하고, 같은 계정을
 * 기다리던 대기 작업까지 함께 끝낸다(멤버 작업이면 각 챌린지에 넣는다). 실패하면
 * 예약한 최대 비용을 그대로 남긴다(실제로 몇 번 요청했는지 알 수 없을 수 있어서).
 */
async function collectAndIngest(jobId: string, accountHash: string, userId: string, followerCount: number): Promise<void> {
  const db = getDb();
  const waitingJobs = and(eq(scrapeJobs.accountHash, accountHash), eq(scrapeJobs.status, "running"));
  try {
    const big = followerCount > BIG_ACCOUNT_FOLLOWERS;
    const [followers, following] = await Promise.all([
      big ? Promise.resolve({ usernames: [] as string[], requests: 0 }) : collectRelationUsernames(userId, "followers"),
      collectRelationUsernames(userId, "following"),
    ]);
    const mutualUsernames = computeMutuals(followers.usernames, following.usernames);
    const listMutuals = new Set(mutualUsernames.map(hashInstagramUsername));
    const followingAll = [...new Set(following.usernames.map(hashInstagramUsername))].filter((hash) => hash !== accountHash);
    const blocked = await optedOutAmong(followingAll);
    const followingHashes = followingAll.filter((hash) => !blocked.has(hash));
    const actualCost = (1 + followers.requests + following.requests) * costPerRequestMicro();

    let handledJobIds: string[] = [];
    let memberChallengeIds: string[] = [];
    await db.transaction(async (tx) => {
      const jobs = await tx.select({ id: scrapeJobs.id, role: scrapeJobs.role, challengeId: scrapeJobs.challengeId }).from(scrapeJobs).where(waitingJobs);
      const [account] = await tx.select({ status: igAccounts.status }).from(igAccounts).where(eq(igAccounts.hash, accountHash)).limit(1);
      if (account?.status === "opted_out") {
        // 수집 중에 본인이 빼달라고 했다 — 저장하지 않고 작업만 끝낸다.
        await tx.update(scrapeJobs).set({ status: "failed", finishedAt: new Date() }).where(waitingJobs);
        await tx.update(scrapeJobs).set({ costMicroUsd: actualCost }).where(eq(scrapeJobs.id, jobId));
        return;
      }
      // 팔로잉 목록(한쪽 방향)을 저장하고, 이미 수집된 계정 중 나를 팔로잉하는 계정을 찾는다.
      // 서로의 팔로잉에 있으면 팔로워 목록이 잘렸어도 맞팔로 확정한다.
      await tx.delete(igFollowing).where(eq(igFollowing.ownerHash, accountHash));
      for (let i = 0; i < followingHashes.length; i += DB_CHUNK) {
        await tx
          .insert(igFollowing)
          .values(followingHashes.slice(i, i + DB_CHUNK).map((followeeHash) => ({ ownerHash: accountHash, followeeHash })))
          .onConflictDoNothing();
      }
      const confirmed = new Set<string>();
      for (let i = 0; i < followingHashes.length; i += DB_CHUNK) {
        const rows = await tx
          .select({ owner: igFollowing.ownerHash })
          .from(igFollowing)
          .where(and(eq(igFollowing.followeeHash, accountHash), inArray(igFollowing.ownerHash, followingHashes.slice(i, i + DB_CHUNK))));
        for (const row of rows) confirmed.add(row.owner);
      }
      const mutualHashes = [...new Set([...listMutuals, ...confirmed])].filter((hash) => hash !== accountHash && !blocked.has(hash));

      await tx.delete(igMutuals).where(eq(igMutuals.ownerHash, accountHash));
      for (let i = 0; i < mutualHashes.length; i += DB_CHUNK) {
        await tx
          .insert(igMutuals)
          .values(mutualHashes.slice(i, i + DB_CHUNK).map((mutualHash) => ({ ownerHash: accountHash, mutualHash })))
          .onConflictDoNothing();
      }
      await tx
        .update(igAccounts)
        .set({ status: "public", scrapedAt: new Date(), checkedAt: new Date(), mutualCount: mutualHashes.length })
        .where(eq(igAccounts.hash, accountHash));
      for (const job of jobs) {
        if (job.role === "member" && job.challengeId) {
          await tx.insert(challengeMembers).values({ challengeId: job.challengeId, accountHash }).onConflictDoNothing();
        }
      }
      await tx.update(scrapeJobs).set({ costMicroUsd: actualCost }).where(eq(scrapeJobs.id, jobId));
      handledJobIds = jobs.map((job) => job.id);
      memberChallengeIds = jobs.flatMap((job) => (job.role === "member" && job.challengeId ? [job.challengeId] : []));
    });
    if (handledJobIds.length > 0) {
      // 참여자라면 내 맞팔 친구 중 대상과 맞팔인 사람(2다리)을 직접 확인해 둔다.
      if (memberChallengeIds.length > 0) {
        const bridgeRequests = await confirmBridges(accountHash, mutualUsernames, memberChallengeIds).catch(() => 0);
        if (bridgeRequests > 0) {
          await db
            .update(scrapeJobs)
            .set({ costMicroUsd: actualCost + bridgeRequests * costPerRequestMicro() })
            .where(eq(scrapeJobs.id, jobId));
        }
      }
      // 거리를 다시 계산한 뒤에 "done"으로 바꾼다. 먼저 바꾸면 화면이 done을 보고
      // 챌린지를 다시 불러와도 아직 예전 거리(찾는 중)가 보인다.
      await recomputeAllChallenges();
      // 저장 뒤에 새로 기다리기 시작한 작업은 멤버 등록이 안 됐으므로 건드리지 않는다.
      await db.update(scrapeJobs).set({ status: "done", finishedAt: new Date() }).where(inArray(scrapeJobs.id, handledJobIds));
    }
  } catch (error) {
    // 원인만 남긴다(아이디·해시는 남기지 않는다).
    console.warn(`[scrape] collection failed: ${error instanceof Error ? error.message : "unknown"}`);
    await db.update(scrapeJobs).set({ status: "failed", finishedAt: new Date() }).where(waitingJobs);
  }
}

/** 두 해시를 정렬해 확인된 맞팔 한 쌍으로 저장한다. */
export async function saveConfirmedMutual(x: string, y: string): Promise<void> {
  const [aHash, bHash] = x < y ? [x, y] : [y, x];
  await getDb()
    .insert(igConfirmedMutuals)
    .values({ aHash, bHash, confirmedAt: new Date() })
    .onConflictDoUpdate({ target: [igConfirmedMutuals.aHash, igConfirmedMutuals.bHash], set: { confirmedAt: new Date() } });
}

/**
 * 참여자의 맞팔 친구 x 중, 대상이 팔로우하는 사람을 골라 x가 대상을 팔로우하는지 확인한다.
 * 둘 다 맞으면 x와 대상은 맞팔이므로 확인된 맞팔로 저장한다(참여자 → x → 대상, 2다리).
 * 대상의 팔로잉은 이미 수집돼 있어야 한다(`ig_following`). x의 팔로잉은 확인에만 쓰고
 * 저장하지 않는다. 돌려주는 값은 쓴 요청 수(비용 장부용).
 */
async function confirmBridges(memberHash: string, mutualUsernames: string[], challengeIds: string[]): Promise<number> {
  const db = getDb();
  const targets = await db
    .selectDistinct({ hash: targetChallenges.targetInstagramUsernameHash })
    .from(targetChallenges)
    .where(inArray(targetChallenges.id, challengeIds));
  let requests = 0;
  let checked = 0;
  for (const { hash: targetHash } of targets) {
    if (targetHash === memberHash) continue;
    const following = await db
      .select({ hash: igFollowing.followeeHash })
      .from(igFollowing)
      .where(eq(igFollowing.ownerHash, targetHash));
    if (following.length === 0) continue;
    const targetFollows = new Set(following.map((row) => row.hash));
    const known = await fetchNeighbors([targetHash]);
    const alreadyLinked = new Set(known.get(targetHash) ?? []);
    const candidates = mutualUsernames.filter((username) => {
      const hash = hashInstagramUsername(username);
      return targetFollows.has(hash) && !alreadyLinked.has(hash);
    });
    for (const username of candidates) {
      if (checked >= BRIDGE_CHECK_CAP) return requests;
      checked += 1;
      const profile = await fetchProfile(username);
      requests += 1;
      if (!profile || profile.isPrivate) continue;
      const theirFollowing = await collectRelationUsernames(profile.userId, "following", BRIDGE_FOLLOWING_PAGES);
      requests += theirFollowing.requests;
      if (theirFollowing.usernames.some((name) => hashInstagramUsername(name) === targetHash)) {
        await saveConfirmedMutual(hashInstagramUsername(username), targetHash);
      }
    }
  }
  return requests;
}

export type JobState = { state: "running" } | { state: "done" } | { state: "failed" };

/**
 * 작업 상태를 읽는다. 수집은 `after()`가 하므로 여기서는 기다리기만 한다.
 * `starting`·`running`에서 오래 멈춘 작업(함수가 중간에 끝난 경우)은 실패로 정리한다.
 */
export async function processJob(jobId: string): Promise<JobState | null> {
  const db = getDb();
  const [job] = await db
    .select({
      status: scrapeJobs.status,
      createdAt: scrapeJobs.createdAt,
      costMicroUsd: scrapeJobs.costMicroUsd,
      accountHash: scrapeJobs.accountHash,
      role: scrapeJobs.role,
      challengeId: scrapeJobs.challengeId,
    })
    .from(scrapeJobs)
    .where(eq(scrapeJobs.id, jobId))
    .limit(1);
  if (!job) return null;
  if (job.status === "done" || job.status === "failed") return { state: job.status };

  // 다른 요청의 수집을 기다리던 작업(비용 0)인데 그 계정이 이미 저장됐다면 바로 끝낸다.
  if (job.status === "running" && job.costMicroUsd === 0) {
    const [account] = await db.select({ scrapedAt: igAccounts.scrapedAt }).from(igAccounts).where(eq(igAccounts.hash, job.accountHash)).limit(1);
    if (account?.scrapedAt && account.scrapedAt >= job.createdAt) {
      if (job.role === "member" && job.challengeId) {
        await db.insert(challengeMembers).values({ challengeId: job.challengeId, accountHash: job.accountHash }).onConflictDoNothing();
        await recomputeChallenge(job.challengeId);
      }
      await db.update(scrapeJobs).set({ status: "done", finishedAt: new Date() }).where(eq(scrapeJobs.id, jobId));
      return { state: "done" };
    }
  }
  // 3다리 검사는 두 계정 수집 뒤에 수백 번 요청을 이어서 하므로 더 오래 기다린다.
  const stuckMs = job.role === "deep" ? DEEP_STUCK_MS : STUCK_MS;
  if (job.createdAt < new Date(Date.now() - stuckMs)) {
    await db
      .update(scrapeJobs)
      .set({ status: "failed", finishedAt: new Date() })
      .where(and(eq(scrapeJobs.id, jobId), inArray(scrapeJobs.status, ["starting", "running"]), lt(scrapeJobs.createdAt, new Date(Date.now() - stuckMs))));
    return { state: "failed" };
  }
  return { state: "running" };
}

/** 챌린지 화면을 열 때 이 챌린지의 오래 멈춘 작업을 정리한다. */
export async function processPendingJobsForChallenge(challengeId: string): Promise<void> {
  const pending = await getDb()
    .select({ id: scrapeJobs.id })
    .from(scrapeJobs)
    .where(and(eq(scrapeJobs.challengeId, challengeId), inArray(scrapeJobs.status, ["starting", "running"])));
  for (const { id } of pending) await processJob(id);
}

const fetchNeighbors: NeighborFetcher = async (nodes) => {
  const db = getDb();
  const result = new Map<string, string[]>();
  const push = (from: string, to: string) => {
    const list = result.get(from);
    if (list) list.push(to);
    else result.set(from, [to]);
  };
  for (let i = 0; i < nodes.length; i += DB_CHUNK) {
    const chunk = nodes.slice(i, i + DB_CHUNK);
    const rows = await db
      .select({ owner: igMutuals.ownerHash, mutual: igMutuals.mutualHash })
      .from(igMutuals)
      .where(or(inArray(igMutuals.ownerHash, chunk), inArray(igMutuals.mutualHash, chunk)));
    const inChunk = new Set(chunk);
    for (const row of rows) {
      if (inChunk.has(row.owner)) push(row.owner, row.mutual);
      if (inChunk.has(row.mutual)) push(row.mutual, row.owner);
    }
    // 직접 확인한 맞팔(큰 계정과 참여자의 맞팔 친구 등)도 같은 edge로 쓴다.
    const confirmed = await db
      .select({ a: igConfirmedMutuals.aHash, b: igConfirmedMutuals.bHash })
      .from(igConfirmedMutuals)
      .where(or(inArray(igConfirmedMutuals.aHash, chunk), inArray(igConfirmedMutuals.bHash, chunk)));
    for (const row of confirmed) {
      if (inChunk.has(row.a)) push(row.a, row.b);
      if (inChunk.has(row.b)) push(row.b, row.a);
    }
  }
  return result;
};

export async function computeDistance(starts: string[], targetHash: string): Promise<number | null> {
  return shortestDistance(starts, targetHash, fetchNeighbors);
}

async function storeChallengeResult(challengeId: string, targetHash: string): Promise<void> {
  const db = getDb();
  const members = await db
    .select({ hash: challengeMembers.accountHash, joinedAt: challengeMembers.joinedAt })
    .from(challengeMembers)
    .where(eq(challengeMembers.challengeId, challengeId));
  const distance = members.length > 0 ? await computeDistance(members.map((m) => m.hash), targetHash) : null;
  // 공개 챌린지 귤밭의 "대상에게 이어진 사람" 수와 거리 묶음. 멤버마다 따로 찾는다. 전체에서 길이
  // 없으면 아무도 이어지지 않았으므로 건너뛴다. 누가 이어졌는지, 누가 몇 다리인지는 저장하지 않는다.
  const reachedDistances: number[] = [];
  let targetIsMember = 0;
  if (distance !== null) {
    for (const member of members) {
      if (member.hash === targetHash) {
        targetIsMember = 1;
        continue;
      }
      const own = await computeDistance([member.hash], targetHash);
      if (own !== null) reachedDistances.push(own);
    }
  }
  const [current] = await db
    .select({ groupsAt: targetChallenges.distanceGroupsAt })
    .from(targetChallenges)
    .where(eq(targetChallenges.id, challengeId))
    .limit(1);
  const previousAt = current?.groupsAt ?? null;
  const newMembers = previousAt ? members.filter((m) => m.joinedAt > previousAt).length : members.length;
  // 거리 묶음은 조건(`distance-groups.ts`)을 넘을 때만 일괄로 갱신한다. 10명 아래로 줄면 내린다.
  const groupsUpdate =
    members.length < MIN_PARTICIPANTS
      ? { distanceGroups: null, distanceGroupsAt: null }
      : shouldPublishGroups(members.length, newMembers, previousAt !== null)
        ? { distanceGroups: groupDistances(reachedDistances), distanceGroupsAt: new Date() }
        : {};
  await db
    .update(targetChallenges)
    .set({ resultDistance: distance, resultReachedCount: reachedDistances.length + targetIsMember, resultComputedAt: new Date(), ...groupsUpdate })
    .where(eq(targetChallenges.id, challengeId));
}

/** 시작점만 바뀐 챌린지 하나를 다시 계산한다(캐시된 계정이 참여했을 때). */
export async function recomputeChallenge(challengeId: string): Promise<void> {
  const [challenge] = await getDb()
    .select({ target: targetChallenges.targetInstagramUsernameHash })
    .from(targetChallenges)
    .where(eq(targetChallenges.id, challengeId))
    .limit(1);
  if (challenge) await storeChallengeResult(challengeId, challenge.target);
}

/**
 * 모든 챌린지의 거리를 다시 계산한다. 새 계정 하나의 맞팔(또는 opt-out으로 지운
 * edge)이 어느 챌린지에 영향을 줄지 모르므로 전부 다시 본다. 챌린지 수가 커지면
 * 영향받는 챌린지만 고르는 방식으로 바꾼다.
 */
export async function recomputeAllChallenges(): Promise<void> {
  const challenges = await getDb()
    .select({ id: targetChallenges.id, target: targetChallenges.targetInstagramUsernameHash })
    .from(targetChallenges);
  for (const challenge of challenges) await storeChallengeResult(challenge.id, challenge.target);
}

/**
 * 참여한 사람에게만 한 번 보여주는 내 기준 결과. 공통 맞팔 수는 나와 대상이
 * 둘 다 수집돼 있을 때만 의미가 있다(아니면 null).
 *
 * 본인 확인이 없으므로 입력한 아이디가 남의 것이어도 이 값이 나온다. 두 계정 모두
 * 공개 계정이고 맞팔 목록 자체는 공개 정보라 허용했다(스펙 §7.2).
 */
export async function computeMemberResult(
  memberHash: string,
  targetHash: string,
): Promise<{ distance: number | null; commonMutuals: number | null }> {
  const db = getDb();
  const distance = await computeDistance([memberHash], targetHash);
  const scraped = await db
    .select({ hash: igAccounts.hash })
    .from(igAccounts)
    .where(and(inArray(igAccounts.hash, [memberHash, targetHash]), isNotNull(igAccounts.scrapedAt)));
  if (scraped.length < 2) return { distance, commonMutuals: null };
  // 목록으로 얻은 맞팔과 직접 확인한 맞팔을 모두 이웃으로 보고 겹치는 수를 센다.
  const neighbors = await fetchNeighbors([memberHash, targetHash]);
  const mine = new Set(neighbors.get(memberHash) ?? []);
  const commonMutuals = new Set((neighbors.get(targetHash) ?? []).filter((hash) => mine.has(hash) && hash !== memberHash)).size;
  return { distance, commonMutuals };
}

/**
 * 본인이 빼달라고 요청한 계정을 그래프에서 지운다. 그 계정의 맞팔, 다른
 * 계정 목록 속 그 계정, 챌린지 참여, 그 계정을 대상으로 한 챌린지까지 지우고
 * 앞으로 수집하지 않는다. 본인 확인은 하지 않는다(지우는 방향이라 정보가 새지
 * 않는다). 비용 장부(`scrape_jobs`)는 지우지 않는다.
 */
export async function optOutAccount(username: string): Promise<void> {
  const db = getDb();
  const hash = hashInstagramUsername(username);
  await db.transaction(async (tx) => {
    await tx
      .insert(igAccounts)
      .values({ hash, status: "opted_out", checkedAt: new Date() })
      .onConflictDoUpdate({ target: igAccounts.hash, set: { status: "opted_out", checkedAt: new Date(), scrapedAt: null, mutualCount: null } });
    await tx.delete(igMutuals).where(or(eq(igMutuals.ownerHash, hash), eq(igMutuals.mutualHash, hash)));
    await tx.delete(igFollowing).where(or(eq(igFollowing.ownerHash, hash), eq(igFollowing.followeeHash, hash)));
    await tx.delete(igConfirmedMutuals).where(or(eq(igConfirmedMutuals.aHash, hash), eq(igConfirmedMutuals.bHash, hash)));
    await tx.delete(challengeMembers).where(eq(challengeMembers.accountHash, hash));
    await tx.delete(targetChallenges).where(eq(targetChallenges.targetInstagramUsernameHash, hash));
  });
  await recomputeAllChallenges();
}

/**
 * 이미 수집된 계정으로 참여했을 때 남기는 끝난 멤버 기록(비용 0). 대상 수집이 아직
 * 진행 중이면 진행 상황 요청이 이 기록으로 "내 결과"를 계산한다.
 */
export async function recordReadyMember(challengeId: string, accountHash: string): Promise<string> {
  const [job] = await getDb()
    .insert(scrapeJobs)
    .values({ accountHash, challengeId, role: "member", status: "done", costMicroUsd: 0, requesterIpHash: UNKNOWN_IP, finishedAt: new Date() })
    .returning({ id: scrapeJobs.id });
  return job!.id;
}

/** 이 챌린지에 속한 작업만 돌려준다(남의 챌린지 작업 id로 상태를 엿보지 못하게). */
export async function getChallengeJobs(challengeId: string, jobIds: string[]) {
  return getDb()
    .select({ id: scrapeJobs.id, accountHash: scrapeJobs.accountHash, role: scrapeJobs.role })
    .from(scrapeJobs)
    .where(and(eq(scrapeJobs.challengeId, challengeId), inArray(scrapeJobs.id, jobIds)));
}

export async function countMembers(challengeId: string): Promise<number> {
  const [{ count } = { count: 0 }] = await getDb()
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(challengeMembers)
    .where(eq(challengeMembers.challengeId, challengeId));
  return count;
}
