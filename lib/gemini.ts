/**
 * Groq AI integration for intelligent form field filling.
 * Uses the OpenAI-compatible SDK pointed at https://api.groq.com/openai/v1
 * Given a user profile and a form question, the AI decides the best answer.
 */

import type { UserProfile, JobContext } from "@/automation/types";
import OpenAI from "openai";

const MODEL = "openai/gpt-oss-20b";

function getClient(): OpenAI {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not set. Add it to your .env file.");
  }
  return new OpenAI({
    apiKey,
    baseURL: "https://api.groq.com/openai/v1",
  });
}

/**
 * Generate a chat completion via Groq.
 */
async function generateWithFallback(
  prompt: string,
  systemPrompt?: string
): Promise<string> {
  const client = getClient();

  const messages: OpenAI.ChatCompletionMessageParam[] = [];
  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }
  messages.push({ role: "user", content: prompt });

  try {
    const res = await client.chat.completions.create({
      model: MODEL,
      messages,
      temperature: 0,
    });

    const text = res.choices?.[0]?.message?.content?.trim() ?? "";
    if (text) return text;

    console.warn("[groq] Empty response from model");
    throw new Error("Groq returned an empty response");
  } catch (err: any) {
    const msg = err?.message || String(err);
    console.error("[groq] Error:", msg);
    throw new Error(`Groq completion failed: ${msg}`);
  }
}

export interface FormFieldContext {
  /** The label or aria-label of the field */
  label: string;
  /** Placeholder text if any */
  placeholder: string;
  /** HTML field type: text, number, tel, email, select, radio, textarea, checkbox */
  fieldType: string;
  /** For select/radio, the available option labels */
  options?: string[];
  /** The id attribute of the element */
  elementId: string;
}

function extractJsonObject(text: string): string {
  // Strip markdown code fences
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced?.[1]?.trim() || text.trim();

  // Find the outermost { ... }
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return raw;

  let jsonStr = raw.slice(start, end + 1);

  // Fix common LLM JSON issues: trailing commas before } or ]
  jsonStr = jsonStr.replace(/,\s*([}\]])/g, "$1");

  return jsonStr;
}

/**
 * Parse resume text into a profile patch using AI.
 * This avoids heuristic/regex mapping mistakes by delegating field mapping to LLM.
 */
export async function parseResumeToProfilePatch(
  resumeText: string
): Promise<Partial<UserProfile>> {
  if (!resumeText.trim()) return {};

  const clipped = resumeText.slice(0, 24000);
  const systemPrompt = `You are a precise resume data extractor. You MUST extract ALL information that is explicitly stated in the resume. Return ONLY valid JSON — no markdown fences, no explanation, no extra text.

CRITICAL EXTRACTION RULES:
1. EXPERIENCE: Extract EVERY job/role listed. Look for sections labeled "Experience", "Work History", "Employment", "Professional Experience", or similar. Each entry needs:
   - "company": the employer/organization name
   - "role": the job title/position
   - "from": start date (use format "MMM YYYY" e.g. "Jan 2020")
   - "to": end date ("MMM YYYY" or "Present" if current)
   Order from most recent to oldest.

2. EDUCATION: Extract the HIGHEST/most recent degree. Look for sections labeled "Education", "Academic", "Qualifications", or similar:
   - "degree": e.g. "B.Tech", "M.S.", "MBA", "Bachelor of Science"
   - "field": major/specialization e.g. "Computer Science", "Electrical Engineering"
   - "university": full institution name
   - "gpa": GPA/CGPA/percentage if mentioned, otherwise ""
   - "graduationYear": year of graduation e.g. "2022"

3. SKILLS: Map each skill/technology to estimated years of experience. If years aren't explicit, estimate from work history duration where that skill was likely used. Use 0 if unknown.

4. YEARS OF EXPERIENCE: Calculate total professional experience from the earliest job start date to today or the latest end date.

5. CONTACT: Extract phone (with country code if present), email, LinkedIn URL, GitHub URL, portfolio/website URLs.

6. LOCATION: Extract current city/location if mentioned.

7. For unknown fields, use: empty string "", 0, empty array [], or empty object {}. Do NOT fabricate data.`;

  const prompt = `Extract ALL profile data from this resume into the exact JSON structure below.

{
  "fullName": "",
  "email": "",
  "phone": "",
  "currentLocation": "",
  "yearsOfExperience": 0,
  "skillsExperience": {},
  "currentSalary": "",
  "expectedSalary": "",
  "salaryCurrency": "",
  "currentCTC": "",
  "expectedCTC": "",
  "noticePeriod": "",
  "noticePeriodDays": 0,
  "comfortableLocations": [],
  "education": { "degree": "", "field": "", "university": "", "gpa": "", "graduationYear": "" },
  "languages": [],
  "visaStatus": "",
  "workAuthorization": "",
  "linkedinUrl": "",
  "githubUrl": "",
  "portfolioUrl": "",
  "websiteUrl": "",
  "coverNote": "",
  "experience": [],
  "customAnswers": {}
}

Resume text:
${clipped}`;

  try {
    const response = await generateWithFallback(prompt, systemPrompt);
    const jsonText = extractJsonObject(response);
    const parsed = JSON.parse(jsonText) as Partial<UserProfile>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (err) {
    console.error("[groq] Resume parsing failed:", (err as Error).message);
    return {};
  }
}

/**
 * Use Gemini to decide what value to fill in a form field
 * based on the user's profile and the question context.
 */
export async function getFieldAnswer(
  profile: UserProfile,
  field: FormFieldContext,
  jobContext?: JobContext
): Promise<string> {
  const profileSummary = buildProfileSummary(profile);
  const jobContextSummary = buildJobContextSummary(jobContext);

  let optionsClause = "";
  if (field.options && field.options.length > 0) {
    optionsClause = `\nAvailable options: ${JSON.stringify(field.options)}`;
  }

  const systemPrompt = `You are a STRICT form-filling assistant for a LinkedIn Easy Apply job application.

CRITICAL RULES:
1. You may ONLY use information that is EXPLICITLY present in the user profile below. Do NOT infer, assume, or fabricate ANY information.
2. If the profile does not contain information relevant to the question, respond with the most conservative/safe default:
   - For yes/no questions where the profile has no supporting evidence → answer "No"
   - For country/location questions the profile doesn't mention → answer based ONLY on the locations listed in the profile
   - For numeric fields with no data → answer "0"
   - For text fields with no relevant data → answer "N/A"
3. NEVER guess about education history, countries studied in, certifications, or qualifications not listed in the profile.
4. For select/radio fields, return the EXACT text of one of the available options.
5. Return ONLY the answer value — no explanation, no quotes, no formatting.

USER PROFILE:
${profileSummary}

JOB CONTEXT:
${jobContextSummary}`;

  const prompt = `FORM FIELD:
- Label: "${field.label}"
- Placeholder: "${field.placeholder}"
- Field type: ${field.fieldType}
- Element ID: "${field.elementId}"${optionsClause}

Based STRICTLY on the user profile, what is the correct answer for this field?`;

  try {
    return await generateWithFallback(prompt, systemPrompt);
  } catch (err) {
    console.error(`[groq] Failed to get answer for field "${field.label}":`, (err as Error).message);
    return "";
  }
}

/**
 * Use Gemini to pick the best option from a select/radio list.
 * Returns the index (0-based) of the best matching option.
 */
export async function pickBestOption(
  profile: UserProfile,
  questionLabel: string,
  options: string[],
  jobContext?: JobContext
): Promise<number> {
  const profileSummary = buildProfileSummary(profile);
  const jobContextSummary = buildJobContextSummary(jobContext);

  const systemPrompt = `You are a STRICT form-filling assistant. You MUST only use information explicitly present in the user profile. Do NOT guess, infer, or assume anything not stated in the profile.

Key rules:
- If the question asks about something NOT mentioned in the profile (e.g., a degree, country, certification), choose the negative/conservative option (e.g., "No", "None", "Prefer not to say", "N/A").
- For EEO/demographic questions, choose "Prefer not to say" or "Decline to answer" if available.
- NEVER select an affirmative answer (like "Yes") unless the profile explicitly supports it.

USER PROFILE:
${profileSummary}

JOB CONTEXT:
${jobContextSummary}`;

  const prompt = `QUESTION: "${questionLabel}"
OPTIONS (indexed from 0):
${options.map((o, i) => `${i}: "${o}"`).join("\n")}

Based STRICTLY on the user profile, return ONLY the index number (0-based) of the correct option. Nothing else.`;

  try {
    const text = await generateWithFallback(prompt, systemPrompt);
    const index = parseInt(text, 10);
    if (!isNaN(index) && index >= 0 && index < options.length) {
      return index;
    }
    // Fallback: try to find option text in response
    for (let i = 0; i < options.length; i++) {
      if (text.toLowerCase().includes(options[i].toLowerCase())) {
        return i;
      }
    }
    return 0;
  } catch (err) {
    console.error(`[groq] Failed to pick option for "${questionLabel}":`, (err as Error).message);
    return 0;
  }
}

function buildProfileSummary(profile: UserProfile): string {
  const lines: string[] = [];
  if (profile.fullName) lines.push(`Name: ${profile.fullName}`);
  if (profile.email) lines.push(`Email: ${profile.email}`);
  if (profile.phone) lines.push(`Phone: ${profile.phone}`);
  if (profile.currentLocation) lines.push(`Current location: ${profile.currentLocation}`);
  lines.push(`Willing to relocate: ${profile.willingToRelocate ? "Yes" : "No"}`);
  if (profile.workPreference) lines.push(`Work preference: ${profile.workPreference}`);
  if (profile.yearsOfExperience !== undefined) lines.push(`Total years of experience: ${profile.yearsOfExperience}`);

  if (profile.skillsExperience && Object.keys(profile.skillsExperience).length > 0) {
    const skills = Object.entries(profile.skillsExperience)
      .map(([skill, years]) => `${skill}: ${years} years`)
      .join(", ");
    lines.push(`Skills & experience: ${skills}`);
  }

  if (profile.currentSalary) lines.push(`Current salary: ${profile.currentSalary} ${profile.salaryCurrency || ""}`);
  if (profile.expectedSalary) lines.push(`Expected salary: ${profile.expectedSalary} ${profile.salaryCurrency || ""}`);
  if (profile.currentCTC) lines.push(`Current CTC: ${profile.currentCTC}`);
  if (profile.expectedCTC) lines.push(`Expected CTC: ${profile.expectedCTC}`);
  if (profile.noticePeriod) lines.push(`Notice period: ${profile.noticePeriod}`);
  if (profile.noticePeriodDays !== undefined) lines.push(`Notice period (days): ${profile.noticePeriodDays}`);
  if (profile.comfortableLocations?.length) {
    lines.push(`Comfortable working locations: ${profile.comfortableLocations.join(", ")}`);
  }

  if (profile.education) {
    const edu = profile.education;
    if (edu.degree) lines.push(`Education: ${edu.degree} in ${edu.field || "N/A"} from ${edu.university || "N/A"}`);
    if (edu.gpa) lines.push(`GPA: ${edu.gpa}`);
    if (edu.graduationYear) lines.push(`Graduation year: ${edu.graduationYear}`);
  }

  if (profile.languages?.length) {
    const langs = profile.languages.map((l) => `${l.name} (${l.proficiency})`).join(", ");
    lines.push(`Languages: ${langs}`);
  }

  if (profile.experience?.length) {
    lines.push("Work experience:");
    for (const exp of profile.experience) {
      lines.push(`  ${exp.role} at ${exp.company} (${exp.from} – ${exp.to})`);
    }
  }

  if (profile.visaStatus) lines.push(`Visa status: ${profile.visaStatus}`);
  if (profile.workAuthorization) lines.push(`Work authorization: ${profile.workAuthorization}`);
  if (profile.linkedinUrl) lines.push(`LinkedIn: ${profile.linkedinUrl}`);
  if (profile.githubUrl) lines.push(`GitHub: ${profile.githubUrl}`);
  if (profile.portfolioUrl) lines.push(`Portfolio: ${profile.portfolioUrl}`);
  if (profile.websiteUrl) lines.push(`Website: ${profile.websiteUrl}`);
  if (profile.coverNote) lines.push(`Default cover note: ${profile.coverNote}`);

  if (profile.customAnswers && Object.keys(profile.customAnswers).length > 0) {
    lines.push("Custom Q&A:");
    for (const [q, a] of Object.entries(profile.customAnswers)) {
      lines.push(`  Q: ${q} → A: ${a}`);
    }
  }

  return lines.join("\n");
}

function buildJobContextSummary(jobContext?: JobContext): string {
  if (!jobContext) return "No job context provided.";

  const lines: string[] = [];
  if (jobContext.title) lines.push(`Job title: ${jobContext.title}`);
  if (jobContext.company) lines.push(`Company: ${jobContext.company}`);
  if (jobContext.location) lines.push(`Location: ${jobContext.location}`);
  if (jobContext.description) {
    const trimmed = jobContext.description.trim();
    if (trimmed) lines.push(`Description snippet: ${trimmed.slice(0, 1800)}`);
  }

  return lines.join("\n") || "No job context provided.";
}

// ─── Resume × Job Description Match Score ───────────────────────────────────

export interface ScoreResult {
  score: number;
  breakdown: { skills: number; experience: number; education: number };
  summary: string;
}

/**
 * Score how well a resume matches a job description.
 * Returns a 0-100 overall score plus per-category breakdown.
 */
export async function scoreJobMatch(
  resumeText: string,
  jobDescription: string,
  jobTitle: string
): Promise<ScoreResult> {
  const clippedResume = resumeText.slice(0, 6000);
  const clippedJD     = jobDescription.slice(0, 4000);

  const systemPrompt = `You are an expert ATS (Applicant Tracking System) and technical recruiter.
Your task is to score how well a candidate's resume matches a job description.
Return ONLY valid JSON — no markdown fences, no explanation, no extra text.

Scoring rules:
- score (0-100): overall match
- skills (0-100): technical & tool overlap between resume and JD
- experience (0-100): years, seniority, and domain alignment
- education (0-100): degree, field, or certifications match
- summary: single concise sentence explaining the score (max 20 words)

JSON format:
{"score": 0, "breakdown": {"skills": 0, "experience": 0, "education": 0}, "summary": ""}`;

  const prompt = `JOB TITLE: ${jobTitle}

JOB DESCRIPTION:
${clippedJD}

RESUME:
${clippedResume}

Score this resume against the job description. Return ONLY the JSON object.`;

  try {
    const response = await generateWithFallback(prompt, systemPrompt);
    const jsonText = extractJsonObject(response);
    const parsed   = JSON.parse(jsonText);

    return {
      score:     Math.max(0, Math.min(100, Math.round(parsed.score ?? 0))),
      breakdown: {
        skills:     Math.max(0, Math.min(100, Math.round(parsed.breakdown?.skills     ?? 0))),
        experience: Math.max(0, Math.min(100, Math.round(parsed.breakdown?.experience ?? 0))),
        education:  Math.max(0, Math.min(100, Math.round(parsed.breakdown?.education  ?? 0))),
      },
      summary: String(parsed.summary ?? "").slice(0, 200),
    };
  } catch (err) {
    console.error("[groq] scoreJobMatch failed:", (err as Error).message);
    return {
      score: 0,
      breakdown: { skills: 0, experience: 0, education: 0 },
      summary: "Scoring failed — please try again.",
    };
  }
}
