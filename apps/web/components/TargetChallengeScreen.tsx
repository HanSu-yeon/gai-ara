"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import type { GoPublicResult, JoinProgress, MemberResult, ScrapedChallengeInfo } from "@gai-ara/shared";
import { BrandHeader, Centered, Character, StatusMessage } from "@/components/Brand";
import { ChallengePathStrip } from "@/components/ChallengePathStrip";
import { AdfitBanner } from "@/components/AdfitBanner";
import { ChallengeNetworkGraph } from "@/components/ChallengeNetworkGraph";
import { formatConnectionHeadline, formatConnectionPhrase } from "@/lib/distance-copy";
import { trackEvent } from "@/lib/analytics";
import { loadMyResult, loadMyUsername, postJson, saveMyResult, saveMyUsername, savePendingJoin, takePendingJoin } from "@/lib/join-client";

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
const INFO_REFRESH_MS = 30000;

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
  const router = useRouter();

  const [status, setStatus] = useState<LoadStatus>("loading");
  const [info, setInfo] = useState<ScrapedChallengeInfo | null>(null);
  // 2026-12-01: 링크로 들어온 사람이 버튼을 한 번 더 누르지 않게 입력칸을 처음부터 보여준다.
  const [join, setJoin] = useState<JoinState>({ kind: "form", error: null });
  const [myUsername, setMyUsername] = useState("");
  const [sharing, setSharing] = useState(false);
  const [savedUsername, setSavedUsername] = useState<string | null>(null);
  const [goPublic, setGoPublic] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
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
        if (progress.result) saveMyResult(token, progress.result);
        trackEvent("challenge_join_done", { found: progress.result?.distance != null });
        void loadInfo();
      } else if (progress.state === "failed") {
        setJoin({ kind: "failed", message: "인스타 정보를 다 불러오지 못했어요. 잠시 후 다시 시도해주세요." });
      } else {
        // 내 계정이 비공개거나 오늘 한도가 찼을 때 — 이유를 보여주고 다시 입력받는다.
        setJoin({ kind: "form", error: progress.message });
      }
    },
    [loadInfo, token],
  );

  useEffect(() => {
    void loadInfo();
    if (!pendingLoaded.current) {
      pendingLoaded.current = true;
      setSavedUsername(loadMyUsername(token));
      const pending = takePendingJoin(token);
      if (pending) applyProgress(pending);
      else {
        const saved = loadMyResult(token);
        if (saved) setJoin({ kind: "done", result: saved });
      }
    }
  }, [token, loadInfo, applyProgress]);

  // 공개 챌린지는 다른 사람이 참여하면 그림에 새 별이 생기도록 화면이 보이는 동안 가끔 다시 읽는다.
  const isPublicChallenge = info?.visibility === "public";
  useEffect(() => {
    if (!isPublicChallenge) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadInfo();
    }, INFO_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [isPublicChallenge, loadInfo]);

  // 보고 있는 동안 이어진 사람이 늘면 "새로운 열매가 열렸어요!"를 잠깐 보여준다. 처음 불러온 값은 제외한다.
  const [freshFruit, setFreshFruit] = useState(false);
  const lastReached = useRef<number | null>(null);
  const reachedNow = info?.visibility === "public" ? info.reachedCount : null;
  useEffect(() => {
    if (reachedNow === null) return;
    const previous = lastReached.current;
    lastReached.current = reachedNow;
    if (previous === null || reachedNow <= previous) return;
    setFreshFruit(true);
    const timer = window.setTimeout(() => setFreshFruit(false), 4000);
    return () => window.clearTimeout(timer);
  }, [reachedNow]);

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
      saveMyUsername(token, myUsername.trim());
      setSavedUsername(myUsername.trim());
      trackEvent("challenge_join", { source: "challenge" });
      applyProgress(progress);
    } catch (err) {
      setJoin({ kind: "form", error: err instanceof Error ? err.message : "참여하지 못했어요." });
    }
  }

  async function handleGoPublic() {
    if (!savedUsername) return;
    setGoPublic({ busy: true, error: null });
    try {
      const result = await postJson<GoPublicResult>(`/api/challenges/${token}/go-public`, { myUsername: savedUsername });
      trackEvent("challenge_go_public");
      savePendingJoin(result.token, result.join);
      saveMyUsername(result.token, savedUsername);
      router.push(`/t/${result.token}`);
    } catch (err) {
      setGoPublic({ busy: false, error: err instanceof Error ? err.message : "공개 챌린지로 옮기지 못했어요." });
    }
  }

  async function handleShareChallenge() {
    setSharing(true);
    const url = `${window.location.origin}/t/${token}`;
    try {
      if (navigator.share) {
        // `text`를 함께 넘기지 않는다 — 데스크톱 공유 시트의 "복사"가 text와 url을
        // 합쳐 클립보드에 넣어 링크가 깨진다. 문구는 OG 태그가 맡는다.
        const name = info?.displayName ?? "";
        const title = info?.visibility === "private" ? `나랑 ${name} 몇 다리일까?` : `우리 진짜 ${name}까지 닿을 수 있을까?`;
        await navigator.share({ title, url });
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

  const isPrivate = info.visibility === "private";
  const stillSearching = join.kind === "running" || join.kind === "submitting";
  // 큰 제목은 항상 내 거리다(2026-12-01). 챌린지 거리(참여자 중 최단)는 링크로 들어온 다른
  // 사람 기준일 수 있어서, 제목으로 쓰면 내가 대상과 바로 아는 것처럼 보였다. 공개 챌린지의
  // 참여자 전체 결과는 아래에 작게 덧붙인다.
  const myResult = join.kind === "done" ? join.result : join.kind === "running" ? join.partial ?? null : null;
  const shownDistance = myResult?.distance ?? null;
  const found = shownDistance !== null;
  const headline = found ? formatConnectionHeadline(shownDistance) : null;
  const showGoPublic = isPrivate && join.kind === "done" && !found && savedUsername !== null;

  if (!isPrivate) {
    return (
      <main className="brand-page">
        <BrandHeader />
        {/*
          2026-12-01 공개 챌린지: 주인공은 "우리"다. 전체 최단 거리는 보여주지 않는다(대상과
          맞팔인 사람이 한 명만 들어와도 1다리로 고정돼 보는 사람이 자기 얘기로 오해했다).
          참여자 수와 대상에게 이어진 사람 수, 그 두 숫자로 그린 상징 그림만 보여준다.
        */}
        <section className="universe-panel">
          <p className="universe-eyebrow">함께 가꾸는 귤밭</p>
          <h1 className="universe-title">
            우리는 <span className="universe-target">{info.displayName}</span>까지
            <br />
            이어질 수 있을까?
          </h1>
          <TargetMaskedUsername masked={info.targetInstagramUsernameMasked} displayName={info.displayName} />
          <p className="universe-intro">오늘은 닿지 못해도, 내일은 이어질지도 몰라요.</p>
          <ChallengeNetworkGraph
            seed={token}
            participantCount={info.participantCount}
            reachedCount={info.reachedCount}
            targetDisplayName={info.displayName}
          />
          {freshFruit && <p className="universe-mood is-fresh" role="status">새로운 열매가 열렸어요!</p>}
          <p className="universe-caption">실제 인맥 경로가 아닌 연결 현황을 표현한 귤밭이에요.</p>
          <div className="universe-stats">
            <div>
              <p className="universe-stat-number">{info.participantCount}<span>명</span></p>
              <p className="universe-stat-label">연결을 보탠 사람</p>
            </div>
            <div>
              <p className="universe-stat-number is-reached">{info.reachedCount}<span>명</span></p>
              <p className="universe-stat-label">{info.displayName}에게 이어진 사람</p>
            </div>
          </div>
          {myResult && (
            <div className="universe-my-result">
              <p className="universe-stat-label">나와 {info.displayName}</p>
              <p className="universe-my-distance">
                {myResult.distance !== null
                  ? formatConnectionPhrase(myResult.distance)
                  : "지금 탐색 범위에서는 아직 나와 이어지는 길을 찾지 못했어요."}
              </p>
              {myResult.distance === null && <p className="universe-caption">내 연결은 챌린지에 보태졌어요. 참여자가 늘수록 더 먼 길도 찾을 수 있어요.</p>}
            </div>
          )}
        </section>

        <JoinSection
          join={join}
          myUsername={myUsername}
          onUsernameChange={setMyUsername}
          onOpen={() => setJoin({ kind: "form", error: null })}
          onSubmit={handleJoin}
          displayName={info.displayName}
          isPrivate={false}
        />

        <button type="button" className="public-challenges-more mt-2" onClick={handleShareChallenge} disabled={sharing}>
          {sharing ? "공유하는 중…" : "챌린지 소문내기"}
        </button>
        {join.kind === "form" && <JoinNotes />}
        <AdfitBanner slot="result" className="mt-6" />
      </main>
    );
  }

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
          <ChallengePathStrip startLabel="나" targetDisplayName={info.displayName} distance={shownDistance as number} />
        </>
      ) : (
        <>
          <div className="duo-art" role="img" aria-label="아직 연결을 찾지 못한 귤 캐릭터 두 마리">
            <Character kind="curious" />
            <span className="duo-dots" aria-hidden="true"><span /><span /><span /></span>
            <Character kind="curious" className="duo-character-flip" />
          </div>
          <h1 className="upload-heading">
            나랑 <span className="challenge-target-name">{info.displayName}</span>
            <br />
            몇 다리일까?
          </h1>
          <TargetMaskedUsername masked={info.targetInstagramUsernameMasked} displayName={info.displayName} />
          {/*
            수집·3다리 검사가 아직 진행 중이면 "못 찾았다"고 먼저 말하지 않는다(2026-12-01,
            검사 중에 제목이 "2다리 안에서 못 찾았어요"로 보여 끝난 줄 알았다는 피드백).
          */}
          {stillSearching ? (
            <p className="subtitle">길을 찾고 있어요.</p>
          ) : join.kind === "done" ? (
            <>
              <p className="subtitle">아직 나와 이어지는 길을 못 찾았어요.</p>
              <p className="status-caption">
                서비스에 참여하는 사람이 많을수록 더 먼 길도 찾을 수 있어요.
              </p>
            </>
          ) : null}
        </>
      )}

      <JoinSection
        join={join}
        myUsername={myUsername}
        onUsernameChange={setMyUsername}
        onOpen={() => setJoin({ kind: "form", error: null })}
        onSubmit={handleJoin}
        displayName={info.displayName}
        isPrivate={isPrivate}
      />

      {/*
        2026-12-01: 혼자보기에서 길을 못 찾으면 같은 대상의 공개 챌린지로 옮겨 다른 사람의
        연결을 보탤 수 있게 한다. 입력한 아이디로 바로 참여시킨다(`go-public` 라우트).
      */}
      {showGoPublic && (
        <section className="mt-5">
          <button type="button" className="primary-button" onClick={handleGoPublic} disabled={goPublic.busy}>
            {goPublic.busy ? "옮기는 중…" : "공개 챌린지로 함께 찾기"}
          </button>
          <p className="status-caption">공개 챌린지는 {info.displayName} 이름과 가린 아이디로 목록에 올라가요.</p>
          {goPublic.error && <p className="error-message" role="alert">{goPublic.error}</p>}
        </section>
      )}

      <button type="button" className={join.kind === "done" && !showGoPublic ? "primary-button mt-5" : "public-challenges-more mt-4"} onClick={handleShareChallenge} disabled={sharing}>
        {sharing ? "공유하는 중…" : isPrivate ? "링크 공유하기" : "챌린지 공유하기"}
      </button>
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
  isPrivate,
}: {
  join: JoinState;
  myUsername: string;
  onUsernameChange: (value: string) => void;
  onOpen: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  displayName: string;
  isPrivate: boolean;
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
    return (
      <>
        <MemberResultNote result={join.result} displayName={displayName} />
        <button type="button" className="text-link text-xs mt-2" onClick={onOpen}>다른 아이디로 확인하기</button>
      </>
    );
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
      {isPrivate ? (
        <>
          <p className="viewer-distance-note">내 아이디를 넣으면 나와 {displayName} 사이를 바로 알려줘요.</p>
          <label htmlFor="joinMyUsername" className="field-label mt-4">내 인스타 아이디</label>
        </>
      ) : (
        <>
          {/* 공개 챌린지는 그림 아래에 작게 한 줄만 둔다(2026-12-01). */}
          <p className="join-hint">당신이 새로운 연결고리가 될지도 몰라요.</p>
          <label htmlFor="joinMyUsername" className="sr-only">내 인스타 아이디</label>
        </>
      )}
      <input
        id="joinMyUsername"
        value={myUsername}
        onChange={(event) => onUsernameChange(event.target.value)}
        placeholder={isPrivate ? "예: gai_ara" : "@내 인스타 아이디"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        pattern="@?[A-Za-z0-9._]{1,30}"
        className="username-input"
      />
      {join.error && <div role="alert" className="error-message"><p>{join.error}</p></div>}
      <button type="submit" className={isPrivate ? "primary-button mt-4" : "primary-button join-submit"} disabled={!myUsername.trim()}>{isPrivate ? "내 연결 찾아보기" : "내 연결 보태기"}</button>
      {/* 공개 챌린지는 "챌린지 소문내기" 버튼을 보태기 버튼 바로 아래 두고, 안내는 그 아래에 둔다. */}
      {isPrivate && <JoinNotes />}
    </form>
  );
}

function JoinNotes() {
  return (
    <>
      <p className="status-caption">공개 계정만 참여할 수 있어요. 맞팔 관계를 기반으로 연결을 탐색해요.</p>
      <p className="status-caption">건너건너 이어지는 중간 사람의 정보는 공개되지 않아요.</p>
    </>
  );
}

/**
 * 참여한 사람에게만 보이는 내 기준 결과. 공통 맞팔 수는 대상과 나 둘 다 수집돼
 * 있을 때만 나온다. 길이 없으면 실패처럼 보이지 않게, 실시간으로는 2다리까지 찾고
 * 3다리 이상은 쌓인 데이터로 찾는다는 걸 알린다.
 */
function MemberResultNote({
  result,
  displayName,
}: {
  result: MemberResult | null;
  displayName: string;
}) {
  if (!result) return <p className="viewer-distance-note mt-5">연결을 보탰어요.</p>;
  return (
    <div className="mt-5">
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
