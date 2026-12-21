import { useId, type ReactNode } from 'react';

/** The app's own selector (as in its settings): options in a frame, the chosen one raised. A radio group underneath. */
export function Segmented<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  /** With an `icon` the option shows only the icon (the label is its name for screen readers and its tooltip). */
  choices: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  // All options icons: square buttons filling the frame (see styles.css).
  const iconOnly = choices.every((c) => c.icon);
  return (
    <div className={`segmented${iconOnly ? ' segmented--icons' : ''}`} role="radiogroup" aria-label={label}>
      {choices.map((c) => (
        <label key={c.value} className="segmented__option" title={c.icon ? c.label : undefined}>
          <input
            type="radio"
            name={name}
            value={c.value}
            aria-label={c.icon ? c.label : undefined}
            checked={value === c.value}
            onChange={() => onChange(c.value)}
          />
          {/* An option with an icon shows the icon instead of the text. */}
          <span>{c.icon ?? c.label}</span>
        </label>
      ))}
    </div>
  );
}
