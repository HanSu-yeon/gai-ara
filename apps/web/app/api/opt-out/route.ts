import { NextResponse, type NextRequest } from "next/server";
import { optOutSchema } from "@gai-ara/shared";
import { hashRequesterIp, optOutAccount } from "@/lib/scrape-service";
import { checkOptOutRateLimit } from "@/lib/rate-limit";
import { isBackendConfigured } from "@/lib/env";

/**
 * 2026-12-01 수집 그래프 v3 — 내 계정을 그래프에서 빼달라는 요청. 그 계정의
 * 맞팔, 다른 계정 목록 속 그 계정, 참여 기록, 그 계정을 대상으로 한 챌린지를
 * 지우고 앞으로 수집하지 않는다. 계정이 그래프에 있었는지는 알려주지 않는다.
 */
export async function POST(request: NextRequest) {
  if (!isBackendConfigured()) {
    return NextResponse.json({ error: "지금은 서비스를 준비 중이에요." }, { status: 503 });
  }
  // opt-out은 되돌릴 수 없고 전체 재계산을 일으키므로 IP당 횟수를 묶는다.
  if (!checkOptOutRateLimit(hashRequesterIp(request.headers)).allowed) {
    return NextResponse.json({ error: "잠시 후 다시 시도해주세요." }, { status: 429 });
  }
  const parsed = optOutSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "인스타 아이디를 확인해주세요." }, { status: 400 });
  await optOutAccount(parsed.data.username);
  return NextResponse.json({ ok: true });
}
