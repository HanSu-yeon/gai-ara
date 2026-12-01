"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { CreateScrapedChallengeResult } from "@gai-ara/shared";
import { AdfitBanner } from "@/components/AdfitBanner";
import { trackEvent } from "@/lib/analytics";
import { postJson, saveMyUsername, savePendingJoin } from "@/lib/join-client";

/**
 * 첫 화면의 빠른 확인 — 2026-12-01 첫 화면 단순화. 입력칸 두 개(내 아이디, 궁금한 사람
 * 아이디)와 버튼 하나로 "혼자보기" 챌린지를 만들고 결과 화면(`/t/{token}`)으로 보낸다.
 * 대상 이름은 받지 않는다 — 서버가 마스킹된 아이디를 이름으로 쓴다.
 */
export function QuickCheckForm() {
  const router = useRouter();
  const [myUsername, setMyUsername] = useState("");
  const [targetUsername, setTargetUsername] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!myUsername.trim() || !targetUsername.trim()) {
      setError("두 아이디를 모두 적어주세요.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await postJson<CreateScrapedChallengeResult>("/api/challenges", {
        targetUsername: targetUsername.trim(),
        myUsername: myUsername.trim(),
        visibility: "private",
      });
      trackEvent("quick_check_submit");
      if (result.join) savePendingJoin(result.token, result.join);
      saveMyUsername(result.token, myUsername.trim());
      router.push(`/t/${result.token}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "확인하지 못했어요. 잠시 후 다시 시도해주세요.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="upload-form quick-check-form">
      <label htmlFor="quickMyUsername" className="field-label">내 인스타 아이디</label>
      <input
        id="quickMyUsername"
        value={myUsername}
        onChange={(event) => { setMyUsername(event.target.value); setError(null); }}
        placeholder="예: my_id"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        pattern="@?[A-Za-z0-9._]{1,30}"
        className="username-input"
      />
      <label htmlFor="quickTargetUsername" className="field-label mt-4">궁금한 사람 아이디</label>
      <input
        id="quickTargetUsername"
        value={targetUsername}
        onChange={(event) => { setTargetUsername(event.target.value); setError(null); }}
        placeholder="예: friend_id"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        pattern="@?[A-Za-z0-9._]{1,30}"
        className="username-input"
      />
      {error && <div role="alert" className="error-message"><p>{error}</p></div>}
      <button type="submit" className="primary-button mt-6" disabled={submitting}>
        {submitting ? "인스타 계정을 확인하고 있어요…" : "몇 다리인지 확인하기"}
      </button>
      <p className="status-caption">비밀번호는 묻지 않아요. 중간 사람은 공개되지 않아요.</p>
      {submitting && <AdfitBanner slot="wait" className="mt-4" />}
    </form>
  );
}
