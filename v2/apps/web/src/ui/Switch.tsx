import { useId } from "react";

/**
 * An on/off setting: the label and optional hint on the left, the switch on the right. `compact` draws the switch
 * alone, for a row that already says what it switches; the label then names it for screen readers and its tooltip.
 */
export function Switch({
  label,
  hint,
  checked,
  disabled,
  compact = false,
  ariaLabel,
  className,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  compact?: boolean;
  /** A fuller accessible name than the label, such as "Use Codex in ZLI" for a "Use Codex" switch. */
  ariaLabel?: string;
  className?: string;
  onChange(checked: boolean): void;
}) {
  const hintId = useId();
  if (compact) {
    return (
      <input
        className={`switch${className ? ` ${className}` : ""}`}
        type="checkbox"
        role="switch"
        checked={checked}
        aria-checked={checked}
        aria-label={ariaLabel ?? label}
        data-tooltip={label}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    );
  }
  return (
    <label className={`switch-row${disabled ? " is-disabled" : ""}${className ? ` ${className}` : ""}`}>
      <span className="switch-copy">
        <span className="switch-label">{label}</span>
        {hint ? (
          <span className="switch-hint" id={hintId}>
            {hint}
          </span>
        ) : null}
      </span>
      <input
        className="switch"
        type="checkbox"
        role="switch"
        checked={checked}
        aria-checked={checked}
        aria-label={ariaLabel}
        disabled={disabled}
        aria-describedby={hint ? hintId : undefined}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}
