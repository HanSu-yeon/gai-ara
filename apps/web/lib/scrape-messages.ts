import { NextResponse } from "next/server";
import type { ScrapeRejectReason } from "@gai-ara/shared";

/**
 * 2026-12-01 수집 그래프 v3 — 수집 거절 사유별 안내 문구. 입력한 계정 자신에
 * 대한 사실(비공개, 없음)만 알려주고, 다른 계정이나 그래프 상태는 말하지 않는다.
 */
const MEMBER_MESSAGES: Record<ScrapeRejectReason, string> = {
  private: "비공개 계정은 연결을 찾을 수 없어요. 공개 계정으로 바꾸면 참여할 수 있어요.",
  not_found: "그 아이디의 인스타 계정을 찾지 못했어요. 아이디를 다시 확인해주세요.",
  opted_out: "이 계정은 수집하지 않도록 요청된 계정이에요.",
  budget: "오늘 찾을 수 있는 양이 다 찼어요. 내일 다시 시도해주세요.",
  rate_limited: "오늘은 더 찾을 수 없어요. 내일 다시 시도해주세요.",
  upstream: "인스타 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요.",
  same_as_target: "대상과 내 아이디가 같아요.",
};

const TARGET_MESSAGES: Partial<Record<ScrapeRejectReason, string>> = {
  private: "대상이 비공개 계정이라 챌린지를 만들 수 없어요.",
  not_found: "대상 아이디의 인스타 계정을 찾지 못했어요. 아이디를 다시 확인해주세요.",
  opted_out: "이 계정은 챌린지 대상이 될 수 없어요.",
};

const STATUS: Record<ScrapeRejectReason, number> = {
  private: 422,
  not_found: 422,
  opted_out: 422,
  same_as_target: 422,
  budget: 429,
  rate_limited: 429,
  upstream: 502,
};

export function rejectMessage(reason: ScrapeRejectReason, who: "target" | "member"): string {
  return (who === "target" ? TARGET_MESSAGES[reason] : undefined) ?? MEMBER_MESSAGES[reason];
}

export function rejectResponse(reason: ScrapeRejectReason, who: "target" | "member"): NextResponse {
  return NextResponse.json({ error: rejectMessage(reason, who), reason, who }, { status: STATUS[reason] });
}
