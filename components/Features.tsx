/**
 * Feature showcase: six looping CSS-only vignettes in the same visual
 * language as the hero demo. Animations live in globals.css (.f-*) with
 * static fallbacks for prefers-reduced-motion.
 */

function Tick({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12.5 9.5 18 20 6.5" />
    </svg>
  );
}

function Ex({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function Card({ title, blurb, children }: { title: string; blurb: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-2xl border border-[#e7ddcf] bg-white p-4 shadow-[0_2px_10px_rgba(0,0,0,0.04)]">
      <div className="f-stage">{children}</div>
      <p className="mt-3 font-semibold">{title}</p>
      <p className="mt-1 text-sm leading-snug text-[#6b6b6b]">{blurb}</p>
    </div>
  );
}

export default function Features() {
  return (
    <section className="pb-16">
      <h2
        className="mb-2 text-center text-[26px] font-bold tracking-tight"
        style={{ fontFamily: "var(--font-serif), Georgia, serif" }}
      >
        Everything a second pair of eyes needs.
      </h2>
      <p className="mx-auto mb-8 max-w-md text-center text-sm text-[#6b6b6b]">
        Real suggesting, real comments, real history. No accounts for your friends, no copy-paste for
        you.
      </p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1 ── Suggestions that stay suggestions */}
        <Card title="Tracked suggestions" blurb="Edits appear as strikethroughs and insertions you accept or reject, one by one or all at once.">
          <p className="f-serif">
            It was <span className="f-del">very unique</span>
            <span className="f-ins">one of a kind</span>.
          </p>
          <div className="f-acceptrow">
            <span className="f-minibtn f-minibtn-accept"><Tick /> Accept</span>
            <span className="f-minibtn"><Ex /> Reject</span>
          </div>
        </Card>

        {/* 2 ── Comments & replies */}
        <Card title="Comments with replies" blurb="Discuss any sentence in threads, then resolve the whole conversation when it's settled.">
          <div className="f-comment">
            <p><strong className="f-name">Sahiti</strong> Is this stat up to date?</p>
            <div className="f-reply">
              <p><strong className="f-name">You</strong> Fixed, it&apos;s from the 2025 report.</p>
            </div>
            <span className="f-resolve">Resolve <Tick size={11} /></span>
          </div>
        </Card>

        {/* 3 ── Presence */}
        <Card title="See who's reading" blurb="Live presence shows who's in the draft, and idle editors pull in everyone's changes automatically.">
          <div className="f-presence">
            <span className="f-chip f-chip-1"><span className="f-dot" /> Sahiti here</span>
            <span className="f-chip f-chip-2"><span className="f-dot" /> Sam here</span>
          </div>
          <p className="f-serif f-typing">
            The best openings ask a question<span className="f-caret" />
          </p>
        </Card>

        {/* 4 ── Version history */}
        <Card title="Version history" blurb="Snapshots at every milestone. Restore any version; the current state is saved first, so nothing is ever lost.">
          <ul className="f-versions">
            <li className="f-v f-v-1"><span>Pushed to Substack</span><em>2m ago</em></li>
            <li className="f-v f-v-2"><span>Autosave (Sahiti)</span><em>18m ago</em></li>
            <li className="f-v f-v-3">
              <span>Original from Substack</span>
              <span className="f-restore">Restore</span>
            </li>
          </ul>
        </Card>

        {/* 5 ── Edit modes */}
        <Card title="You control the pen" blurb="Let everyone edit at once, or hand out the pen one editor at a time while others read along.">
          <div className="f-mode">
            <span className="f-mode-label f-mode-a">Everyone at once</span>
            <span className="f-switch"><span className="f-knob" /></span>
            <span className="f-mode-label f-mode-b">One at a time</span>
          </div>
          <p className="f-lock">🔒 Sahiti is editing. You can read along.</p>
        </Card>

        {/* 6 ── Lossless round trip */}
        <Card title="Nothing gets mangled" blurb="Footnotes, headers, images, and even Substack widgets survive the round trip byte for byte.">
          <ul className="f-check">
            <li className="f-c f-c-1">Footnotes<sup className="f-fnum">1</sup> <b><Tick size={14} /></b></li>
            <li className="f-c f-c-2">Headers &amp; lists <b><Tick size={14} /></b></li>
            <li className="f-c f-c-3">Images &amp; captions <b><Tick size={14} /></b></li>
            <li className="f-c f-c-4">Subscribe buttons <b><Tick size={14} /></b></li>
          </ul>
        </Card>
      </div>
    </section>
  );
}
