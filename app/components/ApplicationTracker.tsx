"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Briefcase,
  CheckCircle2,
  XCircle,
  Clock,
  SkipForward,
  ExternalLink,
  Sparkles,
  RefreshCw,
  X,
  TrendingUp,
  BadgeCheck,
  Filter,
  ArrowUpDown,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ScoreBreakdown {
  skills: number;
  experience: number;
  education: number;
}

interface TrackedApplication {
  jobId: string;
  jobTitle: string;
  company: string;
  jobUrl: string;
  appliedAt: string;
  result: "submitted" | "failed" | "skipped" | "already-applied" | "unpaid";
  failureReason?: string;
  durationMs: number;
  totalAICalls: number;
  score?: number;
  scoreBreakdown?: ScoreBreakdown;
  scoreSummary?: string;
}

// ─── Score Ring ───────────────────────────────────────────────────────────────

function ScoreRing({
  score,
  size = 88,
}: {
  score: number;
  size?: number;
}) {
  const [animatedScore, setAnimatedScore] = useState(0);
  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (animatedScore / 100) * circumference;

  const color =
    animatedScore >= 70 ? "#22c55e" : animatedScore >= 40 ? "#f59e0b" : "#ef4444";

  useEffect(() => {
    let frame: ReturnType<typeof setTimeout>;
    let current = 0;
    const step = score / 40;

    const animate = () => {
      current = Math.min(current + step, score);
      setAnimatedScore(Math.round(current));
      if (current < score) {
        frame = setTimeout(animate, 20);
      }
    };

    const delay = setTimeout(animate, 80);
    return () => {
      clearTimeout(delay);
      clearTimeout(frame);
    };
  }, [score]);

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth={7}
        />
        {/* Progress */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={7}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.05s linear, stroke 0.3s ease" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center leading-none">
        <span className="text-xl font-bold text-white">{animatedScore}</span>
        <span className="text-[10px] text-white/40 mt-0.5">/ 100</span>
      </div>
    </div>
  );
}

// ─── Category Bar ─────────────────────────────────────────────────────────────

function CategoryBar({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setWidth(value), 150);
    return () => clearTimeout(t);
  }, [value]);

  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-white/60">{label}</span>
        <span className="font-medium" style={{ color }}>{value}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{ width: `${width}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

// ─── Score Modal ──────────────────────────────────────────────────────────────

function ScoreModal({
  app,
  onClose,
}: {
  app: TrackedApplication;
  onClose: () => void;
}) {
  const [jd, setJd] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    score: number;
    breakdown: ScoreBreakdown;
    summary: string;
  } | null>(app.score !== undefined ? {
    score: app.score,
    breakdown: app.scoreBreakdown!,
    summary: app.scoreSummary ?? "",
  } : null);
  const [error, setError] = useState<string | null>(null);

  const handleScore = async () => {
    if (!jd.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/tracker/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: app.jobId, jobDescription: jd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Scoring failed");
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scoring failed");
    } finally {
      setLoading(false);
    }
  };

  const scoreColor = (v: number) =>
    v >= 70 ? "#22c55e" : v >= 40 ? "#f59e0b" : "#ef4444";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(6px)" }}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl border border-white/10 p-6 shadow-2xl"
        style={{ background: "#1a1a28" }}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <h3 className="font-semibold text-white text-[15px]">{app.jobTitle}</h3>
            <p className="text-[13px] text-[#888888] mt-0.5">{app.company}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[#666666] hover:text-white hover:bg-white/[0.04] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Score result */}
        {result ? (
          <div className="mb-6">
            <div className="flex items-center gap-6 mb-6">
              <ScoreRing score={result.score} size={88} />
              <div className="flex-1">
                <p
                  className="text-[13px] font-medium mb-1.5"
                  style={{ color: scoreColor(result.score) }}
                >
                  {result.score >= 70
                    ? "High Compatibility Predicted"
                    : result.score >= 40
                    ? "Moderate Compatibility Predicted"
                    : "Low Compatibility Predicted"}
                </p>
                <p className="text-[12px] text-[#888888] leading-relaxed">{result.summary}</p>
              </div>
            </div>

            <div className="space-y-4 p-5 rounded-md bg-[#080808] border border-white/[0.04]">
              <CategoryBar label="Skills Alignment"     value={result.breakdown.skills}     color={scoreColor(result.breakdown.skills)} />
              <CategoryBar label="Experience Match" value={result.breakdown.experience} color={scoreColor(result.breakdown.experience)} />
              <CategoryBar label="Education Overlay"  value={result.breakdown.education}  color={scoreColor(result.breakdown.education)} />
            </div>
          </div>
        ) : null}

        {/* JD input */}
        <div>
          <label className="block text-[12px] font-medium text-[#888888] mb-2 uppercase tracking-wide">
            {result ? "Re-evaluate with updated parameters" : "Provide Job Description block"}
          </label>
          <textarea
            className="w-full h-36 px-4 py-3 rounded-md text-[13px] text-white placeholder:text-[#444444] resize-none focus:outline-none focus:border-white/[0.2] focus:ring-1 focus:ring-white/[0.1] border border-white/[0.08] bg-[#080808] transition-colors"
            placeholder="Paste raw text here..."
            value={jd}
            onChange={(e) => setJd(e.target.value)}
          />
          {error && <p className="text-[11px] text-red-500 mt-2">{error}</p>}
          <button
            onClick={handleScore}
            disabled={loading || !jd.trim()}
            className="mt-4 w-full flex items-center justify-center gap-2 h-10 rounded-md font-medium text-[13px] transition-colors disabled:opacity-40 bg-white text-black hover:bg-[#EAEAEA]"
          >
            {loading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Processing request...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                {result ? "Recalculate Score" : "Execute Scoring Model"}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Status Badge ─────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  submitted: {
    label: "Success",
    color: "text-emerald-400",
    bg: "bg-emerald-500/10 border-emerald-500/20",
    Icon: CheckCircle2,
  },
  failed: {
    label: "Failed",
    color: "text-red-500",
    bg: "bg-red-500/10 border-red-500/20",
    Icon: XCircle,
  },
  skipped: {
    label: "Skipped",
    color: "text-amber-500",
    bg: "bg-amber-500/10 border-amber-500/20",
    Icon: SkipForward,
  },
  "already-applied": {
    label: "Duplicate",
    color: "text-blue-400",
    bg: "bg-blue-500/10 border-blue-500/20",
    Icon: BadgeCheck,
  },
  unpaid: {
    label: "Deferred",
    color: "text-[#888888]",
    bg: "bg-white/[0.04] border-white/[0.08]",
    Icon: Clock,
  },
} as const;

function StatusBadge({ result }: { result: TrackedApplication["result"] }) {
  const cfg = STATUS_CONFIG[result] ?? STATUS_CONFIG.failed;
  const { Icon } = cfg;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[10px] uppercase tracking-wide font-medium border ${cfg.bg} ${cfg.color}`}
    >
      <Icon className="w-3 h-3" strokeWidth={2.5} />
      {cfg.label}
    </span>
  );
}

// ─── Application Card ─────────────────────────────────────────────────────────

function AppCard({
  app,
  onScore,
}: {
  app: TrackedApplication;
  onScore: (app: TrackedApplication) => void;
}) {
  const hasScore = app.score !== undefined;

  return (
    <div className="group relative p-5 rounded-lg border border-white/[0.06] bg-[#0A0A0A] hover:bg-[#0C0C0C] hover:border-white/[0.15] transition-all duration-300">
      <div className="flex items-start gap-5">
        {/* Score ring or placeholder */}
        <div className="shrink-0 flex items-center justify-center">
          {hasScore ? (
            <ScoreRing score={app.score!} size={56} />
          ) : (
            <div
              className="w-14 h-14 rounded-full border border-dashed border-white/[0.15] flex items-center justify-center cursor-pointer hover:border-white/[0.4] transition-colors bg-[#050505]"
              onClick={() => onScore(app)}
              title="Click to evaluate"
            >
              <Sparkles className="w-4 h-4 text-[#444444] group-hover:text-white transition-colors" />
            </div>
          )}
        </div>

        {/* Main info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="font-medium text-white text-[14px] leading-tight truncate">
                  {app.jobTitle}
                </h3>
                <StatusBadge result={app.result} />
              </div>
              <p className="text-[12px] text-[#888888] mt-1">{app.company}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {app.jobUrl && (
                <a
                  href={app.jobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-md text-[#666666] hover:text-white hover:bg-white/[0.04] transition-colors"
                  title="Open job posting"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                onClick={() => onScore(app)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-medium border border-white/[0.08] text-[#888888] hover:bg-white hover:text-black hover:border-white transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                {hasScore ? "Re-evaluate" : "Calculate Match"}
              </button>
            </div>
          </div>

          {/* Score summary */}
          {app.scoreSummary && (
            <p className="text-[12px] mt-3 text-[#666666] leading-relaxed border-l-2 border-white/[0.08] pl-3">
              {app.scoreSummary}
            </p>
          )}

          {/* Breakdown mini bars */}
          {app.scoreBreakdown && (
            <div className="flex items-center gap-4 mt-3 pt-3 border-t border-white/[0.04]">
              {(
                ["skills", "experience", "education"] as const
              ).map((cat) => {
                const val = app.scoreBreakdown![cat];
                const c = val >= 70 ? "#22c55e" : val >= 40 ? "#f59e0b" : "#ef4444";
                return (
                  <div key={cat} className="flex items-center gap-2">
                    <span className="text-[9px] text-[#666666] uppercase tracking-wide">{cat.slice(0, 3)}</span>
                    <div className="w-8 h-1 rounded-full bg-[#111] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${val}%`, backgroundColor: c }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center gap-3 mt-3">
            <span className="text-[10px] text-[#444444] font-medium tracking-wide">
              {new Date(app.appliedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              }).toUpperCase()}
            </span>
            {app.failureReason && (
              <span className="text-[11px] text-red-500/80 truncate max-w-[300px]">
                · {app.failureReason}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Stats Bar ────────────────────────────────────────────────────────────────

function StatsBar({ apps }: { apps: TrackedApplication[] }) {
  const total     = apps.length;
  const submitted = apps.filter((a) => a.result === "submitted").length;
  const failed    = apps.filter((a) => a.result === "failed").length;
  const scored    = apps.filter((a) => a.score !== undefined).length;
  const avgScore  = scored
    ? Math.round(apps.filter((a) => a.score !== undefined).reduce((s, a) => s + a.score!, 0) / scored)
    : null;

  const stats = [
    { label: "Total Monitored",  value: total,     color: "text-white",        sub: null },
    { label: "Successful",      value: submitted,  color: "text-emerald-400",  sub: total ? `${Math.round((submitted / total) * 100)}%` : null },
    { label: "Failures",         value: failed,     color: "text-red-500",      sub: null },
    { label: "Mean Affinity",      value: avgScore ?? "—", color: "text-white", sub: `${scored} evaluated` },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
      {stats.map(({ label, value, color, sub }) => (
        <div
          key={label}
          className="p-5 rounded-lg border border-white/[0.06] bg-[#0A0A0A]"
        >
          <p className="text-[11px] text-[#888888] mb-1.5 uppercase tracking-wide">{label}</p>
          <p className={`text-2xl font-medium ${color}`}>{value}</p>
          {sub && <p className="text-[10px] text-[#444444] mt-1 font-medium">{sub}</p>}
        </div>
      ))}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

type FilterStatus = "all" | TrackedApplication["result"];
type SortMode     = "newest" | "oldest" | "score_desc" | "score_asc";

export default function ApplicationTracker() {
  const [apps, setApps]               = useState<TrackedApplication[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [scoringApp, setScoringApp]   = useState<TrackedApplication | null>(null);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
  const [sortMode, setSortMode]         = useState<SortMode>("newest");

  const fetchApps = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res  = await fetch("/api/tracker");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load");
      setApps(data.applications || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load applications");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApps();
  }, [fetchApps]);

  // After scoring, refresh the specific app in local state
  const handleScoreClose = () => {
    setScoringApp(null);
    fetchApps(); // re-fetch to get persisted score
  };

  // Filter + sort
  const filtered = apps
    .filter((a) => filterStatus === "all" || a.result === filterStatus)
    .sort((a, b) => {
      if (sortMode === "newest") return new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime();
      if (sortMode === "oldest") return new Date(a.appliedAt).getTime() - new Date(b.appliedAt).getTime();
      if (sortMode === "score_desc") return (b.score ?? -1) - (a.score ?? -1);
      if (sortMode === "score_asc")  return (a.score ?? 101) - (b.score ?? 101);
      return 0;
    });

  const STATUS_FILTERS: { value: FilterStatus; label: string }[] = [
    { value: "all",            label: "All" },
    { value: "submitted",      label: "Submitted" },
    { value: "failed",         label: "Failed" },
    { value: "skipped",        label: "Skipped" },
    { value: "already-applied",label: "Already Applied" },
  ];

  const SORT_OPTIONS: { value: SortMode; label: string }[] = [
    { value: "newest",     label: "Newest first" },
    { value: "oldest",     label: "Oldest first" },
    { value: "score_desc", label: "Score: high → low" },
    { value: "score_asc",  label: "Score: low → high" },
  ];

  return (
    <>
      {/* Score modal */}
      {scoringApp && (
        <ScoreModal app={scoringApp} onClose={handleScoreClose} />
      )}

      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-[13px] font-medium text-white flex items-center gap-2 uppercase tracking-wide">
              <TrendingUp className="w-4 h-4 text-[#888888]" />
              Telemetry Log
            </h2>
            <p className="text-[12px] text-[#888888] mt-1">
              Live feed of autonomous executions.
            </p>
          </div>
          <button
            onClick={fetchApps}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium text-[#888888] hover:text-white border border-white/[0.08] bg-[#080808] hover:bg-white/[0.04] transition-colors disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync Data
          </button>
        </div>

        {/* Error state */}
        {error && (
          <div className="p-4 rounded-md border border-red-500/20 bg-red-500/10 text-[13px] text-red-500 flex items-start gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5 shrink-0" />
            {error}
          </div>
        )}

        {/* Stats */}
        {apps.length > 0 && <StatsBar apps={apps} />}

        {/* Filters + Sort */}
        {apps.length > 0 && (
          <div className="flex items-center justify-between gap-4 flex-wrap pb-6 border-b border-white/[0.04]">
            {/* Status filters */}
            <div className="flex items-center gap-2 flex-wrap">
              <Filter className="w-3.5 h-3.5 text-[#666666] shrink-0 mr-1" />
              {STATUS_FILTERS.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => setFilterStatus(value)}
                  className={`px-3 py-1.5 rounded-md text-[11px] font-medium uppercase tracking-wide transition-colors border ${
                    filterStatus === value
                      ? "bg-white text-black border-transparent"
                      : "bg-[#080808] border-white/[0.08] text-[#888888] hover:text-white hover:border-white/[0.2]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Sort */}
            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#666666] shrink-0" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="text-[12px] font-medium bg-[#080808] border border-white/[0.08] rounded-md px-3 py-1.5 text-white focus:outline-none focus:border-white/[0.2]"
              >
                {SORT_OPTIONS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-3 mt-6">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="h-28 rounded-lg bg-[#0A0A0A] border border-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && apps.length === 0 && (
          <div className="py-24 text-center border border-dashed border-white/[0.08] rounded-lg mt-6">
            <Briefcase className="w-8 h-8 text-[#444444] mx-auto mb-4" strokeWidth={1} />
            <p className="text-[#888888] text-[13px] font-medium">No telemetry data recorded.</p>
            <p className="text-[#444444] text-[11px] mt-1 uppercase tracking-wide">
              Initialize a deployment to begin tracking
            </p>
          </div>
        )}

        {/* No results for filter */}
        {!loading && !error && apps.length > 0 && filtered.length === 0 && (
          <div className="py-16 text-center border border-dashed border-white/[0.08] rounded-lg mt-6">
            <p className="text-[#666666] text-[13px]">No records match the current filter parameters.</p>
          </div>
        )}

        {/* Application cards */}
        {!loading && filtered.length > 0 && (
          <div className="space-y-3 mt-6">
            {filtered.map((app) => (
              <AppCard
                key={app.jobId}
                app={app}
                onScore={() => setScoringApp(app)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
