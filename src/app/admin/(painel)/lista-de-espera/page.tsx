import type { Metadata } from "next";
import Link from "next/link";
import { Download, Mail, Trash2 } from "lucide-react";

import { removeLead, updateLeadStatus } from "@/app/admin/actions";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { Card, PageTitle, SetupNotice } from "@/components/admin/ui";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { getLeads, type Lead, type LeadStatus } from "@/lib/admin/data";
import { pageLabel } from "@/lib/admin/labels";
import { LEAD_LOCATIONS, LEAD_PERIODS } from "@/lib/leads";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Lista de espera" };

const BASE = "/admin/lista-de-espera";

type Tab = LeadStatus | "todos";

const TABS: { key: Tab; label: string }[] = [
  { key: "novo", label: "Na fila" },
  { key: "contatado", label: "Já chamei" },
  { key: "arquivado", label: "Saíram da lista" },
  { key: "todos", label: "Todos" },
];

const STATUS_LABEL: Record<LeadStatus, string> = { novo: "Na fila", contatado: "Já chamei", arquivado: "Saiu da lista" };

const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function formatPhone(d: string) {
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) {
    const ddd = d.slice(2, 4);
    const rest = d.slice(4);
    return `(${ddd}) ${rest.slice(0, rest.length - 4)}-${rest.slice(-4)}`;
  }
  return `+${d}`;
}

function waitingFor(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return "entrou hoje";
  if (days === 1) return "há 1 dia na fila";
  if (days < 60) return `há ${days} dias na fila`;
  return `há ${Math.floor(days / 30)} meses na fila`;
}

function listPt(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

/** Periods the person can attend. Empty = any. Old "call me back" entries only have best_time. */
function periodsOf(lead: Lead): string[] {
  if (lead.periods?.length) return lead.periods;
  if (lead.best_time && lead.best_time !== "Flexível") return [lead.best_time];
  return [];
}

function periodText(lead: Lead) {
  const p = periodsOf(lead);
  return p.length === 0 || p.length === LEAD_PERIODS.length ? "qualquer período" : listPt(p.map((x) => x.toLowerCase()));
}

function replyLink(lead: Lead) {
  const first = lead.name.split(" ")[0];
  const text = `Olá, ${first}! Aqui é a Fernanda Lima, psicóloga. Você entrou na minha lista de espera pelo site e abriu um horário para começarmos. Ainda tem interesse?`;
  return `https://wa.me/${lead.whatsapp}?text=${encodeURIComponent(text)}`;
}

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function WaitlistPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const tabParam = one(params.status) ?? "novo";
  const tab: Tab = TABS.some((t) => t.key === tabParam) ? (tabParam as Tab) : "novo";
  const periodParam = one(params.periodo);
  const period = LEAD_PERIODS.find((p) => p === periodParam);
  const locationParam = one(params.local);
  const location = LEAD_LOCATIONS.find((l) => l === locationParam);

  const leads = await getLeads();

  if (!leads) {
    return (
      <div className="space-y-6">
        <PageTitle title="Lista de espera" />
        <SetupNotice />
      </div>
    );
  }

  // Queue order = arrival order, for everyone still waiting (before any filter).
  const queue = leads.filter((l) => l.status === "novo").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const position = new Map(queue.map((l, i) => [l.id, i + 1]));

  const matches = (l: Lead) => {
    if (location && l.location !== location) return false;
    if (period) {
      const p = periodsOf(l);
      if (p.length && !p.includes(period)) return false;
    }
    return true;
  };

  const filtered = leads.filter(matches);
  const counts = { novo: 0, contatado: 0, arquivado: 0, todos: filtered.length } as Record<Tab, number>;
  filtered.forEach((l) => (counts[l.status] += 1));
  const shown = (tab === "novo" ? queue.filter(matches) : tab === "todos" ? filtered : filtered.filter((l) => l.status === tab));

  const href = (next: { status?: Tab; periodo?: string | null; local?: string | null }) => {
    const q = new URLSearchParams();
    q.set("status", next.status ?? tab);
    const p = next.periodo === undefined ? period : next.periodo;
    const l = next.local === undefined ? location : next.local;
    if (p) q.set("periodo", p);
    if (l) q.set("local", l);
    return `${BASE}?${q}`;
  };

  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 items-center rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
      active ? "border-primary-200 bg-primary-100 text-primary-deep" : "border-line bg-white text-ink-soft hover:border-line-hover hover:text-ink",
    );

  return (
    <div className="space-y-6">
      <PageTitle
        title="Lista de espera"
        description="Quem quer começar a terapia quando abrir um horário. A fila segue a ordem de chegada."
      >
        <a
          href={`${BASE}/exportar`}
          className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-full border border-line bg-white px-4 text-sm font-medium whitespace-nowrap text-ink-soft hover:border-line-hover hover:text-ink"
        >
          <Download aria-hidden className="size-4" />
          Exportar CSV
        </a>
      </PageTitle>

      <div className="space-y-3">
        <nav aria-label="Filtrar por situação" className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={href({ status: t.key })}
              aria-current={t.key === tab ? "true" : undefined}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                t.key === tab ? "border-primary bg-primary text-white" : "border-line bg-white text-ink-soft hover:border-line-hover hover:text-ink",
              )}
            >
              {t.label}
              <span className={cn("tabular-nums", t.key === tab ? "text-white/80" : "text-ink-muted")}>{counts[t.key]}</span>
            </Link>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <nav aria-label="Filtrar por período" className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[13px] text-ink-muted">Abriu horário de</span>
            <Link href={href({ periodo: null })} aria-current={!period ? "true" : undefined} className={chip(!period)}>
              Qualquer
            </Link>
            {LEAD_PERIODS.map((p) => (
              <Link key={p} href={href({ periodo: p })} aria-current={period === p ? "true" : undefined} className={chip(period === p)}>
                {p.toLowerCase()}
              </Link>
            ))}
          </nav>
          <nav aria-label="Filtrar por local" className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[13px] text-ink-muted">Mora</span>
            <Link href={href({ local: null })} aria-current={!location ? "true" : undefined} className={chip(!location)}>
              Todos
            </Link>
            {LEAD_LOCATIONS.map((l) => (
              <Link key={l} href={href({ local: l })} aria-current={location === l ? "true" : undefined} className={chip(location === l)}>
                {l === "Brasil" ? "no Brasil" : "fora"}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      {shown.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-[15px] text-ink-soft">
            {period || location ? "Ninguém com esse filtro." : tab === "novo" ? "Ninguém na fila agora." : "Nada por aqui."}
          </p>
        </Card>
      ) : (
        <ol className="space-y-3">
          {shown.map((lead) => {
            const pos = position.get(lead.id);
            return (
              <li key={lead.id} className="rounded-3xl border border-line-soft bg-white p-5 shadow-[0_1px_2px_rgb(23_27_44/4%)]">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex min-w-0 gap-4">
                    {pos && (
                      <span
                        className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-100 text-[15px] font-semibold text-primary-deep tabular-nums"
                        title={`${pos}º na fila`}
                      >
                        {pos}
                        <span className="sr-only">º na fila</span>
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[17px] font-semibold text-ink">{lead.name}</p>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-medium",
                            lead.status === "novo" && "bg-primary-100 text-primary-deep",
                            lead.status === "contatado" && "bg-success-bg text-success",
                            lead.status === "arquivado" && "bg-surface-hover text-ink-muted",
                          )}
                        >
                          {STATUS_LABEL[lead.status]}
                        </span>
                        {lead.location === "Exterior" && (
                          <span className="rounded-full bg-tint-mist px-2.5 py-0.5 text-xs font-medium text-ink-soft">Fora do Brasil</span>
                        )}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-ink">
                        <span className="tabular-nums">{formatPhone(lead.whatsapp)}</span>
                        {lead.email && (
                          <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1 break-all text-primary hover:underline">
                            <Mail aria-hidden className="size-3.5 shrink-0" />
                            {lead.email}
                          </a>
                        )}
                      </p>
                      <p className="mt-1 text-[13px] text-ink-muted">
                        Pode {periodText(lead)}
                        {lead.status === "novo" ? ` · ${waitingFor(lead.created_at)}` : ` · entrou em ${dateFmt.format(new Date(lead.created_at))}`}
                        {lead.source_path && ` · veio de ${pageLabel(lead.source_path)}`}
                        {lead.utm_source && ` (${lead.utm_source})`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={replyLink(lead)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-whatsapp px-4 text-sm font-medium text-white hover:bg-whatsapp-hover"
                    >
                      <WhatsAppIcon className="size-4" />
                      Avisar da vaga
                      <span className="sr-only"> para {lead.name} no WhatsApp (abre em nova aba)</span>
                    </a>
                    {lead.status !== "contatado" && (
                      <form action={updateLeadStatus}>
                        <input type="hidden" name="id" value={lead.id} />
                        <input type="hidden" name="status" value="contatado" />
                        <button type="submit" className="h-10 rounded-full border border-line px-4 text-sm font-medium text-ink-soft hover:border-line-hover hover:text-ink">
                          Marcar como chamada
                        </button>
                      </form>
                    )}
                    {lead.status !== "arquivado" ? (
                      <form action={updateLeadStatus}>
                        <input type="hidden" name="id" value={lead.id} />
                        <input type="hidden" name="status" value="arquivado" />
                        <button type="submit" className="h-10 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-tint-mist hover:text-ink">
                          Tirar da lista
                        </button>
                      </form>
                    ) : (
                      <form action={updateLeadStatus}>
                        <input type="hidden" name="id" value={lead.id} />
                        <input type="hidden" name="status" value="novo" />
                        <button type="submit" className="h-10 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-tint-mist hover:text-ink">
                          Voltar para a fila
                        </button>
                      </form>
                    )}
                    <form action={removeLead}>
                      <input type="hidden" name="id" value={lead.id} />
                      <ConfirmButton
                        message={`Apagar ${lead.name} da lista de vez? Isso não pode ser desfeito.`}
                        className="grid size-10 place-items-center rounded-full text-ink-muted hover:bg-danger-bg hover:text-danger"
                      >
                        <Trash2 aria-hidden className="size-4" />
                        <span className="sr-only">Apagar {lead.name}</span>
                      </ConfirmButton>
                    </form>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className="text-[13px] leading-relaxed text-ink-muted">
        LGPD: use estes dados só para avisar a pessoa sobre a vaga. Se ela pedir, apague. Quem sai da lista é apagado
        sozinho 6 meses depois (se a limpeza automática estiver ativa, veja docs/ADMIN.md). “Voltar para a fila” mantém
        o lugar original, pela data de entrada.
      </p>
    </div>
  );
}
