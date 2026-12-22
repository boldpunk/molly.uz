import Image from "next/image";
import Link from "next/link";
import { Product } from "@/lib/types";
import { formatSum } from "@/lib/format";
import { getDisplayPrice } from "@/lib/pricing";
import { PlaceholderImage } from "./placeholder-image";

const MAX_SWATCHES = 4;

export function ProductCard({
  product,
  hideFeaturedBadge = false,
}: {
  product: Product;
  /** In a list of popular models every card is a hit, so the badge is noise. */
  hideFeaturedBadge?: boolean;
}) {
  const href = `/catalog/${product.categorySlug}/${product.slug}`;
  const price = getDisplayPrice(product);
  // A second photo, when there is one, is shown on hover — the quickest way
  // to see a piece from another angle without opening it.
  const altImage = product.galleryUrls.find((url) => url && url !== product.imageUrl);
  const swatches = (product.colourOptions ?? []).filter((c) => c.swatch);
  // Colour variants of one model share a name («Уголок Queen» ×3), so the
  // colour joins the line under it to tell them apart.
  const colour = product.attributes.find((a) => a.key.toLowerCase() === "цвет")?.value;
  const variant = [
    product.collection ?? (product.pricingMode === "per_metre" ? "Под ваш размер" : "Готовая модель"),
    colour,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href={href}
      className="group relative flex h-full flex-col rounded-2xl bg-white transition duration-500 hover:-translate-y-1"
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-cream-light ring-1 ring-navy/5 transition duration-500 group-hover:shadow-2xl group-hover:shadow-navy/15">
        {product.imageUrl ? (
          <>
            <Image
              src={`${product.imageUrl}#fit-1`}
              alt={product.name}
              fill
              sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
              className={`object-cover mix-blend-multiply transition duration-700 ease-out group-hover:scale-[1.06] ${
                altImage ? "group-hover:opacity-0" : ""
              }`}
            />
            {altImage && (
              <Image
                src={`${altImage}#fit-1`}
                alt=""
                aria-hidden
                fill
                sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                className="scale-[1.06] object-cover opacity-0 mix-blend-multiply transition duration-700 ease-out group-hover:scale-100 group-hover:opacity-100"
              />
            )}
          </>
        ) : (
          <PlaceholderImage label={product.name} aspect="aspect-square" className="h-full w-full" />
        )}

        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {price?.discountPercent ? (
            <span className="rounded-full bg-clay px-2.5 py-1 text-xs font-bold text-white shadow-sm">
              −{price.discountPercent}%
            </span>
          ) : null}
          {product.isFeatured && !hideFeaturedBadge && (
            <span className="rounded-full bg-navy px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-cream shadow-sm">
              Хит
            </span>
          )}
        </div>

        <div className="absolute inset-x-3 bottom-3 translate-y-3 opacity-0 transition duration-500 group-hover:translate-y-0 group-hover:opacity-100 max-md:hidden">
          <span className="flex items-center justify-center rounded-full bg-navy/90 py-2.5 text-xs font-semibold text-white backdrop-blur">
            Смотреть модель
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col px-3 pb-4 pt-3.5 sm:px-4">
        <h3 className="font-heading text-base font-semibold leading-snug text-navy transition group-hover:text-clay-deep sm:text-lg">
          {product.name}
        </h3>
        <p className="mt-0.5 text-xs font-medium text-clay-deep">{variant}</p>
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-navy/65">{product.specLine}</p>

        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
          {price ? (
            <div className="flex flex-col">
              {price.originalAmount && (
                <span className="text-xs text-navy/60 line-through">
                  {formatSum(price.originalAmount)}
                </span>
              )}
              <span className="whitespace-nowrap text-sm font-bold text-navy lg:text-base">
                {product.pricingMode === "per_metre" ? "от " : ""}
                {formatSum(price.amount)}
                {product.pricingMode === "per_metre" && (
                  <>
                    {/* The card is too narrow for one line below lg — the unit drops under the price */}
                    <span className="block text-xs font-medium text-navy/65 xl:hidden">за пог.м</span>
                    <span className="hidden text-xs font-medium text-navy/65 xl:inline"> / пог.м</span>
                  </>
                )}
              </span>
            </div>
          ) : (
            <span className="whitespace-nowrap rounded-full bg-sage-light px-2.5 py-1 text-xs font-semibold text-[#4f6349]">
              Цена по запросу
            </span>
          )}

          {swatches.length > 0 && (
            <div className="flex items-center -space-x-1.5" aria-label={`${swatches.length} цвет.`}>
              {swatches.slice(0, MAX_SWATCHES).map((c) => (
                <span
                  key={c.id}
                  title={c.label}
                  className="h-5 w-5 rounded-full border-2 border-white shadow-sm ring-1 ring-navy/10 transition group-hover:translate-x-0.5"
                  style={{ backgroundColor: c.swatch }}
                />
              ))}
              {swatches.length > MAX_SWATCHES && (
                <span className="pl-2.5 text-xs font-medium text-navy/65">
                  +{swatches.length - MAX_SWATCHES}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
