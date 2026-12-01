"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { CreateScrapedChallengeResult } from "@gai-ara/shared";
import { BrandHeader, Character } from "@/components/Brand";
import { trackEvent } from "@/lib/analytics";
import { postJson, savePendingJoin } from "@/lib/join-client";

/**
 * `/create` — 2026-12-01 수집 그래프 v3. 로그인 없이 대상 이름과 인스타
 * 아이디만 넣으면 챌린지가 만들어진다. 내 아이디도 넣으면 만들자마자 첫
 * 참여자가 된다. 대상이 비공개거나 없는 계정이면 만들 수 없다.
 *
 * 같은 대상의 챌린지가 이미 있으면 새로 만들지 않고 그 챌린지로 보낸다
 * (내 아이디를 넣었다면 그 챌린지에 참여시킨다).
 */
export default function CreateChallengeScreen() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [targetUsername, setTargetUsername] = useState("");
  const [myUsername, setMyUsername] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!displayName.trim() || !targetUsername.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const result = await postJson<CreateScrapedChallengeResult>("/api/challenges", {
        displayName: displayName.trim(),
        targetUsername: targetUsername.trim(),
        myUsername: myUsername.trim() || undefined,
      });
      trackEvent(result.status === "created" ? "challenge_create" : "challenge_duplicate_open", {
        with_member: Boolean(myUsername.trim()),
      });
      if (result.join) savePendingJoin(result.token, result.join);
      router.push(`/t/${result.token}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "챌린지를 만들지 못했어요. 잠시 후 다시 시도해주세요.");
      setSubmitting(false);
    }
  }

  return (
    <main className="brand-page">
      <BrandHeader back />
      <Character kind="curious" className="result-character" />
      <h1 className="upload-heading">
        누구까지
        <br />
        이어질 수 있을까요?
      </h1>
      <p className="subtitle">
        궁금한 사람의 인스타 아이디를 적으면
        <br />
        서로 팔로우하는 사이를 따라 길을 찾아봐요.
      </p>
      <p className="status-caption">만든 챌린지는 공개 목록에 올라가서 누구나 볼 수 있어요.</p>
      <form onSubmit={handleSubmit} className="upload-form">
        <div className="mt-6">
          <label htmlFor="challengeDisplayName" className="field-label">대상 이름</label>
          <input
            id="challengeDisplayName"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="예: 감귤"
            maxLength={30}
            required
            className="username-input"
          />
        </div>
        <div className="mt-4">
          <label htmlFor="challengeTargetUsername" className="field-label">대상 인스타 아이디</label>
          <input
            id="challengeTargetUsername"
            value={targetUsername}
            onChange={(event) => setTargetUsername(event.target.value)}
            placeholder="예: @gai_ara"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            pattern="@?[A-Za-z0-9._]{1,30}"
            className="username-input"
          />
          <p className="text-xs text-ink/50 mt-1">공개 계정만 대상이 될 수 있어요.</p>
        </div>
        <div className="mt-4">
          <label htmlFor="challengeMyUsername" className="field-label">내 인스타 아이디 (선택)</label>
          <input
            id="challengeMyUsername"
            value={myUsername}
            onChange={(event) => setMyUsername(event.target.value)}
            placeholder="넣으면 바로 내 연결로 찾아봐요"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            pattern="@?[A-Za-z0-9._]{1,30}"
            className="username-input"
          />
        </div>
        {error && (
          <div role="alert" className="error-message">
            <p>{error}</p>
          </div>
        )}
        <button type="submit" className="primary-button mt-6" disabled={submitting || !displayName.trim() || !targetUsername.trim()}>
          {submitting ? "인스타 계정을 확인하고 있어요…" : "챌린지 만들기"}
        </button>
        {submitting && <p className="status-caption">최대 1분 정도 걸릴 수 있어요.</p>}
        <p className="status-caption">비밀번호는 묻지 않아요. 건너건너 이어지는 중간 사람은 공개되지 않아요.</p>
      </form>
      <a href="/opt-out" className="text-link text-xs mt-4">내 계정이 쓰이지 않게 하고 싶어요</a>
    </main>
  );
}
