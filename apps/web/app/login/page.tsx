import { redirect } from "next/navigation";

/**
 * 2026-12-01 수집 그래프 v3 — 로그인이 메인 흐름에서 빠졌다. 예전 북마크나 공유 링크,
 * 로그인을 요구하던 v2 화면(`/me`, `/result` 등)에서 여기로 오면 첫 화면으로 보낸다.
 * 카카오·구글 로그인 API 라우트는 남아 있지만 화면에서는 더 이상 열지 않는다.
 */
export default function LoginPage() {
  redirect("/");
}
