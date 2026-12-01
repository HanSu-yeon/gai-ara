import assert from "node:assert/strict";
import { test } from "node:test";
import { shortestDistance, type NeighborFetcher } from "./scraped-graph.ts";

function graph(edges: Array<[string, string]>): { fetch: NeighborFetcher; calls: string[][] } {
  const adjacency = new Map<string, string[]>();
  for (const [a, b] of edges) {
    adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
    adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
  }
  const calls: string[][] = [];
  return {
    calls,
    fetch: async (nodes) => {
      calls.push(nodes);
      return new Map(nodes.map((node) => [node, adjacency.get(node) ?? []]));
    },
  };
}

test("시작점이 곧 대상이면 0", async () => {
  assert.equal(await shortestDistance(["t"], "t", graph([]).fetch), 0);
});

test("직접 맞팔이면 1, 공통 맞팔이면 2", async () => {
  assert.equal(await shortestDistance(["a"], "t", graph([["a", "t"]]).fetch), 1);
  assert.equal(await shortestDistance(["a"], "t", graph([["a", "x"], ["x", "t"]]).fetch), 2);
});

test("여러 시작점 중 가장 가까운 거리", async () => {
  const g = graph([["a", "x"], ["x", "y"], ["y", "t"], ["b", "z"], ["z", "t"]]);
  assert.equal(await shortestDistance(["a", "b"], "t", g.fetch), 2);
});

test("홀수·짝수 길이 모두 최단을 찾는다", async () => {
  const chain = (n: number) => {
    const nodes = ["s", ...Array.from({ length: n - 1 }, (_, i) => `n${i}`), "t"];
    return graph(nodes.slice(1).map((node, i) => [nodes[i] as string, node]));
  };
  for (const n of [3, 4, 5, 6]) assert.equal(await shortestDistance(["s"], "t", chain(n).fetch), n);
});

test("지름길이 있으면 긴 길 대신 짧은 길", async () => {
  const g = graph([["s", "a"], ["a", "b"], ["b", "c"], ["c", "t"], ["s", "d"], ["d", "t"]]);
  assert.equal(await shortestDistance(["s"], "t", g.fetch), 2);
});

test("최대 거리를 넘거나 끊겨 있으면 null", async () => {
  const nodes = ["s", "a", "b", "c", "d", "e", "f", "t"];
  const g = graph(nodes.slice(1).map((node, i) => [nodes[i] as string, node]));
  assert.equal(await shortestDistance(["s"], "t", g.fetch), null);
  assert.equal(await shortestDistance(["s"], "t", graph([["s", "a"], ["b", "t"]]).fetch), null);
  assert.equal(await shortestDistance([], "t", graph([]).fetch), null);
});
