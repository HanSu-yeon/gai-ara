import { NextResponse } from "next/server";
import type { ScrapedChallengeInfo } from "@gai-ara/shared";
import { getChallengeByToken } from "@/lib/challenges";
import { countMembers, processPendingJobsForChallenge } from "@/lib/scrape-service";
import { isBackendConfigured } from "@/lib/env";

export const maxDuration = 60;

/**
 * `/t/{token}` 공개 조회 — 2026-12-01 수집 그래프 v3. 로그인과 무관하다.
 * 화면을 연 김에 이 챌린지의 미처리 수집 작업을 진행시킨다(참여한 사람이
 * 화면을 닫고 떠나도 결과가 반영되도록). 거리, 참여자 수, 대상에게 이어진 참여자 수만 내보내고, 대상의
 * 해시·평문 아이디, 참여자, 중간 사람은 내보내지 않는다.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!isBackendConfigured()) {
    return NextResponse.json({ error: "지금은 서비스를 준비 중이에요. 잠시 후 다시 시도해주세요." }, { status: 503 });
  }

  const { token } = await params;
  let challenge = await getChallengeByToken(token);
  if (!challenge) return NextResponse.json({ error: "존재하지 않는 챌린지예요." }, { status: 404 });

  try {
    await processPendingJobsForChallenge(challenge.id);
    challenge = (await getChallengeByToken(token)) ?? challenge;
  } catch {
    // 수집 진행 실패는 조회를 막지 않는다 — 저장된 마지막 결과를 그대로 보여준다.
  }

  const body: ScrapedChallengeInfo = {
    displayName: challenge.displayName,
    visibility: challenge.visibility,
    targetInstagramUsernameMasked: challenge.targetInstagramUsernameMasked,
    status: challenge.resultDistance === null ? "searching" : "found",
    distance: challenge.resultDistance,
    participantCount: await countMembers(challenge.id),
    reachedCount: challenge.resultReachedCount,
    distanceGroups: challenge.visibility === "public" ? challenge.distanceGroups : null,
  };
  return NextResponse.json(body);
}
