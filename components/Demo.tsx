/**
 * Looping, CSS-only walkthrough of the review flow: a friend suggests an
 * edit and leaves a comment, the author accepts, the draft goes back to
 * Substack. Animation lives in globals.css (.demo-*) so it stays server
 * rendered, needs no JS, and respects prefers-reduced-motion.
 */

function StepIcon({ kind }: { kind: "connect" | "share" | "pull" }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "#232019",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (kind === "connect") {
    return (
      <svg {...common}>
        <path d="M10 13a5 5 0 0 0 7.54.54l2-2a5 5 0 0 0-7.07-7.07l-1.2 1.19" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-2 2a5 5 0 0 0 7.07 7.07l1.19-1.19" />
      </svg>
    );
  }
  if (kind === "share") {
    return (
      <svg {...common}>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

const STEPS = [
  {
    kind: "connect" as const,
    title: "Connect",
    body: "Point us at your publication and paste your Substack session cookie. It stays in your browser.",
  },
  {
    kind: "share" as const,
    title: "Share",
    body: "Pick a draft, get a secret link. Friends suggest edits and comment, no account needed.",
  },
  {
    kind: "pull" as const,
    title: "Pull back",
    body: "Accept or reject each suggestion, then push the result into the same Substack draft.",
  },
];

export function DemoSteps() {
  return (
    <div className="grid gap-8 text-sm sm:grid-cols-3 sm:gap-6">
      {STEPS.map((s, i) => (
        <div key={s.title} className="border-t-2 border-[#232019] pt-3">
          <div className="flex items-baseline justify-between">
            <span className="font-serif-post text-2xl italic text-[#d4551a]">0{i + 1}</span>
            <StepIcon kind={s.kind} />
          </div>
          <p className="font-serif-post mt-2 text-lg font-medium">{s.title}</p>
          <p className="mt-1 leading-relaxed text-[#5E574B]">{s.body}</p>
        </div>
      ))}
    </div>
  );
}

export default function Demo() {
  return (
    <section>
      <div className="demo mx-auto max-w-2xl">
        <div className="demo-card">
          {/* Window chrome, mirroring the real editor's top bar */}
          <div className="demo-chrome">
            <span className="demo-chip">
              <span className="demo-chip-dot" />
              Saved
            </span>
            <span className="demo-chrome-title">The Case for Slow Mornings</span>
            <span className="demo-btn-wrap">
              <span className="demo-push">Push to Substack</span>
              <span className="demo-done"><span className="demo-tick" /> Pushed</span>
            </span>
          </div>

          <div className="demo-body">
            <p className="demo-para">
              Most advice about mornings tells you to{" "}
              <span className="demo-del">squeeze every minute for output</span>
              <span className="demo-ins">guard the first hour fiercely</span>. The writers I
              envy do the opposite.<sup className="demo-fn">1</sup>
            </p>

            <div className="demo-comment">
              <div className="demo-comment-head">
                <span className="demo-avatar">S</span>
                <strong>Sahiti</strong>
              </div>
              <p>Strong opener. Worth citing the sleep study here?</p>
            </div>

            <div className="demo-footnote">
              <span className="demo-fn-num">1</span> Footnotes, headers, and images all survive the
              round trip.
            </div>
          </div>
        </div>

        <p className="demo-caption">
          <span className="whitespace-nowrap"><span className="demo-legend demo-legend-ins" /> suggested insertion</span>
          <span className="whitespace-nowrap"><span className="demo-legend demo-legend-del" /> suggested deletion</span>
          <span className="whitespace-nowrap"><span className="demo-legend demo-legend-com" /> comment</span>
        </p>
      </div>
    </section>
  );
}
