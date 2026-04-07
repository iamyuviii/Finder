"use client";

import { useState, useEffect, useRef } from "react";
import { Save, Plus, Trash2, ChevronDown, ChevronUp, Upload, Loader2 } from "lucide-react";
import type { UserProfile, RoleResume } from "@/automation/types";

const LEGACY_PROFILE_STORAGE_KEY = "finder-user-profile";
const PROFILE_STORAGE_PREFIX = "finder-user-profile:";

const LOCATION_OPTIONS = [
  "Delhi", "Noida", "Gurugram", "Mumbai", "Bangalore", "Hyderabad",
  "Chennai", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Chandigarh",
  "Kochi", "Indore", "Remote",
];

function normalizeProfileId(profileId?: string): string {
  const cleaned = (profileId || "custom").trim();
  return cleaned || "custom";
}

function profileStorageKey(profileId?: string): string {
  return `${PROFILE_STORAGE_PREFIX}${normalizeProfileId(profileId)}`;
}

function createDefaultProfile(): UserProfile {
  return {
    fullName: "",
    email: "",
    phone: "",
    currentLocation: "",
    willingToRelocate: true,
    workPreference: "any",
    yearsOfExperience: 0,
    skillsExperience: {},
    currentSalary: "",
    expectedSalary: "",
    salaryCurrency: "USD",
    currentCTC: "",
    expectedCTC: "",
    noticePeriod: "",
    noticePeriodDays: 0,
    comfortableLocations: [],
    education: { degree: "", field: "", university: "", gpa: "", graduationYear: "" },
    languages: [{ name: "English", proficiency: "Native" }],
    visaStatus: "",
    workAuthorization: "",
    linkedinUrl: "",
    githubUrl: "",
    portfolioUrl: "",
    websiteUrl: "",
    experience: [],
    coverNote: "",
    customAnswers: {},
    resumes: [],
    eeoAnswers: {
      race: "",
      gender: "",
      disability: "",
      veteran: "",
      sponsorship: "",
      legallyAuthorized: "",
    },
  };
}

function mergeStoredProfile(raw: string, fallback: UserProfile): UserProfile {
  const parsed = JSON.parse(raw) as Partial<UserProfile>;
  const parsedResumes = Array.isArray(parsed.resumes) ? parsed.resumes : [];
  const singleResume = parsedResumes.length
    ? [parsedResumes[parsedResumes.length - 1]]
    : [];
  return {
    ...fallback,
    ...parsed,
    education: {
      ...fallback.education,
      ...(parsed.education || {}),
    },
    skillsExperience:
      parsed.skillsExperience && typeof parsed.skillsExperience === "object"
        ? parsed.skillsExperience
        : fallback.skillsExperience,
    languages: Array.isArray(parsed.languages) ? parsed.languages : fallback.languages,
    experience: Array.isArray(parsed.experience) ? parsed.experience : fallback.experience,
    comfortableLocations: Array.isArray(parsed.comfortableLocations)
      ? parsed.comfortableLocations
      : fallback.comfortableLocations,
    customAnswers:
      parsed.customAnswers && typeof parsed.customAnswers === "object"
        ? parsed.customAnswers
        : fallback.customAnswers,
    // Keep only one resume per profile (latest) for simplified profile management.
    resumes: singleResume,
  };
}

export function loadUserProfile(profileId: string = "custom"): UserProfile {
  const fallback = createDefaultProfile();
  if (typeof window === "undefined") return fallback;
  try {
    const key = profileStorageKey(profileId);
    const raw = localStorage.getItem(key);
    if (raw) return mergeStoredProfile(raw, fallback);

    // One-time migration from legacy single-profile key to "custom".
    if (normalizeProfileId(profileId) === "custom") {
      const legacy = localStorage.getItem(LEGACY_PROFILE_STORAGE_KEY);
      if (legacy) {
        const migrated = mergeStoredProfile(legacy, fallback);
        localStorage.setItem(key, JSON.stringify(migrated));
        localStorage.removeItem(LEGACY_PROFILE_STORAGE_KEY);
        return migrated;
      }
    }

    return fallback;
  } catch {
    return fallback;
  }
}

function saveUserProfile(profile: UserProfile, profileId: string = "custom") {
  localStorage.setItem(profileStorageKey(profileId), JSON.stringify(profile));
  // Also sync profile to disk so the server-side worker can access it
  fetch("/api/profile/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  }).catch((err) => console.warn("Could not sync profile to disk:", err));
}

function mergeResumeProfilePatch(
  current: UserProfile,
  patch: Partial<UserProfile>
): UserProfile {
  const next: UserProfile = { ...current };
  const mutableNext = next as unknown as Record<string, unknown>;
  const applyStr = (key: keyof UserProfile) => {
    const incoming = patch[key];
    if (typeof incoming !== "string") return;
    if (!incoming.trim()) return;
    const cur = next[key];
    if (typeof cur === "string" && !cur.trim()) {
      mutableNext[key as string] = incoming.trim();
    }
  };

  applyStr("fullName");
  applyStr("email");
  applyStr("phone");
  applyStr("currentLocation");
  applyStr("linkedinUrl");
  applyStr("githubUrl");
  applyStr("portfolioUrl");
  applyStr("websiteUrl");
  applyStr("coverNote");
  applyStr("currentSalary");
  applyStr("expectedSalary");
  applyStr("salaryCurrency");
  applyStr("currentCTC");
  applyStr("expectedCTC");
  applyStr("noticePeriod");
  applyStr("visaStatus");
  applyStr("workAuthorization");

  if ((next.yearsOfExperience ?? 0) === 0 && typeof patch.yearsOfExperience === "number") {
    next.yearsOfExperience = patch.yearsOfExperience;
  }
  if ((next.noticePeriodDays ?? 0) === 0 && typeof patch.noticePeriodDays === "number") {
    next.noticePeriodDays = patch.noticePeriodDays;
  }
  if (patch.skillsExperience && Object.keys(patch.skillsExperience).length > 0) {
    next.skillsExperience = { ...patch.skillsExperience, ...next.skillsExperience };
  }
  if (patch.education) {
    const patchEdu = patch.education;
    const curEdu = next.education;
    next.education = {
      degree: curEdu.degree?.trim() || patchEdu.degree || "",
      field: curEdu.field?.trim() || patchEdu.field || "",
      university: curEdu.university?.trim() || patchEdu.university || "",
      gpa: curEdu.gpa?.trim() || patchEdu.gpa || "",
      graduationYear: curEdu.graduationYear?.trim() || patchEdu.graduationYear || "",
    };
  }
  if (patch.languages?.length && (!next.languages || next.languages.length === 0)) {
    next.languages = patch.languages;
  }
  if (patch.experience?.length && (!next.experience || next.experience.length === 0)) {
    next.experience = patch.experience;
  }
  if (patch.comfortableLocations?.length && (!next.comfortableLocations || next.comfortableLocations.length === 0)) {
    next.comfortableLocations = patch.comfortableLocations;
  }

  return next;
}

interface UserProfileFormProps {
  profileId?: string;
  profileLabel?: string;
}

export default function UserProfileForm({
  profileId = "custom",
  profileLabel = "Custom",
}: UserProfileFormProps) {
  const [profile, setProfile] = useState<UserProfile>(() => createDefaultProfile());
  const [saved, setSaved] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Skill input state
  const [newSkill, setNewSkill] = useState("");
  const [newSkillYears, setNewSkillYears] = useState("");

  // Custom Q&A state
  const [newQuestion, setNewQuestion] = useState("");
  const [newAnswer, setNewAnswer] = useState("");
  const [uploadingResume, setUploadingResume] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadInfo, setUploadInfo] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setProfile(loadUserProfile(profileId));
    setSaved(false);
    setUploadFile(null);
    setUploadInfo(null);
    setUploadError(null);
    if (uploadInputRef.current) uploadInputRef.current.value = "";
  }, [profileId]);

  const update = <K extends keyof UserProfile>(key: K, value: UserProfile[K]) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const updateEdu = (key: keyof UserProfile["education"], value: string) => {
    setProfile((prev) => ({
      ...prev,
      education: { ...prev.education, [key]: value },
    }));
    setSaved(false);
  };

  const handleSave = () => {
    saveUserProfile(profile, profileId);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const addSkill = () => {
    if (!newSkill.trim()) return;
    update("skillsExperience", {
      ...profile.skillsExperience,
      [newSkill.trim()]: Number(newSkillYears) || 0,
    });
    setNewSkill("");
    setNewSkillYears("");
  };

  const removeSkill = (skill: string) => {
    const next = { ...profile.skillsExperience };
    delete next[skill];
    update("skillsExperience", next);
  };

  const addLanguage = () => {
    update("languages", [...profile.languages, { name: "", proficiency: "Professional" }]);
  };

  const updateLanguage = (idx: number, key: "name" | "proficiency", value: string) => {
    const next = [...profile.languages];
    next[idx] = { ...next[idx], [key]: value };
    update("languages", next);
  };

  const removeLanguage = (idx: number) => {
    update("languages", profile.languages.filter((_, i) => i !== idx));
  };

  const addCustomAnswer = () => {
    if (!newQuestion.trim() || !newAnswer.trim()) return;
    update("customAnswers", {
      ...profile.customAnswers,
      [newQuestion.trim()]: newAnswer.trim(),
    });
    setNewQuestion("");
    setNewAnswer("");
  };

  const removeCustomAnswer = (q: string) => {
    const next = { ...profile.customAnswers };
    delete next[q];
    update("customAnswers", next);
  };

  const handleUploadResume = async () => {
    if (!uploadFile) {
      setUploadError("Please choose a PDF resume.");
      return;
    }

    setUploadingResume(true);
    setUploadInfo(null);
    setUploadError(null);
    try {
      const fd = new FormData();
      fd.append("file", uploadFile);
      fd.append("role", profileId);

      const res = await fetch("/api/resumes/upload", { method: "POST", body: fd });
      const data = await res.json();  
      if (!res.ok) {
        throw new Error(data.error || "Resume upload failed");
      }

      const resume = data.resume as RoleResume;
      const patch = (data.profilePatch || {}) as Partial<UserProfile>;
      const hadExistingResume = (profile.resumes || []).length > 0;

      setProfile((prev) => {
        const merged = mergeResumeProfilePatch(prev, patch);
        const next = { ...merged, resumes: [resume] };
        saveUserProfile(next, profileId);
        return next;
      });
      setUploadInfo(
        hadExistingResume
          ? `Replaced existing resume with ${resume.fileName}. Profile fields auto-filled using AI parsing.`
          : `Uploaded ${resume.fileName}. Profile fields auto-filled using AI parsing.`
      );
      setUploadFile(null);
      if (uploadInputRef.current) uploadInputRef.current.value = "";
      setSaved(true);
      setTimeout(() => setSaved(false), 1200);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Resume upload failed");
    } finally {
      setUploadingResume(false);
    }
  };

  const removeResume = () => {
    setProfile((prev) => {
      const next = { ...prev, resumes: [] };
      saveUserProfile(next, profileId);
      return next;
    });
  };

  return (
    <section className="mb-10">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between text-lg font-medium mb-4 hover:text-white transition-colors"
      >
        <span className="text-[13px] tracking-wide uppercase text-white font-medium">Application Profile (Auto-Fill Source): {profileLabel}</span>
        <div className="w-8 h-8 rounded border border-white/[0.08] flex items-center justify-center bg-[#080808]">
          {expanded ? <ChevronUp className="w-4 h-4 text-[#888888]" /> : <ChevronDown className="w-4 h-4 text-[#888888]" />}
        </div>
      </button>

      {!expanded && (
        <p className="text-[13px] text-[#666666]">
          {profile.fullName
            ? `Active Source: ${profile.fullName} · ${profile.currentLocation || "Location Unset"} · ${profile.yearsOfExperience}y exp · ${(profile.resumes || []).length ? "Resume Attached" : "Missing Resume"}`
            : "No valid profile mapping detected. Expand to configure."}
        </p>
      )}

      {expanded && (
        <div className="space-y-8 p-6 rounded-lg bg-[#080808] border border-white/[0.04]">
          {/* ── Resume Upload & AI Autofill ── */}
          <div>
            <h3 className="text-[11px] font-medium text-white mb-1.5 uppercase tracking-wide flex items-center gap-2">
              <Upload className="w-3.5 h-3.5" /> Core Knowledge Source
            </h3>
            <p className="text-[11px] text-[#666666] mb-3">
              Upload a valid PDF to automatically extract entities and populate internal structured fields.
            </p>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <input
                ref={uploadInputRef}
                className="input"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                onClick={handleUploadResume}
                disabled={uploadingResume || !uploadFile}
                className="btn-primary flex items-center gap-2 px-6"
              >
                {uploadingResume ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Upload
              </button>
            </div>
            {uploadError && <p className="mt-2 text-[11px] text-red-500">{uploadError}</p>}
            {uploadInfo && <p className="mt-2 text-[11px] text-emerald-500">{uploadInfo}</p>}
            {profile.resumes?.[0] && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between gap-2 p-3 rounded-md bg-[#0A0A0A] border border-white/[0.04]">
                  <div className="min-w-0">
                    <p className="text-[12px] text-white truncate">{profile.resumes[0].fileName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={removeResume}
                    className="text-[#666666] hover:text-red-400 shrink-0 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                const fresh = createDefaultProfile();
                setProfile(fresh);
                saveUserProfile(fresh, profileId);
                setUploadFile(null);
                setUploadInfo(null);
                setUploadError(null);
                if (uploadInputRef.current) uploadInputRef.current.value = "";
                setSaved(true);
                setTimeout(() => setSaved(false), 1200);
              }}
              className="mt-4 text-[11px] text-red-500 hover:text-red-400 flex items-center gap-1 font-medium transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" /> Purge entity cache
            </button>
          </div>

          {/* ── Basic Info ── */}
          <div>
            <h3 className="text-[11px] font-medium text-white mb-4 uppercase tracking-wide">Basic Meta</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Full Name</label>
                <input className="input" value={profile.fullName} onChange={(e) => update("fullName", e.target.value)} placeholder="John Doe" />
              </div>
              <div>
                <label className="label">Email</label>
                <input className="input" type="email" value={profile.email} onChange={(e) => update("email", e.target.value)} placeholder="john@example.com" />
              </div>
              <div>
                <label className="label">Phone</label>
                <input className="input" value={profile.phone} onChange={(e) => update("phone", e.target.value)} placeholder="+1 555-0123" />
              </div>
              <div>
                <label className="label">Current Location</label>
                <input className="input" value={profile.currentLocation} onChange={(e) => update("currentLocation", e.target.value)} placeholder="New York, NY" />
              </div>
            </div>
          </div>

          {/* ── Work Preferences ── */}
          <div>
            <h3 className="text-[11px] font-medium text-white mb-4 uppercase tracking-wide mt-8 border-t border-white/[0.04] pt-8">Operational Parameters</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Work Preference</label>
                <div className="flex flex-wrap gap-2">
                  {(["remote", "hybrid", "on-site", "any"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => update("workPreference", opt)}
                      className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                        profile.workPreference === opt
                          ? "bg-indigo-600 text-white"
                          : "bg-white/5 text-white/80 hover:bg-white/10"
                      }`}
                    >
                      {opt.charAt(0).toUpperCase() + opt.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={profile.willingToRelocate}
                    onChange={(e) => update("willingToRelocate", e.target.checked)}
                    className="w-4 h-4 rounded border-white/20 bg-white/5 text-indigo-600"
                  />
                  Willing to relocate
                </label>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3 mt-4">
              <div>
                <label className="label">Years of Experience</label>
                <input className="input" type="number" min={0} value={profile.yearsOfExperience} onChange={(e) => update("yearsOfExperience", Number(e.target.value) || 0)} />
              </div>
              <div>
                <label className="label">Notice Period</label>
                <input className="input" value={profile.noticePeriod} onChange={(e) => update("noticePeriod", e.target.value)} placeholder="2 weeks" />
              </div>
              <div>
                <label className="label">Notice Period (Days)</label>
                <input className="input" type="number" min={0} value={profile.noticePeriodDays} onChange={(e) => update("noticePeriodDays", Number(e.target.value) || 0)} placeholder="30" />
              </div>
              <div>
                <label className="label">Salary Currency</label>
                <input className="input" value={profile.salaryCurrency} onChange={(e) => update("salaryCurrency", e.target.value)} placeholder="USD" />
              </div>
              <div>
                <label className="label">Current Salary</label>
                <input className="input" value={profile.currentSalary} onChange={(e) => update("currentSalary", e.target.value)} placeholder="80000" />
              </div>
              <div>
                <label className="label">Expected Salary</label>
                <input className="input" value={profile.expectedSalary} onChange={(e) => update("expectedSalary", e.target.value)} placeholder="100000" />
              </div>
              <div>
                <label className="label">Current CTC</label>
                <input className="input" value={profile.currentCTC} onChange={(e) => update("currentCTC", e.target.value)} placeholder="e.g. 6 LPA" />
              </div>
              <div>
                <label className="label">Expected CTC</label>
                <input className="input" value={profile.expectedCTC} onChange={(e) => update("expectedCTC", e.target.value)} placeholder="e.g. 10 LPA" />
              </div>
            </div>

            {/* Comfortable Locations */}
            <div className="mt-4">
              <label className="label mb-2 block">Comfortable Locations (select all that apply)</label>
              <div className="flex flex-wrap gap-2">
                {LOCATION_OPTIONS.map((loc) => {
                  const selected = profile.comfortableLocations?.includes(loc) ?? false;
                  return (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => {
                        const current = profile.comfortableLocations || [];
                        const next = selected
                          ? current.filter((l) => l !== loc)
                          : [...current, loc];
                        update("comfortableLocations", next);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                        selected
                          ? "bg-indigo-600 text-white"
                          : "bg-white/5 text-white/80 hover:bg-white/10"
                      }`}
                    >
                      {loc}
                    </button>
                  );
                })}
              </div>
              <input
                className="input mt-2"
                placeholder="Add custom location and press Enter"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const val = (e.target as HTMLInputElement).value.trim();
                    if (val && !(profile.comfortableLocations || []).includes(val)) {
                      update("comfortableLocations", [...(profile.comfortableLocations || []), val]);
                    }
                    (e.target as HTMLInputElement).value = "";
                  }
                }}
              />
            </div>
          </div>

          {/* ── Work Experience ── */}
          <div>
            <h3 className="text-[11px] font-medium text-white mb-4 uppercase tracking-wide mt-8 border-t border-white/[0.04] pt-8">Professional Trajectory</h3>
            {(profile.experience || []).map((exp, idx) => (
              <div key={idx} className="flex gap-2 mb-2 items-start flex-wrap p-3 rounded-lg bg-white/5">
                <div className="grid gap-2 sm:grid-cols-2 flex-1 min-w-0">
                  <input
                    className="input"
                    value={exp.company}
                    onChange={(e) => {
                      const next = [...(profile.experience || [])];
                      next[idx] = { ...next[idx], company: e.target.value };
                      update("experience", next);
                    }}
                    placeholder="Company name"
                  />
                  <input
                    className="input"
                    value={exp.role}
                    onChange={(e) => {
                      const next = [...(profile.experience || [])];
                      next[idx] = { ...next[idx], role: e.target.value };
                      update("experience", next);
                    }}
                    placeholder="Role / Title"
                  />
                  <input
                    className="input"
                    value={exp.from}
                    onChange={(e) => {
                      const next = [...(profile.experience || [])];
                      next[idx] = { ...next[idx], from: e.target.value };
                      update("experience", next);
                    }}
                    placeholder="From (e.g. Jan 2022)"
                  />
                  <input
                    className="input"
                    value={exp.to}
                    onChange={(e) => {
                      const next = [...(profile.experience || [])];
                      next[idx] = { ...next[idx], to: e.target.value };
                      update("experience", next);
                    }}
                    placeholder="To (e.g. Present)"
                  />
                </div>
                <button
                  onClick={() => update("experience", (profile.experience || []).filter((_, i) => i !== idx))}
                  className="text-white/40 hover:text-red-400 shrink-0 mt-2"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            <button
              onClick={() => update("experience", [...(profile.experience || []), { company: "", role: "", from: "", to: "" }])}
              className="text-sm text-indigo-400 hover:text-indigo-300 flex items-center gap-1 mt-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add experience
            </button>
          </div>

          {/* ── Education ── */}
          <div>
            <h3 className="text-[11px] font-medium text-white mb-4 uppercase tracking-wide mt-8 border-t border-white/[0.04] pt-8">Academic Standing</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Degree</label>
                <input className="input" value={profile.education.degree} onChange={(e) => updateEdu("degree", e.target.value)} placeholder="Bachelor's" />
              </div>
              <div>
                <label className="label">Field of Study</label>
                <input className="input" value={profile.education.field} onChange={(e) => updateEdu("field", e.target.value)} placeholder="Computer Science" />
              </div>
              <div>
                <label className="label">University</label>
                <input className="input" value={profile.education.university} onChange={(e) => updateEdu("university", e.target.value)} placeholder="MIT" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">GPA</label>
                  <input className="input" value={profile.education.gpa} onChange={(e) => updateEdu("gpa", e.target.value)} placeholder="3.8" />
                </div>
                <div>
                  <label className="label">Graduation Year</label>
                  <input className="input" value={profile.education.graduationYear} onChange={(e) => updateEdu("graduationYear", e.target.value)} placeholder="2024" />
                </div>
              </div>
            </div>
          </div>

          {/* ── Visa & Authorization ── */}
          <div>
            <h3 className="text-[11px] font-medium text-white mb-4 uppercase tracking-wide mt-8 border-t border-white/[0.04] pt-8">Legal Classification</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {/* <div>
                <label className="label">Visa Status</label>
                <input className="input" value={profile.visaStatus} onChange={(e) => update("visaStatus", e.target.value)} placeholder="US Citizen / H1B / OPT etc." />
              </div> */}
              <div>
                <label className="label">Work Authorization</label>
                <input className="input" value={profile.workAuthorization} onChange={(e) => update("workAuthorization", e.target.value)} placeholder="Authorized to work in the US" />
              </div>
            </div>
          </div>

          {/* ── Links ── */}
          <div>
            <h3 className="text-[11px] font-medium text-white mb-4 uppercase tracking-wide mt-8 border-t border-white/[0.04] pt-8">Network Locators</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">LinkedIn URL</label>
                <input className="input" value={profile.linkedinUrl} onChange={(e) => update("linkedinUrl", e.target.value)} placeholder="https://linkedin.com/in/..." />
              </div>
              <div>
                <label className="label">GitHub URL</label>
                <input className="input" value={profile.githubUrl} onChange={(e) => update("githubUrl", e.target.value)} placeholder="https://github.com/..." />
              </div>
              <div>
                <label className="label">Portfolio URL</label>
                <input className="input" value={profile.portfolioUrl} onChange={(e) => update("portfolioUrl", e.target.value)} placeholder="https://yourportfolio.com" />
              </div>
              <div>
                <label className="label">Website URL</label>
                <input className="input" value={profile.websiteUrl} onChange={(e) => update("websiteUrl", e.target.value)} placeholder="https://yourwebsite.com" />
              </div>
            </div>
          </div>

          {/* ── Cover Note ── */}


          {/* ── Custom Q&A ── */}
          <div>
            {Object.keys(profile.customAnswers).length > 0 && (
              <div className="space-y-2 mb-3">
                {Object.entries(profile.customAnswers).map(([q, a]) => (
                  <div key={q} className="flex items-start gap-2 p-2.5 rounded-lg bg-white/5 text-sm">
                    <div className="flex-1 min-w-0">
                      <div className="text-white/60">Q: {q}</div>
                      <div className="text-white">A: {a}</div>
                    </div>
                    <button onClick={() => removeCustomAnswer(q)} className="text-white/40 hover:text-red-400 shrink-0 mt-0.5">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2 flex-wrap">
              <input className="input !w-52" placeholder="Question" value={newQuestion} onChange={(e) => setNewQuestion(e.target.value)} />
              <input className="input !w-52" placeholder="Answer" value={newAnswer} onChange={(e) => setNewAnswer(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCustomAnswer()} />
              <button onClick={addCustomAnswer} className="btn-secondary text-sm flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          {/* ── EEO / Demographics ── */}
          <div>
            <h3 className="text-[11px] font-medium text-white mb-4 uppercase tracking-wide mt-8 border-t border-white/[0.04] pt-8">EEO / Demographic Meta</h3>
            <p className="text-xs text-[var(--text-muted)] mb-3">Configure your answers for Equal Employment Opportunity questions. Leave blank to use safe defaults (e.g. "Prefer not to say").</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Race / Ethnicity</label>
                <input className="input" value={profile.eeoAnswers?.race || ""} onChange={(e) => update("eeoAnswers", { ...profile.eeoAnswers, race: e.target.value })} placeholder="e.g. Asian, White, Prefer not to say" />
              </div>
              <div>
                <label className="label">Gender</label>
                <input className="input" value={profile.eeoAnswers?.gender || ""} onChange={(e) => update("eeoAnswers", { ...profile.eeoAnswers, gender: e.target.value })} placeholder="e.g. Male, Female, Non-binary, Prefer not to say" />
              </div>
              <div>
                <label className="label">Disability Status</label>
                <input className="input" value={profile.eeoAnswers?.disability || ""} onChange={(e) => update("eeoAnswers", { ...profile.eeoAnswers, disability: e.target.value })} placeholder="e.g. No, Yes, Prefer not to say" />
              </div>
              <div>
                <label className="label">Veteran Status</label>
                <input className="input" value={profile.eeoAnswers?.veteran || ""} onChange={(e) => update("eeoAnswers", { ...profile.eeoAnswers, veteran: e.target.value })} placeholder="e.g. No, Yes, Prefer not to say" />
              </div>
              <div>
                <label className="label">Require Visa Sponsorship?</label>
                <input className="input" value={profile.eeoAnswers?.sponsorship || ""} onChange={(e) => update("eeoAnswers", { ...profile.eeoAnswers, sponsorship: e.target.value })} placeholder="Yes or No" />
              </div>
              <div>
                <label className="label">Legally Authorized to Work?</label>
                <input className="input" value={profile.eeoAnswers?.legallyAuthorized || ""} onChange={(e) => update("eeoAnswers", { ...profile.eeoAnswers, legallyAuthorized: e.target.value })} placeholder="Yes or No" />
              </div>
            </div>
          </div>

          {/* ── Save Button ── */}
          <div className="flex items-center gap-3 pt-6 border-t border-white/[0.04]">
            <button onClick={handleSave} className="btn-primary flex items-center gap-2 h-10 px-6">
              <Save className="w-4 h-4" />
              Commit Configuration
            </button>
            {saved && <span className="text-[12px] text-emerald-500 font-medium">State synced to persistent storage.</span>}
          </div>
        </div>
      )}
    </section>
  );
}
