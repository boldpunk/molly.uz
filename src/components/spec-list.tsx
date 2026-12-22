import { UspIcon } from "./usp-icons";

/** Facts about a product or the factory: ruled rows, icon, value, what it is. */
export function SpecList({
  items,
  className = "",
}: {
  items: { label: string; value: string; icon?: string }[];
  className?: string;
}) {
  return (
    <dl className={`grid gap-x-10 border-t border-navy/10 sm:grid-cols-2 ${className}`}>
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-4 border-b border-navy/10 py-4">
          <UspIcon icon={item.icon} className="h-6 w-6 shrink-0 text-clay-deep" />
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="text-sm text-navy/65">{item.label}</dt>
            <dd className="font-semibold text-navy first-letter:uppercase">{item.value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
