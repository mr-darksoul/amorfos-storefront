/**
 * Questions as native accordions: scannable on a phone, open without
 * JavaScript, and the answers stay in the HTML for search engines.
 */
export default function FaqList({
  items,
  className = "",
}: {
  items: { q: string; a: string }[];
  className?: string;
}) {
  return (
    <div className={`faq divide-y divide-line border-y border-line ${className}`}>
      {items.map((f, i) => (
        <details key={f.q} open={i === 0}>
          <summary className="flex min-h-11 items-start justify-between gap-6 py-4">
            <h3 className="font-serif text-xl leading-snug text-ink">{f.q}</h3>
            <svg
              viewBox="0 0 24 24"
              className="faq-mark mt-1 size-5 shrink-0 text-gold transition-transform duration-200"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </summary>
          <p className="max-w-prose pb-5 text-sm leading-relaxed text-ink-dim">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
