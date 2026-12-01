import { NextResponse, type NextRequest } from "next/server";
import { joinScrapedChallengeSchema, type GoPublicResult } from "@gai-ara/shared";
import { createChallenge, getChallengeByToken, publishChallenge } from "@/lib/challenges";
import { isHikerConfigured } from "@/lib/hiker";
import { toJoinProgress } from "@/lib/challenge-join";
import { hashInstagramUsername } from "@/lib/instagram-identity";
import { ensureAccount, hashRequesterIp } from "@/lib/scrape-service";
import { isBackendConfigured } from "@/lib/env";
import { rejectResponse } from "@/lib/scrape-messages";
import { checkScrapedJoinRateLimit } from "@/lib/rate-limit";

export const maxDuration = 150;

/**
 * 2026-12-01 — 혼자보기에서 길을 못 찾았을 때 "공개 챌린지로 함께 찾기".
 *
 * 혼자보기 자체를 공개로 바꾸지 않는다. 혼자보기 링크로 들어와 아이디를 넣은 다른
 * 사람까지 공개 챌린지 참여자로 옮기게 되기 때문이다. 대신 같은 대상의 공개 챌린지
 * (대상당 1개)를 찾거나 새로 만들고, 버튼을 누른 사람의 아이디만 참여시킨다.
 * 대상은 혼자보기를 만들 때 이미 확인했으므로 새 공개 챌린지는 바로 목록에 올린다.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  if (!isBackendConfigured() || !isHikerConfigured()) {
    return NextResponse.json({ error: "지금은 서비스를 준비 중이에요. 잠시 후 다시 시도해주세요." }, { status: 503 });
  }

  const { token } = await params;
  const source = await getChallengeByToken(token);
  if (!source) return NextResponse.json({ error: "존재하지 않는 챌린지예요." }, { status: 404 });
  if (source.visibility !== "private") return NextResponse.json({ error: "이미 공개 챌린지예요." }, { status: 400 });

  const parsed = joinScrapedChallengeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "인스타 아이디를 확인해주세요." }, { status: 400 });
  if (hashInstagramUsername(parsed.data.myUsername) === source.targetInstagramUsernameHash) {
    return rejectResponse("same_as_target", "member");
  }

  const requesterIpHash = hashRequesterIp(request.headers);
  const limit = checkScrapedJoinRateLimit(requesterIpHash);
  if (!limit.allowed) return rejectResponse("rate_limited", "member");

  // 이미 있으면 createChallenge가 기존 공개 챌린지를 돌려준다(status: "duplicate").
  const created = await createChallenge(
    source.displayName,
    source.targetInstagramUsernameHash,
    source.targetInstagramUsernameMasked ?? source.displayName,
    "public",
  );
  const challenge = await getChallengeByToken(created.token);
  if (!challenge) throw new Error("public challenge missing after create");
  if (created.status === "created") await publishChallenge(challenge.id);

  const member = await ensureAccount({
    username: parsed.data.myUsername,
    challengeId: challenge.id,
    role: "member",
    requesterIpHash,
  });
  if (member.kind === "rejected") return rejectResponse(member.reason, "member");

  const body: GoPublicResult = {
    token: created.token,
    join: await toJoinProgress(challenge.id, null, member, challenge.targetInstagramUsernameHash),
  };
  return NextResponse.json(body);
}
