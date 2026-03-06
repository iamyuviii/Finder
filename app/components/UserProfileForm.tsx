"use client";

import { useState, useEffect } from "react";
import { Save, Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import type { UserProfile } from "@/automation/types";

const PROFILE_STORAGE_KEY = "finder-user-profile";

const LOCATION_OPTIONS = [
  "Delhi", "Noida", "Gurugram", "Mumbai", "Bangalore", "Hyderabad",
  "Chennai", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Chandigarh",
  "Kochi", "Indore", "Remote",
];

const DEFAULT_PROFILE: UserProfile = {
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
};

export function loadUserProfile(): UserProfile {
  if (typeof window === "undefined") return DEFAULT_PROFILE;
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    return raw ? { ...DEFAULT_PROFILE, ...JSON.parse(raw) } : DEFAULT_PROFILE;
  } catch {
    return DEFAULT_PROFILE;
  }
}

function saveUserProfile(profile: UserProfile) {
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

export default function UserProfileForm() {
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [saved, setSaved] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Skill input state
  const [newSkill, setNewSkill] = useState("");
  const [newSkillYears, setNewSkillYears] = useState("");

  // Custom Q&A state
  const [newQuestion, setNewQuestion] = useState("");
  const [newAnswer, setNewAnswer] = useState("");

  useEffect(() => {
    setProfile(loadUserProfile());
  }, []);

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
    saveUserProfile(profile);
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

  return (
    <section className="mb-10">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between text-lg font-medium mb-4 hover:text-indigo-400 transition-colors"
      >
        <span>Application Profile (for AI form filling)</span>
        {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
      </button>

      {!expanded && (
        <p className="text-sm text-[var(--text-muted)]">
          {profile.fullName
            ? `Profile: ${profile.fullName} · ${profile.currentLocation || "No location"} · ${profile.yearsOfExperience}y exp`
            : "No profile set. Expand to fill your details for AI-powered form filling."}
        </p>
      )}

      {expanded && (
        <div className="space-y-6 p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
          {/* ── Basic Info ── */}
          <div>
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Basic Info</h3>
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
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Work Preferences</h3>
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

          {/* ── Skills & Experience ── */}
          <div>
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Skills & Experience</h3>
            {Object.keys(profile.skillsExperience).length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {Object.entries(profile.skillsExperience).map(([skill, years]) => (
                  <span key={skill} className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 text-sm">
                    {skill}: {years}y
                    <button onClick={() => removeSkill(skill)} className="text-white/40 hover:text-red-400 ml-1">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input className="input !w-40" placeholder="Skill (e.g. Python)" value={newSkill} onChange={(e) => setNewSkill(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addSkill()} />
              <input className="input !w-24" type="number" min={0} placeholder="Years" value={newSkillYears} onChange={(e) => setNewSkillYears(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addSkill()} />
              <button onClick={addSkill} className="btn-secondary text-sm flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          {/* ── Work Experience ── */}
          <div>
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Work Experience</h3>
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
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Education</h3>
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

          {/* ── Languages ── */}
          <div>
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Languages</h3>
            {profile.languages.map((lang, idx) => (
              <div key={idx} className="flex gap-2 mb-2 items-center">
                <input className="input !w-40" value={lang.name} onChange={(e) => updateLanguage(idx, "name", e.target.value)} placeholder="Language" />
                <select
                  className="input !w-44"
                  value={lang.proficiency}
                  onChange={(e) => updateLanguage(idx, "proficiency", e.target.value)}
                >
                  {["Native", "Fluent", "Professional", "Conversational", "Basic"].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <button onClick={() => removeLanguage(idx)} className="text-white/40 hover:text-red-400">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            <button onClick={addLanguage} className="text-sm text-indigo-400 hover:text-indigo-300 flex items-center gap-1 mt-1">
              <Plus className="w-3.5 h-3.5" /> Add language
            </button>
          </div>

          {/* ── Visa & Authorization ── */}
          <div>
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Visa & Work Authorization</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Visa Status</label>
                <input className="input" value={profile.visaStatus} onChange={(e) => update("visaStatus", e.target.value)} placeholder="US Citizen / H1B / OPT etc." />
              </div>
              <div>
                <label className="label">Work Authorization</label>
                <input className="input" value={profile.workAuthorization} onChange={(e) => update("workAuthorization", e.target.value)} placeholder="Authorized to work in the US" />
              </div>
            </div>
          </div>

          {/* ── Links ── */}
          <div>
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Links</h3>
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
          <div>
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Default Cover Note</h3>
            <textarea
              className="input min-h-[80px]"
              value={profile.coverNote}
              onChange={(e) => update("coverNote", e.target.value)}
              placeholder="I am excited about this opportunity..."
            />
          </div>

          {/* ── Custom Q&A ── */}
          <div>
            <h3 className="text-sm font-semibold text-indigo-400 uppercase tracking-wide mb-3">Custom Q&A (for uncommon questions)</h3>
            <p className="text-xs text-[var(--text-muted)] mb-3">Add question-answer pairs for questions Gemini might encounter. These will be included in the AI context.</p>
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

          {/* ── Save Button ── */}
          <div className="flex items-center gap-3 pt-2">
            <button onClick={handleSave} className="btn-primary flex items-center gap-2">
              <Save className="w-4 h-4" />
              Save Profile
            </button>
            {saved && <span className="text-sm text-[var(--success)]">Profile saved!</span>}
          </div>
        </div>
      )}
    </section>
  );
}
