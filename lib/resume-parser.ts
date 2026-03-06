export function sanitizeRole(raw: string): string {
  const cleaned = raw.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_");
  return cleaned || "general";
}

export function inferRoleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.pdf$/i, "");
  const prefix = base.split(/[_\-. ]+/)[0] || "";
  const val = sanitizeRole(prefix);

  if (/^(ai|ml|llm|genai)$/.test(val)) return "ai";
  if (/^(swe|se|software|developer)$/.test(val)) return "swe";
  if (/^(frontend|front|ui)$/.test(val)) return "frontend";
  if (/^(backend|back|api)$/.test(val)) return "backend";
  if (/^(data|ds|analytics)$/.test(val)) return "data";
  return val || "general";
}
