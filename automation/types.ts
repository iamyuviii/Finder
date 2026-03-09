/**
 * Shared types for job automation across platforms
 */

export type Platform = "linkedin"; // Future: "indeed" | "career_page" | "glassdoor"

/** LinkedIn date posted filter - maps to f_TPR URL param (seconds) */
export const LINKEDIN_DATE_POSTED = {
  past_24_hours: "r86400",     // 24 * 60 * 60
  past_week: "r604800",        // 7 * 24 * 60 * 60
  past_month: "r2592000",      // 30 * 24 * 60 * 60
  any_time: "",
} as const;

export type LinkedInDatePosted = keyof typeof LINKEDIN_DATE_POSTED;

/** Experience level filter - maps to f_E LinkedIn param */
export const LINKEDIN_EXPERIENCE = {
  internship: "1",
  entry_level: "2",
  associate: "3",
  mid_senior: "4",
  director: "5",
  executive: "6",
} as const;

export type LinkedInExperience = keyof typeof LINKEDIN_EXPERIENCE;

/** Job type filter - maps to f_JT LinkedIn param */
export const LINKEDIN_JOB_TYPE = {
  full_time: "F",
  part_time: "P",
  contract: "C",
  temporary: "T",
  volunteer: "V",
  internship: "I",
} as const;

export type LinkedInJobType = keyof typeof LINKEDIN_JOB_TYPE;

/** Remote filter - maps to f_WT LinkedIn param */
export const LINKEDIN_REMOTE = {
  on_site: "1",
  remote: "2",
  hybrid: "3",
} as const;

export type LinkedInRemote = keyof typeof LINKEDIN_REMOTE;

export interface LinkedInSearchFilters {
  datePosted: LinkedInDatePosted;
  experience?: LinkedInExperience[];
  jobType?: LinkedInJobType[];
  remote?: LinkedInRemote[];
  /** When true, only show Easy Apply jobs (f_AL=true) */
  easyApplyOnly?: boolean;
}

export interface JobSearchPayload {
  platform: Platform;
  jobTitle: string;
  location?: string;
  filters: LinkedInSearchFilters;
  maxApplications?: number;
}

export interface JobListing {
  id: string;
  title: string;
  company: string;
  location?: string;
  url: string;
  easyApply: boolean;
}

export interface ApplyResult {
  jobId: string;
  jobTitle: string;
  company: string;
  success: boolean;
  error?: string;
}

/** User's EEO / demographic answers — configurable per user instead of hardcoded */
export interface EEOAnswers {
  race?: string;
  gender?: string;
  disability?: string;
  veteran?: string;
  sponsorship?: string;
  legallyAuthorized?: string;
}

/** Resume file stored for a specific role/profile */
export interface RoleResume {
  id: string;
  role: string;
  fileName: string;
  storagePath: string;
  uploadedAt: string;
}

/** Job context passed to AI so answers can be tailored per application */
export interface JobContext {
  title: string;
  company: string;
  location?: string;
  description?: string;
}

/** Full user profile for AI-powered form filling */
export interface UserProfile {
  fullName: string;
  email: string;
  phone: string;
  currentLocation: string;
  willingToRelocate: boolean;
  workPreference: "remote" | "hybrid" | "on-site" | "any";
  yearsOfExperience: number;
  skillsExperience: Record<string, number>;
  currentSalary: string;
  expectedSalary: string;
  salaryCurrency: string;
  currentCTC: string;
  expectedCTC: string;
  noticePeriod: string;
  noticePeriodDays: number;
  comfortableLocations: string[];
  education: {
    degree: string;
    field: string;
    university: string;
    gpa: string;
    graduationYear: string;
  };
  languages: { name: string; proficiency: string }[];
  visaStatus: string;
  workAuthorization: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  websiteUrl: string;
  experience: { company: string; role: string; from: string; to: string }[];
  coverNote: string;
  customAnswers: Record<string, string>;
  resumes: RoleResume[];
  /** User-configurable EEO/demographic answers */
  eeoAnswers?: EEOAnswers;
  /** Professional certifications */
  certifications?: string[];
  /** Professional headline/summary */
  headline?: string;
  /** Full address for applications that require it */
  address?: {
    street: string;
    city: string;
    state: string;
    zip: string;
    country: string;
  };
}

/** A saved search profile with pre-filled filters */
export interface SearchProfile {
  id: string;
  name: string;
  jobTitle: string;
  location: string;
  datePosted: LinkedInDatePosted;
  experience: LinkedInExperience[];
  jobType: LinkedInJobType[];
  remote: LinkedInRemote[];
  easyApplyOnly: boolean;
  maxResults: number;
}
