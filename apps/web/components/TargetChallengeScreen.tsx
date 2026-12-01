"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import type { JoinProgress, MemberResult, ScrapedChallengeInfo } from "@gai-ara/shared";
import { BrandHeader, Centered, Character, StatusMessage } from "@/components/Brand";
import { ChallengePathStrip } from "@/components/ChallengePathStrip";
import { AdfitBanner } from "@/components/AdfitBanner";
import { formatConnectionHeadline, formatConnectionPhrase } from "@/lib/distance-copy";
import { trackEvent } from "@/lib/analytics";
import { postJson, takePendingJoin } from "@/lib/join-client";

type LoadStatus = "loading" | "not-found" | "error" | "ready";
type JoinState =
  | { kind: "form"; error: string | null }
  | { kind: "submitting" }
  | { kind: "running"; jobIds: string[]; partial?: MemberResult }
  | { kind: "done"; result: MemberResult | null }
  | { kind: "failed"; message: string };

const POLL_INTERVAL_MS = 5000;
const MAX_POLLS = 120;
const MAX_POLL_ERRORS = 3;

/**
 * `/t/{token}` — 2026-12-01 수집 그래프 v3. 혼자보기(`visibility = private`)는 "나랑
 * {이름} 몇 다리일까?" 문구를 쓰고 참여자 수를 보여주지 않는다. 로그인 없이 열리고, "나도 연결
 * 보태기"는 내 인스타 아이디만 받는다. 수집이 끝날 때까지 여기서 상태를 묻고,
 * 끝나면 내 기준 결과(거리, 대상과의 공통 맞팔 수)를 한 번 보여준다.
 *
 * 챌린지 전체 결과는 거리 숫자와 참여자 수뿐이다. 중간 사람과 참여자는
 * 어떤 형태로도 보여주지 않는다.
 */
export default function TargetChallengeScreen() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [status, setStatus] = useState<LoadStatus>("loading");
  const [info, setInfo] = useState<ScrapedChallengeInfo | null>(null);
  // 2026-12-01: 링크로 들어온 사람이 버튼을 한 번 더 누르지 않게 입력칸을 처음부터 보여준다.
  const [join, setJoin] = useState<JoinState>({ kind: "form", error: null });
  const [myUsername, setMyUsername] = useState("");
  const [sharing, setSharing] = useState(false);
  const pendingLoaded = useRef(false);

  const loadInfo = useCallback(
    () =>
      fetch(`/api/challenges/${token}`)
        .then(async (response) => {
          if (!response.ok) {
            setStatus(response.status === 404 ? "not-found" : "error");
            return;
          }
          setInfo((await response.json()) as ScrapedChallengeInfo);
          setStatus("ready");
        })
        .catch(() => setStatus("error")),
    [token],
  );

  const applyProgress = useCallback(
    (progress: JoinProgress) => {
      if (progress.state === "running") setJoin({ kind: "running", jobIds: progress.jobIds, partial: progress.partial });
      else if (progress.state === "done") {
        setJoin({ kind: "done", result: progress.result });
        trackEvent("challenge_join_done", { found: progress.result?.distance != null });
        void loadInfo();
      } else if (progress.state === "failed") {
        setJoin({ kind: "failed", message: "인스타 정보를 다 불러오지 못했어요. 잠시 후 다시 시도해주세요." });
      } else {
        // 내 계정이 비공개거나 오늘 한도가 찼을 때 — 이유를 보여주고 다시 입력받는다.
        setJoin({ kind: "form", error: progress.message });
      }
    },
    [loadInfo],
  );

  useEffect(() => {
    void loadInfo();
    if (!pendingLoaded.current) {
      pendingLoaded.current = true;
      const pending = takePendingJoin(token);
      if (pending) applyProgress(pending);
    }
  }, [token, loadInfo, applyProgress]);

  // 수집이 오래 걸리면(최대 약 10분) 화면에서 기다리기를 멈춘다. 서버 쪽 작업은
  // 계속되고, 다음에 이 화면을 열 때 결과가 반영된다. 일시적인 네트워크 오류는
  // 몇 번까지 다시 묻는다.
  const pollCount = useRef(0);
  const pollErrors = useRef(0);
  useEffect(() => {
    if (join.kind !== "running") {
      pollCount.current = 0;
      pollErrors.current = 0;
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      pollCount.current += 1;
      if (pollCount.current > MAX_POLLS) {
        setJoin({ kind: "failed", message: "생각보다 오래 걸리고 있어요. 조금 뒤에 이 화면을 다시 열면 결과가 반영돼 있을 거예요." });
        return;
      }
      try {
        const progress = await postJson<JoinProgress>(`/api/challenges/${token}/progress`, { jobIds: join.jobIds });
        pollErrors.current = 0;
        if (!cancelled) applyProgress(progress);
      } catch (err) {
        if (cancelled) return;
        pollErrors.current += 1;
        if (pollErrors.current >= MAX_POLL_ERRORS) {
          setJoin({ kind: "failed", message: err instanceof Error ? err.message : "잠시 문제가 생겼어요." });
        } else {
          setJoin({ kind: "running", jobIds: join.jobIds, partial: join.partial });
        }
      }
    }, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [join, token, applyProgress]);

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!myUsername.trim()) return;
    setJoin({ kind: "submitting" });
    try {
      const progress = await postJson<JoinProgress>(`/api/challenges/${token}/join`, { myUsername: myUsername.trim() });
      trackEvent("challenge_join", { source: "challenge" });
      applyProgress(progress);
    } catch (err) {
      setJoin({ kind: "form", error: err instanceof Error ? err.message : "참여하지 못했어요." });
    }
  }

  async function handleShareChallenge() {
    setSharing(true);
    const url = `${window.location.origin}/t/${token}`;
    try {
      if (navigator.share) {
        // `text`를 함께 넘기지 않는다 — 데스크톱 공유 시트의 "복사"가 text와 url을
        // 합쳐 클립보드에 넣어 링크가 깨진다. 문구는 OG 태그가 맡는다.
        await navigator.share({ title: `우리 진짜 ${info?.displayName ?? ""}까지 닿을 수 있을까?`.trim(), url });
      } else {
        await navigator.clipboard.writeText(url);
      }
      trackEvent("challenge_share", { status: info?.status ?? "unknown" });
      fetch(`/api/challenges/${token}/share`, { method: "POST" }).catch(() => {});
    } catch {
      // 공유 취소 — 조용히 무시한다.
    } finally {
      setSharing(false);
    }
  }

  if (status === "loading") {
    return (
      <Centered character="search">
        <StatusMessage>불러오는 중…</StatusMessage>
      </Centered>
    );
  }
  if (status === "error") {
    return (
      <Centered character="search">
        <StatusMessage>잠시 문제가 생겼어요.<br />잠시 후 다시 열어주세요.</StatusMessage>
      </Centered>
    );
  }
  if (status === "not-found" || !info) {
    return (
      <Centered character="search">
        <StatusMessage>존재하지 않는 챌린지예요.</StatusMessage>
      </Centered>
    );
  }

  const found = info.status === "found" && info.distance !== null;
  const isPrivate = info.visibility === "private";
  const stillSearching = join.kind === "running" || join.kind === "submitting";
  const headline = found ? formatConnectionHeadline(info.distance as number) : null;

  return (
    <main className="brand-page">
      <BrandHeader />
      {found && headline ? (
        <>
          <h1 className="upload-heading">찾았다!</h1>
          <p className="subtitle mt-2">
            {info.displayName}까지
            <br />
            {headline.top} {headline.bottom === "아는 사이" ? "이어지는 길을 발견했어요" : headline.bottom}
          </p>
          <TargetMaskedUsername masked={info.targetInstagramUsernameMasked} displayName={info.displayName} />
          <ChallengePathStrip targetDisplayName={info.displayName} distance={info.distance as number} lastConnectorCount={1} visibleLastConnectorNames={[]} />
        </>
      ) : (
        <>
          <div className="duo-art" role="img" aria-label="아직 연결을 찾지 못한 귤 캐릭터 두 마리">
            <Character kind="curious" />
            <span className="duo-dots" aria-hidden="true"><span /><span /><span /></span>
            <Character kind="curious" className="duo-character-flip" />
          </div>
          <h1 className="upload-heading">
            {isPrivate ? (
              <>
                나랑 <span className="challenge-target-name">{info.displayName}</span>
                <br />
                몇 다리일까?
              </>
            ) : (
              <>
                우리 진짜 <span className="challenge-target-name">{info.displayName}까지</span>
                <br />
                닿을 수 있을까?
              </>
            )}
          </h1>
          <TargetMaskedUsername masked={info.targetInstagramUsernameMasked} displayName={info.displayName} />
          {/*
            수집·3다리 검사가 아직 진행 중이면 "못 찾았다"고 먼저 말하지 않는다(2026-12-01,
            검사 중에 제목이 "2다리 안에서 못 찾았어요"로 보여 끝난 줄 알았다는 피드백).
          */}
          {stillSearching ? (
            <p className="subtitle">길을 찾고 있어요.</p>
          ) : (
            <>
              <p className="subtitle">{isPrivate ? "아직 길을 못 찾았어요." : "아직 가는 길을 찾고 있어요."}</p>
              <p className="status-caption">
                친구들이 확인할수록 더 먼 길도 찾을 수 있어요.
              </p>
            </>
          )}
        </>
      )}
      {!isPrivate && <p className="status-caption">{info.participantCount}명이 연결을 보탰어요.</p>}

      <JoinSection
        join={join}
        myUsername={myUsername}
        onUsernameChange={setMyUsername}
        onOpen={() => setJoin({ kind: "form", error: null })}
        onSubmit={handleJoin}
        displayName={info.displayName}
      />

      <button type="button" className={join.kind === "done" ? "primary-button mt-5" : "public-challenges-more mt-4"} onClick={handleShareChallenge} disabled={sharing}>
        {sharing ? "공유하는 중…" : isPrivate ? "링크 공유하기" : "챌린지 공유하기"}
      </button>
      <Link href="/create" className="text-link text-xs mt-4">다른 사람으로 만들어보기 →</Link>
      <AdfitBanner slot="result" className="mt-6" />
    </main>
  );
}

function JoinSection({
  join,
  myUsername,
  onUsernameChange,
  onOpen,
  onSubmit,
  displayName,
}: {
  join: JoinState;
  myUsername: string;
  onUsernameChange: (value: string) => void;
  onOpen: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  displayName: string;
}) {
  if (join.kind === "running" && join.partial) {
    // 1~2다리 결과를 먼저 보여주고, 3다리 검사는 이어서 기다린다.
    return (
      <>
        <MemberResultNote result={join.partial} displayName={displayName} />
        <section className="analysis-state mt-4" role="status" aria-live="polite">
          <div className="progress-track" />
          <p className="status-caption">
            3다리까지 더 찾아보고 있어요…
            <br />
            1~2분 더 걸려요. 화면을 닫지 말고 기다려주세요.
          </p>
          <AdfitBanner slot="wait" className="mt-4" />
        </section>
      </>
    );
  }
  if (join.kind === "running" || join.kind === "submitting") {
    return (
      <section className="analysis-state mt-5" role="status" aria-live="polite">
        <div className="progress-track" />
        <p className="status-caption">
          {join.kind === "submitting" ? "인스타 계정을 확인하고 있어요…" : "찾아보고 있어요…"}
          <br />
          1분 정도 걸려요. 화면을 닫지 말고 기다려주세요.
        </p>
        <AdfitBanner slot="wait" className="mt-4" />
      </section>
    );
  }
  if (join.kind === "done") {
    return <MemberResultNote result={join.result} displayName={displayName} />;
  }
  if (join.kind === "failed") {
    return (
      <>
        <p className="error-message" role="alert">{join.message}</p>
        <button type="button" className="text-link text-xs mt-2" onClick={onOpen}>다시 시도하기</button>
      </>
    );
  }
  return (
    <form onSubmit={onSubmit} className="upload-form mt-5">
      {/*
        2026-12-01: "나도 연결 보태기"는 남을 돕는 말이라 들어온 사람이 아이디를 넣을 이유가
        안 보였다. 넣으면 나한테 무엇이 돌아오는지(나와 이 사람 몇 다리)를 먼저 말한다.
      */}
      <p className="viewer-distance-note">내 아이디를 넣으면 나와 {displayName} 사이도 바로 알려줘요.</p>
      <label htmlFor="joinMyUsername" className="field-label mt-4">내 인스타 아이디</label>
      <input
        id="joinMyUsername"
        value={myUsername}
        onChange={(event) => onUsernameChange(event.target.value)}
        placeholder="예: gai_ara"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        pattern="@?[A-Za-z0-9._]{1,30}"
        className="username-input"
      />
      {join.error && <div role="alert" className="error-message"><p>{join.error}</p></div>}
      <button type="submit" className="primary-button mt-4" disabled={!myUsername.trim()}>나랑은 몇 다리인지 보기</button>
      <p className="status-caption">공개 계정만 참여할 수 있어요. 비밀번호는 묻지 않아요.</p>
      <p className="status-caption">건너건너 이어지는 중간 사람의 정보는 공개되지 않아요.</p>
    </form>
  );
}

/**
 * 참여한 사람에게만 보이는 내 기준 결과. 공통 맞팔 수는 대상과 나 둘 다 수집돼
 * 있을 때만 나온다. 길이 없으면 실패처럼 보이지 않게, 실시간으로는 2다리까지 찾고
 * 3다리 이상은 쌓인 데이터로 찾는다는 걸 알린다.
 */
function MemberResultNote({ result, displayName }: { result: MemberResult | null; displayName: string }) {
  if (!result) return <p className="viewer-distance-note mt-5">연결을 보탰어요.</p>;
  return (
    <div className="mt-5">
      {/* 길이 없을 때는 위 제목과 안내가 이미 설명하므로 같은 말을 반복하지 않는다. */}
      {result.distance !== null && (
        <p className="viewer-distance-note">나는 {formatConnectionPhrase(result.distance)}</p>
      )}
      {result.commonMutuals !== null && result.commonMutuals > 0 && (
        <p className="status-caption">{displayName}님과 같이 아는 사람이 {result.commonMutuals}명 있어요.</p>
      )}
    </div>
  );
}

function TargetMaskedUsername({ masked, displayName }: { masked: string | null; displayName?: string }) {
  // 첫 화면 빠른 확인은 마스킹된 아이디를 이름으로 쓰므로, 같은 값을 두 번 보여주지 않는다.
  if (!masked || masked === displayName) return null;
  return <p className="target-masked-username">{masked}</p>;
}
