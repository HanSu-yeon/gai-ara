"use client";

import { useEffect, useMemo, useRef } from "react";
import { buildGroveLayout, RADIUS, visibleCounts } from "@/lib/grove-layout";

const PULSE_MS = 1800;
const APPEAR_MS = 1400;
/** 잎에서 귤이 열리는 연출 길이. 귤이 다 열린 뒤에 대상까지 가는 길이 이어진다. */
const FRUIT_OPEN_MS = 1500;
const CENTER_IMAGE = "/assets/gamgyul-default.png";

/**
 * 공개 챌린지 화면 가운데의 "밤의 귤밭"(2026-12-01). 가운데 귤 캐릭터가 대상이고, 잎은 아직 대상까지
 * 이어지지 않은 참여자, 작은 귤은 이어진 참여자 수만큼 그린다. 실제 사람·관계·경로가 아니라
 * 참여자 수와 이어진 참여자 수, 두 집계 숫자만 받아 token 난수로 그린다. 잎·귤 자리는 사람이 아니라
 * 번호 붙은 자리라서 특정 참여자를 가리키지 않는다(AGENTS.md §1 원칙 4). 60명이 넘으면 비율로
 * 줄여 그린다(`visibleCounts`).
 *
 * 참여자가 늘면 잎이 통통 튀어나오고, 이어진 사람이 늘면 잎 자리에 귤이 열린 뒤 주황 빛이 가지를
 * 따라 대상까지 흐른다. 드래그로 옮기고 두 손가락으로 확대하며, 두 번 누르면 처음 자리로 돌아온다.
 * 움직임 줄이기 설정이면 멈춘 그림만 그린다.
 */
export function ChallengeNetworkGraph({
  seed,
  participantCount,
  reachedCount,
  targetDisplayName,
}: {
  seed: string;
  participantCount: number;
  reachedCount: number;
  targetDisplayName: string;
}) {
  const { slots, fruits } = visibleCounts(participantCount, reachedCount);
  const graph = useMemo(() => buildGroveLayout(seed, slots, fruits), [seed, slots, fruits]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const graphRef = useRef(graph);
  const labelRef = useRef(targetDisplayName);
  // 점·길이 처음 나타난 시각. 첫 화면은 순서대로 떠오르고, 이후엔 새로 생긴 것만 움직인다.
  const bornRef = useRef<Map<string, number>>(new Map());
  const viewRef = useRef({ x: 0, y: 0, k: 1 });

  useEffect(() => {
    graphRef.current = graph;
    labelRef.current = targetDisplayName;
    const now = performance.now();
    const firstPaint = bornRef.current.size === 0;
    graph.nodes.forEach((node, i) => {
      if (!bornRef.current.has(node.key)) bornRef.current.set(node.key, firstPaint ? now + i * 12 : now);
    });
    graph.paths.forEach((path, i) => {
      if (!bornRef.current.has(path.key)) bornRef.current.set(path.key, firstPaint ? now + 900 + i * 250 : now);
    });
    // 집계가 줄어 귤이 잎으로 돌아간 자리는 기록을 지워, 다시 이어지면 귤이 새로 열리게 한다.
    const live = new Set([...graph.nodes.map((node) => node.key), ...graph.paths.map((path) => path.key)]);
    for (const key of bornRef.current.keys()) if (!live.has(key)) bornRef.current.delete(key);
  }, [graph, targetDisplayName]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const character = new Image();
    character.src = CENTER_IMAGE;
    let frame = 0;
    let running = true;

    const draw = (now: number) => {
      const { nodes, edges, paths } = graphRef.current;
      const born = bornRef.current;
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      const view = viewRef.current;
      const scale = (Math.min(width, height) / (RADIUS * 2 + 24)) * view.k;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      context.save();
      context.translate(width / 2 + view.x, height / 2 + view.y);
      context.scale(scale, scale);

      const t = reduceMotion ? 0 : now / 1000;
      const pos = (i: number) => {
        if (i < 0) return { x: 0, y: 0 };
        const node = nodes[i]!;
        return { x: node.x + Math.sin(t * 0.6 + node.phase) * 1.4, y: node.y + Math.cos(t * 0.5 + node.phase) * 1.4 };
      };
      const since = (key: string) => now - (born.get(key) ?? 0);
      const appear = (i: number) => (reduceMotion ? 1 : Math.max(0, Math.min(1, since(nodes[i]!.key) / APPEAR_MS)));

      // 대상 주변의 은은한 빛
      const glow = context.createRadialGradient(0, 0, 6, 0, 0, 58);
      glow.addColorStop(0, "rgba(255, 137, 47, 0.16)");
      glow.addColorStop(1, "rgba(255, 137, 47, 0)");
      context.fillStyle = glow;
      context.beginPath();
      context.arc(0, 0, 58, 0, Math.PI * 2);
      context.fill();

      // 가지
      context.lineWidth = 0.5;
      context.lineCap = "round";
      for (const [a, b] of edges) {
        const alpha = Math.min(appear(a), appear(b));
        if (alpha <= 0) continue;
        const p = pos(a);
        const q = pos(b);
        context.strokeStyle = `rgba(128, 166, 117, ${0.26 * alpha})`;
        context.beginPath();
        context.moveTo(p.x, p.y);
        context.lineTo(q.x, q.y);
        context.stroke();
      }

      // 대상까지 이어진 길
      paths.forEach((path, index) => {
        const elapsedSinceBorn = since(path.key) - FRUIT_OPEN_MS;
        if (!reduceMotion && elapsedSinceBorn < 0) return;
        const points = path.chain.map(pos);
        context.strokeStyle = "rgba(255, 137, 47, 0.55)";
        context.lineWidth = 1;
        context.beginPath();
        points.forEach((p, i) => (i === 0 ? context.moveTo(p.x, p.y) : context.lineTo(p.x, p.y)));
        context.stroke();
        if (reduceMotion) return;
        // 처음 이어질 때, 그리고 몇 초마다 한 번씩 주황 빛이 가지를 따라 대상까지 흐른다.
        const cycle = PULSE_MS + 4000 + index * 700;
        const elapsed = elapsedSinceBorn % cycle;
        if (elapsed > PULSE_MS) return;
        const at = (elapsed / PULSE_MS) * (points.length - 1);
        const s = Math.min(Math.floor(at), points.length - 2);
        const from = points[s]!;
        const to = points[s + 1]!;
        const x = from.x + (to.x - from.x) * (at - s);
        const y = from.y + (to.y - from.y) * (at - s);
        context.fillStyle = "rgba(255, 196, 140, 0.9)";
        context.beginPath();
        context.arc(x, y, 1.8, 0, Math.PI * 2);
        context.fill();
      });

      // 참여자 중 이어진 사람은 귤, 아직인 사람은 잎. 이름 없는 사람은 작은 점.
      const fruitBorn = new Map(paths.map((path) => [path.chain[0], path.key]));
      nodes.forEach((node, i) => {
        const alpha = appear(i);
        if (alpha <= 0) return;
        const p = pos(i);
        if (!node.person) {
          context.fillStyle = `rgba(128, 166, 117, ${0.5 * alpha})`;
          context.beginPath();
          context.arc(p.x, p.y, node.r * 0.55, 0, Math.PI * 2);
          context.fill();
          return;
        }
        // 새 참여자는 잎이 통통 튀어나온다. 이어지면 잎이 흔들리고 반짝인 뒤 그 아래로 귤이
        // 통통 열리고, 잎은 귤 꼭지의 잎이 된다. 마지막에 둥근 빛이 한 번 퍼진다.
        const bounce = (ms: number, length: number) => {
          if (reduceMotion) return 1;
          const k = Math.max(0, Math.min(1, ms / length));
          return k * (1 + Math.sin(k * Math.PI) * 0.45);
        };
        const pathKey = fruitBorn.get(i);
        const opening = pathKey === undefined ? -1 : reduceMotion ? FRUIT_OPEN_MS : since(pathKey);
        const leafIn = bounce(since(node.key), 700);
        const fruitGrow = opening < 0 ? 0 : bounce(opening - 350, 650);

        if (opening >= 0 && opening < FRUIT_OPEN_MS && !reduceMotion) {
          // 반짝임: 잎 둘레로 작은 점 여섯 개가 퍼졌다 사라진다.
          const k = Math.min(1, opening / 900);
          if (k < 1) {
            context.fillStyle = `rgba(244, 196, 120, ${0.9 * (1 - k)})`;
            for (let n = 0; n < 6; n += 1) {
              const a = (n / 6) * Math.PI * 2 + node.phase;
              const d = 6 + k * 9;
              context.beginPath();
              context.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 0.9, 0, Math.PI * 2);
              context.fill();
            }
          }
          // 둥근 빛: 귤이 다 열릴 즈음 한 번 퍼진다.
          const ring = (opening - 800) / 700;
          if (ring > 0 && ring < 1) {
            context.strokeStyle = `rgba(255, 137, 47, ${0.5 * (1 - ring)})`;
            context.lineWidth = 0.8;
            context.beginPath();
            context.arc(p.x, p.y, node.r * (1.4 + ring * 2.2), 0, Math.PI * 2);
            context.stroke();
          }
        }

        if (fruitGrow > 0.01) {
          const radius = node.r * fruitGrow;
          context.fillStyle = "#ff892f";
          context.beginPath();
          context.arc(p.x, p.y, radius, 0, Math.PI * 2);
          context.fill();
          context.fillStyle = "rgba(255, 255, 255, 0.35)";
          context.beginPath();
          context.arc(p.x - radius * 0.35, p.y - radius * 0.32, radius * 0.26, 0, Math.PI * 2);
          context.fill();
        }

        // 잎: 아직이면 혼자 흔들리고, 귤이 열리면 작아져 귤 꼭지 위로 올라간다.
        const settle = Math.min(1, Math.max(0, fruitGrow));
        const shake = opening >= 0 && opening < 450 && !reduceMotion ? Math.sin(opening / 30) * 0.35 * (1 - opening / 450) : 0;
        const leafSize = leafIn * (1 - settle * 0.45);
        if (leafSize > 0.01) {
          context.save();
          context.translate(p.x + settle * node.r * 0.45, p.y - settle * node.r * 1.05);
          context.rotate(node.angle + 0.6 - settle * 1.0 + shake + (reduceMotion ? 0 : Math.sin(t * 0.8 + node.phase) * 0.12 * (1 - settle)));
          context.fillStyle = "#80a675";
          context.beginPath();
          context.ellipse(0, 0, 4.2 * leafSize, 2 * leafSize, 0, 0, Math.PI * 2);
          context.fill();
          if (settle < 0.5) {
            context.strokeStyle = "rgba(20, 41, 31, 0.5)";
            context.lineWidth = 0.4;
            context.beginPath();
            context.moveTo(-3.4 * leafSize, 0);
            context.lineTo(3.4 * leafSize, 0);
            context.stroke();
          }
          context.restore();
        }
      });

      // 가운데 대상 귤 캐릭터와 이름
      context.strokeStyle = "rgba(255, 137, 47, 0.3)";
      context.lineWidth = 0.9;
      context.beginPath();
      context.arc(0, 0, 30, 0, Math.PI * 2);
      context.stroke();
      if (character.complete && character.naturalWidth > 0) {
        const size = 46;
        const bob = reduceMotion ? 0 : Math.sin(t * 1.4) * 1.2;
        context.drawImage(character, -size / 2, -size * 0.56 + bob, size, size * (character.naturalHeight / character.naturalWidth));
      } else {
        context.fillStyle = "#ff8a3d";
        context.beginPath();
        context.arc(0, 0, 20, 0, Math.PI * 2);
        context.fill();
      }
      const label = labelRef.current.length > 8 ? `${labelRef.current.slice(0, 8)}…` : labelRef.current;
      context.fillStyle = "#f3ecd8";
      context.font = "800 9px -apple-system, BlinkMacSystemFont, 'Pretendard', sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(label, 0, 40);
      context.restore();

      if (running && !reduceMotion) frame = requestAnimationFrame(draw);
    };

    character.onload = () => requestAnimationFrame(draw);
    frame = requestAnimationFrame(draw);
    // 움직임 줄이기에서도 숫자가 바뀌면 다시 그린다.
    const redraw = window.setInterval(() => reduceMotion && requestAnimationFrame(draw), 1000);
    return () => {
      running = false;
      cancelAnimationFrame(frame);
      window.clearInterval(redraw);
    };
  }, []);

  // 드래그로 옮기기, 두 손가락으로 확대·축소, 두 번 누르면 처음 자리로.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    type Point = { x: number; y: number };
    const pointers = new Map<number, Point>();
    let pinchStart: { distance: number; k: number } | null = null;
    const pair = () => [...pointers.values()] as [Point, Point];

    const onDown = (event: PointerEvent) => {
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2) {
        const [a, b] = pair();
        pinchStart = { distance: Math.hypot(a.x - b.x, a.y - b.y), k: viewRef.current.k };
      }
    };
    const onMove = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const view = viewRef.current;
      if (pointers.size === 2 && pinchStart) {
        const [a, b] = pair();
        view.k = Math.min(3, Math.max(0.7, (pinchStart.k * Math.hypot(a.x - b.x, a.y - b.y)) / pinchStart.distance));
      } else if (pointers.size === 1) {
        const limit = canvas.clientWidth * 0.6;
        view.x = Math.max(-limit, Math.min(limit, view.x + event.clientX - previous.x));
        view.y = Math.max(-limit, Math.min(limit, view.y + event.clientY - previous.y));
      }
    };
    const onUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinchStart = null;
    };
    const onDoubleClick = () => {
      viewRef.current = { x: 0, y: 0, k: 1 };
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("dblclick", onDoubleClick);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("dblclick", onDoubleClick);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="network-graph-canvas"
      role="img"
      aria-label={`참여자 ${participantCount}명 중 ${reachedCount}명이 ${targetDisplayName}에게 이어졌어요. 실제 사람이나 경로가 아닌 상징 그림이에요.`}
    />
  );
}
