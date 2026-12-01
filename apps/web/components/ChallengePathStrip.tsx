import { Fragment } from "react";
import Image from "next/image";

const MAX_INDIVIDUAL_DOTS = 3;

/**
 * `/t/{token}`의 "길 발견" 결과 그림. 시작점과 대상 사이에 중간 사람 수(distance - 1)만큼
 * 이름 없는 점을 그린다. 4명 이상이면 "+N" 칩 하나로 줄인다. 중간 사람의 신원은 어떤
 * 형태로도 드러내지 않는다(AGENTS.md §1 원칙 4).
 *
 * 2026-12-01: 예전에는 대상 바로 앞 연결자를 여러 갈래(fan-out)로 펼쳤는데, 수집 그래프 v3는
 * 그 인원을 계산하지 않아 늘 1명짜리 괄호만 남았다. 점 하나가 괄호에 싸여 다른 의미가 있는
 * 것처럼 보였으므로 점만 그린다. 중간 사람은 챌린지에 참여하지 않은 사람일 수도 있어서
 * 점선 점으로 "누군지 모르는 사람"처럼 그린다(시안 C).
 */
export function ChallengePathStrip({
  startLabel,
  targetDisplayName,
  distance,
}: {
  /** 시작점 이름. 혼자보기는 "나", 공개 챌린지는 "우리". */
  startLabel: string;
  targetDisplayName: string;
  distance: number;
}) {
  const intermediaries = Math.max(distance - 1, 0);
  const slots: Array<{ type: "dot" } | { type: "chip"; count: number }> =
    intermediaries <= MAX_INDIVIDUAL_DOTS
      ? Array.from({ length: intermediaries }, () => ({ type: "dot" as const }))
      : [{ type: "chip", count: intermediaries }];

  return (
    <div
      className="mini-path challenge-path-strip"
      role="img"
      aria-label={
        intermediaries === 0
          ? `${startLabel}와 ${targetDisplayName}는 바로 이어져 있어요`
          : `${startLabel}에서 ${intermediaries}명을 거쳐 ${targetDisplayName}까지 이어져 있어요`
      }
    >
      <Endpoint label={startLabel} />
      {slots.map((slot, i) => (
        <Fragment key={i}>
          <span className="mini-path-line" />
          <div className="mini-path-item">
            {slot.type === "dot" ? <span className="mini-path-dot challenge-path-unknown" /> : <span className="challenge-path-chip">+{slot.count}</span>}
          </div>
        </Fragment>
      ))}
      <span className="mini-path-line" />
      <Endpoint label={targetDisplayName} />
    </div>
  );
}

function Endpoint({ label }: { label: string }) {
  return (
    <div className="mini-path-item">
      <Image src="/assets/gamgyul-default.png" alt="" width={38} height={41} className="mini-path-character" />
      <span className="mini-path-caption">{label}</span>
    </div>
  );
}
