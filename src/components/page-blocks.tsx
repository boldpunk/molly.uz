import { SpecList } from "./spec-list";
import Image from "next/image";
import { FounderSection } from "./founder-section";
import Link from "next/link";
import type { PageBlock } from "@/db/schema";
import { PlaceholderImage } from "@/components/placeholder-image";
import { BrandSlider } from "@/components/brand-slider";
import { UspIcon, isBrandLogoIcon } from "@/components/usp-icons";
import { ReviewsGrid } from "@/components/reviews-grid";

export function PageBlocks({ blocks }: { blocks: PageBlock[] }) {
  return (
    <>
      {blocks.map((block, i) => (
        <PageBlockView key={i} block={block} />
      ))}
    </>
  );
}

function PageBlockView({ block }: { block: PageBlock }) {
  switch (block.type) {
    case "heading":
      return (
        <h2 className="font-heading mt-14 text-2xl font-bold tracking-tight text-navy first:mt-0 sm:text-3xl">
          {block.text}
        </h2>
      );
    case "paragraph":
      return (
        <p className="mt-5 text-base leading-relaxed text-navy/70 first:mt-0">
          {block.text}
        </p>
      );
    case "image":
      if (!block.url) {
        return (
          <PlaceholderImage
            label={block.alt || "Изображение"}
            aspect="aspect-[16/9]"
            className="mt-6 first:mt-0"
          />
        );
      }
      return (
        <div className="relative mt-8 aspect-[16/9] w-full overflow-hidden rounded-panel first:mt-0">
          <Image
            src={block.url}
            alt={block.alt}
            fill
            quality={85}
            sizes="(min-width: 1024px) 900px, 100vw"
            className="object-cover"
          />
        </div>
      );
    case "stat_list": {
      if (!block.items.some((item) => isBrandLogoIcon(item.icon))) {
        return <SpecList items={block.items} className="mt-8 first:mt-0" />;
      }
      const colsClass =
        block.items.length >= 5
          ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
          : "grid-cols-2 lg:grid-cols-4";
      return (
        <div className={`mt-8 grid ${colsClass} gap-3 first:mt-0`}>
          {block.items.map((item, i) =>
            isBrandLogoIcon(item.icon) ? (
              <div
                key={i}
                className="flex flex-col gap-3 rounded-2xl border border-navy/10 bg-white p-4 transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-navy/10"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-navy/10 bg-white">
                  <UspIcon icon={item.icon} className="h-9 w-9" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-navy first-letter:uppercase">{item.value}</p>
                  <p className="mt-1 text-xs text-navy/70">{item.label}</p>
                </div>
              </div>
            ) : (
              <div
                key={i}
                className="flex flex-col gap-3 rounded-2xl border border-navy/10 bg-white p-4 transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-navy/10"
              >
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    ["bg-clay-light text-clay", "bg-sage-light text-sage", "bg-cream text-accent-dark", "bg-navy/5 text-navy"][i % 4]
                  }`}
                >
                  <UspIcon icon={item.icon} className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-navy first-letter:uppercase">{item.value}</p>
                  <p className="mt-1 text-xs text-navy/70">{item.label}</p>
                </div>
              </div>
            )
          )}
        </div>
      );
    }
    case "cta":
      return (
        <Link
          href={block.href}
          className="btn btn-primary mt-10 first:mt-0"
        >
          {block.label}
        </Link>
      );
    case "brand_list":
      return (
        <div className="mt-8 first:mt-0">
          <BrandSlider items={block.items} />
        </div>
      );
    case "founder":
      return (
        <div className="-mx-5 mt-10 first:mt-0 sm:-mx-6">
          <FounderSection founder={block} />
        </div>
      );
    case "faq": {
      const answered = block.items.filter((item) => item.question.trim() && item.answer.trim());
      // Lets search engines show the questions as rich results.
      const faqJsonLd = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: answered.map((item) => ({
          "@type": "Question",
          name: item.question.trim(),
          acceptedAnswer: { "@type": "Answer", text: item.answer.trim() },
        })),
      };
      return (
        <div className="mt-8 flex flex-col gap-3 first:mt-0">
          {answered.length > 0 && (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c") }}
            />
          )}
          {block.items
            .filter((item) => item.question.trim())
            .map((item, i) => (
              <details
                key={i}
                className="group rounded-2xl border border-navy/10 bg-white px-5 py-4 transition open:shadow-lg open:shadow-navy/5"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-navy [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <span
                    aria-hidden
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream-light text-lg text-navy transition group-open:rotate-45 group-open:bg-navy group-open:text-white"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-navy/70">{item.answer}</p>
              </details>
            ))}
        </div>
      );
    }
    case "reviews":
      return (
        <div className="mt-8 first:mt-0">
          <ReviewsGrid items={block.items} />
        </div>
      );
  }
}
