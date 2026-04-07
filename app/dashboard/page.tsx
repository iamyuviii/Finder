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
    <div className="min-h-screen bg-[#030303] text-[#EAEAEA] font-sans selection:bg-white/20">
      <header className="border-b border-white/[0.04] bg-[#030303]/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-white flex items-center justify-center text-black">
              <Briefcase className="w-4 h-4" strokeWidth={2.5} />
            </div>
            <h1 className="font-semibold text-sm tracking-wide">FINDER Console</h1>

            {/* Tab nav */}
            <nav className="flex items-center gap-1 ml-6 border-l border-white/[0.08] pl-6">
              <button
                onClick={() => setActiveTab("search")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors ${
                  activeTab === "search"
                    ? "bg-white text-black"
                    : "text-[#888888] hover:text-white"
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                Job Search
              </button>
              <button
                onClick={() => setActiveTab("tracker")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors ${
                  activeTab === "tracker"
                    ? "bg-white text-black"
                    : "text-[#888888] hover:text-white"
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Telemetry Tracker
              </button>
            </nav>
          </div>

          <Link
            href="/"
            className="text-[13px] text-[#888888] hover:text-white transition-colors hidden sm:block font-medium"
          >
            ← Exit Console
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12">
        {activeTab === "tracker" ? (
          <ApplicationTracker />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-12 items-start">
            <div className="order-2 lg:order-1">
              {/* ── User Profile for AI form filling ── */}
              <UserProfileForm profileId={activeUserProfileId} profileLabel={activeProfileName} />

              {/* ── Profile selector ── */}
              <section className="mb-12">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[13px] font-medium text-white flex items-center gap-2 uppercase tracking-wide">
                    <User className="w-4 h-4 text-[#888888]" />
                    Search Personas
                  </h2>
                  <div className="flex items-center gap-3">
                    {!savingProfile && activeCustomProfile && (
                      <button
                        onClick={handleUpdateActiveProfile}
                        disabled={!jobTitle.trim()}
                        className="text-[12px] font-medium text-white hover:text-white/70 disabled:opacity-40 flex items-center gap-1.5 transition-colors border border-white/[0.08] px-2.5 py-1.5 rounded bg-[#080808]"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Update Active Persona
                      </button>
                    )}
                    {!savingProfile ? (
                      <button
                        onClick={() => setSavingProfile(true)}
                        className="text-[12px] font-medium text-[#888888] hover:text-white flex items-center gap-1.5 transition-colors border border-white/[0.08] px-2.5 py-1.5 rounded hover:bg-white/[0.02]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Save New Persona
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          className="input text-[12px] !py-1.5 !px-2 w-48"
                          placeholder="Persona designation"
                          value={newProfileName}
                          onChange={(e) => setNewProfileName(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSaveProfile()}
                          autoFocus
                        />
                        <button
                          onClick={handleSaveProfile}
                          disabled={!newProfileName.trim() || !jobTitle.trim()}
                          className="text-[12px] font-medium text-black bg-white hover:bg-[#EAEAEA] border border-white disabled:opacity-40 flex items-center gap-1.5 px-2.5 py-1.5 rounded transition-colors"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Commit
                        </button>
                        <button
                          onClick={() => {
                            setSavingProfile(false);
                            setNewProfileName("");
                          }}
                          className="text-[12px] text-[#666666] hover:text-white transition-colors"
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
                    className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors border ${
                      activeProfileId === null
                        ? "bg-white text-black border-transparent"
                        : "bg-transparent border-white/[0.08] text-[#888888] hover:text-white hover:border-white/[0.2]"
                    }`}
                  >
                    Custom
                  </button>

                  {/* Built-in profiles */}
                  {BUILT_IN_PROFILES.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => applyProfile(p)}
                      className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors border ${
                        activeProfileId === p.id
                          ? "bg-white text-black border-transparent"
                          : "bg-[#080808] border-white/[0.08] text-[#888888] hover:text-white hover:border-white/[0.2]"
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}

                  {/* Custom profiles */}
                  {customProfiles.map((p) => (
                    <div key={p.id} className="flex items-center gap-[1px]">
                      <button
                        onClick={() => applyProfile(p)}
                        className={`px-3 py-1.5 rounded-l-md text-[13px] font-medium transition-colors border ${
                          activeProfileId === p.id
                            ? "bg-white text-black border-transparent"
                            : "bg-[#080808] border-white/[0.08] border-r-0 text-[#888888] hover:text-white hover:border-white/[0.2]"
                        }`}
                      >
                        {p.name}
                      </button>
                      <button
                        onClick={() => handleDeleteProfile(p.id)}
                        className={`px-2 py-1.5 rounded-r-md transition-colors border ${
                          activeProfileId === p.id 
                            ? "bg-white text-black border-transparent hover:bg-red-50 hover:text-red-600" 
                            : "bg-[#080808] border-white/[0.08] border-l-0 text-[#666666] hover:text-red-400 hover:border-red-400/30 hover:bg-red-400/10"
                        }`}
                        title="Delete Persona"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mb-12">
                <h2 className="text-[13px] font-medium text-white flex items-center gap-2 uppercase tracking-wide mb-6">
                  <Search className="w-4 h-4 text-[#888888]" />
                  Query Parameters
                </h2>
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <label className="label">Target Designation</label>
                    <input
                      type="text"
                      className="input"
                      placeholder="e.g. Software Engineer"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">Geographic Constraint</label>
                    <input
                      type="text"
                      className="input"
                      placeholder="e.g. New York, Remote"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                    />
                  </div>
                </div>

                <div className="mt-8">
                  <label className="label">Temporal Filter</label>
                  <div className="flex flex-wrap gap-2">
                    {DATE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDatePosted(opt.value)}
                        className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors border ${
                          datePosted === opt.value
                            ? "bg-white text-black border-transparent"
                            : "bg-[#080808] border-white/[0.08] text-[#888888] hover:text-white hover:border-white/[0.2]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-8">
                  <label className="label">Experience Bracket</label>
                  <div className="flex flex-wrap gap-2">
                    {EXPERIENCE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleMulti(experience, opt.value, setExperience)}
                        className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors border ${
                          experience.includes(opt.value)
                            ? "bg-white text-black border-transparent"
                            : "bg-[#080808] border-white/[0.08] text-[#888888] hover:text-white hover:border-white/[0.2]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-8">
                  <label className="label">Role Typology</label>
                  <div className="flex flex-wrap gap-2">
                    {JOB_TYPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleMulti(jobType, opt.value, setJobType)}
                        className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors border ${
                          jobType.includes(opt.value)
                            ? "bg-white text-black border-transparent"
                            : "bg-[#080808] border-white/[0.08] text-[#888888] hover:text-white hover:border-white/[0.2]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-8">
                  <label className="label">Workplace Topography</label>
                  <div className="flex flex-wrap gap-2">
                    {REMOTE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleMulti(remote, opt.value, setRemote)}
                        className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors border ${
                          remote.includes(opt.value)
                            ? "bg-white text-black border-transparent"
                            : "bg-[#080808] border-white/[0.08] text-[#888888] hover:text-white hover:border-white/[0.2]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-8 p-4 rounded-md border border-white/[0.04] bg-[#0A0A0A] flex items-center justify-between">
                  <div>
                    <div className="text-[13px] font-medium text-white mb-0.5">Strict Match Restriction</div>
                    <div className="text-[11px] text-[#666666]">Only target "Easy Apply" designated roles.</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={easyApplyOnly}
                      onChange={(e) => setEasyApplyOnly(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-[#1A1A1A] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-white after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-white peer-checked:after:bg-black"></div>
                  </label>
                </div>

                <div className="mt-8 max-w-[200px]">
                  <label className="label">Execution Batch Limit</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    className="input"
                    value={maxResults}
                    onChange={(e) => setMaxResults(Math.min(100, Math.max(1, +e.target.value || 1)))}
                  />
                </div>

                <div className="mt-10 flex gap-3">
                  <button
                    onClick={handleApply}
                    disabled={applying}
                    className="btn-primary flex items-center gap-2 flex-col sm:flex-row h-12 w-full sm:w-auto px-8"
                  >
                    {applying ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Zap className="w-4 h-4" />
                    )}
                    Initialize Auto-Deploy
                  </button>
                  <button
                    onClick={handleSearch}
                    disabled={searching}
                    className="btn-secondary flex items-center gap-2 h-12 px-6"
                  >
                    {searching ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    Dry Run
                  </button>
                </div>

                {error && (
                  <div className="mt-6 p-4 rounded-md border border-red-500/20 bg-red-500/10 text-[13px] text-red-500 flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5 shrink-0" />
                    {error}
                  </div>
                )}
                {applyMessage && (
                  <div className="mt-6 p-4 rounded-md border border-white/20 bg-white/10 text-[13px] text-white flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-white mt-1.5 shrink-0" />
                    {applyMessage}
                  </div>
                )}
              </section>
            </div>

            {/* Sidebar for Results */}
            <div className="order-1 lg:order-2">
              <h2 className="text-[13px] font-medium text-white flex items-center gap-2 uppercase tracking-wide mb-6">
                <Briefcase className="w-4 h-4 text-[#888888]" />
                Target Roster {jobs.length > 0 && `(${jobs.length})`}
              </h2>
              
              <div className="rounded-xl border border-white/[0.04] bg-[#0A0A0A] p-1.5">
                {searching && jobs.length === 0 ? (
                  <div className="p-8 text-center text-[13px] text-[#666666] flex flex-col items-center">
                    <Loader2 className="w-5 h-5 animate-spin mb-3 text-[#444444]" />
                    Scanning network nodes...
                  </div>
                ) : jobs.length > 0 ? (
                  <ul className="space-y-1">
                    {jobs.map((j) => (
                      <li
                        key={j.id}
                        className="p-3 rounded-lg border border-white/[0.02] bg-[#050505] hover:border-white/[0.1] hover:bg-[#080808] transition-colors"
                      >
                        <a
                          href={j.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div className="min-w-0">
                              <h3 className="font-medium text-[13px] text-white truncate">{j.title}</h3>
                              <p className="text-[11px] text-[#666666] mt-1 truncate">
                                {j.company}
                                {j.location && ` · ${j.location}`}
                              </p>
                            </div>
                            {j.easyApply && (
                              <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] uppercase font-medium bg-white/[0.06] text-white border border-white/[0.08]">
                                E.A.
                              </span>
                            )}
                          </div>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="p-12 text-center text-[13px] text-[#444444] border border-dashed border-white/[0.08] rounded-lg m-1.5">
                    Awaiting query execution.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
