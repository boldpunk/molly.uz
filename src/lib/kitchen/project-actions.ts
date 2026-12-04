"use server";

import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { kcEstimates, kcLeads, kcProjects, proposalCounters, requestItems, requests } from "@/db/schema";
import { guardRequestSubmission } from "@/lib/request-guard";
import { postNewOrderCard } from "@/lib/order-bot";
import { SITE_URL } from "@/lib/site";
import { CONSENT_VERSION, formatSum } from "./labels";
import { ConfigError } from "./parse-config";
import { addRevision, projectByToken, readConfig, serverAnalysis } from "./projects";

const saves = new Map<string, number[]>();

async function allowSave(): Promise<boolean> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "unknown").split(",")[0].trim();
  const now = Date.now();
  const recent = (saves.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 30) return false;
  recent.push(now);
  saves.set(ip, recent);
  if (saves.size > 5000) saves.clear();
  return true;
}

export type SaveResult = { ok: true; token: string } | { ok: false; error: string };

/** «Получить ссылку на проект»: keeps a server copy the client can reopen anywhere. */
export async function saveKitchenDraft(raw: unknown, token: string | null): Promise<SaveResult> {
  try {
    if (!(await allowSave())) return { ok: false, error: "Слишком много сохранений подряд, попробуйте позже." };
    const cfg = readConfig(raw);
    const { analysis } = await serverAnalysis(cfg);
    let project = await projectByToken(token);
    // A sent project is the manager's now: further client changes start a new one.
    if (project && project.status !== "draft") project = null;
    if (!project) {
      const accessToken = randomBytes(18).toString("base64url");
      [project] = await db.insert(kcProjects).values({ accessToken, status: "draft" }).returning();
    }
    await addRevision(project.id, cfg, analysis.issues, { kind: "client", reason: "Черновик клиента" });
    return { ok: true, token: project.accessToken };
  } catch (err) {
    if (err instanceof ConfigError) return { ok: false, error: `Не удалось сохранить: ${err.message}` };
    console.error("saveKitchenDraft failed", err);
    return { ok: false, error: "Не удалось сохранить проект. Попробуйте ещё раз." };
  }
}

async function nextProjectNumber() {
  const year = new Date().getFullYear();
  const [row] = await db
    .insert(proposalCounters)
    .values({ scope: `kc-${year}`, seq: 1 })
    .onConflictDoUpdate({ target: proposalCounters.scope, set: { seq: sql`${proposalCounters.seq} + 1` } })
    .returning({ seq: proposalCounters.seq });
  return `KC-${year}-${String(row.seq).padStart(4, "0")}`;
}

export interface LeadInput {
  config: unknown;
  token: string | null;
  name: string;
  phone: string;
  contactMethod: "call" | "telegram" | "whatsapp";
  comment: string;
  consent: boolean;
  trap?: string;
}

export type LeadResult = { ok: true; number: string; token: string } | { ok: false; error: string };

const CONTACT_LABELS = { call: "Звонок", telegram: "Telegram", whatsapp: "WhatsApp" } as const;

/**
 * «Отправить на просчёт» (§4 step 14): creates the project and the lead,
 * gives it a number and hands the manager a link — through the same request
 * pipeline and Telegram card as every other request on the site.
 */
export async function submitKitchenLead(input: LeadInput): Promise<LeadResult> {
  try {
    if (!input.consent) return { ok: false, error: "Нужно согласие на обработку персональных данных." };
    if (!["call", "telegram", "whatsapp"].includes(input.contactMethod)) return { ok: false, error: "Выберите способ связи." };
    const cfg = readConfig(input.config);
    const { analysis, rules } = await serverAnalysis(cfg);
    const est = analysis.estimate;
    const blocking = analysis.issues.filter((i) => i.severity === "error");

    const checked = await guardRequestSubmission({ name: input.name, phone: input.phone, notes: input.comment, items: [], trap: input.trap });
    if (!checked.ok) return { ok: false, error: checked.error };

    let project = await projectByToken(input.token);
    if (project && project.status !== "draft") project = null;
    if (!project) {
      [project] = await db.insert(kcProjects).values({ accessToken: randomBytes(18).toString("base64url"), status: "draft" }).returning();
    }
    const number = await nextProjectNumber();
    const revisionId = await addRevision(project.id, cfg, analysis.issues, { kind: "client", reason: "Отправлено клиентом" });

    await db.insert(kcEstimates).values({
      revisionId,
      priceVersionId: est.priceVersionId,
      mode: est.mode,
      total: est.total,
      complete: est.complete,
      preliminary: est.preliminary,
      snapshot: est,
      rulesSnapshot: rules,
    });

    const adminLink = `${SITE_URL}/admin/kitchen/projects/${project.id}`;
    const notes = [
      `Конструктор кухни ${number}`,
      `Проект: ${adminLink}`,
      `Предварительно: ${formatSum(est.total)}${est.complete ? "" : " + позиции «уточнит менеджер»"} (${est.mode === "quick" ? "быстрый расчёт" : "точный расчёт"})`,
      blocking.length ? `Конфликтов: ${blocking.length} — нужна проверка конструктора` : "Конфликтов нет",
      `Связь: ${CONTACT_LABELS[input.contactMethod]}`,
      checked.notes ? `Комментарий: ${checked.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const [request] = await db
      .insert(requests)
      .values({
        customerName: checked.name,
        customerPhone: checked.phone,
        notes,
        source: "Конструктор кухни",
        orderNumber: number,
        statusHistory: [{ status: "new_order", changedAt: new Date().toISOString() }],
      })
      .returning({ id: requests.id });
    await db.insert(requestItems).values({
      requestId: request.id,
      productName: `Кухня из конструктора, ${cfg.walls.map((w) => `${w.id} ${w.length}`).join(" / ")} мм`,
      categorySlug: "kuhonnaya-mebel",
      productSlug: "kitchen-constructor",
      estimate: est.total || null,
    });

    await db
      .update(kcProjects)
      .set({ number, status: blocking.length ? "constructor_review" : "new", clientRevisionId: revisionId, requestId: request.id, updatedAt: new Date() })
      .where(and(eq(kcProjects.id, project.id)));
    await db.insert(kcLeads).values({
      projectId: project.id,
      requestId: request.id,
      name: checked.name,
      phone: checked.phone,
      contactMethod: input.contactMethod,
      comment: checked.notes,
      consentAt: new Date(),
      consentVersion: CONSENT_VERSION,
      cta: "send_for_quote",
    });

    try {
      await postNewOrderCard(request.id);
    } catch (err) {
      console.error("Telegram order card post failed", err);
    }
    return { ok: true, number, token: project.accessToken };
  } catch (err) {
    if (err instanceof ConfigError) return { ok: false, error: `Проверьте проект: ${err.message}` };
    console.error("submitKitchenLead failed", err);
    return { ok: false, error: "Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам." };
  }
}
