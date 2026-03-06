/**
 * LiteRouter AI integration for intelligent form field filling.
 * Uses the free OpenAI-compatible API at https://api.literouter.com/v1
 * Given a user profile and a form question, the AI decides the best answer.
 */

import type { UserProfile } from "@/automation/types";

const LITEROUTER_BASE = "https://api.literouter.com/v1";

/** Free models to try in order */
const MODEL_CHAIN = [
  "deepseek-free",
  "mistral-free",
  "llama-free",
];

/** Whether every model in the chain has failed */
let _allModelsExhausted = false;

function getApiKey(): string {
  const apiKey = process.env.LITEROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("LITEROUTER_API_KEY is not set. Add it to your .env file.");
  }
  return apiKey;
}

/**
 * Try generating content across the model chain.
 * Falls back to the next model on 429 (rate limit) errors.
 */
async function generateWithFallback(prompt: string): Promise<string> {
  if (_allModelsExhausted) {
    throw new Error("All LiteRouter models exhausted. Try again later.");
  }
  const apiKey = getApiKey();
  const errors: string[] = [];

  for (const modelName of MODEL_CHAIN) {
    try {
      const res = await fetch(`${LITEROUTER_BASE}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelName,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.3,
        }),
      });

      if (res.status === 429) {
        console.warn(`[literouter][${modelName}] Rate limited (429), trying next model...`);
        errors.push(`${modelName}: 429`);
        continue;
      }

      if (!res.ok) {
        const body = await res.text();
        console.error(`[literouter][${modelName}] HTTP ${res.status}: ${body}`);
        errors.push(`${modelName}: ${res.status}`);
        continue;
      }

      const data = await res.json();
      const text = data.choices?.[0]?.message?.content?.trim() ?? "";
      if (text) {
        return text;
      }
      console.warn(`[literouter][${modelName}] Empty response, trying next model...`);
      errors.push(`${modelName}: empty`);
    } catch (err: any) {
      const msg = err?.message || String(err);
      console.error(`[literouter][${modelName}] Error:`, msg);
      errors.push(`${modelName}: ${msg}`);
    }
  }

  _allModelsExhausted = true;
  const detail = errors.join(", ");
  console.error(`[literouter] ALL MODELS FAILED: ${detail}. Falling back to heuristics.`);
  throw new Error(`All LiteRouter models failed: ${detail}`);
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
  const fenced = text.match(/```json\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return text.slice(start, end + 1).trim();
  }
  return text.trim();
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
  const prompt = `You extract candidate profile data from resume text.

Return JSON only. No markdown. No explanation.
If a field is unknown, use empty string, 0, empty array, or empty object.

Target JSON shape:
{
  "fullName": "string",
  "email": "string",
  "phone": "string",
  "currentLocation": "string",
  "yearsOfExperience": 0,
  "skillsExperience": { "Skill Name": 3 },
  "currentSalary": "string",
  "expectedSalary": "string",
  "salaryCurrency": "string",
  "currentCTC": "string",
  "expectedCTC": "string",
  "noticePeriod": "string",
  "noticePeriodDays": 0,
  "comfortableLocations": ["string"],
  "education": { "degree": "string", "field": "string", "university": "string", "gpa": "string", "graduationYear": "string" },
  "languages": [{ "name": "string", "proficiency": "string" }],
  "visaStatus": "string",
  "workAuthorization": "string",
  "linkedinUrl": "string",
  "githubUrl": "string",
  "portfolioUrl": "string",
  "websiteUrl": "string",
  "coverNote": "string",
  "experience": [{ "company": "string", "role": "string", "from": "string", "to": "string" }],
  "customAnswers": {}
}

Resume text:
${clipped}`;

  try {
    const response = await generateWithFallback(prompt);
    const jsonText = extractJsonObject(response);
    const parsed = JSON.parse(jsonText) as Partial<UserProfile>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (err) {
    console.error("[literouter] Resume parsing failed:", (err as Error).message);
    return {};
  }
}

/**
 * Use Gemini to decide what value to fill in a form field
 * based on the user's profile and the question context.
 */
export async function getFieldAnswer(
  profile: UserProfile,
  field: FormFieldContext
): Promise<string> {
  const profileSummary = buildProfileSummary(profile);

  let optionsClause = "";
  if (field.options && field.options.length > 0) {
    optionsClause = `\nAvailable options: ${JSON.stringify(field.options)}`;
  }

  const prompt = `You are an AI assistant helping fill out a job application form on LinkedIn Easy Apply.

USER PROFILE:
${profileSummary}

FORM FIELD:
- Label: "${field.label}"
- Placeholder: "${field.placeholder}"
- Field type: ${field.fieldType}
- Element ID: "${field.elementId}"${optionsClause}

INSTRUCTIONS:
- Based on the user profile above, provide the BEST answer for this form field.
- Return ONLY the answer value, nothing else. No explanation, no quotes, no formatting.
- For select/radio fields, return the EXACT text of one of the available options.
- For number fields, return only a number.
- For yes/no or boolean questions, return "Yes" or "No".
- For text fields, keep the answer concise and professional.
- If unsure, make a reasonable professional choice based on the profile.
- Never return empty — always provide a reasonable answer.`;

  try {
    return await generateWithFallback(prompt);
  } catch (err) {
    console.error(`[literouter] Failed to get answer for field "${field.label}":`, (err as Error).message);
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
  options: string[]
): Promise<number> {
  const profileSummary = buildProfileSummary(profile);

  const prompt = `You are an AI assistant helping with a job application form.

USER PROFILE:
${profileSummary}

QUESTION: "${questionLabel}"
OPTIONS (indexed from 0):
${options.map((o, i) => `${i}: "${o}"`).join("\n")}

Return ONLY the index number (0-based) of the best option for this user. Nothing else.`;

  try {
    const text = await generateWithFallback(prompt);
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
    console.error(`[literouter] Failed to pick option for "${questionLabel}":`, (err as Error).message);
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
