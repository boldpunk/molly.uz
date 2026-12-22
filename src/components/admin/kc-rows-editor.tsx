"use client";

import { useState } from "react";
import { uploadProductImage } from "@/lib/upload-actions";
import { PlusIcon } from "./icons";

export type KcCell = string | number | boolean | null;
export type KcRow = Record<string, KcCell>;

export interface KcColumn {
  key: string;
  label: string;
  type: "text" | "number" | "checkbox" | "color" | "select" | "image" | "textarea";
  options?: { value: string; label: string }[];
  /** Editable only on rows added in this session (codes other data refers to). */
  createOnly?: boolean;
  placeholder?: string;
  /** Grid columns the field spans (out of 6) on wide screens. */
  span?: 1 | 2 | 3 | 6;
  hint?: string;
}

/**
 * Edits a list of catalog rows as cards and posts them as JSON in one hidden
 * field. Rows are never deleted here: catalog entries other projects refer to
 * are switched off with "Активен" instead (§9 "активность позиций").
 */
export function KcRowsEditor({
  name,
  columns,
  initialRows,
  newRow,
  addLabel = "Добавить",
  titleKey,
}: {
  name: string;
  columns: KcColumn[];
  initialRows: KcRow[];
  newRow?: KcRow;
  addLabel?: string;
  titleKey?: string;
}) {
  const [rows, setRows] = useState<(KcRow & { __new?: boolean })[]>(initialRows);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const update = (i: number, key: string, value: KcCell) =>
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, [key]: value } : r)));

  async function upload(i: number, key: string, file: File) {
    setUploading(`${i}:${key}`);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await uploadProductImage(fd);
      if ("url" in res) update(i, key, res.url);
      else setError(res.error);
    } finally {
      setUploading(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <input type="hidden" name={name} value={JSON.stringify(rows.map(({ __new, ...r }) => ({ ...r, isNew: !!__new })))} />
      {rows.map((row, i) => (
        <details key={i} open={!!row.__new} className="group rounded-xl border border-navy/10 bg-white">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-sm">
            {"hex" in row && typeof row.hex === "string" && (
              <span className="h-5 w-5 shrink-0 rounded-full border border-navy/15" style={{ background: row.hex }} />
            )}
            <span className="min-w-0 font-medium leading-snug text-navy">{String(row[titleKey ?? "name"] || "Новая позиция")}</span>
            {"code" in row && <span className="font-mono text-xs text-navy/65">{String(row.code ?? "")}</span>}
            {row.approved === false && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">не утверждено</span>}
            {row.active === false && <span className="rounded-full bg-navy/5 px-2 py-0.5 text-xs text-navy/65">скрыто</span>}
            <span className="ml-auto text-xs font-semibold text-navy/65 group-open:hidden">Изменить</span>
          </summary>
          <div className="grid grid-cols-1 gap-3 border-t border-navy/5 p-4 sm:grid-cols-2 lg:grid-cols-6">
            {columns.map((c) => {
              const disabled = c.createOnly && !row.__new;
              const v = row[c.key];
              const span = { 1: "", 2: "lg:col-span-2", 3: "lg:col-span-3", 6: "sm:col-span-2 lg:col-span-6" }[c.span ?? 2];
              return (
                <label key={c.key} className={`flex flex-col gap-1 text-xs text-navy/65 ${span}`}>
                  <span>{c.label}</span>
                  {c.type === "checkbox" ? (
                    <input type="checkbox" checked={!!v} onChange={(e) => update(i, c.key, e.target.checked)} className="h-5 w-5" />
                  ) : c.type === "select" ? (
                    <select value={String(v ?? "")} disabled={disabled} onChange={(e) => update(i, c.key, e.target.value)} className="input">
                      {c.options?.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  ) : c.type === "textarea" ? (
                    <textarea value={String(v ?? "")} onChange={(e) => update(i, c.key, e.target.value)} rows={2} className="input" placeholder={c.placeholder} />
                  ) : c.type === "color" ? (
                    <span className="flex items-center gap-2">
                      <input type="color" value={/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : "#ffffff"} onChange={(e) => update(i, c.key, e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-navy/15" />
                      <input value={String(v ?? "")} onChange={(e) => update(i, c.key, e.target.value)} className="input w-28 font-mono text-xs" />
                    </span>
                  ) : c.type === "image" ? (
                    <span className="flex items-center gap-3">
                      {v ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={String(v)} alt="" className="h-14 w-14 rounded-lg border border-navy/10 object-cover" />
                      ) : (
                        <span className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-navy/15 text-xs text-navy/65">схема</span>
                      )}
                      <span className="flex flex-col gap-1">
                        <span className="w-fit cursor-pointer rounded-full border border-navy/15 px-3 py-1 text-navy hover:bg-navy/5">
                          {uploading === `${i}:${c.key}` ? "Загружаем…" : v ? "Заменить" : "Загрузить"}
                          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={(e) => e.target.files?.[0] && upload(i, c.key, e.target.files[0])} />
                        </span>
                        {v ? (
                          <button type="button" onClick={() => update(i, c.key, null)} className="w-fit text-navy/65 hover:text-red-600">Убрать</button>
                        ) : null}
                      </span>
                    </span>
                  ) : (
                    <input
                      type={c.type === "number" ? "number" : "text"}
                      value={v == null ? "" : String(v)}
                      disabled={disabled}
                      placeholder={c.placeholder}
                      onChange={(e) => update(i, c.key, c.type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value)}
                      className={`input ${disabled ? "bg-navy/[0.03] text-navy/65" : ""}`}
                    />
                  )}
                  {c.hint && <span className="text-xs text-navy/65">{c.hint}</span>}
                </label>
              );
            })}
          </div>
        </details>
      ))}
      {error && <p className="text-xs text-red-600">{error}</p>}
      {newRow && (
        <button
          type="button"
          onClick={() => setRows((prev) => [...prev, { ...newRow, __new: true }])}
          className="flex w-fit items-center gap-1.5 rounded-full border border-navy/15 px-4 py-2 text-xs font-medium text-navy transition hover:bg-navy/5"
        >
          <PlusIcon />
          {addLabel}
        </button>
      )}
    </div>
  );
}
