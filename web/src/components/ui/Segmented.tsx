"use client";

/** Exclusive filter rendered as links with aria-current (originui segmented-control pattern). */
export default function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <nav className="seg" aria-label={label}>
      {options.map((o) => (
        <a
          key={o.value}
          href={`#${o.value}`}
          aria-current={o.value === value ? "true" : undefined}
          onClick={(e) => {
            e.preventDefault();
            onChange(o.value);
          }}
        >
          {o.label}
        </a>
      ))}
    </nav>
  );
}
