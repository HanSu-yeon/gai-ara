"use client";

import type { JoinProgress, MemberResult } from "@gai-ara/shared";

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

/**
 * 혼자보기는 챌린지 전체 거리(참여자 중 가장 가까운 사람 기준)가 아니라 이 기기에서
 * 확인한 내 거리만 보여준다. 로그인이 없으므로 내 결과는 이 브라우저에만 남긴다.
 * 아이디는 담지 않고 거리와 공통 맞팔 수만 담는다.
 */
const resultKey = (token: string) => `gai-ara:my-result:${token}`;

export function saveMyResult(token: string, result: MemberResult): void {
  try {
    localStorage.setItem(resultKey(token), JSON.stringify(result));
  } catch {
    // 저장 실패 — 다시 열면 아이디를 한 번 더 넣으면 된다.
  }
}

export function loadMyResult(token: string): MemberResult | null {
  try {
    const raw = localStorage.getItem(resultKey(token));
    return raw ? (JSON.parse(raw) as MemberResult) : null;
  } catch {
    return null;
  }
}

/**
 * "공개 챌린지로 함께 찾기"에서 내 아이디를 다시 묻지 않으려고, 이 챌린지에서 입력한
 * 내 아이디를 이 브라우저에만 남긴다. 서버로는 버튼을 누를 때만 다시 보낸다.
 */
const usernameKey = (token: string) => `gai-ara:my-username:${token}`;

export function saveMyUsername(token: string, username: string): void {
  try {
    localStorage.setItem(usernameKey(token), username);
  } catch {
    // 저장 실패 — 공개 전환 버튼만 안 보일 뿐이다.
  }
}

export function loadMyUsername(token: string): string | null {
  try {
    return localStorage.getItem(usernameKey(token));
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
