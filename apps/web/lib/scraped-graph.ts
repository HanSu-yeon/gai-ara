/**
 * 2026-12-01 수집 그래프 v3 — 시작 집합에서 대상까지의 최단 거리.
 *
 * 그래프 전체를 메모리에 올리지 않고, 양쪽 frontier를 번갈아 넓히면서
 * 필요한 이웃만 `getNeighbors`로 가져온다(DB에서는 `ig_mutuals` 한 번 조회).
 * 항상 더 작은 쪽을 넓혀서 조회량을 줄인다. 거리는 edge 수다.
 */
export type NeighborFetcher = (nodes: string[]) => Promise<Map<string, string[]>>;

export const MAX_SEARCH_DISTANCE = 6;

export async function shortestDistance(
  starts: readonly string[],
  target: string,
  getNeighbors: NeighborFetcher,
  maxDistance: number = MAX_SEARCH_DISTANCE,
): Promise<number | null> {
  const startSet = new Set(starts.filter((node) => node.length > 0));
  if (startSet.size === 0) return null;
  if (startSet.has(target)) return 0;

  // 각 쪽에서 처음 도달한 거리.
  const fromStart = new Map<string, number>([...startSet].map((node) => [node, 0]));
  const fromTarget = new Map<string, number>([[target, 0]]);
  let startFrontier = [...startSet];
  let targetFrontier = [target];
  let startDepth = 0;
  let targetDepth = 0;

  while (startFrontier.length > 0 && targetFrontier.length > 0 && startDepth + targetDepth < maxDistance) {
    const expandStart = startFrontier.length <= targetFrontier.length;
    const frontier = expandStart ? startFrontier : targetFrontier;
    const seen = expandStart ? fromStart : fromTarget;
    const other = expandStart ? fromTarget : fromStart;
    const depth = (expandStart ? startDepth : targetDepth) + 1;

    const neighbors = await getNeighbors(frontier);
    const next: string[] = [];
    let best: number | null = null;
    for (const node of frontier) {
      for (const neighbor of neighbors.get(node) ?? []) {
        if (seen.has(neighbor)) continue;
        seen.set(neighbor, depth);
        next.push(neighbor);
        const otherDepth = other.get(neighbor);
        if (otherDepth !== undefined) {
          const total = depth + otherDepth;
          if (best === null || total < best) best = total;
        }
      }
    }
    // 이 단계에서 만난 경로 중 가장 짧은 것이 전체 최단이다(층 단위로 넓히므로).
    if (best !== null) return best <= maxDistance ? best : null;

    if (expandStart) {
      startFrontier = next;
      startDepth = depth;
    } else {
      targetFrontier = next;
      targetDepth = depth;
    }
  }
  return null;
}
