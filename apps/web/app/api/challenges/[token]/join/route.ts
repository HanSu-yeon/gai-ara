import { NextResponse, type NextRequest } from "next/server";
import { joinScrapedChallengeSchema } from "@gai-ara/shared";
import { getChallengeByToken } from "@/lib/challenges";
import { isHikerConfigured } from "@/lib/hiker";
import { toJoinProgress } from "@/lib/challenge-join";
import { hashInstagramUsername } from "@/lib/instagram-identity";
import { ensureAccount, hashRequesterIp } from "@/lib/scrape-service";
import { isBackendConfigured } from "@/lib/env";
import { rejectResponse } from "@/lib/scrape-messages";
import { checkScrapedJoinRateLimit } from "@/lib/rate-limit";

export const maxDuration = 150;

/**
 * 2026-12-01 수집 그래프 v3 — "나도 연결 보태기". 로그인 없이 내 인스타
 * 아이디만 받는다. 내 계정을 수집(30일 캐시)하고, 끝나면 이 챌린지의
 * 시작점에 넣는다. 본인 확인은 하지 않는다(결과는 거리 숫자뿐이다).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  if (!isBackendConfigured() || !isHikerConfigured()) {
    return NextResponse.json({ error: "지금은 서비스를 준비 중이에요. 잠시 후 다시 시도해주세요." }, { status: 503 });
  }

  const { token } = await params;
  const challenge = await getChallengeByToken(token);
  if (!challenge) return NextResponse.json({ error: "존재하지 않는 챌린지예요." }, { status: 404 });

  const parsed = joinScrapedChallengeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "인스타 아이디를 확인해주세요." }, { status: 400 });
  if (hashInstagramUsername(parsed.data.myUsername) === challenge.targetInstagramUsernameHash) {
    return rejectResponse("same_as_target", "member");
  }

  const requesterIpHash = hashRequesterIp(request.headers);
  // 돈이 드는 수집은 DB 장부가 막고, 여기서는 캐시된 계정으로 재계산을 반복 일으키는 것만 막는다.
  const limit = checkScrapedJoinRateLimit(requesterIpHash);
  if (!limit.allowed) return rejectResponse("rate_limited", "member");

  const member = await ensureAccount({
    username: parsed.data.myUsername,
    challengeId: challenge.id,
    role: "member",
    requesterIpHash,
  });
  if (member.kind === "rejected") return rejectResponse(member.reason, "member");
  return NextResponse.json(await toJoinProgress(challenge.id, null, member, challenge.targetInstagramUsernameHash));
}
