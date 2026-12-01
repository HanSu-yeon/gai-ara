"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 카카오 애드핏 배너(웹 SDK) — 2026-12-01.
 *
 * 문서(https://kakaobusiness.gitbook.io/main/partner/adfit/adfit-sdk/web-sdk)의 `<ins>` +
 * `ba.min.js` 조합을 React에서 쓴다. SDK는 스크립트가 실행될 때 페이지의 `<ins>`를
 * 찾아 광고를 채우므로, 화면에 붙을 때마다 `<ins>`와 스크립트를 새로 넣고 떠날 때 지운다.
 *
 * 광고 단위 ID가 없으면 아무것도 그리지 않는다(승인 전·로컬 개발). 결과를 광고 뒤로
 * 숨기지 않는다 — 웹 애드핏은 배너뿐이고, 노출을 강제·유도하면 부정 트래픽으로 볼 수
 * 있어서 수집을 기다리는 화면과 결과 아래에만 둔다.
 */
const SCRIPT_SRC = "https://t1.kakaocdn.net/kas/static/ba.min.js";

export type AdfitSlot = "wait" | "result";

const SLOTS: Record<AdfitSlot, { unit: string | undefined; width: number; height: number }> = {
  // NEXT_PUBLIC_* 는 빌드 시점에 문자열로 바뀌므로 동적으로 읽지 않고 그대로 적는다.
  wait: { unit: process.env.NEXT_PUBLIC_ADFIT_UNIT_WAIT, width: 320, height: 200 },
  result: { unit: process.env.NEXT_PUBLIC_ADFIT_UNIT_RESULT, width: 320, height: 100 },
};

export function AdfitBanner({ slot, className = "" }: { slot: AdfitSlot; className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const { unit, width, height } = SLOTS[slot];

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !unit) return;

    const ins = document.createElement("ins");
    ins.className = "kakao_ad_area";
    ins.setAttribute("style", "display:none;width:100%;");
    ins.setAttribute("data-ad-unit", unit);
    ins.setAttribute("data-ad-width", String(width));
    ins.setAttribute("data-ad-height", String(height));

    // 광고가 없거나 실패하면 애드핏이 이 전역 함수를 부른다. 한 페이지에 광고가 여럿이면
    // 이름이 달라야 하므로 매번 고유한 이름을 쓴다. 실패하면 "광고" 표시까지 숨긴다.
    const callbackName = `gaiAraAdfitFail_${slot}_${Math.random().toString(36).slice(2)}`;
    const globals = window as unknown as Record<string, unknown>;
    globals[callbackName] = () => setFailed(true);
    ins.setAttribute("data-ad-onfail", callbackName);

    const script = document.createElement("script");
    script.async = true;
    script.type = "text/javascript";
    script.charset = "utf-8";
    script.src = SCRIPT_SRC;

    container.append(ins, script);
    return () => {
      container.replaceChildren();
      delete globals[callbackName];
    };
  }, [slot, unit, width, height]);

  if (!unit || failed) return null;
  return (
    <div className={`adfit-banner ${className}`} aria-label="광고">
      <span className="adfit-label">광고</span>
      <div ref={containerRef} style={{ minHeight: height }} />
    </div>
  );
}
