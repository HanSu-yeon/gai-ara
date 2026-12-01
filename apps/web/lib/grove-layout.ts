/**
 * 공개 챌린지 "밤의 귤밭" 그림의 배치(2026-12-01). 참여자 수와 대상에게 이어진 참여자 수,
 * 두 집계 숫자와 챌린지 token만으로 정한다. 실제 사람·관계·경로는 들어오지 않는다.
 * 그리기는 `components/ChallengeNetworkGraph.tsx`가 맡는다.
 */

/** 그림 좌표계. 대상이 가운데(0, 0)이고 반지름 150 안에 모든 점이 들어간다. */
export const RADIUS = 150;
/** 그림에 그리는 참여자(잎·귤)의 최대 수. 더 많으면 귤과 잎의 비율로 줄여 그린다. */
export const MAX_PARTICIPANT_NODES = 60;
/** 풍성함을 위한 장식 점 수. 참여자가 늘어도 그대로라 기존 점과 가지가 바뀌지 않는다. */
export const DECOR_COUNT = 64;

export interface GroveNode {
  /** 애니메이션 기록용 고정 키. 참여자가 늘어도 기존 점의 키는 바뀌지 않는다. */
  key: string;
  x: number;
  y: number;
  r: number;
  phase: number;
  angle: number;
  person: boolean;
}

/** token과 번호로 정해지는 0~1 난수. 같은 챌린지는 늘 같은 모양이 된다. */
function seeded(seed: string, index: number, salt: string): number {
  let h = 2166136261;
  const text = `${seed}:${salt}:${index}`;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function polar(seed: string, index: number, salt: string, rMin: number, rMax: number) {
  const angle = seeded(seed, index, `${salt}a`) * Math.PI * 2;
  const radius = rMin + Math.sqrt(seeded(seed, index, `${salt}r`)) * (rMax - rMin);
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

/**
 * 60명이 넘으면 그림은 60자리로 줄이고, 귤 수는 실제 연결 비율에 맞춘다. 한 명이라도 이어졌으면
 * 귤 하나는 보이고, 한 명이라도 아직이면 잎 하나는 남긴다. 화면의 숫자는 늘 정확한 집계를 쓴다.
 */
export function visibleCounts(participantCount: number, reachedCount: number): { slots: number; fruits: number } {
  const reached = Math.max(0, Math.min(reachedCount, participantCount));
  if (participantCount <= MAX_PARTICIPANT_NODES) return { slots: participantCount, fruits: reached };
  const scaled = Math.round((MAX_PARTICIPANT_NODES * reached) / participantCount);
  const fruits = Math.min(Math.max(scaled, reached > 0 ? 1 : 0), reached < participantCount ? MAX_PARTICIPANT_NODES - 1 : MAX_PARTICIPANT_NODES);
  return { slots: MAX_PARTICIPANT_NODES, fruits };
}

function nearestAmong(nodes: GroveNode[], from: GroveNode, candidates: number[], count: number): number[] {
  return candidates
    .map((j) => ({ j, d: Math.hypot(nodes[j]!.x - from.x, nodes[j]!.y - from.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map(({ j }) => j);
}

/**
 * 귤밭은 자라기만 한다(2026-12-01).
 * - 장식 점은 늘 같은 수, 같은 자리다. 참여자 자리(잎·귤)는 번호마다 자리가 고정이다.
 * - 가지는 "먼저 생긴 점" 쪽으로만 잇는다. 그래서 새 자리가 생겨도 기존 가지는 그대로고,
 *   새 자리의 가지만 더해진다.
 * - 귤은 자리 번호 0번부터 차례로 연다. 참여자가 늘었다고 귤이 잎으로 돌아가지 않는다.
 *   이어진 사람 수가 실제로 줄면 가장 늦게 열린 귤부터 잎으로 돌아간다.
 * - 자리 번호는 사람이 아니다. 화면에 순서나 신원을 드러내지 않고, 위치는 token 난수다.
 * - 대상까지 가는 주황 길은 장식 점만 거쳐 간다. 실제 경로와 무관하다.
 * 같은 token, 같은 숫자면 언제 열어도 같은 그림이다.
 */
export function buildGroveLayout(seed: string, slots: number, fruits: number) {
  const nodes: GroveNode[] = [];
  for (let i = 0; i < DECOR_COUNT; i += 1) {
    const p = polar(seed, i, "amb", 34, RADIUS);
    nodes.push({
      key: `d${i}`,
      ...p,
      r: 2.2 + seeded(seed, i, "ambs") * 1.4,
      phase: seeded(seed, i, "ph") * 6.28,
      angle: seeded(seed, i, "rot") * Math.PI,
      person: false,
    });
  }
  for (let i = 0; i < slots; i += 1) {
    const p = polar(seed, i, "per", 50, RADIUS - 6);
    nodes.push({ key: `p${i}`, ...p, r: 4.2, phase: seeded(seed, i, "pph") * 6.28, angle: seeded(seed, i, "prot") * 0.8 - 0.4, person: true });
  }

  const edges: Array<[number, number]> = [];
  for (let i = 1; i < nodes.length; i += 1) {
    const earlier = Array.from({ length: i }, (_, j) => j);
    nearestAmong(nodes, nodes[i]!, earlier, 2).forEach((j) => edges.push([j, i]));
  }

  const decor = Array.from({ length: DECOR_COUNT }, (_, j) => j);
  const paths: Array<{ key: string; chain: number[] }> = [];
  for (let slot = 0; slot < fruits; slot += 1) {
    const start = DECOR_COUNT + slot;
    const chain = [start];
    let current = nodes[start]!;
    for (let step = 0; step < 6; step += 1) {
      const radius = Math.hypot(current.x, current.y);
      if (radius < 56) break;
      const closer = decor.filter((j) => !chain.includes(j) && Math.hypot(nodes[j]!.x, nodes[j]!.y) <= radius - 18);
      const [next] = nearestAmong(nodes, current, closer, 1);
      if (next === undefined) break;
      chain.push(next);
      current = nodes[next]!;
    }
    chain.push(-1); // -1은 대상
    paths.push({ key: `fruit${slot}`, chain });
  }

  return { nodes, edges, paths };
}
