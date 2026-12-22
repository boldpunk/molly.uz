"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Category, Product } from "@/lib/types";
import { ProductCard } from "@/components/product-card";
import { getCategoryIcon, FurnitureIcon } from "@/components/icons/categories";
import { getHardwareBrandBadge } from "@/lib/hardware-brands";
import { getDisplayPrice } from "@/lib/pricing";
import { categoryImage } from "@/lib/category-images";
import { CatalogBanner, type BannerShot } from "@/components/catalog-banner";

function pluralModels(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "модель";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "модели";
  return "моделей";
}

type SortKey = "default" | "newest" | "price-asc" | "price-desc" | "name";

function priceOf(p: Product) {
  return getDisplayPrice(p)?.amount ?? null;
}

export function CatalogView({
  category,
  categories: allCategories,
  products,
  promo,
}: {
  category: Category | null;
  categories: Category[];
  products: Product[];
  /** Optional block under the banner, e.g. the kitchen constructor entry. */
  promo?: React.ReactNode;
}) {
  const [colour, setColour] = useState<string | "all">("all");
  const [hardware, setHardware] = useState<string | "all">("all");
  const [sort, setSort] = useState<SortKey>("default");
  const tabsRef = useRef<HTMLDivElement>(null);

  // On a phone the tab row scrolls sideways; bring the current section into
  // view so the visitor sees where they are.
  useEffect(() => {
    const row = tabsRef.current;
    const active = row?.querySelector<HTMLElement>("[aria-current=page]");
    if (row && active) {
      row.scrollLeft = active.offsetLeft - (row.clientWidth - active.clientWidth) / 2;
    }
  }, [category?.id]);

  // An admin-uploaded cover wins; otherwise the section's own models (hits
  // first), which are full-size photos, and the bundled cover as a last resort.
  const bannerShots = useMemo<BannerShot[]>(() => {
    if (category?.imageUrl) return [{ src: category.imageUrl, name: category.name }];
    const own = [...products]
      .filter((p) => p.imageUrl)
      .sort((a, b) => Number(!!b.isFeatured) - Number(!!a.isFeatured))
      .slice(0, 4)
      .map((p) => ({ src: p.imageUrl!, name: p.name, href: `/catalog/${p.categorySlug}/${p.slug}` }));
    if (own.length > 0) return own;
    const fallback = category ? categoryImage(category) : "/images/hero.jpg";
    return fallback ? [{ src: fallback, name: category?.name ?? "Molly Home" }] : [];
  }, [category, products]);

  const colourOptions = useMemo(() => {
    const map = new Map<string, { label: string; swatch: string }>();
    products.forEach((p) =>
      p.colourOptions?.forEach((c) =>
        map.set(c.id, { label: c.label, swatch: c.swatch })
      )
    );
    return Array.from(map.entries());
  }, [products]);

  const hardwareOptions = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) =>
      p.hardwareOptions?.forEach((h) => map.set(h.id, h.label))
    );
    return Array.from(map.entries());
  }, [products]);

  const filtered = useMemo(() => {
    let list = products;
    if (colour !== "all") {
      list = list.filter((p) => p.colourOptions?.some((c) => c.id === colour));
    }
    if (hardware !== "all") {
      list = list.filter((p) =>
        p.hardwareOptions?.some((h) => h.id === hardware)
      );
    }
    const sorted = [...list];
    if (sort === "newest") {
      sorted.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    } else if (sort === "name") {
      sorted.sort((a, b) => a.name.localeCompare(b.name, "ru"));
    } else if (sort === "price-asc" || sort === "price-desc") {
      sorted.sort((a, b) => {
        const pa = priceOf(a);
        const pb = priceOf(b);
        if (pa === null && pb === null) return 0;
        if (pa === null) return 1;
        if (pb === null) return -1;
        return sort === "price-asc" ? pa - pb : pb - pa;
      });
    }
    return sorted;
  }, [products, colour, hardware, sort]);

  return (
    <div className="mx-auto max-w-7xl px-5 pb-16 pt-6 sm:px-6">
      <CatalogBanner
        title={category ? category.name : "Все продукты"}
        subtitle={
          !category?.isPlaceholder ? `${products.length} ${pluralModels(products.length)} в разделе` : undefined
        }
        shots={bannerShots}
      />
      {promo}

      {/* Category tabs */}
      <div ref={tabsRef} className="no-scrollbar relative -mx-5 mt-6 flex gap-2 overflow-x-auto scroll-smooth px-5 pb-2 sm:-mx-6 sm:px-6">
        <Link
          href="/catalog"
          aria-current={!category ? "page" : undefined}
          className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
            !category
              ? "bg-navy text-white shadow-md shadow-navy/20"
              : "bg-navy/5 text-navy/70 hover:bg-navy/10"
          }`}
        >
          <FurnitureIcon
            className={`h-4 w-4 ${!category ? "text-white" : "text-navy/40"}`}
          />
          Все продукты
        </Link>
        {allCategories.map((cat) => {
          const Icon = getCategoryIcon(cat.slug);
          const active = cat.id === category?.id;
          return (
            <Link
              key={cat.id}
              href={`/catalog/${cat.slug}`}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
                active
                  ? "bg-navy text-white shadow-md shadow-navy/20"
                  : "bg-navy/5 text-navy/70 hover:bg-navy/10"
              }`}
            >
              <Icon
                className={`h-4 w-4 ${active ? "text-white" : "text-navy/40"}`}
              />
              {cat.name}
            </Link>
          );
        })}
      </div>

      {category?.isPlaceholder ? (
        <div className="mt-8 rounded-panel border border-dashed border-navy/20 bg-navy/[0.02] px-6 py-16 text-center">
          <p className="font-heading text-lg font-semibold text-navy">
            Каталог пока наполняется
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-navy/70">
            У нас пока нет товаров в этой категории — мы честно показываем
            это, а не выдумываем модели. Загляните позже или подпишитесь,
            чтобы узнать о новых поступлениях первыми.
          </p>
          <Link
            href="/catalog/kuhonnaya-mebel"
            className="mt-6 inline-block rounded-full bg-navy px-6 py-3 text-sm font-semibold text-white hover:bg-navy/90"
          >
            Смотреть кухни
          </Link>
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-8 md:flex-row">
          {/* Filters — accordion on mobile, always-open sidebar on desktop */}
          <aside className="shrink-0 md:w-56">
            <details className="group rounded-2xl border border-navy/10 bg-white md:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-navy [&::-webkit-details-marker]:hidden">
                <span className="inline-flex items-center gap-2">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden className="h-4 w-4 text-clay">
                    <path d="M4 6h16M7 12h10M10 18h4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                  Фильтры
                </span>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden className="h-4 w-4 text-navy/40 transition-transform group-open:rotate-180">
                  <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <div className="flex flex-col gap-6 border-t border-navy/10 px-4 pb-4 pt-4">
                <FiltersBody
                  hardwareOptions={hardwareOptions}
                  colourOptions={colourOptions}
                  hardware={hardware}
                  colour={colour}
                  setHardware={setHardware}
                  setColour={setColour}
                  showKitchenNote={category?.filterKind === "kitchen"}
                />
              </div>
            </details>
            <div className="hidden md:flex md:flex-col md:gap-6">
              <FiltersBody
                hardwareOptions={hardwareOptions}
                colourOptions={colourOptions}
                hardware={hardware}
                colour={colour}
                setHardware={setHardware}
                setColour={setColour}
                showKitchenNote={category?.filterKind === "kitchen"}
              />
            </div>
          </aside>

          {/* Results */}
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <span className="text-sm text-navy/70">
                {filtered.length}{" "}
                {pluralModels(filtered.length)}
              </span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="rounded-full border border-navy/15 bg-white py-2 pl-4 pr-9 text-sm text-navy transition hover:border-navy/30"
              >
                <option value="default">По умолчанию</option>
                <option value="newest">Сначала новые</option>
                <option value="name">По названию</option>
                <option value="price-asc">Сначала дешевле</option>
                <option value="price-desc">Сначала дороже</option>
              </select>
            </div>
            {filtered.length === 0 ? (
              <p className="mt-10 text-center text-sm text-navy/65">
                Ничего не найдено по этим фильтрам.
              </p>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-3">
                {filtered.map((p, i) => (
                  // Keyed by the active filters so a change replays the
                  // entrance and the grid visibly responds.
                  <div
                    key={`${colour}-${hardware}-${sort}-${p.id}`}
                    className="h-full animate-fade-up"
                    style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
                  >
                    <ProductCard product={p} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FilterOption({
  active,
  label,
  onClick,
  badge,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  badge?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-left text-sm transition ${
        active ? "bg-accent font-medium text-navy" : "text-navy/70 hover:bg-navy/5"
      }`}
    >
      {badge}
      {label}
    </button>
  );
}

function BrandBadge({ id, label }: { id: string; label: string }) {
  const { bg } = getHardwareBrandBadge(id, label);
  // Just the brand colour — two letters don't fit a 20px mark legibly, and
  // the name is right beside it.
  return <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: bg }} />;
}

function ColourSwatch({ swatch }: { swatch: string }) {
  return (
    <span
      className="h-3.5 w-3.5 shrink-0 rounded-full border border-navy/15"
      style={{ backgroundColor: swatch }}
    />
  );
}

function FiltersBody({
  hardwareOptions,
  colourOptions,
  hardware,
  colour,
  setHardware,
  setColour,
  showKitchenNote,
}: {
  hardwareOptions: [string, string][];
  colourOptions: [string, { label: string; swatch: string }][];
  hardware: string;
  colour: string;
  setHardware: (id: string) => void;
  setColour: (id: string) => void;
  showKitchenNote: boolean;
}) {
  return (
    <>
      {hardwareOptions.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-navy/65">
            Фурнитура
          </h3>
          <div className="mt-2 flex flex-col gap-1">
            <FilterOption
              active={hardware === "all"}
              label="Все"
              onClick={() => setHardware("all")}
            />
            {hardwareOptions.map(([id, label]) => (
              <FilterOption
                key={id}
                active={hardware === id}
                label={label}
                onClick={() => setHardware(id)}
                badge={<BrandBadge id={id} label={label} />}
              />
            ))}
          </div>
        </div>
      )}
      {colourOptions.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-navy/65">
            Цвет / отделка
          </h3>
          <div className="mt-2 flex flex-col gap-1">
            <FilterOption
              active={colour === "all"}
              label="Все"
              onClick={() => setColour("all")}
            />
            {colourOptions.map(([id, { label, swatch }]) => (
              <FilterOption
                key={id}
                active={colour === id}
                label={label}
                onClick={() => setColour(id)}
                badge={<ColourSwatch swatch={swatch} />}
              />
            ))}
          </div>
        </div>
      )}
      {showKitchenNote && (
        <p className="text-xs text-navy/65">
          Цена указана за погонный метр — итоговая стоимость зависит от
          ширины кухни.
        </p>
      )}
    </>
  );
}
