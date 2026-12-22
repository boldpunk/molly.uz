import Link from "next/link";
import { ShapeThumb } from "./thumbs";

/** «Собрать кухню онлайн» on the kitchen category page, shown once the section is enabled. */
export function KitchenConstructorEntry() {
  return (
    <Link
      href="/kitchen-constructor"
      className="mt-6 flex items-center gap-4 rounded-panel bg-navy p-5 text-white shadow-lg shadow-navy/20 transition hover:bg-navy/90 sm:p-6"
    >
      <span className="hidden shrink-0 rounded-2xl bg-white/95 p-2 sm:block">
        <ShapeThumb shape="l_shaped" className="h-16 w-16" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-heading text-lg font-bold sm:text-xl">Соберите кухню онлайн</span>
        <span className="mt-1 block text-sm text-white/75">Размеры помещения, модули, материалы и предварительная стоимость. Специалист проверит проект и рассчитает точную цену.</span>
      </span>
      <span className="shrink-0 rounded-full bg-[#D4A017] px-4 py-2 text-sm font-semibold text-navy">Начать</span>
    </Link>
  );
}
