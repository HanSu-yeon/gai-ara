import { after, NextResponse, type NextRequest } from "next/server";
import { normalizeUsername } from "@gai-ara/ig-parser";
import { createScrapedChallengeSchema, type CreateScrapedChallengeResult, type JoinProgress } from "@gai-ara/shared";
import { hashInstagramUsername, maskInstagramUsername } from "@/lib/instagram-identity";
import { createChallenge, deleteChallenge, getChallengeByToken, publishChallenge } from "@/lib/challenges";
import { isHikerConfigured } from "@/lib/hiker";
import { toJoinProgress } from "@/lib/challenge-join";
import { isDeepSearchEnabled, reserveDeepSearch, runDeepSearch } from "@/lib/deep-search";
import { ensureAccount, hashRequesterIp, recordReadyMember, type EnsureResult } from "@/lib/scrape-service";
import { isBackendConfigured } from "@/lib/env";
import { rejectResponse } from "@/lib/scrape-messages";

/** 프로필 확인은 빠르고, 목록 수집은 응답 뒤 `after()`에서 이 시간 안에 돈다. */
// 두 계정 수집과 (켜져 있으면) 3다리 검사까지 응답 뒤 `after()`에서 이 시간 안에 돈다.
export const maxDuration = 300;

/**
 * 2026-12-01 수집 그래프 v3 — 로그인 없이 챌린지를 만든다.
 *
 * - `private`(혼자보기, 기본): "나와 이 사람 몇 다리". 내 아이디가 필요하고, 목록에
 *   오르지 않는다. 같은 사람이 같은 대상으로 다시 제출하면 기존 혼자보기를 연다.
 * - `public`: 여러 사람이 함께 찾는 챌린지. 대상당 1개라 이미 있으면 그것을 쓰고,
 *   대상 계정 확인을 통과해야 목록에 오른다.
 *
 * 새로 만든 챌린지는 대상 계정을 수집할 수 없으면(비공개·없음·한도·장애) 지운다.
 * 내 아이디를 넣었으면 내 계정도 수집해 첫 참여자로 넣는다.
 *
 * 평문 아이디는 해시·마스킹·HikerAPI 호출에만 쓰고 버린다.
 */
export async function POST(request: NextRequest) {
  if (!isBackendConfigured() || !isHikerConfigured()) {
    return NextResponse.json({ error: "지금은 서비스를 준비 중이에요. 잠시 후 다시 시도해주세요." }, { status: 503 });
  }

  const parsed = createScrapedChallengeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const customIssue = parsed.error.issues.find((issue) => issue.code === "custom");
    return NextResponse.json({ error: customIssue?.message ?? "이름과 인스타 아이디를 확인해주세요." }, { status: 400 });
  }
  const { displayName, targetUsername, myUsername, visibility } = parsed.data;
  if (myUsername && normalizeUsername(myUsername) === normalizeUsername(targetUsername)) {
    return rejectResponse("same_as_target", "member");
  }

  const targetHash = hashInstagramUsername(targetUsername);
  const targetMasked = maskInstagramUsername(normalizeUsername(targetUsername));
  const requesterIpHash = hashRequesterIp(request.headers);
  // 이름을 안 적으면(첫 화면의 빠른 확인) 마스킹된 아이디를 이름으로 쓴다. 평문 아이디를
  // 이름 칸에 넣으면 DB에 평문이 남으므로 그렇게 하지 않는다.
  const memberHash = myUsername ? hashInstagramUsername(myUsername) : undefined;
  const created = await createChallenge(displayName ?? targetMasked, targetHash, targetMasked, visibility, memberHash);
  const challenge = await getChallengeByToken(created.token);
  if (!challenge) throw new Error("challenge missing after create");

  let target: EnsureResult;
  try {
    target = await ensureAccount({ username: targetUsername, challengeId: challenge.id, role: "target", requesterIpHash, deferWork: true });
  } catch (error) {
    if (created.status === "created") await deleteChallenge(challenge.id);
    throw error;
  }
  if (created.status === "created") {
    if (target.kind === "rejected") {
      await deleteChallenge(challenge.id);
      return rejectResponse(target.reason, "target");
    }
    if (visibility === "public") await publishChallenge(challenge.id);
  }
  // 이미 있던 챌린지는 대상 수집에 실패해도 남긴다(다른 사람 맞팔 속 대상으로 이어질 수 있다).

  const member = myUsername
    ? await ensureAccount({ username: myUsername, challengeId: challenge.id, role: "member", requesterIpHash, deferWork: true })
    : null;

  // 혼자보기에서 2다리 안에 길이 없으면 3다리까지 찾아본다(기본 꺼짐, `deep-search.ts`).
  // 예산이 모자라면 예약되지 않고 건너뛴다.
  const deepJobId =
    isDeepSearchEnabled() && visibility === "private" && created.status === "created" && myUsername && member && member.kind !== "rejected"
      ? await reserveDeepSearch({ challengeId: challenge.id, memberHash: member.hash, requesterIpHash })
      : null;

  // 대상을 먼저 수집하고 내 계정을 수집한다. 대상의 팔로잉이 저장돼 있어야 내 맞팔 친구
  // 중 대상과 맞팔인 사람(2다리)을 확인할 수 있다(`confirmBridges`). 3다리 검사는 맨 뒤.
  const works = [target, member].flatMap((result) => (result?.kind === "job" && result.work ? [result.work] : []));
  if (works.length > 0 || deepJobId) {
    after(async () => {
      for (const work of works) await work();
      if (deepJobId && myUsername) await runDeepSearch(deepJobId, myUsername, targetUsername);
    });
  }

  // 3다리 검사도 끝날 때까지 화면이 기다리도록 작업 목록에 넣는다.
  async function withDeepJob(progress: JoinProgress): Promise<JoinProgress> {
    if (!deepJobId || !member || member.kind === "rejected") return progress;
    if (progress.state === "running") return { state: "running", jobIds: [...progress.jobIds, deepJobId] };
    if (progress.state === "done") {
      return { state: "running", jobIds: [deepJobId, await recordReadyMember(challenge!.id, member.hash)] };
    }
    return progress;
  }

  const body: CreateScrapedChallengeResult = {
    status: created.status,
    visibility: challenge.visibility,
    token: created.token,
    displayName: challenge.displayName,
    join: member ? await withDeepJob(await toJoinProgress(challenge.id, target, member, targetHash)) : undefined,
  };
  return NextResponse.json(body);
}
