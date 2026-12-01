/**
 * 공개 챌린지 귤밭에 쓰는 "거리 묶음"(2026-12-01). 참여자별 거리(그래프 edge 수)를 묶어서만
 * 공개한다. 누가 몇 다리인지는 저장·응답하지 않는다.
 *
 * 공개 조건(검토안)
 * 1. 참여자 10명 이상.
 * 2. 묶음마다 최소 3명. 3명이 안 되는 거리는 다음(더 먼) 거리와 합치고, 마지막 묶음이 모자라면
 *    바로 앞 묶음과 합친다. 대상까지 이어진 사람이 3명 미만이면 공개하지 않는다.
 * 3. 일괄 갱신. 마지막 공개 뒤 새 참여자가 3명 이상 쌓였을 때만 다시 계산해 공개한다.
 *    시간이 지났다는 이유만으로는 갱신하지 않는다. 하루 동안 한 명만 들어온 뒤 갱신하면,
 *    갱신 전후 차이가 그 한 명의 거리가 되기 때문이다.
 */

export const MIN_PARTICIPANTS = 10;
export const MIN_GROUP_SIZE = 3;
export const MIN_NEW_MEMBERS = 3;

export interface DistanceGroup {
  /** 묶음을 대표하는 거리(edge 수). 묶인 거리들의 가운데 값이다. */
  depth: number;
  count: number;
}

/** 이어진 참여자들의 거리를 3명 이상 묶음으로 합친다. 공개할 수 없으면 null. */
export function groupDistances(distances: readonly number[], minGroup = MIN_GROUP_SIZE): DistanceGroup[] | null {
  const sorted = distances.filter((d) => Number.isInteger(d) && d >= 1).sort((a, b) => a - b);
  if (sorted.length < minGroup) return null;
  const byDistance = new Map<number, number[]>();
  for (const d of sorted) byDistance.set(d, [...(byDistance.get(d) ?? []), d]);

  const groups: number[][] = [];
  let pending: number[] = [];
  for (const members of byDistance.values()) {
    pending = [...pending, ...members];
    if (pending.length >= minGroup) {
      groups.push(pending);
      pending = [];
    }
  }
  if (pending.length > 0) {
    const last = groups.pop();
    groups.push([...(last ?? []), ...pending]);
  }
  return groups.map((members) => ({ depth: members[Math.floor((members.length - 1) / 2)]!, count: members.length }));
}

/**
 * 지금 다시 공개해도 되는지. `newMembersSincePublish`는 마지막 공개 뒤에 들어온 참여자 수다.
 * 처음 공개(이전 공개 없음)는 10명이 모였을 때 한 번에 한다.
 */
export function shouldPublishGroups(memberCount: number, newMembersSincePublish: number, hasPrevious: boolean): boolean {
  if (memberCount < MIN_PARTICIPANTS) return false;
  return !hasPrevious || newMembersSincePublish >= MIN_NEW_MEMBERS;
}
