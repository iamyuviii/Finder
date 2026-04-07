import Link from "next/link";
import type { Metadata } from "next";
import {
  Zap,
  Bot,
  BarChart3,
  Target,
  ShieldCheck,
  Cloud,
  ArrowRight,
  Briefcase,
  Layers,
  Terminal,
  Cpu,
  Database,
  CheckCircle2,
  Workflow
} from "lucide-react";

export const metadata: Metadata = {
  title: "Finder — Automated Job Application Platform",
  description: "Automate your job search. Finder intelligently matches your profile to jobs and auto-applies seamlessly.",
};

// ─── Data ────────────────────────────────────────────────────────────────────

const FEATURES = [
  {
    icon: Zap,
    title: "High-Volume Execution",
    desc: "Scale your job search effortlessly. Finder processes and applies to hundreds of targeted roles with precision.",
  },
  {
    icon: Bot,
    title: "Intelligent Form Parsing",
    desc: "Leverages large language models to accurately understand and complete complex application questionnaires.",
  },
  {
    icon: BarChart3,
    title: "Analytics Dashboard",
    desc: "Track every outgoing application in real-time. Monitor success rates, response metrics, and conversion funnels.",
  },
  {
    icon: Target,
    title: "Compatibility Scoring",
    desc: "Automatically cross-references your structured resume data against job descriptions to predict match viability.",
  },
  {
    icon: ShieldCheck,
    title: "Secure Session Management",
    desc: "Operates using securely encrypted local session tokens, ensuring your credentials never touch untrusted servers.",
  },
  {
    icon: Cloud,
    title: "Distributed Architecture",
    desc: "Built on Next.js and Redis. Run the execution engine locally while monitoring progress from a cloud dashboard.",
  },
];

const STEPS = [
  {
    n: "01",
    title: "Configure Profile",
    desc: "Define your technical stack, experience, and targeted roles. Finder uses this structured data as the source of truth.",
  },
  {
    n: "02",
    title: "Set Parameters",
    desc: "Establish search boundaries including geographical preferences, remote flexibility, and acceptable compensation ranges.",
  },
  {
    n: "03",
    title: "Initialize Pipeline",
    desc: "Deploy the worker. Finder autonomously navigates platforms, evaluates matches, and executes application submissions.",
  },
];

const STACK = [
  { name: "Next.js 14", icon: Layers },
  { name: "Playwright", icon: Terminal },
  { name: "BullMQ", icon: Workflow },
  { name: "Redis", icon: Database },
  { name: "Groq AI", icon: Cpu },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#030303] text-[#EAEAEA] font-sans selection:bg-white/20">
      {/* ── Minimalist Grid Background ── */}
      <div 
        className="fixed inset-0 z-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage: `linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)`,
          backgroundSize: '40px 40px',
        }}
      />
      <div className="fixed inset-0 z-0 pointer-events-none bg-gradient-to-b from-transparent via-[#030303]/80 to-[#030303]" />
      
      {/* ── Soft Ambient Glows ── */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-white opacity-[0.02] blur-[120px] rounded-full pointer-events-none z-0" />

      {/* ── Navigation ── */}
      <header className="relative z-20 border-b border-white/[0.04] bg-[#030303]/50 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-white flex items-center justify-center text-black">
              <Briefcase className="w-4 h-4" strokeWidth={2.5} />
            </div>
            <span className="font-semibold text-sm tracking-wide">FINDER</span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-[13px] font-medium text-[#888888]">
            <a href="#features" className="hover:text-white transition-colors">Platform</a>
            <a href="#workflow" className="hover:text-white transition-colors">Workflow</a>
            <a href="#architecture" className="hover:text-white transition-colors">Architecture</a>
          </nav>

          <Link
            href="/dashboard"
            className="flex items-center gap-2 px-4 py-2 rounded-md text-[13px] font-medium text-black bg-white hover:bg-[#EAEAEA] transition-colors"
          >
            Access Console
          </Link>
        </div>
      </header>

      {/* ── Hero Section ── */}
      <section className="relative z-10 max-w-5xl mx-auto px-6 pt-32 pb-24 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/[0.08] bg-white/[0.02] text-[11px] font-medium tracking-wide text-[#888888] mb-8 uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
          System Operational
        </div>

        <h1 className="text-5xl sm:text-6xl lg:text-7xl font-medium tracking-tight mb-8 text-white">
          Automate the application layer.
        </h1>

        <p className="text-base sm:text-lg text-[#888888] max-w-2xl mx-auto leading-relaxed mb-12">
          Finder is an autonomous agent that navigates job boards, evaluates role compatibility using language models, and executes applications on your behalf.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 h-12 px-8 rounded-md text-sm font-medium text-black bg-white hover:bg-[#EAEAEA] transition-colors w-full sm:w-auto justify-center"
          >
            Initialize Environment <ArrowRight className="w-4 h-4" />
          </Link>
          <a
            href="#workflow"
            className="flex items-center gap-2 h-12 px-8 rounded-md text-sm font-medium text-white border border-white/[0.1] hover:bg-white/[0.04] transition-colors w-full sm:w-auto justify-center"
          >
            Review documentation
          </a>
        </div>
      </section>

      {/* ── Feature Interface Preview ── */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 pb-32">
        <div className="rounded-xl border border-white/[0.08] bg-[#0A0A0A] p-2 ring-1 ring-white/[0.02] shadow-2xl">
          <div className="rounded-lg border border-white/[0.04] bg-[#050505] overflow-hidden">
            
            {/* Header Mock */}
            <div className="h-12 border-b border-white/[0.04] flex items-center px-4 bg-[#080808]">
              <div className="flex gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-white/[0.2]" />
                <div className="w-2.5 h-2.5 rounded-full bg-white/[0.2]" />
                <div className="w-2.5 h-2.5 rounded-full bg-white/[0.2]" />
              </div>
              <div className="mx-auto flex gap-6">
                <div className="text-[11px] font-medium text-[#888888]">Job Search</div>
                <div className="text-[11px] font-medium text-white">Tracker Dashboard</div>
              </div>
            </div>

            {/* Content Mock */}
            <div className="p-8">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-sm font-medium text-white">Application Telemetry</h3>
                  <p className="text-[11px] text-[#666666] mt-1">Real-time status of outgoing submissions.</p>
                </div>
                <div className="h-8 w-24 rounded border border-white/[0.08] bg-white/[0.02]" />
              </div>

              <div className="grid grid-cols-4 gap-4 mb-8">
                {[
                  { l: "Total Processed", v: "2,048" },
                  { l: "Successful Submissions", v: "1,842", c: "text-white" },
                  { l: "Rejection Rate", v: "2.4%" },
                  { l: "Avg Iteration Time", v: "1.4s" }
                ].map((stat, i) => (
                  <div key={i} className="p-4 rounded-md border border-white/[0.04] bg-[#080808]">
                    <div className="text-[10px] text-[#666666] uppercase tracking-wider mb-2">{stat.l}</div>
                    <div className={`text-xl font-medium ${stat.c || "text-[#888888]"}`}>{stat.v}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                {[
                  { t: "Senior Software Engineer", c: "Stripe", s: 94, status: "Submitted" },
                  { t: "Machine Learning Researcher", c: "Anthropic", s: 88, status: "Submitted" },
                  { t: "Frontend Architect", c: "Vercel", s: 72, status: "Discarded" },
                ].map((row, i) => (
                  <div key={i} className="flex items-center justify-between p-4 rounded-md border border-white/[0.02] bg-[#080808]">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded bg-[#0A0A0A] border border-white/[0.04] flex items-center justify-center text-[11px] font-medium text-[#888888]">
                        {row.s}
                      </div>
                      <div>
                        <div className="text-[13px] font-medium text-white mb-0.5">{row.t}</div>
                        <div className="text-[11px] text-[#666666]">{row.c}</div>
                      </div>
                    </div>
                    <div className="text-[11px] text-[#888888] border border-white/[0.08] px-2 py-1 rounded bg-white/[0.02]">
                      {row.status}
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ── Features Grid ── */}
      <section id="features" className="relative z-10 max-w-6xl mx-auto px-6 py-24 border-t border-white/[0.04]">
        <div className="mb-16">
          <h2 className="text-2xl font-medium tracking-tight mb-4 text-white">Platform Capabilities</h2>
          <p className="text-sm text-[#888888] max-w-xl leading-relaxed">
            Engineered to remove friction from the application lifecycle, providing granular control over matching algorithms and submission criteria.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
          {FEATURES.map((feature, idx) => (
            <div key={idx} className="group">
              <div className="w-10 h-10 rounded border border-white/[0.08] bg-[#080808] flex items-center justify-center text-white mb-5 transition-colors group-hover:bg-white group-hover:text-black">
                <feature.icon className="w-4 h-4" strokeWidth={2} />
              </div>
              <h3 className="text-sm font-medium text-white mb-2">{feature.title}</h3>
              <p className="text-[13px] text-[#666666] leading-relaxed">
                {feature.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Workflow ── */}
      <section id="workflow" className="relative z-10 max-w-6xl mx-auto px-6 py-24 border-t border-white/[0.04]">
        <div className="mb-16 text-center">
          <h2 className="text-2xl font-medium tracking-tight mb-4 text-white">Execution Workflow</h2>
          <p className="text-sm text-[#888888]">From configuration to continuous deployment.</p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {STEPS.map((step, idx) => (
            <div key={idx} className="relative p-8 rounded-lg border border-white/[0.04] bg-[#080808]">
              <div className="text-[10px] font-medium text-[#666666] tracking-widest mb-4">STEP {step.n}</div>
              <h3 className="text-base font-medium text-white mb-3">{step.title}</h3>
              <p className="text-[13px] text-[#888888] leading-relaxed">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Architecture / Stack ── */}
      <section id="architecture" className="relative z-10 max-w-6xl mx-auto px-6 py-24 border-t border-white/[0.04]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="max-w-md">
            <h2 className="text-2xl font-medium tracking-tight mb-4 text-white">Infrastructure Stack</h2>
            <p className="text-sm text-[#888888] leading-relaxed">
              Built on modern, scalable primitives. Designed for reliability during long-running automated tasks and heavy parallel processing.
            </p>
          </div>
          
          <div className="flex flex-wrap gap-3">
            {STACK.map((tech, idx) => (
              <div key={idx} className="flex items-center gap-2 px-4 py-2.5 rounded border border-white/[0.06] bg-[#080808] text-[13px] text-[#AAAAAA]">
                <tech.icon className="w-3.5 h-3.5" />
                {tech.name}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 py-32 border-t border-b border-white/[0.04]">
        <div className="text-center max-w-2xl mx-auto flex flex-col items-center">
          <Briefcase className="w-8 h-8 text-white mb-6" strokeWidth={1.5} />
          <h2 className="text-3xl sm:text-4xl font-medium tracking-tight mb-6 text-white">
            Ready to initialize?
          </h2>
          <p className="text-sm text-[#888888] mb-10 leading-relaxed">
            Deploy your configuration and let the system handle the manual execution layer of your job search.
          </p>
          <Link
            href="/dashboard"
            className="flex items-center justify-center gap-2 h-12 px-8 rounded-md text-sm font-medium text-black bg-white hover:bg-[#EAEAEA] transition-colors"
          >
            Enter Dashboard <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="relative z-10 max-w-6xl mx-auto px-6 py-12 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded bg-white flex items-center justify-center text-black">
            <Briefcase className="w-2.5 h-2.5" strokeWidth={3} />
          </div>
          <span className="text-xs font-semibold tracking-wide">FINDER</span>
        </div>
        
        <div className="flex items-center gap-6 text-[11px] text-[#666666]">
          <span>© {new Date().getFullYear()} Finder</span>
          <span>Educational Context Only</span>
          <span>Independent Application</span>
        </div>
      </footer>
    </div>
  );
}
