import { NextResponse, type NextRequest } from "next/server";
import { isBackendConfigured } from "@/lib/env";
import { runRetention } from "@/lib/retention";

export const maxDuration = 300;

/**
 * 2026-12-01 보존 기간 정리 — Vercel Cron이 매일 부른다(`vercel.json`).
 * Vercel은 `Authorization: Bearer ${CRON_SECRET}`를 붙여 호출하므로, 같은 값이 아니면
 * 거절한다. `CRON_SECRET`이 없으면 아무도 부를 수 없게 막는다.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isBackendConfigured()) {
    return NextResponse.json({ error: "backend not configured" }, { status: 503 });
  }
  const result = await runRetention();
  return NextResponse.json(result);
}
