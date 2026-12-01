import { NextResponse, type NextRequest } from "next/server";
import { challengeProgressRequestSchema } from "@gai-ara/shared";
import { getChallengeByToken } from "@/lib/challenges";
import { advanceJoin } from "@/lib/challenge-join";
import { isBackendConfigured } from "@/lib/env";

export const maxDuration = 60;

/**
 * 2026-12-01 수집 그래프 v3 — 참여 중인 클라이언트가 주기적으로 부른다.
 * 이 챌린지에 속한 작업 id만 받아들이고, 끝났으면 내 기준 결과를 한 번 준다.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  if (!isBackendConfigured()) {
    return NextResponse.json({ error: "지금은 서비스를 준비 중이에요." }, { status: 503 });
  }
  const { token } = await params;
  const challenge = await getChallengeByToken(token);
  if (!challenge) return NextResponse.json({ error: "존재하지 않는 챌린지예요." }, { status: 404 });

  const parsed = challengeProgressRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "요청 형식이 올바르지 않아요." }, { status: 400 });

  return NextResponse.json(await advanceJoin(challenge.id, challenge.targetInstagramUsernameHash, parsed.data.jobIds));
}
