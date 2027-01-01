// Per-language item translations (stored as JSON on items.translations).

export const TRANSLATION_LANGS = ['es', 'fr', 'de', 'it', 'pt', 'ar', 'zh', 'ja', 'hi', 'tr', 'nl'];

/** Validate and serialise per-language { name, description } overrides. */
export function sanitizeTranslations(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const out: Record<string, { name?: string; description?: string }> = {};
  for (const [lang, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!TRANSLATION_LANGS.includes(lang) || !raw || typeof raw !== 'object') continue;
    const rec = raw as { name?: unknown; description?: unknown };
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 120) : '';
    const description = typeof rec.description === 'string' ? rec.description.trim().slice(0, 600) : '';
    if (name || description) {
      out[lang] = {};
      if (name) out[lang].name = name;
      if (description) out[lang].description = description;
    }
  }
  return Object.keys(out).length ? JSON.stringify(out) : null;
}
