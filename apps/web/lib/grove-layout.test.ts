import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGroveLayout, DECOR_COUNT, MAX_PARTICIPANT_NODES, visibleCounts } from "./grove-layout.ts";

const SEED = "8eecd6816acb524edae6124d02545d73";
const edgeKeys = (layout: ReturnType<typeof buildGroveLayout>) => new Set(layout.edges.map(([a, b]) => `${a}-${b}`));
const fruitStarts = (layout: ReturnType<typeof buildGroveLayout>) => layout.paths.map((path) => path.chain[0]);

test("작은 귤과 잎의 수가 실제 집계와 같다", () => {
  assert.deepEqual(visibleCounts(13, 5), { slots: 13, fruits: 5 });
  const layout = buildGroveLayout(SEED, 13, 5);
  assert.equal(layout.nodes.filter((node) => node.person).length, 13);
  assert.equal(layout.paths.length, 5);
});

test("참여자가 늘어도 기존 자리·가지·귤은 그대로이고 새 자리만 더해진다", () => {
  const before = buildGroveLayout(SEED, 13, 5);
  const after = buildGroveLayout(SEED, 14, 5);
  before.nodes.forEach((node, i) => assert.deepEqual(after.nodes[i], node));
  const afterEdges = edgeKeys(after);
  for (const key of edgeKeys(before)) assert.ok(afterEdges.has(key), `가지 ${key}가 사라졌다`);
  assert.deepEqual(fruitStarts(after), fruitStarts(before));
  assert.deepEqual(after.paths, before.paths);
});

test("새로 이어지면 기존 귤은 그대로 두고 잎 하나가 귤이 된다", () => {
  const before = buildGroveLayout(SEED, 13, 5);
  const after = buildGroveLayout(SEED, 13, 6);
  assert.deepEqual(after.paths.slice(0, 5), before.paths);
  assert.equal(after.paths[5]?.chain[0], DECOR_COUNT + 5);
});

test("이어진 사람 수가 줄면 집계를 따른다", () => {
  assert.equal(buildGroveLayout(SEED, 13, 3).paths.length, 3);
  assert.deepEqual(visibleCounts(13, 20), { slots: 13, fruits: 13 });
});

test("같은 token과 숫자면 늘 같은 그림이다", () => {
  assert.deepEqual(buildGroveLayout(SEED, 20, 7), buildGroveLayout(SEED, 20, 7));
});

test("60명이 넘으면 귤과 잎의 비율이 실제 연결 비율을 따른다", () => {
  assert.deepEqual(visibleCounts(200, 50), { slots: MAX_PARTICIPANT_NODES, fruits: 15 });
  assert.deepEqual(visibleCounts(1000, 1), { slots: 60, fruits: 1 });
  assert.deepEqual(visibleCounts(1000, 999), { slots: 60, fruits: 59 });
  assert.deepEqual(visibleCounts(120, 120), { slots: 60, fruits: 60 });
  assert.deepEqual(visibleCounts(120, 0), { slots: 60, fruits: 0 });
});

test("대상까지 가는 길은 장식 점만 거친다", () => {
  for (const path of buildGroveLayout(SEED, 30, 12).paths) {
    path.chain.slice(1, -1).forEach((index) => assert.ok(index < DECOR_COUNT));
    assert.equal(path.chain.at(-1), -1);
  }
});
