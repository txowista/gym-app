import React, { useEffect, useRef, useState } from 'react';

interface NumericInputProps {
  value: number;
  onChangeValue: (val: number) => void;
  allowDecimal?: boolean;
  className?: string;
  ariaLabel?: string;
}

function parseNumericText(raw: string, allowDecimal: boolean): number {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed || trimmed === '.') return 0;
  const n = allowDecimal ? Number(trimmed) : parseInt(trimmed, 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChangeValue,
  allowDecimal = false,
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
    const filtered = allowDecimal
      ? raw.replace(/[^0-9.,]/g, '')
      : raw.replace(/[^0-9]/g, '');

    setText(filtered);

    if (filtered === '') {
      onChangeValue(0);
      return;
    }

    if (allowDecimal && /[.,]$/.test(filtered)) {
      return;
    }

    const normalized = filtered.replace(',', '.');
    const n = Number(normalized);
    if (Number.isFinite(n) && n >= 0) {
      onChangeValue(n);
    }
  };

  const handleBlur = () => {
    focusedRef.current = false;
    const parsed = parseNumericText(text, allowDecimal);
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
