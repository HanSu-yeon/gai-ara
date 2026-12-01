import { NextResponse, type NextRequest } from "next/server";
import { normalizeUsername } from "@gai-ara/ig-parser";
import { createScrapedChallengeSchema, type CreateScrapedChallengeResult } from "@gai-ara/shared";
import { hashInstagramUsername, maskInstagramUsername } from "@/lib/instagram-identity";
import { createChallenge, deleteChallenge, getChallengeByToken, publishChallenge } from "@/lib/challenges";
import { isHikerConfigured } from "@/lib/hiker";
import { toJoinProgress } from "@/lib/challenge-join";
import { ensureAccount, hashRequesterIp, type EnsureResult } from "@/lib/scrape-service";
import { isBackendConfigured } from "@/lib/env";
import { rejectResponse } from "@/lib/scrape-messages";

/** 프로필 확인은 빠르고, 목록 수집은 응답 뒤 `after()`에서 이 시간 안에 돈다. */
export const maxDuration = 150;

/**
 * 2026-12-01 수집 그래프 v3 — 로그인 없이 챌린지를 만든다.
 *
 * 1. 대상 아이디로 기존 챌린지가 있으면 그것을 쓴다(대상당 1개).
 * 2. 새 챌린지는 비공개로 만들고, 대상 계정을 수집할 수 있을 때만 공개한다.
 *    수집할 수 없으면(비공개·없음·한도·장애) 지운다.
 * 3. 내 아이디를 함께 넣었으면 내 계정도 수집해 첫 참여자로 넣는다.
 *
 * 평문 아이디는 해시·마스킹·HikerAPI 호출에만 쓰고 버린다.
 */
export async function POST(request: NextRequest) {
  if (!isBackendConfigured() || !isHikerConfigured()) {
    return NextResponse.json({ error: "지금은 서비스를 준비 중이에요. 잠시 후 다시 시도해주세요." }, { status: 503 });
  }

  const parsed = createScrapedChallengeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "이름과 인스타 아이디를 확인해주세요." }, { status: 400 });
  }
  const { displayName, targetUsername, myUsername } = parsed.data;
  if (myUsername && normalizeUsername(myUsername) === normalizeUsername(targetUsername)) {
    return rejectResponse("same_as_target", "member");
  }

  const targetHash = hashInstagramUsername(targetUsername);
  const requesterIpHash = hashRequesterIp(request.headers);
  const created = await createChallenge(displayName, targetHash, maskInstagramUsername(normalizeUsername(targetUsername)));
  const challenge = await getChallengeByToken(created.token);
  if (!challenge) throw new Error("challenge missing after create");

  let target: EnsureResult;
  try {
    target = await ensureAccount({ username: targetUsername, challengeId: challenge.id, role: "target", requesterIpHash });
  } catch (error) {
    if (created.status === "created") await deleteChallenge(challenge.id);
    throw error;
  }
  if (created.status === "created") {
    if (target.kind === "rejected") {
      await deleteChallenge(challenge.id);
      return rejectResponse(target.reason, "target");
    }
    await publishChallenge(challenge.id);
  }
  // 이미 있던 챌린지는 대상 수집에 실패해도 남긴다(다른 사람 맞팔 속 대상으로 이어질 수 있다).

  const member = myUsername
    ? await ensureAccount({ username: myUsername, challengeId: challenge.id, role: "member", requesterIpHash })
    : null;

  const body: CreateScrapedChallengeResult = {
    status: created.status,
    token: created.token,
    displayName: challenge.displayName,
    join: member ? await toJoinProgress(target, member, targetHash) : undefined,
  };
  return NextResponse.json(body);
}
