import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = { title: "Tutorial · Last Mile" };

// One real end-to-end run on production (2026-12-13 17:36 UTC, build 205d2ed). Raw API results: docs/tutorial/e2e-result.json.
const RUN = {
  hero: "জরুরি! New York City Metro এলাকায় আকস্মিক বন্যা। অবিলম্বে উঁচু স্থানে যান! 1130 PM EDT পর্যন্ত। বন্যা এলাকা থেকে পালানো বা evacuation order ছাড়া ভ্রমণ করবেন না। প্লাবিত রাস্তায় গাড়ি চালাবেন না, ঘুরে দাঁড়ান।",
  blocked: "জরুরি আকস্মিক বন্যা New York City Metro। উঁচু স্থানে যান। ভ্রমণ করবেন না। 1130 PM EDT পর্যন্ত।",
  backTranslation:
    "Emergency! Flash flood in the New York City Metro area. Go to higher ground immediately! Until 1130 PM EDT. Do not travel except to flee the flood area or an evacuation order. Do not drive on flooded roads, turn around.",
};

const STATS = [
  { value: "929,533", label: "people with limited English speak a language other than Spanish (estimate)", accent: true },
  { value: "36.7%", label: "of them have no FCC template, even after 2028", accent: true },
  { value: "19 / 21", label: "checks passed on the exported draft", accent: false },
  { value: "2", label: "exports the server refused", accent: false },
];

const PASS_CHECKS: [string, "pass" | "warn"][] = [
  ["Original has an action", "pass"], ["Fits the limit", "pass"], ["Safe characters", "warn"], ["Right writing system", "pass"],
  ["Numbers match", "pass"], ["Times match", "pass"], ["Places kept", "pass"], ['"Do not" kept', "pass"],
  ["Directions not flipped", "pass"], ["Hazard named", "pass"], ["Required items kept", "pass"], ["Approved terms", "pass"],
  ["Back-translation", "warn"], ["Protective action kept", "pass"], ["Negation kept (meaning)", "pass"], ["Direction kept (meaning)", "pass"],
  ["Places kept (meaning)", "pass"], ["Hazard kept (meaning)", "pass"], ["Times kept (meaning)", "pass"], ["Numbers kept (meaning)", "pass"],
  ["No added instructions", "pass"],
];

const BLOCK_FAILS = [
  ['"Do not" kept', "Has 1 negation word, needs 2."],
  ["Required items kept", '"Do not travel or drive" is missing.'],
  ["Protective action kept", 'Drops "turn around" and "do not drive into flood water".'],
  ["Negation kept (meaning)", '"Drive into flood water" is no longer negated.'],
];

const REFUSED = [
  ["NWS cancels the alert (simulated)", "Export blocked: the warning is no longer current. No real NWS message was changed."],
  ["One space added after approval", '"This text changed after it was checked, or the check expired. Run the check again."'],
];

const STEPS = [
  {
    title: "Open the Hurricane Ida replay",
    img: "/tutorial/1-overview.jpg",
    alt: "Overview page with who is left out, what we check and how often we miss",
    body: (
      <>
        <p>
          The Overview shows who the 2021 warning missed and how often our checks miss. Click <Kbd>Open the Hurricane Ida replay</Kbd>: the real
          archived National Weather Service warning, labeled DEMO DATA.
        </p>
        <p>
          <Link className="font-medium text-primary underline-offset-4 hover:underline" href="/alerts/demo-ida-nyc-2021?mode=demo">
            Open it now
          </Link>
        </p>
      </>
    ),
  },
  {
    title: "See who the warning may not reach",
    img: "/tutorial/2-impact.jpg",
    alt: "Map of the warning area over New York City next to the impact panel",
    body: (
      <p>
        Census tracts inside the warning area are shaded by the share of people with potential language-access needs, with 90% ranges in the panel.
        In the language table, click <Kbd>Write alert in Bengali</Kbd>.
      </p>
    ),
  },
  {
    title: "Write the alert in the Translation Studio",
    img: "/tutorial/3-draft.jpg",
    alt: "Translation Studio with the Bengali draft, the character budget bar and a phone preview",
    body: (
      <p>
        Pick <Kbd>Phone alert 360</Kbd> and click <Kbd>Load precomputed draft and checks</Kbd>. Gemini wrote this draft; the phone preview shows what
        the recipient sees, and the budget bar counts characters the way phones do (145 of 360).
      </p>
    ),
  },
  {
    title: "Read the Verification Center",
    img: "/tutorial/4-checks.jpg",
    alt: "Verification Center listing each check and its status",
    body: (
      <p>
        Rule checks run first, with no AI. Then a different model (Claude Sonnet 5.5) translates the draft back without ever seeing the English
        original and compares the facts. 19 of 21 checks passed; the 2 warnings are expected (Bengali needs Unicode SMS encoding, and the
        back-translator noted 2 words it read literally).
      </p>
    ),
  },
];

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="whitespace-nowrap rounded border border-border bg-muted px-1.5 py-0.5 text-[0.9em] font-medium">{children}</kbd>;
}

function Shot({ src, alt }: { src: string; alt: string }) {
  return <Image src={src} alt={alt} width={800} height={500} className="h-auto w-full rounded-lg border border-border" sizes="(min-width: 1024px) 640px, 100vw" />;
}

function StepRow({ n, title, img, alt, children }: { n: number; title: string; img: string; alt: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`step-${n}`} className="grid gap-6 border-t border-border py-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-3">
        <p className="text-sm font-semibold text-primary">Step {n}</p>
        <h2 id={`step-${n}`} className="text-xl font-semibold tracking-tight">
          {title}
        </h2>
        <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
      </div>
      <Shot src={img} alt={alt} />
    </section>
  );
}

export default function TutorialPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-2 px-4 py-8">
      <header className="grid items-center gap-8 rounded-xl bg-[#7a0a1c] p-6 text-white sm:p-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Tutorial: one warning, checked and exported</h1>
          <p className="max-w-2xl text-red-50">
            A real run on this site. It takes the Hurricane Ida flash flood emergency, writes it in Bengali inside a 360-character phone alert,
            confirms every &quot;do not&quot; survived, blocks a version that lost one, and exports a draft for a human alert originator.
          </p>
          <p className="text-sm text-red-100">No account or key needed. Last Mile never sends alerts.</p>
        </div>
        <div className="mx-auto w-full max-w-sm rounded-[2rem] bg-black p-3 shadow-xl" aria-label="The exported Bengali phone alert">
          <div className="rounded-[1.4rem] bg-neutral-100 p-4 text-neutral-900">
            <p className="mb-1 text-xs font-semibold text-neutral-500">Emergency alert · Bengali · 145 of 360 characters</p>
            <p lang="bn" className="text-base leading-relaxed">
              {RUN.hero}
            </p>
            <p className="mt-3 inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              Passed automated checks · approved · exported
            </p>
          </div>
        </div>
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-4">
        {STATS.map((s) => (
          <div key={s.label} className="bg-card p-4">
            <dt className="sr-only">{s.label}</dt>
            <dd className={`text-2xl font-semibold tabular-nums ${s.accent ? "text-[#ff5a6e]" : ""}`}>{s.value}</dd>
            <dd className="text-sm text-muted-foreground">{s.label}</dd>
          </div>
        ))}
      </dl>

      {STEPS.map((s, i) => (
        <StepRow key={s.title} n={i + 1} title={s.title} img={s.img} alt={s.alt}>
          {s.body}
        </StepRow>
      ))}

      <ul aria-label="Checks on the passing draft" className="grid gap-1.5 pb-4 sm:grid-cols-2 lg:grid-cols-3">
        {PASS_CHECKS.map(([label, status]) => (
          <li key={label} className="flex items-baseline gap-2 rounded-md bg-muted/50 px-3 py-1.5 text-sm">
            <span className={`w-11 text-xs font-bold ${status === "pass" ? "text-emerald-500" : "text-amber-500"}`}>{status.toUpperCase()}</span>
            {label}
          </li>
        ))}
      </ul>

      <StepRow n={5} title='See the gate block a draft that dropped "do not"' img="/tutorial/5-blocked.jpg" alt="Failed do not and required items checks">
        <p>
          Switch to <Kbd>SMS</Kbd> and load its draft. To fit a text message, the AI shortened the warning and lost &quot;turn around&quot; and
          &quot;do not drive into flood water&quot;. Export is blocked:
        </p>
        <p lang="bn" className="rounded-md border border-border bg-muted/50 p-3 text-foreground">
          {RUN.blocked}
        </p>
        <ul className="space-y-1.5">
          {BLOCK_FAILS.map(([label, reason]) => (
            <li key={label} className="rounded-md border border-destructive/40 px-3 py-1.5">
              <span className="font-semibold text-destructive">FAIL</span> <span className="font-medium text-foreground">{label}</span>: {reason}
            </li>
          ))}
        </ul>
      </StepRow>

      <StepRow n={6} title="Approve and export the passing draft" img="/tutorial/6-export.jpg" alt="Review and export panel with the exported draft">
        <p>
          Back on <Kbd>Phone alert 360</Kbd>, a reviewer works through the checklist, chooses <Kbd>Approve</Kbd> and clicks <Kbd>Prepare export</Kbd>.
          The server re-checks the signed pass and that the alert is still current, then returns:
        </p>
        <div className="space-y-2 rounded-md border border-border bg-muted/50 p-3 text-foreground">
          <p className="text-xs font-semibold">UNOFFICIAL DRAFT, prepared with Last Mile. Not an official alert. Verify against the National Weather Service before sharing.</p>
          <p lang="bn">{RUN.hero}</p>
          <p className="text-xs text-muted-foreground">English back-translation (machine, for the reviewer): {RUN.backTranslation}</p>
          <p className="text-xs text-muted-foreground">Checks: 19/21 passed automated checks. Status: Passed automated checks.</p>
        </div>
      </StepRow>

      <section aria-labelledby="refused" className="space-y-4 border-t border-border py-8">
        <h2 id="refused" className="text-xl font-semibold tracking-tight">
          What the server refused
        </h2>
        <p className="text-sm text-muted-foreground">The same approved draft, sent to export twice more. Both were refused, as designed:</p>
        <div className="grid gap-4 md:grid-cols-2">
          {REFUSED.map(([title, reason]) => (
            <div key={title} className="rounded-r-lg border-l-4 border-destructive bg-card p-4 text-sm">
              <p className="font-semibold">{title}</p>
              <p className="text-muted-foreground">{reason}</p>
            </div>
          ))}
        </div>
      </section>

      <p className="border-t border-border pt-6 text-xs text-muted-foreground">
        Run on 2026-12-13 at 17:36 UTC against this site (build 205d2ed). Writer gemini-3.5-flash-lite, checker Claude Sonnet 5.5. Figures are Census ACS
        2020–2024 estimates; check results are from that run. &quot;Passed automated checks&quot; is not a guarantee: a person still reviews every draft.
      </p>
    </div>
  );
}
