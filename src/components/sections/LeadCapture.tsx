"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, Loader2, ListPlus } from "lucide-react";

import { Button } from "@/components/ui/Button";
import {
  CONSENT_TEXT,
  LEAD_LOCATIONS,
  LEAD_PERIODS,
  validateLead,
  type LeadField,
  type LeadLocation,
  type LeadPeriod,
} from "@/lib/leads";
import { trackConversion } from "@/lib/tracker";
import { cn } from "@/lib/utils";

type Errors = Partial<Record<LeadField, string>>;

const ease = [0.22, 1, 0.36, 1] as const;

const inputClass =
  "mt-1.5 h-12 w-full rounded-2xl border border-line-control bg-white px-4 text-[16px] text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-ink-muted hover:border-line-hover focus:border-primary focus:shadow-focus focus:outline-none aria-[invalid=true]:border-danger";

const chipClass = (on: boolean, invalid = false) =>
  cn(
    "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors duration-150 peer-focus-visible:shadow-focus",
    on
      ? "border-primary bg-primary text-white"
      : invalid
        ? "border-danger bg-white text-ink-soft hover:bg-tint-mist"
        : "border-line-control bg-white text-ink-soft hover:border-line-hover hover:bg-tint-mist",
  );

/**
 * Waitlist: name, WhatsApp, optional e-mail, possible periods and Brazil/abroad.
 * Asks nothing about why — no reasons, no symptoms — and records explicit consent.
 */
export function LeadCapture() {
  const reduce = useReducedMotion();
  const uid = useId();
  const panelId = `${uid}-painel`;
  const openedAt = useRef(0);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const locationRef = useRef<HTMLInputElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [periods, setPeriods] = useState<LeadPeriod[]>([]);
  const [place, setPlace] = useState<LeadLocation | "">("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [serverMessage, setServerMessage] = useState("");

  const clear = (field: keyof Errors) => setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const { errors: found } = validateLead({ name, whatsapp, email, location: place, consent });
    setErrors(found);
    if (found.name) return nameRef.current?.focus();
    if (found.whatsapp) return phoneRef.current?.focus();
    if (found.email) return emailRef.current?.focus();
    if (found.location) return locationRef.current?.focus();
    if (found.consent) return consentRef.current?.focus();

    setStatus("sending");
    setServerMessage("");
    try {
      const params = new URLSearchParams(location.search);
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          whatsapp,
          email,
          periods,
          location: place,
          consent,
          website,
          elapsed: Date.now() - openedAt.current,
          path: location.pathname,
          utmSource: params.get("utm_source") ?? undefined,
          utmCampaign: params.get("utm_campaign") ?? undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; errors?: Errors };
      if (res.ok && data.ok) {
        setStatus("sent");
        trackConversion("contato_enviado");
        return;
      }
      if (data.errors) setErrors(data.errors);
      setServerMessage(data.message ?? "Não consegui enviar agora. Tente de novo ou fale pelo WhatsApp.");
      setStatus("error");
    } catch {
      setServerMessage("Sem conexão no momento. Tente de novo ou fale pelo WhatsApp.");
      setStatus("error");
    }
  }

  const err = (field: keyof Errors) =>
    errors[field] ? (
      <p id={`${uid}-${field}-erro`} className="mt-1.5 text-sm text-danger">
        {errors[field]}
      </p>
    ) : null;

  return (
    <div className="mt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (!open && !openedAt.current) openedAt.current = Date.now();
          setOpen(!open);
        }}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium text-primary underline-offset-4 transition-colors hover:bg-white/70 hover:text-primary-hover hover:underline focus-visible:shadow-focus"
      >
        Agenda cheia? Entre na lista de espera
        <m.span aria-hidden animate={{ rotate: open ? 180 : 0 }} className="grid place-items-center">
          <ChevronDown className="size-4" />
        </m.span>
      </button>

      <div id={panelId}>
        <AnimatePresence initial={false}>
          {open && (
            <m.div
              key="lead"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={reduce ? { duration: 0 } : { duration: 0.4, ease }}
              className="overflow-hidden"
            >
              <div className="mx-auto mt-6 max-w-xl rounded-3xl bg-white p-5 text-left shadow-[0_12px_40px_rgb(49_46_129/8%)] sm:p-8">
                {status === "sent" ? (
                  <div role="status" className="flex flex-col items-center py-4 text-center">
                    <span className="grid size-12 place-items-center rounded-full bg-primary-100 text-primary">
                      <Check aria-hidden className="size-6" strokeWidth={2.5} />
                    </span>
                    <p className="mt-4 text-xl font-semibold tracking-[-0.015em] text-ink">Você está na lista de espera</p>
                    <p className="mt-1.5 max-w-sm text-[15px] leading-relaxed text-balance text-ink-soft">
                      Assim que abrir um horário que combine com você, te aviso pelo WhatsApp. Até breve!
                    </p>
                  </div>
                ) : (
                  <form noValidate onSubmit={submit}>
                    <p className="text-[15px] leading-relaxed text-ink-soft">
                      Quando abrir um horário, aviso por ordem de chegada. Não precisa contar nada sobre você agora.
                    </p>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor={`${uid}-nome`} className="text-sm font-medium text-ink">
                          Como posso te chamar?
                        </label>
                        <input
                          ref={nameRef}
                          id={`${uid}-nome`}
                          name="name"
                          autoComplete="given-name"
                          maxLength={60}
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            clear("name");
                          }}
                          aria-invalid={Boolean(errors.name)}
                          aria-describedby={errors.name ? `${uid}-name-erro` : undefined}
                          className={inputClass}
                        />
                        {err("name")}
                      </div>
                      <div>
                        <label htmlFor={`${uid}-whats`} className="text-sm font-medium text-ink">
                          WhatsApp com DDD
                        </label>
                        <input
                          ref={phoneRef}
                          id={`${uid}-whats`}
                          name="whatsapp"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          placeholder="(11) 91234-5678"
                          maxLength={22}
                          value={whatsapp}
                          onChange={(e) => {
                            setWhatsapp(e.target.value);
                            clear("whatsapp");
                          }}
                          aria-invalid={Boolean(errors.whatsapp)}
                          aria-describedby={errors.whatsapp ? `${uid}-whatsapp-erro` : undefined}
                          className={inputClass}
                        />
                        {err("whatsapp")}
                      </div>
                    </div>

                    <div className="mt-4">
                      <label htmlFor={`${uid}-email`} className="text-sm font-medium text-ink">
                        E-mail <span className="font-normal text-ink-muted">(opcional)</span>
                      </label>
                      <input
                        ref={emailRef}
                        id={`${uid}-email`}
                        name="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        maxLength={120}
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clear("email");
                        }}
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? `${uid}-email-erro` : undefined}
                        className={inputClass}
                      />
                      {err("email")}
                    </div>

                    <fieldset
                      className="mt-5"
                      aria-invalid={Boolean(errors.location)}
                      aria-describedby={errors.location ? `${uid}-location-erro` : undefined}
                    >
                      <legend className="text-sm font-medium text-ink">Onde você mora?</legend>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {LEAD_LOCATIONS.map((l, i) => (
                          <label key={l} className="relative">
                            <input
                              ref={i === 0 ? locationRef : undefined}
                              type="radio"
                              name={`${uid}-local`}
                              value={l}
                              checked={place === l}
                              onChange={() => {
                                setPlace(l);
                                clear("location");
                              }}
                              className="peer sr-only"
                            />
                            <span className={chipClass(place === l, Boolean(errors.location))}>
                              {l === "Brasil" ? "No Brasil" : "Fora do Brasil"}
                            </span>
                          </label>
                        ))}
                      </div>
                      {err("location")}
                    </fieldset>

                    <fieldset className="mt-5">
                      <legend className="text-sm font-medium text-ink">
                        Em que períodos você poderia?{" "}
                        <span className="font-normal text-ink-muted">(opcional, marque quantos quiser)</span>
                      </legend>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {LEAD_PERIODS.map((p) => {
                          const on = periods.includes(p);
                          return (
                            <label key={p} className="relative">
                              <input
                                type="checkbox"
                                name={`${uid}-periodos`}
                                value={p}
                                checked={on}
                                onChange={() => setPeriods((prev) => (on ? prev.filter((x) => x !== p) : [...prev, p]))}
                                className="peer sr-only"
                              />
                              <span className={chipClass(on)}>
                                {on && <Check aria-hidden className="size-3.5" strokeWidth={2.75} />}
                                {p}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>

                    {/* Honeypot: hidden from people and screen readers. */}
                    <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
                      <label>
                        Site
                        <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                      </label>
                    </div>

                    <div className="mt-5">
                      <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-ink-soft">
                        <input
                          ref={consentRef}
                          type="checkbox"
                          checked={consent}
                          onChange={(e) => {
                            setConsent(e.target.checked);
                            clear("consent");
                          }}
                          aria-invalid={Boolean(errors.consent)}
                          aria-describedby={errors.consent ? `${uid}-consent-erro` : undefined}
                          className="mt-0.5 size-5 shrink-0 cursor-pointer rounded accent-primary"
                        />
                        <span>
                          {CONSENT_TEXT} Posso pedir para sair da lista quando quiser.{" "}
                          <Link href="/privacidade" className="font-medium text-primary underline underline-offset-4">
                            Privacidade
                          </Link>
                        </span>
                      </label>
                      {err("consent")}
                    </div>

                    {serverMessage && (
                      <p role="alert" className="mt-4 rounded-2xl bg-danger-bg px-4 py-3 text-sm text-danger">
                        {serverMessage}
                      </p>
                    )}

                    <Button type="submit" variant="primary" data-track="entrar na lista de espera" disabled={status === "sending"} className="mt-6 w-full sm:w-auto">
                      {status === "sending" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ListPlus aria-hidden className="size-4" />}
                      {status === "sending" ? "Enviando…" : "Entrar na lista de espera"}
                    </Button>
                  </form>
                )}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
