"use client";

import type { JoinProgress } from "@gai-ara/shared";

/**
 * 2026-12-01 수집 그래프 v3 — `/create`에서 시작한 참여를 `/t/{token}`이 이어받기
 * 위한 브라우저 저장. 작업 id와 결과만 담고 아이디는 담지 않는다. 저장소가 막혀
 * 있어도(사파리 비공개 모드 등) 화면은 동작해야 하므로 실패는 조용히 넘긴다.
 */
const key = (token: string) => `gai-ara:join:${token}`;

export function savePendingJoin(token: string, progress: JoinProgress): void {
  try {
    sessionStorage.setItem(key(token), JSON.stringify(progress));
  } catch {
    // 저장 실패 — 이어받지 못할 뿐 챌린지 자체는 정상이다.
  }
}

export function takePendingJoin(token: string): JoinProgress | null {
  try {
    const raw = sessionStorage.getItem(key(token));
    sessionStorage.removeItem(key(token));
    return raw ? (JSON.parse(raw) as JoinProgress) : null;
  } catch {
    return null;
  }
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof payload?.error === "string" ? payload.error : "잠시 문제가 생겼어요. 잠시 후 다시 시도해주세요.");
  }
  return payload as T;
}
