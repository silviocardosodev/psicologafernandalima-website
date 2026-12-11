/** Shared between the waitlist form (client) and /api/leads (server). */

export const LEAD_PERIODS = ["Manhã", "Tarde", "Noite"] as const;
export type LeadPeriod = (typeof LEAD_PERIODS)[number];

export const LEAD_LOCATIONS = ["Brasil", "Exterior"] as const;
export type LeadLocation = (typeof LEAD_LOCATIONS)[number];

/** Bump when the consent text below changes, so each entry records which text was accepted. */
export const CONSENT_VERSION = "2026-12";

export const CONSENT_TEXT =
  "Autorizo a Fernanda Lima a usar meus dados apenas para me avisar quando abrir um horário para terapia.";

export type LeadInput = {
  name: string;
  whatsapp: string;
  email: string;
  periods: LeadPeriod[];
  location: LeadLocation | "";
  consent: boolean;
  /** Honeypot: real people never see or fill this. */
  website?: string;
  /** ms the form was open before sending (bots send instantly). */
  elapsed?: number;
  path?: string;
  utmSource?: string;
  utmCampaign?: string;
};

export type LeadField = "name" | "whatsapp" | "email" | "location" | "consent";

/** Keeps digits only; accepts BR numbers with or without +55, and international ones. */
export function normalizeWhatsapp(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  // BR number typed without country code: DDD (2) + 8/9 digits.
  if ((digits.length === 10 || digits.length === 11) && !raw.trim().startsWith("+")) digits = `55${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateLead(input: Partial<LeadInput>) {
  const errors: Partial<Record<LeadField, string>> = {};
  const name = (input.name ?? "").replace(/\s+/g, " ").trim();
  if (!name) errors.name = "Conte como posso te chamar.";
  else if (name.length > 60) errors.name = "Use até 60 caracteres.";

  const whatsapp = normalizeWhatsapp(input.whatsapp ?? "");
  if (!whatsapp) errors.whatsapp = "Confira o número, com DDD (e código do país, se for de fora).";

  const rawEmail = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const email = rawEmail || null;
  if (email && (email.length > 120 || !EMAIL_RE.test(email))) errors.email = "Confira o e-mail (ou deixe em branco).";

  const location = LEAD_LOCATIONS.includes(input.location as LeadLocation) ? (input.location as LeadLocation) : null;
  if (!location) errors.location = "Conte se você mora no Brasil ou fora.";

  const periods = Array.isArray(input.periods)
    ? LEAD_PERIODS.filter((p) => (input.periods as unknown[]).includes(p))
    : [];

  if (!input.consent) errors.consent = "Preciso da sua autorização para te avisar.";
  return { errors, name, whatsapp, email, location, periods };
}
