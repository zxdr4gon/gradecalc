import { useId, type InputHTMLAttributes } from 'react';
import { fieldError } from '../domain/validation';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Validate as a number and use the decimal keypad. */
  numeric?: boolean;
  max?: number;
  hideLabel?: boolean;
  suffix?: string;
};

/** Keeps exactly what was typed; invalid text is flagged, never rewritten. */
export function Field({ label, value, onChange, numeric, max, hideLabel, suffix, className, ...rest }: Props) {
  const id = useId();
  const error = numeric ? fieldError(value, max) : null;
  return (
    <div className={`field ${className ?? ''}`}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : undefined}>
        {label}
      </label>
      <div className="control">
        <input
          {...rest}
          id={id}
          value={value}
          className={numeric ? 'num' : undefined}
          inputMode={numeric ? 'decimal' : undefined}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {suffix && <span aria-hidden="true">{suffix}</span>}
      </div>
      {error && (
        <p id={`${id}-error`} className="error">
          {error}
        </p>
      )}
    </div>
  );
}
