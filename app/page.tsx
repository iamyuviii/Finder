import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Finder — AI-Powered LinkedIn Job Auto-Apply",
  description:
    "Finder automates your LinkedIn job search and Easy Apply process using AI. Track applications, score your resume against job descriptions, and land interviews faster.",
};

// ─── Static data ──────────────────────────────────────────────────────────────

const FEATURES = [
  {
    icon: "⚡",
    title: "Auto-Apply at Scale",
    desc: "Finder scrapes LinkedIn Easy Apply jobs matching your criteria and applies automatically — while you sleep.",
    accent: "from-indigo-500 to-violet-500",
    glow: "shadow-indigo-500/20",
  },
  {
    icon: "🤖",
    title: "AI Form Filling",
    desc: "Every application form is filled with Groq AI using your profile. The right answer, every time — no hardcoded responses.",
    accent: "from-violet-500 to-purple-500",
    glow: "shadow-violet-500/20",
  },
  {
    icon: "📊",
    title: "Application Tracker",
    desc: "Never lose track. Every application is stored in the cloud and visible in your dashboard — status, company, date, all in one place.",
    accent: "from-sky-500 to-indigo-500",
    glow: "shadow-sky-500/20",
  },
  {
    icon: "🎯",
    title: "Resume Match Score",
    desc: "Paste any job description and get an AI-driven score — Skills, Experience, and Education — showing how well your resume fits.",
    accent: "from-emerald-500 to-teal-500",
    glow: "shadow-emerald-500/20",
  },
  {
    icon: "🔐",
    title: "Session-Based Login",
    desc: "Uses your saved LinkedIn session cookie — no credentials stored, no OAuth tokens, no compromises.",
    accent: "from-amber-500 to-orange-500",
    glow: "shadow-amber-500/20",
  },
  {
    icon: "☁️",
    title: "Cloud-Ready",
    desc: "Application data lives in Redis Cloud. Run the automation locally, view your dashboard from anywhere.",
    accent: "from-pink-500 to-rose-500",
    glow: "shadow-pink-500/20",
  },
];

const STEPS = [
  {
    n: "01",
    title: "Set Your Profile",
    desc: "Fill in your resume data once — skills, experience, education, and salary expectations. Finder uses this to answer every application question.",
  },
  {
    n: "02",
    title: "Choose a Search Profile",
    desc: "Pick from built-in profiles like AI Intern or ML Engineer, or create your own with custom filters — date posted, job type, remote, experience level.",
  },
  {
    n: "03",
    title: "Hit Auto-Apply",
    desc: "Finder queues a background job, opens LinkedIn, searches, and applies to every matching Easy Apply posting with your AI-filled answers.",
  },
];

const STATS = [
  { value: "100+", label: "Jobs per batch" },
  { value: "< 2s", label: "Per application" },
  { value: "0", label: "Manual clicks needed" },
  { value: "∞", label: "Profiles supported" },
];

const STACK = ["Next.js 14", "Playwright", "BullMQ", "Redis", "Groq AI", "TypeScript"];

// ─── Components ───────────────────────────────────────────────────────────────

export default function LandingPage() {
  return (
    <div
      className="min-h-screen text-white overflow-x-hidden"
      style={{ background: "#070711" }}
    >
      {/* ── Ambient background blobs ── */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className="absolute -top-40 -left-40 w-[680px] h-[680px] rounded-full opacity-20"
          style={{
            background:
              "radial-gradient(circle, #6366f1 0%, transparent 70%)",
            filter: "blur(80px)",
          }}
        />
        <div
          className="absolute top-1/2 -right-60 w-[500px] h-[500px] rounded-full opacity-15"
          style={{
            background:
              "radial-gradient(circle, #8b5cf6 0%, transparent 70%)",
            filter: "blur(80px)",
          }}
        />
        <div
          className="absolute -bottom-40 left-1/3 w-[600px] h-[600px] rounded-full opacity-10"
          style={{
            background:
              "radial-gradient(circle, #0ea5e9 0%, transparent 70%)",
            filter: "blur(100px)",
          }}
        />
      </div>

      {/* ── Nav ── */}
      <header
        className="relative z-20 border-b border-white/5"
        style={{ background: "rgba(7,7,17,0.7)", backdropFilter: "blur(16px)" }}
      >
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">

            <span className="font-bold text-lg tracking-tight">Finder</span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm text-white/50">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-white transition-colors">How it works</a>
            <a href="#stack" className="hover:text-white transition-colors">Stack</a>
          </nav>

          <Link
            href="/dashboard"
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white transition-all hover:scale-105 active:scale-95"
            style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}
          >
            Open Dashboard →
          </Link>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 pt-28 pb-24 text-center">
        {/* Badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 text-indigo-300 text-xs font-medium mb-8">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
          AI-Powered LinkedIn Automation
        </div>

        {/* Headline */}
        <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold leading-[1.08] tracking-tight mb-6">
          Apply to{" "}
          <span
            className="bg-clip-text text-transparent"
            style={{
              backgroundImage:
                "linear-gradient(135deg, #818cf8 0%, #c084fc 50%, #e879f9 100%)",
            }}
          >
            hundreds of jobs
          </span>
          <br />
          while you sleep.
        </h1>

        <p className="text-lg sm:text-xl text-white/50 max-w-2xl mx-auto leading-relaxed mb-10">
          Finder automates your entire LinkedIn Easy Apply workflow — searching,
          form-filling with AI, submitting, and tracking — so you can focus on
          preparing for interviews.
        </p>

        {/* CTAs */}
        <div className="flex flex-wrap items-center justify-center gap-4 mb-16">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-base font-semibold text-white shadow-lg transition-all hover:scale-105 active:scale-95"
            style={{
              background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
              boxShadow: "0 0 40px rgba(99,102,241,0.4)",
            }}
          >
            🚀 Launch the Dashboard
          </Link>
          <a
            href="#how-it-works"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-base font-medium text-white/70 border border-white/10 hover:border-white/20 hover:text-white transition-all hover:scale-105 active:scale-95"
          >
            See how it works ↓
          </a>
        </div>

        {/* Stats */}
        <div className="inline-grid grid-cols-2 sm:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-white/8"
          style={{ background: "rgba(255,255,255,0.03)" }}>
          {STATS.map(({ value, label }) => (
            <div
              key={label}
              className="px-6 py-5"
              style={{ background: "rgba(255,255,255,0.02)" }}
            >
              <p
                className="text-2xl font-bold bg-clip-text text-transparent mb-1"
                style={{
                  backgroundImage: "linear-gradient(135deg, #818cf8, #c084fc)",
                }}
              >
                {value}
              </p>
              <p className="text-xs text-white/40">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Dashboard Preview ── */}
      <section className="relative z-10 max-w-5xl mx-auto px-6 pb-24">
        <div
          className="relative rounded-2xl border border-white/10 overflow-hidden"
          style={{
            background: "rgba(20,20,31,0.8)",
            backdropFilter: "blur(20px)",
            boxShadow: "0 40px 100px rgba(0,0,0,0.6), 0 0 0 1px rgba(99,102,241,0.1)",
          }}
        >
          {/* Fake browser chrome */}
          <div
            className="flex items-center gap-2 px-4 py-3 border-b border-white/8"
            style={{ background: "rgba(255,255,255,0.03)" }}
          >
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-500/60" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/60" />
              <div className="w-3 h-3 rounded-full bg-green-500/60" />
            </div>
            <div
              className="flex-1 mx-3 text-xs text-white/30 text-center px-3 py-1 rounded"
              style={{ background: "rgba(255,255,255,0.05)" }}
            >
              finder.app/dashboard
            </div>
          </div>

          {/* Mock dashboard content */}
          <div className="p-6 space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-sm">🔍</div>
                <div>
                  <div className="h-4 w-16 rounded bg-white/10" />
                </div>
                <div className="flex gap-1.5 ml-2">
                  <div className="h-7 w-24 rounded-lg bg-indigo-600/70" />
                  <div className="h-7 w-20 rounded-lg bg-white/5" />
                </div>
              </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-4 gap-3">
              {[["142", "Total applied", "text-white"], ["89", "Submitted", "text-emerald-400"], ["31", "Failed", "text-red-400"], ["76", "Avg score", "text-indigo-400"]].map(([v, l, c]) => (
                <div key={l} className="p-3 rounded-xl border border-white/5 bg-white/2">
                  <div className="text-[10px] text-white/30 mb-1">{l}</div>
                  <div className={`text-xl font-bold ${c}`}>{v}</div>
                </div>
              ))}
            </div>

            {/* Job cards */}
            <div className="space-y-2">
              {[
                { title: "Senior AI Engineer", company: "Anthropic", score: 91, status: "Submitted", sc: "text-emerald-400", sb: "bg-emerald-500/10 border-emerald-500/20" },
                { title: "ML Engineer – Inference", company: "OpenAI", score: 78, status: "Submitted", sc: "text-emerald-400", sb: "bg-emerald-500/10 border-emerald-500/20" },
                { title: "Software Engineer Intern", company: "Google DeepMind", score: 65, status: "Failed", sc: "text-red-400", sb: "bg-red-500/10 border-red-500/20" },
              ].map(({ title, company, score, status, sc, sb }) => (
                <div
                  key={title}
                  className="flex items-center gap-4 p-3 rounded-xl border border-white/5 bg-white/2"
                >
                  {/* Score circle */}
                  <div
                    className="shrink-0 w-12 h-12 rounded-full border-2 flex items-center justify-center text-xs font-bold"
                    style={{
                      borderColor: score >= 70 ? "#22c55e" : score >= 40 ? "#f59e0b" : "#ef4444",
                      color: score >= 70 ? "#22c55e" : score >= 40 ? "#f59e0b" : "#ef4444",
                    }}
                  >
                    {score}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-white truncate">{title}</div>
                    <div className="text-xs text-white/40">{company}</div>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${sb} ${sc}`}>
                    {status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" className="relative z-10 max-w-6xl mx-auto px-6 py-24">
        <div className="text-center mb-16">
          <p className="text-indigo-400 text-sm font-medium tracking-widest uppercase mb-3">
            Everything you need
          </p>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight">
            Built for serious job seekers
          </h2>
          <p className="text-white/40 mt-4 text-lg max-w-xl mx-auto">
            Every feature designed to maximize applications while minimizing your time spent.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map(({ icon, title, desc, accent, glow }) => (
            <div
              key={title}
              className={`group relative p-6 rounded-2xl border border-white/8 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${glow}`}
              style={{ background: "rgba(255,255,255,0.03)" }}
            >
              {/* Hover gradient overlay */}
              <div
                className={`absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-gradient-to-br ${accent}`}
                style={{ opacity: 0 }}
              />

              <div
                className={`relative w-12 h-12 rounded-xl flex items-center justify-center text-2xl mb-4 bg-gradient-to-br ${accent}`}
                style={{ opacity: 0.9 }}
              >
                {icon}
              </div>
              <h3 className="relative font-semibold text-white mb-2">{title}</h3>
              <p className="relative text-sm text-white/50 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── How it works ── */}
      <section id="how-it-works" className="relative z-10 py-24">
        <div
          className="max-w-6xl mx-auto px-6"
          style={{}}
        >
          <div className="text-center mb-16">
            <p className="text-indigo-400 text-sm font-medium tracking-widest uppercase mb-3">
              Simple 3-step setup
            </p>
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight">
              Go from zero to auto-applying
            </h2>
          </div>

          <div className="relative grid md:grid-cols-3 gap-8">
            {/* Connecting line */}
            <div
              className="absolute top-8 left-[16.5%] right-[16.5%] h-px hidden md:block"
              style={{
                background:
                  "linear-gradient(90deg, transparent, rgba(99,102,241,0.4), rgba(139,92,246,0.4), transparent)",
              }}
            />

            {STEPS.map(({ n, title, desc }) => (
              <div key={n} className="relative text-center">
                {/* Number bubble */}
                <div
                  className="w-16 h-16 mx-auto rounded-2xl mb-6 flex items-center justify-center text-2xl font-bold border border-indigo-500/30"
                  style={{
                    background: "linear-gradient(135deg, rgba(99,102,241,0.2), rgba(139,92,246,0.2))",
                    color: "#818cf8",
                  }}
                >
                  {n}
                </div>
                <h3 className="font-semibold text-white text-lg mb-2">{title}</h3>
                <p className="text-white/45 text-sm leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Tech Stack ── */}
      <section id="stack" className="relative z-10 max-w-6xl mx-auto px-6 py-20">
        <div className="text-center mb-10">
          <p className="text-white/30 text-sm tracking-widest uppercase mb-4">Built with</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {STACK.map((tech) => (
              <span
                key={tech}
                className="px-4 py-2 rounded-full border border-white/10 text-sm text-white/60 hover:text-white hover:border-white/20 transition-colors"
                style={{ background: "rgba(255,255,255,0.04)" }}
              >
                {tech}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA Banner ── */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 py-12 pb-24">
        <div
          className="relative rounded-3xl p-12 text-center overflow-hidden"
          style={{
            background: "linear-gradient(135deg, rgba(99,102,241,0.15), rgba(139,92,246,0.15))",
            border: "1px solid rgba(99,102,241,0.25)",
          }}
        >
          {/* Glow */}
          <div
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(ellipse at 50% 100%, rgba(99,102,241,0.2) 0%, transparent 70%)",
            }}
          />

          <h2 className="relative text-3xl sm:text-4xl font-bold mb-4 tracking-tight">
            Ready to stop applying manually?
          </h2>
          <p className="relative text-white/50 mb-8 text-lg max-w-lg mx-auto">
            Open the dashboard, set your profile once, and let Finder handle the rest.
          </p>
          <Link
            href="/dashboard"
            className="relative inline-flex items-center gap-2 px-8 py-4 rounded-xl text-base font-semibold text-white transition-all hover:scale-105 active:scale-95"
            style={{
              background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
              boxShadow: "0 0 60px rgba(99,102,241,0.45)",
            }}
          >
            🚀 Open Dashboard — it&apos;s free
          </Link>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="relative z-10 border-t border-white/5 py-10">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-white/30 text-sm">
            <span className="text-base">🔍</span>
            <span className="font-semibold text-white/50">Finder</span>
            <span>· AI-powered LinkedIn automation</span>
          </div>
          <p className="text-white/20 text-xs">
            Built for learning purposes · Not affiliated with LinkedIn
          </p>
        </div>
      </footer>
    </div>
  );
}
