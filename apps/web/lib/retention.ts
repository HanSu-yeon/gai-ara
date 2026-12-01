import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { getDb, igAccounts, igConfirmedMutuals, igFollowing, igMutuals, scrapeJobs, targetChallenges } from "@gai-ara/db";
import { recomputeAllChallenges } from "./scrape-service";

/**
 * 2026-12-01 보존 기간 — 매일 한 번 `/api/cron/retention`이 부른다.
 *
 * - 혼자보기(`visibility = private`) 챌린지는 만든 지 30일이 지나면 지운다. 결과 링크를
 *   오래 둘 이유가 없고, 지워져도 맞팔 데이터가 남아 같은 확인을 다시 하면 바로 나온다.
 * - 수집 데이터는 마지막 수집 후 90일이 지나면 지운다. 그 계정이 가진 맞팔·팔로잉 목록을
 *   지우고 "수집 안 됨" 상태로 되돌린다. 다른 계정의 목록 속에 들어 있는 이 계정은 그
 *   계정의 보존 기간을 따른다.
 * - 비공개·없음으로 확인된 계정 기록, 직접 확인한 맞팔(`ig_confirmed_mutuals`), 비용 장부도
 *   90일이 지나면 지운다.
 * - opt-out 기록은 지우지 않는다(앞으로도 수집하지 않아야 하므로).
 */
export const PRIVATE_CHALLENGE_DAYS = 30;
export const SCRAPED_DATA_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

export type RetentionResult = {
  privateChallenges: number;
  expiredAccounts: number;
  unavailableAccounts: number;
  ledgerRows: number;
};

export async function runRetention(now: Date = new Date()): Promise<RetentionResult> {
  const db = getDb();
  const privateCutoff = new Date(now.getTime() - PRIVATE_CHALLENGE_DAYS * DAY_MS);
  const dataCutoff = new Date(now.getTime() - SCRAPED_DATA_DAYS * DAY_MS);

  const privateChallenges = await db
    .delete(targetChallenges)
    .where(and(eq(targetChallenges.visibility, "private"), lt(targetChallenges.createdAt, privateCutoff)))
    .returning({ id: targetChallenges.id });

  const expired = await db
    .select({ hash: igAccounts.hash })
    .from(igAccounts)
    .where(and(isNotNull(igAccounts.scrapedAt), lt(igAccounts.scrapedAt, dataCutoff)));
  const expiredHashes = expired.map((row) => row.hash);
  if (expiredHashes.length > 0) {
    await db.transaction(async (tx) => {
      await tx.delete(igMutuals).where(inArray(igMutuals.ownerHash, expiredHashes));
      await tx.delete(igFollowing).where(inArray(igFollowing.ownerHash, expiredHashes));
      await tx
        .update(igAccounts)
        .set({ scrapedAt: null, mutualCount: null })
        .where(inArray(igAccounts.hash, expiredHashes));
    });
  }

  const unavailable = await db
    .delete(igAccounts)
    .where(and(inArray(igAccounts.status, ["private", "not_found"]), lt(igAccounts.checkedAt, dataCutoff)))
    .returning({ hash: igAccounts.hash });

  // 직접 확인한 맞팔도 확인한 지 90일이 지나면 지운다.
  const confirmed = await db
    .delete(igConfirmedMutuals)
    .where(lt(igConfirmedMutuals.confirmedAt, dataCutoff))
    .returning({ a: igConfirmedMutuals.aHash });

  const ledger = await db
    .delete(scrapeJobs)
    .where(lt(scrapeJobs.createdAt, dataCutoff))
    .returning({ id: scrapeJobs.id });

  // 지운 edge가 어느 챌린지의 길이었을지 모르므로 거리를 다시 계산한다.
  if (expiredHashes.length > 0 || confirmed.length > 0) await recomputeAllChallenges();

  return {
    privateChallenges: privateChallenges.length,
    expiredAccounts: expiredHashes.length,
    unavailableAccounts: unavailable.length,
    ledgerRows: ledger.length,
  };
}

/** 운영 확인용: 각 보존 대상이 지금 몇 건인지(지우지 않고 센다). */
export async function countRetentionTargets(now: Date = new Date()): Promise<RetentionResult> {
  const db = getDb();
  const privateCutoff = new Date(now.getTime() - PRIVATE_CHALLENGE_DAYS * DAY_MS);
  const dataCutoff = new Date(now.getTime() - SCRAPED_DATA_DAYS * DAY_MS);
  const count = sql<number>`count(*)`.mapWith(Number);
  const [[a], [b], [c], [d]] = await Promise.all([
    db.select({ n: count }).from(targetChallenges).where(and(eq(targetChallenges.visibility, "private"), lt(targetChallenges.createdAt, privateCutoff))),
    db.select({ n: count }).from(igAccounts).where(and(isNotNull(igAccounts.scrapedAt), lt(igAccounts.scrapedAt, dataCutoff))),
    db.select({ n: count }).from(igAccounts).where(and(inArray(igAccounts.status, ["private", "not_found"]), lt(igAccounts.checkedAt, dataCutoff))),
    db.select({ n: count }).from(scrapeJobs).where(lt(scrapeJobs.createdAt, dataCutoff)),
  ]);
  return { privateChallenges: a?.n ?? 0, expiredAccounts: b?.n ?? 0, unavailableAccounts: c?.n ?? 0, ledgerRows: d?.n ?? 0 };
}
