import Link from "next/link";
import Image from "next/image";
import { BrandHeader, Character } from "@/components/Brand";
import { QuickCheckForm } from "@/components/QuickCheckForm";

/**
 * 화면 01(첫 화면). 2026-12-01 첫 화면 단순화 — 입력칸 두 개(내 아이디, 궁금한 사람
 * 아이디)와 버튼 하나로 바로 "나랑 이 사람 몇 다리?"를 확인한다(혼자보기). 공개
 * 챌린지는 아래 작은 링크로만 들어간다(구경하기 `/challenges`, 만들기 `/create`).
 *
 * 인스타 뷰어 사이트처럼 단순한 구조를 따르되, "익명으로 몰래 보기" 분위기나
 * 입력칸 위 광고는 따르지 않는다. 이 서비스는 친구에게 결과를 공유하는 쪽이다.
 */
export default function LandingPage() {
  return (
    <main className="brand-page landing-page">
      <BrandHeader />
      <section className="landing-hero">
        <div
          className="duo-art"
          role="img"
          aria-label="마주보는 감귤 캐릭터 두 마리와 물음표"
        >
          <Character kind="curious" />
          <span className="duo-qmark">?</span>
          <Character kind="curious" className="duo-character-flip" />
        </div>
        <h1>
          나랑 이 사람,
          <br />
          몇 다리?
        </h1>
        <p className="subtitle">서로 팔로우하는 사이만 따라가요.</p>
        <QuickCheckForm />
        <nav className="landing-links" aria-label="공개 챌린지">
          <Link href="/challenges">공개 챌린지 구경하기</Link>
          <Link href="/create">공개 챌린지 만들기</Link>
        </nav>
        <section
          className="landing-basis"
          aria-labelledby="landing-basis-title"
        >
          <h2 id="landing-basis-title">생각보다 가까울지도 몰라요</h2>
          <div
            className="mini-path"
            role="img"
            aria-label="나로부터 몇 사람을 거쳐 누군가에게 이어지는 경로"
          >
            <div className="mini-path-item">
              <Image
                src="/assets/gamgyul-default.png"
                alt=""
                width={80}
                height={86}
                className="mini-path-character"
              />
              <span className="mini-path-caption">나</span>
            </div>
            <span className="mini-path-line" />
            <div className="mini-path-item">
              <span className="mini-path-dot" />
            </div>
            <span className="mini-path-line" />
            <div className="mini-path-item">
              <span className="mini-path-dot" />
            </div>
            <span className="mini-path-line" />
            <div className="mini-path-item">
              <span className="mini-path-dot" />
            </div>
            <span className="mini-path-line" />
            <div className="mini-path-item">
              <span className="mini-path-qmark">?</span>
              <span className="mini-path-caption">궁금한 사람</span>
            </div>
          </div>
          <p>
            아는 사이가 모이면
            <br />
            궁금한 사람까지 건너건너 이어질 수 있어요.
          </p>
          {/*
            2026-09-16 추가 — 본문보다 확실히 작고 연하게 둔다. 이 카드의
            주장(생각보다 가까울지도 몰라요)을 방해하지 않으면서, 참여를
            망설이게 하는 사생활 걱정을 그 자리에서 바로 풀어준다 —
            `InstagramImportFlow.tsx`/`TargetChallengeScreen.tsx`의 같은
            안심 문구와 짝을 이룬다.
          */}
          <p className="landing-basis-privacy-note">
            건너건너 이어지는 중간 사람의 이름이나
            <br />
            인스타 계정은 공개되지 않아요.
          </p>
        </section>
      </section>
      <Link href="/privacy" className="footer-link">
        개인정보처리방침
      </Link>
      <Link href="/opt-out" className="footer-link">
        내 계정 빼기
      </Link>
    </main>
  );
}
