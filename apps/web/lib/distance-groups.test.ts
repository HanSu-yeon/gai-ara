import { test } from "node:test";
import assert from "node:assert/strict";
import { groupDistances, shouldPublishGroups } from "./distance-groups.ts";

test("묶음마다 3명 이상이 되도록 가까운 거리부터 합친다", () => {
  assert.deepEqual(groupDistances([1, 3, 3, 3, 3, 5, 5, 5]), [
    { depth: 3, count: 5 },
    { depth: 5, count: 3 },
  ]);
});

test("마지막 묶음이 모자라면 앞 묶음과 합친다", () => {
  assert.deepEqual(groupDistances([2, 2, 2, 6]), [{ depth: 2, count: 4 }]);
});

test("어떤 묶음도 3명 미만이 아니다", () => {
  const groups = groupDistances([1, 1, 2, 3, 3, 4, 4, 4, 6, 6, 6, 6, 5])!;
  for (const group of groups) assert.ok(group.count >= 3);
  assert.equal(groups.reduce((sum, g) => sum + g.count, 0), 13);
});

test("이어진 사람이 3명 미만이면 공개하지 않는다", () => {
  assert.equal(groupDistances([1, 3]), null);
});

test("10명 미만이면 공개하지 않는다", () => {
  assert.equal(shouldPublishGroups(9, 9, false), false);
  assert.equal(shouldPublishGroups(10, 10, false), true);
});

test("공개 뒤에는 새 참여자가 3명 쌓여야 다시 공개한다", () => {
  assert.equal(shouldPublishGroups(14, 2, true), false);
  assert.equal(shouldPublishGroups(14, 3, true), true);
});
