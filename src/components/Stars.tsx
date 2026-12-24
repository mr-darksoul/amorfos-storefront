const PATH = "M10 1l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.3l-5.2 2.7 1-5.8L1.6 7.1l5.8-.8z";

function Row({ fill, size }: { fill: string; size: string }) {
  return (
    <span className="flex w-max items-center gap-px">
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 20 20" className={`${size} shrink-0`} aria-hidden>
          <path d={PATH} fill={fill} stroke="var(--color-gold)" strokeWidth="0.8" />
        </svg>
      ))}
    </span>
  );
}

/** Five stars filled in proportion to the rating, so 4.8 reads as 4.8 and not as 4. */
export default function Stars({
  rating,
  label,
  size = "size-3",
}: {
  rating: number;
  label: string;
  size?: string;
}) {
  return (
    <span role="img" aria-label={label} className="relative inline-block shrink-0">
      <Row fill="var(--color-paper-soft)" size={size} />
      <span
        className="absolute inset-y-0 left-0 overflow-hidden"
        style={{ width: `${Math.max(0, Math.min(5, rating)) * 20}%` }}
      >
        <Row fill="var(--color-gold)" size={size} />
      </span>
    </span>
  );
}
