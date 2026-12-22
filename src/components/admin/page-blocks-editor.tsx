"use client";

import Image from "next/image";
import { Grip } from "@/components/icons/ui";
import { useRef, useState } from "react";
import { PlusIcon, TrashIcon } from "./icons";
import { uploadPageImage } from "@/lib/upload-actions";
import { isLocalUpload } from "@/lib/image-src";
import { USP_ICON_OPTIONS, UspIcon } from "@/components/usp-icons";
import type { PageBlock } from "@/db/schema";

type EditableBlock = Exclude<
  PageBlock,
  { type: "contact_info" } | { type: "instagram_strip" }
>;
type AddableBlockType = EditableBlock["type"];

const BLOCK_LABELS: Record<AddableBlockType, string> = {
  heading: "Заголовок",
  paragraph: "Абзац",
  image: "Изображение",
  stat_list: "Список показателей",
  cta: "Кнопка (CTA)",
  brand_list: "Список брендов",
  reviews: "Отзывы",
  faq: "Вопросы и ответы",
  founder: "Основатель",
};

function emptyBlock(type: AddableBlockType): EditableBlock {
  switch (type) {
    case "heading":
      return { type, text: "" };
    case "paragraph":
      return { type, text: "" };
    case "image":
      return { type, url: "", alt: "" };
    case "stat_list":
      return { type, items: [] };
    case "cta":
      return { type, label: "", href: "" };
    case "brand_list":
      return { type, items: [] };
    case "reviews":
      return { type, items: [] };
    case "faq":
      return { type, items: [{ question: "", answer: "" }] };
    case "founder":
      return { type, name: "", role: "Основатель", photoUrl: "", text: "" };
  }
}

export function PageBlocksEditor({
  name,
  initialBlocks,
}: {
  name: string;
  initialBlocks: PageBlock[];
}) {
  const [blocks, setBlocks] = useState<EditableBlock[]>(() =>
    initialBlocks.filter(
      (b): b is EditableBlock =>
        b.type !== "contact_info" && b.type !== "instagram_strip"
    )
  );

  function update(i: number, next: EditableBlock) {
    setBlocks((prev) => prev.map((b, idx) => (idx === i ? next : b)));
  }
  function remove(i: number) {
    setBlocks((prev) => prev.filter((_, idx) => idx !== i));
  }
  function move(i: number, dir: -1 | 1) {
    setBlocks((prev) => {
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }
  // Drag a block by its card header to drop it at another position.
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  function drop(target: number) {
    if (dragIndex === null || dragIndex === target) return;
    setBlocks((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function addBlock(type: AddableBlockType) {
    setBlocks((prev) => [...prev, emptyBlock(type)]);
  }

  return (
    <div className="flex flex-col gap-4">
      <input type="hidden" name={name} value={JSON.stringify(blocks)} />

      {blocks.length === 0 ? (
        <p className="rounded-lg border border-dashed border-navy/15 px-3 py-6 text-center text-xs text-navy/65">
          На странице пока нет блоков.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {blocks.map((block, i) => (
            <div
              key={i}
              draggable
              onDragStart={(e) => {
                setDragIndex(i);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOverIndex(i);
              }}
              onDragLeave={() => setOverIndex((o) => (o === i ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                drop(i);
                setDragIndex(null);
                setOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setOverIndex(null);
              }}
              className={`rounded-lg transition ${dragIndex === i ? "opacity-40" : ""} ${
                overIndex === i && dragIndex !== i ? "ring-2 ring-clay ring-offset-2" : ""
              }`}
            >
            <BlockCard
              block={block}
              onChange={(next) => update(i, next)}
              onRemove={() => remove(i)}
              onMoveUp={i > 0 ? () => move(i, -1) : undefined}
              onMoveDown={i < blocks.length - 1 ? () => move(i, 1) : undefined}
            />
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(Object.keys(BLOCK_LABELS) as AddableBlockType[]).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => addBlock(type)}
            className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-3 py-1.5 text-xs font-semibold text-accent-dark transition hover:bg-accent/25"
          >
            <PlusIcon className="h-3 w-3" />
            {BLOCK_LABELS[type]}
          </button>
        ))}
      </div>
    </div>
  );
}

function IconButton({
  onClick,
  disabled,
  label,
  children,
}: {
  onClick?: () => void;
  disabled?: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex h-7 w-7 items-center justify-center rounded-md text-navy/65 transition hover:bg-navy/5 hover:text-navy disabled:pointer-events-none disabled:opacity-25"
    >
      {children}
    </button>
  );
}

function BlockCard({
  block,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
}: {
  block: EditableBlock;
  onChange: (b: EditableBlock) => void;
  onRemove: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  return (
    <div className="rounded-lg border border-navy/10 bg-white p-3">
      <div className="flex items-center justify-between border-b border-navy/5 pb-2">
        <span className="flex cursor-grab items-center gap-2 text-xs font-semibold uppercase tracking-wide text-navy/65 active:cursor-grabbing" title="Перетащите, чтобы переставить">
          <Grip className="h-5 w-5 text-navy/65" />
          {BLOCK_LABELS[block.type]}
        </span>
        <div className="flex items-center gap-0.5">
          <IconButton onClick={onMoveUp} disabled={!onMoveUp} label="Переместить вверх">
            ↑
          </IconButton>
          <IconButton onClick={onMoveDown} disabled={!onMoveDown} label="Переместить вниз">
            ↓
          </IconButton>
          <IconButton onClick={onRemove} label="Удалить блок">
            <TrashIcon className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>
      <div className="mt-3">
        <BlockFields block={block} onChange={onChange} />
      </div>
    </div>
  );
}

function BlockFields({
  block,
  onChange,
}: {
  block: EditableBlock;
  onChange: (b: EditableBlock) => void;
}) {
  switch (block.type) {
    case "heading":
      return (
        <input
          value={block.text}
          onChange={(e) => onChange({ ...block, text: e.target.value })}
          placeholder="Заголовок раздела"
          className="input"
        />
      );
    case "paragraph":
      return (
        <textarea
          value={block.text}
          onChange={(e) => onChange({ ...block, text: e.target.value })}
          rows={4}
          placeholder="Текст абзаца"
          className="input"
        />
      );
    case "image":
      return (
        <BlockImageField
          block={block}
          onChange={(b) => onChange(b as EditableBlock)}
        />
      );
    case "cta":
      return (
        <div className="grid grid-cols-2 gap-2">
          <input
            value={block.label}
            onChange={(e) => onChange({ ...block, label: e.target.value })}
            placeholder="Текст кнопки"
            className="input"
          />
          <input
            value={block.href}
            onChange={(e) => onChange({ ...block, href: e.target.value })}
            placeholder="/catalog/kuhonnaya-mebel"
            className="input font-mono text-xs"
          />
        </div>
      );
    case "stat_list":
      return (
        <StatListFields
          block={block}
          onChange={(b) => onChange(b as EditableBlock)}
        />
      );
    case "faq":
      return <FaqFields block={block} onChange={(b) => onChange(b as EditableBlock)} />;
    case "founder":
      return (
        <div className="flex flex-col gap-2">
          <BlockImageField
            block={{ type: "image", url: block.photoUrl, alt: block.name }}
            onChange={(b) => b.type === "image" && onChange({ ...block, photoUrl: b.url })}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={block.name}
              onChange={(e) => onChange({ ...block, name: e.target.value })}
              placeholder="Имя и фамилия"
              className="input"
            />
            <input
              value={block.role}
              onChange={(e) => onChange({ ...block, role: e.target.value })}
              placeholder="Должность"
              className="input"
            />
          </div>
          <textarea
            value={block.text}
            onChange={(e) => onChange({ ...block, text: e.target.value })}
            rows={5}
            placeholder="О человеке и о том, зачем он создал бренд"
            className="input"
          />
        </div>
      );
    case "brand_list":
      return (
        <BrandListFields
          block={block}
          onChange={(b) => onChange(b as EditableBlock)}
        />
      );
    case "reviews":
      return (
        <ReviewsFields
          block={block}
          onChange={(b) => onChange(b as EditableBlock)}
        />
      );
  }
}

export function BlockImageField({
  block,
  onChange,
}: {
  block: Extract<PageBlock, { type: "image" }>;
  onChange: (b: PageBlock) => void;
}) {
  const [status, setStatus] = useState<"idle" | "uploading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus("uploading");
    setError(null);
    try {
      const formData = new FormData();
      formData.set("file", file);
      const result = await uploadPageImage(formData);
      if ("error" in result) {
        setStatus("error");
        setError(result.error);
        return;
      }
      onChange({ ...block, url: result.url });
      setStatus("idle");
    } catch {
      setStatus("error");
      setError("Не удалось загрузить файл. Попробуйте фото меньшего размера.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-navy/10 bg-navy/[0.02]">
          {block.url ? (
            <Image
              src={block.url}
              alt=""
              fill
              sizes="80px"
              unoptimized={isLocalUpload(block.url)}
              className="object-cover"
            />
          ) : (
            <span className="text-center text-xs text-navy/65">Нет фото</span>
          )}
        </div>
        <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border border-navy/15 px-3.5 py-1.5 text-xs font-medium text-navy transition hover:bg-navy/5">
          {status === "uploading" ? "Загружаем…" : block.url ? "Заменить" : "Загрузить"}
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={handleFileChange}
            disabled={status === "uploading"}
            className="hidden"
          />
        </label>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <input
        value={block.alt}
        onChange={(e) => onChange({ ...block, alt: e.target.value })}
        placeholder="Alt-текст (описание изображения)"
        className="input"
      />
    </div>
  );
}

export function StatListFields({
  block,
  onChange,
}: {
  block: Extract<PageBlock, { type: "stat_list" }>;
  onChange: (b: PageBlock) => void;
}) {
  function updateItem(i: number, key: "label" | "value" | "icon", value: string) {
    const items = block.items.map((item, idx) =>
      idx === i ? { ...item, [key]: value } : item
    );
    onChange({ ...block, items });
  }
  function addItem() {
    onChange({ ...block, items: [...block.items, { label: "", value: "", icon: "" }] });
  }
  function removeItem(i: number) {
    onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) });
  }

  return (
    <div className="flex flex-col gap-2">
      {block.items.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy/5 text-navy">
            <UspIcon icon={item.icon} className="h-4 w-4" />
          </span>
          <select
            value={item.icon ?? ""}
            onChange={(e) => updateItem(i, "icon", e.target.value)}
            className="input shrink-0 basis-40"
          >
            <option value="">Без иконки</option>
            {USP_ICON_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            value={item.value}
            onChange={(e) => updateItem(i, "value", e.target.value)}
            placeholder="Значение"
            className="input"
          />
          <input
            value={item.label}
            onChange={(e) => updateItem(i, "label", e.target.value)}
            placeholder="Подпись"
            className="input"
          />
          <IconButton onClick={() => removeItem(i)} label="Удалить">
            <TrashIcon className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      ))}
      <button
        type="button"
        onClick={addItem}
        className="inline-flex w-fit items-center gap-1 rounded-full bg-navy/5 px-2.5 py-1 text-xs font-medium text-navy/65 transition hover:bg-navy/10"
      >
        <PlusIcon className="h-3 w-3" />
        Добавить пункт
      </button>
    </div>
  );
}

function BrandLogoField({
  logoUrl,
  onChange,
}: {
  logoUrl: string;
  onChange: (url: string) => void;
}) {
  const [status, setStatus] = useState<"idle" | "uploading" | "error">("idle");

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus("uploading");
    try {
      const formData = new FormData();
      formData.set("file", file);
      const result = await uploadPageImage(formData);
      if ("error" in result) {
        setStatus("error");
        return;
      }
      onChange(result.url);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  return (
    <label className="relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-navy/10 bg-navy/[0.02] hover:bg-navy/5">
      {logoUrl ? (
        <Image
          src={logoUrl}
          alt=""
          fill
          sizes="48px"
          unoptimized={isLocalUpload(logoUrl)}
          className="object-contain p-1"
        />
      ) : (
        <span className="text-center text-xs leading-tight text-navy/65">
          {status === "uploading" ? "…" : "Лого"}
        </span>
      )}
      <input
        type="file"
        accept="image/png,image/svg+xml,image/webp,image/jpeg"
        onChange={handleFileChange}
        disabled={status === "uploading"}
        className="hidden"
      />
    </label>
  );
}

export function BrandListFields({
  block,
  onChange,
}: {
  block: Extract<PageBlock, { type: "brand_list" }>;
  onChange: (b: PageBlock) => void;
}) {
  function updateItem(i: number, next: { name: string; logoUrl: string }) {
    const items = block.items.map((item, idx) => (idx === i ? next : item));
    onChange({ ...block, items });
  }
  function addItem() {
    onChange({ ...block, items: [...block.items, { name: "", logoUrl: "" }] });
  }
  function removeItem(i: number) {
    onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) });
  }

  return (
    <div className="flex flex-col gap-2">
      {block.items.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <BrandLogoField
            logoUrl={item.logoUrl}
            onChange={(logoUrl) => updateItem(i, { ...item, logoUrl })}
          />
          <input
            value={item.name}
            onChange={(e) => updateItem(i, { ...item, name: e.target.value })}
            placeholder="Название бренда"
            className="input flex-1"
          />
          <IconButton onClick={() => removeItem(i)} label="Удалить">
            <TrashIcon className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      ))}
      <button
        type="button"
        onClick={addItem}
        className="inline-flex w-fit items-center gap-1 rounded-full bg-navy/5 px-2.5 py-1 text-xs font-medium text-navy/65 transition hover:bg-navy/10"
      >
        <PlusIcon className="h-3 w-3" />
        Добавить бренд
      </button>
    </div>
  );
}

export function ReviewsFields({
  block,
  onChange,
}: {
  block: Extract<PageBlock, { type: "reviews" }>;
  onChange: (b: PageBlock) => void;
}) {
  function updateItem(
    i: number,
    key: "name" | "role" | "rating" | "text",
    value: string
  ) {
    const items = block.items.map((item, idx) =>
      idx === i
        ? { ...item, [key]: key === "rating" ? Number(value) || 0 : value }
        : item
    );
    onChange({ ...block, items });
  }
  function addItem() {
    onChange({
      ...block,
      items: [...block.items, { name: "", role: "", rating: 5, text: "" }],
    });
  }
  function removeItem(i: number) {
    onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) });
  }

  return (
    <div className="flex flex-col gap-3">
      {block.items.map((item, i) => (
        <div key={i} className="rounded-md border border-navy/10 p-2.5">
          <div className="flex items-center gap-2">
            <input
              value={item.name}
              onChange={(e) => updateItem(i, "name", e.target.value)}
              placeholder="Имя клиента"
              className="input flex-1"
            />
            <input
              value={item.role ?? ""}
              onChange={(e) => updateItem(i, "role", e.target.value)}
              placeholder="Например, купил кухню"
              className="input flex-1"
            />
            <select
              value={item.rating}
              onChange={(e) => updateItem(i, "rating", e.target.value)}
              className="input shrink-0 basis-24"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {"★".repeat(n)}
                </option>
              ))}
            </select>
            <IconButton onClick={() => removeItem(i)} label="Удалить">
              <TrashIcon className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <textarea
            value={item.text}
            onChange={(e) => updateItem(i, "text", e.target.value)}
            placeholder="Текст отзыва"
            rows={2}
            className="input mt-2"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={addItem}
        className="inline-flex w-fit items-center gap-1 rounded-full bg-navy/5 px-2.5 py-1 text-xs font-medium text-navy/65 transition hover:bg-navy/10"
      >
        <PlusIcon className="h-3 w-3" />
        Добавить отзыв
      </button>
    </div>
  );
}

function FaqFields({
  block,
  onChange,
}: {
  block: Extract<PageBlock, { type: "faq" }>;
  onChange: (b: PageBlock) => void;
}) {
  function updateItem(i: number, key: "question" | "answer", value: string) {
    onChange({ ...block, items: block.items.map((item, idx) => (idx === i ? { ...item, [key]: value } : item)) });
  }
  return (
    <div className="flex flex-col gap-3">
      {block.items.map((item, i) => (
        <div key={i} className="rounded-md border border-navy/10 p-2.5">
          <div className="flex items-center gap-2">
            <input
              value={item.question}
              onChange={(e) => updateItem(i, "question", e.target.value)}
              placeholder="Вопрос, например: Сколько стоит замер?"
              className="input flex-1"
            />
            <IconButton
              onClick={() => onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) })}
              label="Удалить вопрос"
            >
              <TrashIcon className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          <textarea
            value={item.answer}
            onChange={(e) => updateItem(i, "answer", e.target.value)}
            placeholder="Ответ"
            rows={2}
            className="input mt-2"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange({ ...block, items: [...block.items, { question: "", answer: "" }] })}
        className="inline-flex w-fit items-center gap-1 rounded-full bg-navy/5 px-2.5 py-1 text-xs font-medium text-navy/65 transition hover:bg-navy/10"
      >
        <PlusIcon className="h-3 w-3" />
        Добавить вопрос
      </button>
    </div>
  );
}
