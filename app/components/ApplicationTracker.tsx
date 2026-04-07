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
        <div className="flex items-start justify-between mb-5">
          <div>
            <h3 className="font-semibold text-white text-base">{app.jobTitle}</h3>
            <p className="text-sm text-white/50 mt-0.5">{app.company}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Score result */}
        {result ? (
          <div className="mb-5">
            <div className="flex items-center gap-6 mb-5">
              <ScoreRing score={result.score} size={96} />
              <div className="flex-1">
                <p
                  className="text-sm font-medium mb-1"
                  style={{ color: scoreColor(result.score) }}
                >
                  {result.score >= 70
                    ? "Strong match"
                    : result.score >= 40
                    ? "Moderate match"
                    : "Weak match"}
                </p>
                <p className="text-xs text-white/50 leading-relaxed">{result.summary}</p>
              </div>
            </div>

            <div className="space-y-3 p-4 rounded-xl bg-white/3 border border-white/5">
              <CategoryBar label="Skills"     value={result.breakdown.skills}     color={scoreColor(result.breakdown.skills)} />
              <CategoryBar label="Experience" value={result.breakdown.experience} color={scoreColor(result.breakdown.experience)} />
              <CategoryBar label="Education"  value={result.breakdown.education}  color={scoreColor(result.breakdown.education)} />
            </div>
          </div>
        ) : null}

        {/* JD input */}
        <div>
          <label className="block text-sm font-medium text-white/70 mb-2">
            {result ? "Re-score with updated job description" : "Paste the job description to score"}
          </label>
          <textarea
            className="w-full h-32 px-3 py-2.5 rounded-xl text-sm text-white placeholder:text-white/30 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/40 border border-white/10 bg-white/5"
            placeholder="Paste the job description here…"
            value={jd}
            onChange={(e) => setJd(e.target.value)}
          />
          {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
          <button
            onClick={handleScore}
            disabled={loading || !jd.trim()}
            className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-medium text-white text-sm transition-all disabled:opacity-40"
            style={{
              background: loading
                ? "rgba(99,102,241,0.4)"
                : "linear-gradient(135deg, #6366f1, #8b5cf6)",
            }}
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Scoring with AI…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {result ? "Re-score" : "Score match"}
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
    label: "Submitted",
    color: "text-emerald-400",
    bg: "bg-emerald-500/15 border-emerald-500/25",
    Icon: CheckCircle2,
  },
  failed: {
    label: "Failed",
    color: "text-red-400",
    bg: "bg-red-500/15 border-red-500/25",
    Icon: XCircle,
  },
  skipped: {
    label: "Skipped",
    color: "text-yellow-400",
    bg: "bg-yellow-500/15 border-yellow-500/25",
    Icon: SkipForward,
  },
  "already-applied": {
    label: "Already Applied",
    color: "text-blue-400",
    bg: "bg-blue-500/15 border-blue-500/25",
    Icon: BadgeCheck,
  },
  unpaid: {
    label: "Unpaid",
    color: "text-purple-400",
    bg: "bg-purple-500/15 border-purple-500/25",
    Icon: Clock,
  },
} as const;

function StatusBadge({ result }: { result: TrackedApplication["result"] }) {
  const cfg = STATUS_CONFIG[result] ?? STATUS_CONFIG.failed;
  const { Icon } = cfg;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${cfg.bg} ${cfg.color}`}
    >
      <Icon className="w-3 h-3" />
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
  const scoreColor = hasScore
    ? app.score! >= 70
      ? "#22c55e"
      : app.score! >= 40
      ? "#f59e0b"
      : "#ef4444"
    : undefined;

  return (
    <div className="group relative p-4 rounded-xl border border-white/8 bg-white/3 hover:bg-white/5 hover:border-indigo-500/30 transition-all duration-200">
      <div className="flex items-start gap-4">
        {/* Score ring or placeholder */}
        <div className="shrink-0 flex items-center justify-center">
          {hasScore ? (
            <ScoreRing score={app.score!} size={64} />
          ) : (
            <div
              className="w-16 h-16 rounded-full border-2 border-dashed border-white/15 flex items-center justify-center cursor-pointer hover:border-indigo-400/50 transition-colors"
              onClick={() => onScore(app)}
              title="Click to score"
            >
              <Sparkles className="w-5 h-5 text-white/25 group-hover:text-indigo-400/60 transition-colors" />
            </div>
          )}
        </div>

        {/* Main info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-white text-sm leading-tight truncate">
                  {app.jobTitle}
                </h3>
                <StatusBadge result={app.result} />
              </div>
              <p className="text-xs text-white/50 mt-0.5">{app.company}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {app.jobUrl && (
                <a
                  href={app.jobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-lg text-white/30 hover:text-white hover:bg-white/10 transition-colors"
                  title="Open job posting"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                onClick={() => onScore(app)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10 transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                {hasScore ? "Re-score" : "Score"}
              </button>
            </div>
          </div>

          {/* Score summary */}
          {app.scoreSummary && (
            <p className="text-xs mt-2 text-white/40 italic leading-relaxed">
              "{app.scoreSummary}"
            </p>
          )}

          {/* Breakdown mini bars */}
          {app.scoreBreakdown && (
            <div className="flex items-center gap-3 mt-2.5">
              {(
                ["skills", "experience", "education"] as const
              ).map((cat) => {
                const val = app.scoreBreakdown![cat];
                const c = val >= 70 ? "#22c55e" : val >= 40 ? "#f59e0b" : "#ef4444";
                return (
                  <div key={cat} className="flex items-center gap-1.5">
                    <div className="w-10 h-1 rounded-full bg-white/5 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${val}%`, backgroundColor: c }}
                      />
                    </div>
                    <span className="text-[10px] text-white/30 capitalize">{cat.slice(0, 3)}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center gap-3 mt-2">
            <span className="text-[11px] text-white/30">
              {new Date(app.appliedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
            {app.failureReason && (
              <span className="text-[11px] text-red-400/70 truncate max-w-[280px]">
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
    { label: "Total applied",  value: total,     color: "text-white",        sub: null },
    { label: "Submitted",      value: submitted,  color: "text-emerald-400",  sub: total ? `${Math.round((submitted / total) * 100)}%` : null },
    { label: "Failed",         value: failed,     color: "text-red-400",      sub: null },
    { label: "Avg score",      value: avgScore ?? "—", color: "text-indigo-400", sub: `${scored} scored` },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
      {stats.map(({ label, value, color, sub }) => (
        <div
          key={label}
          className="p-4 rounded-xl border border-white/8 bg-white/3"
        >
          <p className="text-xs text-white/40 mb-1">{label}</p>
          <p className={`text-2xl font-bold ${color}`}>{value}</p>
          {sub && <p className="text-[11px] text-white/30 mt-0.5">{sub}</p>}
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
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-indigo-400" />
              Application Tracker
            </h2>
            <p className="text-sm text-white/40 mt-0.5">
              Every job applied to, with AI resume match scores
            </p>
          </div>
          <button
            onClick={fetchApps}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-white/60 hover:text-white border border-white/10 hover:border-white/20 transition-colors disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Error state */}
        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Stats */}
        {apps.length > 0 && <StatsBar apps={apps} />}

        {/* Filters + Sort */}
        {apps.length > 0 && (
          <div className="flex items-center justify-between gap-4 flex-wrap">
            {/* Status filters */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <Filter className="w-3.5 h-3.5 text-white/30 shrink-0" />
              {STATUS_FILTERS.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => setFilterStatus(value)}
                  className={`px-2.5 py-1 rounded-lg text-xs transition-colors ${
                    filterStatus === value
                      ? "bg-indigo-600 text-white"
                      : "bg-white/5 text-white/60 hover:bg-white/10"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Sort */}
            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-3.5 h-3.5 text-white/30 shrink-0" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="text-xs bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-white/70 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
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
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-xl bg-white/3 border border-white/5 animate-pulse"
              />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && apps.length === 0 && (
          <div className="py-20 text-center">
            <Briefcase className="w-12 h-12 text-white/10 mx-auto mb-4" />
            <p className="text-white/40 text-sm font-medium">No applications tracked yet</p>
            <p className="text-white/25 text-xs mt-1">
              Run an auto-apply batch and applications will appear here
            </p>
          </div>
        )}

        {/* No results for filter */}
        {!loading && !error && apps.length > 0 && filtered.length === 0 && (
          <div className="py-12 text-center">
            <p className="text-white/40 text-sm">No applications match this filter</p>
          </div>
        )}

        {/* Application cards */}
        {!loading && filtered.length > 0 && (
          <div className="space-y-3">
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
