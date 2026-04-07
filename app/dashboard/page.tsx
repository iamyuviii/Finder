"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, Zap, Loader2, Briefcase, User, Save, Trash2, Plus, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { SearchProfile } from "@/automation/types";
import UserProfileForm, { loadUserProfile } from "../components/UserProfileForm";
import ApplicationTracker from "../components/ApplicationTracker";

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

const BUILT_IN_PROFILES: SearchProfile[] = [
  {
    id: "ai-intern",
    name: "AI Intern",
    jobTitle: "AI Intern",
    location: "United States",
    datePosted: "past_week",
    experience: ["internship"],
    jobType: ["internship"],
    remote: ["remote"],
    easyApplyOnly: true,
    maxResults: 25,
  },
  {
    id: "ml-engineer",
    name: "ML Engineer",
    jobTitle: "Machine Learning Engineer",
    location: "United States",
    datePosted: "past_week",
    experience: ["entry_level", "associate"],
    jobType: ["full_time"],
    remote: ["remote", "hybrid"],
    easyApplyOnly: true,
    maxResults: 25,
  },
  {
    id: "swe-intern",
    name: "SWE Intern",
    jobTitle: "Software Engineer Intern",
    location: "United States",
    datePosted: "past_week",
    experience: ["internship"],
    jobType: ["internship"],
    remote: ["remote", "on_site"],
    easyApplyOnly: true,
    maxResults: 25,
  },
  {
    id: "data-scientist",
    name: "Data Scientist",
    jobTitle: "Data Scientist",
    location: "United States",
    datePosted: "past_week",
    experience: ["entry_level", "associate"],
    jobType: ["full_time"],
    remote: ["remote"],
    easyApplyOnly: true,
    maxResults: 25,
  },
  {
    id: "frontend-dev",
    name: "Frontend Developer",
    jobTitle: "Frontend Developer",
    location: "United States",
    datePosted: "past_week",
    experience: ["entry_level", "associate"],
    jobType: ["full_time", "contract"],
    remote: ["remote"],
    easyApplyOnly: true,
    maxResults: 25,
  },
];

const STORAGE_KEY = "finder-custom-profiles";

function loadCustomProfiles(): SearchProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveCustomProfiles(profiles: SearchProfile[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<"search" | "tracker">("search");
  const [jobTitle, setJobTitle] = useState("");
  const [location, setLocation] = useState("");
  const [datePosted, setDatePosted] = useState<typeof DATE_OPTIONS[number]["value"]>("past_24_hours");
  const [experience, setExperience] = useState<string[]>([]);
  const [jobType, setJobType] = useState<string[]>([]);
  const [remote, setRemote] = useState<string[]>([]);
  const [easyApplyOnly, setEasyApplyOnly] = useState(true);
  const [maxResults, setMaxResults] = useState(25);

  const [customProfiles, setCustomProfiles] = useState<SearchProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");

  // Load custom profiles from localStorage on mount
  useEffect(() => {
    setCustomProfiles(loadCustomProfiles());
  }, []);

  const allProfiles = [...BUILT_IN_PROFILES, ...customProfiles];
  const activeUserProfileId = activeProfileId ?? "custom";
  const activeProfileName =
    (activeProfileId
      ? allProfiles.find((p) => p.id === activeProfileId)?.name
      : "Custom") ?? "Custom";
  const activeCustomProfile =
    activeProfileId ? customProfiles.find((p) => p.id === activeProfileId) ?? null : null;

  const applyProfile = useCallback((profile: SearchProfile) => {
    setJobTitle(profile.jobTitle);
    setLocation(profile.location);
    setDatePosted(profile.datePosted as typeof datePosted);
    setExperience([...profile.experience]);
    setJobType([...profile.jobType]);
    setRemote([...profile.remote]);
    setEasyApplyOnly(profile.easyApplyOnly);
    setMaxResults(profile.maxResults);
    setActiveProfileId(profile.id);
  }, []);

  const handleSaveProfile = () => {
    const name = newProfileName.trim();
    if (!name || !jobTitle.trim()) return;
    const id = `custom-${Date.now()}`;
    const profile: SearchProfile = {
      id,
      name,
      jobTitle: jobTitle.trim(),
      location: location.trim(),
      datePosted: datePosted as SearchProfile["datePosted"],
      experience: experience as SearchProfile["experience"],
      jobType: jobType as SearchProfile["jobType"],
      remote: remote as SearchProfile["remote"],
      easyApplyOnly,
      maxResults,
    };
    const updated = [...customProfiles, profile];
    setCustomProfiles(updated);
    saveCustomProfiles(updated);
    setActiveProfileId(id);
    setSavingProfile(false);
    setNewProfileName("");
  };

  const handleDeleteProfile = (id: string) => {
    const updated = customProfiles.filter((p) => p.id !== id);
    setCustomProfiles(updated);
    saveCustomProfiles(updated);
    if (activeProfileId === id) setActiveProfileId(null);
  };

  const handleUpdateActiveProfile = () => {
    if (!activeCustomProfile || !jobTitle.trim()) return;
    const updated = customProfiles.map((p) =>
      p.id === activeCustomProfile.id
        ? {
            ...p,
            jobTitle: jobTitle.trim(),
            location: location.trim(),
            datePosted: datePosted as SearchProfile["datePosted"],
            experience: [...(experience as SearchProfile["experience"])],
            jobType: [...(jobType as SearchProfile["jobType"])],
            remote: [...(remote as SearchProfile["remote"])],
            easyApplyOnly,
            maxResults,
          }
        : p
    );
    setCustomProfiles(updated);
    saveCustomProfiles(updated);
  };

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
          userProfile: loadUserProfile(activeUserProfileId),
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
      <header className="border-b border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-4">
          <Briefcase className="w-8 h-8 text-indigo-400 shrink-0" />
          <h1 className="text-xl font-semibold">Finder</h1>

          {/* Tab nav */}
          <nav className="flex items-center gap-1 ml-4">
            <button
              onClick={() => setActiveTab("search")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === "search"
                  ? "bg-indigo-600 text-white"
                  : "text-white/50 hover:text-white hover:bg-white/8"
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              Job Search
            </button>
            <button
              onClick={() => setActiveTab("tracker")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === "tracker"
                  ? "bg-indigo-600 text-white"
                  : "text-white/50 hover:text-white hover:bg-white/8"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Tracker
            </button>
          </nav>

          <Link
            href="/"
            className="ml-auto text-xs text-white/30 hover:text-white/60 transition-colors hidden sm:block"
          >
            ← Home
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10">
        {activeTab === "tracker" ? (
          <ApplicationTracker />
        ) : (
          <>
        {/* ── User Profile for AI form filling ── */}
        <UserProfileForm profileId={activeUserProfileId} profileLabel={activeProfileName} />

        {/* ── Profile selector ── */}
        <section className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-medium flex items-center gap-2">
              <User className="w-5 h-5 text-indigo-400" />
              Profiles
            </h2>
            <div className="flex items-center gap-3">
              {!savingProfile && activeCustomProfile && (
                <button
                  onClick={handleUpdateActiveProfile}
                  disabled={!jobTitle.trim()}
                  className="text-sm text-emerald-400 hover:text-emerald-300 disabled:opacity-40 flex items-center gap-1 transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  Update selected profile
                </button>
              )}
              {!savingProfile ? (
                <button
                  onClick={() => setSavingProfile(true)}
                  className="text-sm text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save current as profile
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    className="input text-sm !py-1 !px-2 w-40"
                    placeholder="Profile name"
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSaveProfile()}
                    autoFocus
                  />
                  <button
                    onClick={handleSaveProfile}
                    disabled={!newProfileName.trim() || !jobTitle.trim()}
                    className="text-sm text-green-400 hover:text-green-300 disabled:opacity-40 flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setSavingProfile(false);
                      setNewProfileName("");
                    }}
                    className="text-sm text-white/50 hover:text-white/80"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {/* None / custom */}
            <button
              onClick={() => setActiveProfileId(null)}
              className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                activeProfileId === null
                  ? "bg-white/10 text-white ring-1 ring-white/20"
                  : "bg-white/5 text-white/60 hover:bg-white/10"
              }`}
            >
              Custom
            </button>

            {/* Built-in profiles */}
            {BUILT_IN_PROFILES.map((p) => (
              <button
                key={p.id}
                onClick={() => applyProfile(p)}
                className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                  activeProfileId === p.id
                    ? "bg-indigo-600 text-white"
                    : "bg-white/5 text-white/80 hover:bg-white/10"
                }`}
              >
                {p.name}
              </button>
            ))}

            {/* Custom profiles */}
            {customProfiles.map((p) => (
              <div key={p.id} className="flex items-center gap-0.5">
                <button
                  onClick={() => applyProfile(p)}
                  className={`px-3 py-1.5 rounded-l-lg text-sm transition-colors ${
                    activeProfileId === p.id
                      ? "bg-indigo-600 text-white"
                      : "bg-white/5 text-white/80 hover:bg-white/10"
                  }`}
                >
                  {p.name}
                </button>
                <button
                  onClick={() => handleDeleteProfile(p.id)}
                  className="px-1.5 py-1.5 rounded-r-lg bg-white/5 text-white/40 hover:text-red-400 hover:bg-white/10 transition-colors"
                  title="Delete profile"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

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
          </>
        )}
      </main>
    </div>
  );
}
