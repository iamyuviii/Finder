"use client";

import { useState } from "react";
import { Search, Zap, Loader2, Briefcase } from "lucide-react";

const DATE_OPTIONS = [
  { value: "past_24_hours", label: "Past 24 hours" },
  { value: "past_week", label: "Past week" },
  { value: "past_month", label: "Past month" },
  { value: "any_time", label: "Any time" },
] as const;

const EXPERIENCE_OPTIONS = [
  { value: "internship", label: "Internship" },
  { value: "entry_level", label: "Entry level" },
  { value: "associate", label: "Associate" },
  { value: "mid_senior", label: "Mid-Senior" },
  { value: "director", label: "Director" },
  { value: "executive", label: "Executive" },
] as const;

const JOB_TYPE_OPTIONS = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "temporary", label: "Temporary" },
  { value: "volunteer", label: "Volunteer" },
  { value: "internship", label: "Internship" },
] as const;

const REMOTE_OPTIONS = [
  { value: "on_site", label: "On-site" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
] as const;

interface JobResult {
  id: string;
  title: string;
  company: string;
  location?: string;
  url: string;
  easyApply: boolean;
}

export default function Home() {
  const [jobTitle, setJobTitle] = useState("");
  const [location, setLocation] = useState("");
  const [datePosted, setDatePosted] = useState<typeof DATE_OPTIONS[number]["value"]>("past_24_hours");
  const [experience, setExperience] = useState<string[]>([]);
  const [jobType, setJobType] = useState<string[]>([]);
  const [remote, setRemote] = useState<string[]>([]);
  const [easyApplyOnly, setEasyApplyOnly] = useState(true);
  const [maxResults, setMaxResults] = useState(25);

  const [searching, setSearching] = useState(false);
  const [applying, setApplying] = useState(false);
  const [jobs, setJobs] = useState<JobResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [applyMessage, setApplyMessage] = useState<string | null>(null);

  const toggleMulti = (
    arr: string[],
    val: string,
    setter: (v: string[]) => void
  ) => {
    if (arr.includes(val)) setter(arr.filter((x) => x !== val));
    else setter([...arr, val]);
  };

  const handleSearch = async () => {
    if (!jobTitle.trim()) {
      setError("Job title is required");
      return;
    }
    setError(null);
    setSearching(true);
    setJobs([]);
    try {
      const res = await fetch("/api/jobs/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobTitle: jobTitle.trim(),
          location: location.trim() || undefined,
          datePosted,
          experience: experience.length ? experience : undefined,
          jobType: jobType.length ? jobType : undefined,
          remote: remote.length ? remote : undefined,
          easyApplyOnly,
          maxResults,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setJobs(data.jobs || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const handleApply = async () => {
    if (!jobTitle.trim()) {
      setError("Job title is required");
      return;
    }
    setError(null);
    setApplyMessage(null);
    setApplying(true);
    try {
      const res = await fetch("/api/jobs/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobTitle: jobTitle.trim(),
          location: location.trim() || undefined,
          datePosted,
          experience: experience.length ? experience : undefined,
          jobType: jobType.length ? jobType : undefined,
          remote: remote.length ? remote : undefined,
          easyApplyOnly,
          maxApplications: maxResults,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to queue");
      setApplyMessage(data.message || "Job queued!");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to queue");
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-3">
          <Briefcase className="w-8 h-8 text-indigo-400" />
          <h1 className="text-xl font-semibold">Finder</h1>
          <span className="text-sm text-[var(--text-muted)] ml-2">
            LinkedIn · Job search & auto-apply
          </span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10">
        <section className="mb-10">
          <h2 className="text-lg font-medium mb-4">Job search</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Job title</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Software Engineer"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Location (optional)</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. New York, Remote"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
          </div>

          <div className="mt-6">
            <label className="label">Date posted</label>
            <div className="flex flex-wrap gap-2">
              {DATE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDatePosted(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    datePosted === opt.value
                      ? "bg-indigo-600 text-white"
                      : "bg-white/5 text-white/80 hover:bg-white/10"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6">
            <label className="label">Experience level (optional)</label>
            <div className="flex flex-wrap gap-2">
              {EXPERIENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleMulti(experience, opt.value, setExperience)}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    experience.includes(opt.value)
                      ? "bg-indigo-600 text-white"
                      : "bg-white/5 text-white/80 hover:bg-white/10"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6">
            <label className="label">Job type (optional)</label>
            <div className="flex flex-wrap gap-2">
              {JOB_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleMulti(jobType, opt.value, setJobType)}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    jobType.includes(opt.value)
                      ? "bg-indigo-600 text-white"
                      : "bg-white/5 text-white/80 hover:bg-white/10"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6">
            <label className="label">Workplace type (optional)</label>
            <div className="flex flex-wrap gap-2">
              {REMOTE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleMulti(remote, opt.value, setRemote)}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    remote.includes(opt.value)
                      ? "bg-indigo-600 text-white"
                      : "bg-white/5 text-white/80 hover:bg-white/10"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={easyApplyOnly}
                onChange={(e) => setEasyApplyOnly(e.target.checked)}
                className="w-4 h-4 rounded border-white/20 bg-white/5 text-indigo-600 focus:ring-indigo-500/50"
              />
              <span className="text-sm font-medium text-white/80">Easy Apply only</span>
            </label>
          </div>

          <div className="mt-6 max-w-[200px]">
            <label className="label">Max results (1–100)</label>
            <input
              type="number"
              min={1}
              max={100}
              className="input"
              value={maxResults}
              onChange={(e) => setMaxResults(Math.min(100, Math.max(1, +e.target.value || 1)))}
            />
          </div>

          <div className="mt-8 flex gap-3">
            <button
              onClick={handleSearch}
              disabled={searching}
              className="btn-primary flex items-center gap-2"
            >
              {searching ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              Search jobs
            </button>
            <button
              onClick={handleApply}
              disabled={applying}
              className="btn-secondary flex items-center gap-2"
            >
              {applying ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Zap className="w-4 h-4" />
              )}
              Auto-apply (queue)
            </button>
          </div>

          {error && (
            <p className="mt-4 text-sm text-[var(--error)]">{error}</p>
          )}
          {applyMessage && (
            <p className="mt-4 text-sm text-[var(--success)]">{applyMessage}</p>
          )}
        </section>

        {jobs.length > 0 && (
          <section>
            <h2 className="text-lg font-medium mb-4">
              Results ({jobs.length})
            </h2>
            <ul className="space-y-3">
              {jobs.map((j) => (
                <li
                  key={j.id}
                  className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-indigo-500/50 transition-colors"
                >
                  <a
                    href={j.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <h3 className="font-medium text-white">{j.title}</h3>
                        <p className="text-sm text-[var(--text-muted)] mt-0.5">
                          {j.company}
                          {j.location && ` · ${j.location}`}
                        </p>
                      </div>
                      {j.easyApply && (
                        <span className="shrink-0 px-2 py-0.5 rounded text-xs bg-indigo-500/30 text-indigo-300">
                          Easy Apply
                        </span>
                      )}
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {searching && jobs.length === 0 && (
          <p className="text-[var(--text-muted)]">Searching LinkedIn…</p>
        )}
      </main>
    </div>
  );
}
