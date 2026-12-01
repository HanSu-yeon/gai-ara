"use client";

import { useState, type FormEvent } from "react";
import { BrandHeader } from "@/components/Brand";
import { postJson } from "@/lib/join-client";

/**
 * 2026-12-01 수집 그래프 v3 — 내 인스타 계정을 가이 알아? 그래프에서 뺀다.
 * 계정이 원래 그래프에 있었는지는 알려주지 않는다(조회 수단이 되지 않도록
 * 항상 같은 완료 문구를 보여준다).
 */
export default function OptOutScreen() {
  const [username, setUsername] = useState("");
  const [state, setState] = useState<"idle" | "submitting" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim()) return;
    setState("submitting");
    setError(null);
    try {
      await postJson("/api/opt-out", { username: username.trim() });
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "요청하지 못했어요.");
      setState("idle");
    }
  }

  return (
    <main className="brand-page">
      <BrandHeader back />
      <h1 className="upload-heading">내 계정 빼기</h1>
      {state === "done" ? (
        <p className="subtitle">
          요청을 처리했어요.
          <br />
          이 계정은 앞으로 연결 찾기에 쓰이지 않아요.
        </p>
      ) : (
        <>
          <p className="subtitle">
            가이 알아?는 공개 계정의 맞팔 관계로 길을 찾아요.
            <br />
            내 계정을 빼면 관련 연결과 나를 대상으로 한 챌린지가 지워지고,
            <br />
            앞으로도 수집하지 않아요.
          </p>
          <form onSubmit={handleSubmit} className="upload-form">
            <label htmlFor="optOutUsername" className="field-label">내 인스타 아이디</label>
            <input
              id="optOutUsername"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="예: @gai_ara"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              pattern="@?[A-Za-z0-9._]{1,30}"
              className="username-input"
            />
            {error && <div role="alert" className="error-message"><p>{error}</p></div>}
            <button type="submit" className="primary-button mt-6" disabled={state === "submitting" || !username.trim()}>
              {state === "submitting" ? "처리하는 중…" : "내 계정 빼기"}
            </button>
          </form>
        </>
      )}
    </main>
  );
}
