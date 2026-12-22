"use client";

import Link from "next/link";
import { useState } from "react";
import { PhoneInput } from "@/components/phone-input";
import { reachGoal } from "@/components/yandex-metrika";
import { submitKitchenLead } from "@/lib/kitchen/project-actions";
import type { KitchenConfig } from "@/lib/kitchen/types";
import { Segmented } from "./ui";

/** The lead form behind «Отправить на просчёт» (§4 step 14). */
export function LeadForm({ cfg, token, onDone, hasConflicts }: { cfg: KitchenConfig; token: string | null; onDone: (r: { number: string; token: string }) => void; hasConflicts: boolean }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [contact, setContact] = useState<"call" | "telegram" | "whatsapp">("call");
  const [comment, setComment] = useState("");
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await submitKitchenLead({ config: cfg, token, name, phone, contactMethod: contact, comment, consent, trap });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    reachGoal("kitchen_constructor_lead");
    onDone(res);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {hasConflicts && (
        <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          В проекте есть конфликты. Его всё равно можно отправить: специалист Molly Home проверит раскладку и предложит, как её исправить.
        </p>
      )}
      <label className="flex flex-col gap-1 text-xs text-navy/70">
        Имя
        <input className="input h-11 text-base" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-navy/70">
        Телефон
        <PhoneInput value={phone} onChange={setPhone} />
      </label>
      <div className="flex flex-col gap-1 text-xs text-navy/70">
        Как с вами связаться
        <Segmented value={contact} onChange={setContact} options={[{ value: "call", label: "Звонок" }, { value: "telegram", label: "Telegram" }, { value: "whatsapp", label: "WhatsApp" }]} />
      </div>
      <label className="flex flex-col gap-1 text-xs text-navy/70">
        Комментарий
        <textarea className="input text-sm" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
      </label>
      <input type="text" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} className="hidden" aria-hidden />
      <label className="flex items-start gap-2 text-xs text-navy/70">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
        <span>
          Согласен на обработку персональных данных по{" "}
          <Link href="/privacy" target="_blank" className="underline">
            политике конфиденциальности
          </Link>
        </span>
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy || !consent} className="min-h-12 rounded-full bg-navy px-6 text-sm font-semibold text-white transition hover:bg-navy/90 disabled:opacity-50">
        {busy ? "Отправляем…" : "Отправить на просчёт"}
      </button>
    </form>
  );
}
