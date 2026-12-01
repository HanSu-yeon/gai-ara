import type { JoinProgress } from "@gai-ara/shared";
import { computeMemberResult, getChallengeJobs, processJob, recordReadyMember, type EnsureResult } from "./scrape-service";
import { rejectMessage } from "./scrape-messages";

/**
 * 2026-12-01 수집 그래프 v3 — 참여 요청(`ensureAccount` 결과들)을 클라이언트에
 * 돌려줄 진행 상황으로 바꾼다. 대상 수집이 실패해도 참여 자체는 막지 않는다
 * (다른 사람의 맞팔에 대상이 들어 있으면 여전히 이어질 수 있다). 내 계정이
 * 거절되면 그 이유만 돌려준다.
 */
export async function toJoinProgress(
  challengeId: string,
  target: EnsureResult | null,
  member: EnsureResult,
  targetHash: string,
): Promise<JoinProgress> {
  if (member.kind === "rejected") {
    return { state: "rejected", reason: member.reason, message: rejectMessage(member.reason, "member") };
  }
  const jobIds = [target, member].flatMap((result) => (result?.kind === "job" ? [result.jobId] : []));
  if (jobIds.length > 0) {
    // 내 계정은 이미 수집돼 있고 대상만 모으는 중이면, 나중에 "내 결과"를 계산할 수
    // 있도록 끝난 멤버 기록을 남겨 함께 묻게 한다(2026-12-01 실서비스에서 발견).
    if (member.kind === "ready") jobIds.push(await recordReadyMember(challengeId, member.hash));
    return { state: "running", jobIds };
  }
  return { state: "done", result: await computeMemberResult(member.hash, targetHash) };
}

/** `POST /api/challenges/{token}/progress` — 작업을 진행시키고 남은 것만 다시 묻게 한다. */
export async function advanceJoin(challengeId: string, targetHash: string, jobIds: string[]): Promise<JoinProgress> {
  const jobs = await getChallengeJobs(challengeId, jobIds);
  if (jobs.length === 0) return { state: "failed" };

  const running: typeof jobs = [];
  let memberFailed = false;
  for (const job of jobs) {
    const state = await processJob(job.id);
    if (!state || state.state === "failed") {
      if (job.role === "member") memberFailed = true;
    } else if (state.state === "running") {
      running.push(job);
    }
  }
  if (memberFailed) return { state: "failed" };

  const member = jobs.find((job) => job.role === "member");
  // 끝난 작업도 목록에 남겨 둔다. 멤버 작업이 대상보다 먼저 끝나면, 남은 것만 돌려줄 경우
  // 다음 요청에서 멤버 작업이 빠져 "내 결과"를 계산하지 못한다(2026-12-01 실측).
  if (running.length > 0) {
    const allIds = jobs.map((job) => job.id);
    // 남은 게 3다리 검사뿐이면 1~2다리 결과를 먼저 돌려준다(2026-12-01, 3분 대기 체감 줄이기).
    if (member && running.every((job) => job.role === "deep")) {
      return { state: "running", jobIds: allIds, partial: await computeMemberResult(member.accountHash, targetHash) };
    }
    return { state: "running", jobIds: allIds };
  }

  return { state: "done", result: member ? await computeMemberResult(member.accountHash, targetHash) : null };
}
