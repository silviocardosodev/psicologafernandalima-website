import { getAdmin } from "@/lib/admin/auth";
import { getLeads } from "@/lib/admin/data";

export const dynamic = "force-dynamic";

const cell = (v: string | null) => {
  const s = (v ?? "").replace(/"/g, '""');
  // Neutralize spreadsheet formulas (CSV injection).
  return `"${/^[=+\-@]/.test(s) ? `'${s}` : s}"`;
};

export async function GET() {
  if (!(await getAdmin())) return new Response("Não autorizado", { status: 401 });
  const leads = (await getLeads()) ?? [];
  const STATUS: Record<string, string> = { novo: "Na fila", contatado: "Já chamei", arquivado: "Saiu da lista" };
  const header = ["Entrou em", "Nome", "WhatsApp", "E-mail", "Períodos", "Mora", "Situação", "Página", "Origem", "Consentimento em", "Versão do termo"];
  const rows = [...leads]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((l) =>
      [
        l.created_at,
        l.name,
        l.whatsapp,
        l.email,
        l.periods?.length ? l.periods.join(", ") : l.best_time,
        l.location,
        STATUS[l.status] ?? l.status,
        l.source_path,
        l.utm_source,
        l.consent_at,
        l.consent_version,
      ]
        .map(cell)
        .join(";"),
    );
  const csv = `﻿${header.map(cell).join(";")}\n${rows.join("\n")}\n`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="lista-de-espera-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
