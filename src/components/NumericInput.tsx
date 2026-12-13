import React, { useEffect, useRef, useState } from 'react';

interface NumericInputProps {
  value: number;
  onChangeValue: (val: number) => void;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  className?: string;
  ariaLabel?: string;
}

function parseNumericText(
  raw: string,
  allowDecimal: boolean,
  allowNegative: boolean
): number {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed || trimmed === '.' || trimmed === '-' || trimmed === '-.') {
    return 0;
  }
  const n = allowDecimal ? Number(trimmed) : parseInt(trimmed, 10);
  if (!Number.isFinite(n)) return 0;
  if (!allowNegative && n < 0) return 0;
  return n === 0 ? 0 : n;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChangeValue,
  allowDecimal = false,
  allowNegative = false,
  className = '',
  ariaLabel,
}) => {
  const [text, setText] = useState<string>(() => String(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(String(value));
    }
  }, [value]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = true;
    e.currentTarget.select();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const hasLeadingMinus = allowNegative && raw.trimStart().startsWith('-');
    const body = raw.replace(/-/g, '');
    const digitsFiltered = allowDecimal
      ? body.replace(/[^0-9.,]/g, '')
      : body.replace(/[^0-9]/g, '');
    const filtered = hasLeadingMinus ? `-${digitsFiltered}` : digitsFiltered;

    setText(filtered);

    if (filtered === '' || filtered === '-') {
      onChangeValue(0);
      return;
    }

    if (allowDecimal && /[.,]$/.test(filtered)) {
      return;
    }

    const normalized = filtered.replace(',', '.');
    const n = Number(normalized);
    if (Number.isFinite(n) && (allowNegative || n >= 0)) {
      onChangeValue(n === 0 ? 0 : n);
    }
  };

  const handleBlur = () => {
    focusedRef.current = false;
    const parsed = parseNumericText(text, allowDecimal, allowNegative);
    onChangeValue(parsed);
    setText(String(parsed));
  };

  return (
    <input
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      aria-label={ariaLabel}
      value={text}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
};
