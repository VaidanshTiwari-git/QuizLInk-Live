import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface NumericInputProps {
  id?: string;
  ariaLabel?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  allowDecimal?: boolean;
  className?: string;
  placeholder?: string;
  onChangeRaw?: () => void;
  onCommit: (nextValue: number) => void;
  registerCommit?: (key: string, fn: (() => number) | null) => void;
  commitKey?: string;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  id,
  ariaLabel,
  value,
  min,
  max,
  step = 1,
  defaultValue = 0,
  allowDecimal = false,
  className = '',
  placeholder,
  onChangeRaw,
  onCommit,
  registerCommit,
  commitKey,
}) => {
  const [rawText, setRawText] = useState<string>(() => String(value));
  const rawRef = useRef(rawText);
  const isFocusedRef = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  useEffect(() => {
    if (!isFocusedRef.current) {
      const nextStr = String(value);
      setRawText(nextStr);
      rawRef.current = nextStr;
    }
  }, [value]);

  const parseAndClamp = useCallback(
    (raw: string): number => {
      const trimmed = raw.trim();
      let parsed = trimmed === '' ? defaultValue : Number(trimmed);
      if (!Number.isFinite(parsed)) {
        parsed = defaultValue;
      }
      if (!allowDecimal) {
        parsed = Math.round(parsed);
      }
      if (min !== undefined && parsed < min) {
        parsed = min;
      }
      if (max !== undefined && parsed > max) {
        parsed = max;
      }
      return parsed;
    },
    [allowDecimal, defaultValue, max, min]
  );

  const commitNow = useCallback((): number => {
    const committed = parseAndClamp(rawRef.current);
    const nextStr = String(committed);
    rawRef.current = nextStr;
    setRawText(nextStr);
    if (committed !== valueRef.current) {
      onCommitRef.current(committed);
    }
    return committed;
  }, [parseAndClamp]);

  useEffect(() => {
    if (!registerCommit || !commitKey) return;
    registerCommit(commitKey, commitNow);
    return () => registerCommit(commitKey, null);
  }, [registerCommit, commitKey, commitNow]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const base = parseAndClamp(rawRef.current);
      const delta = e.key === 'ArrowUp' ? step : -step;
      let next = allowDecimal ? Math.round((base + delta) * 1000) / 1000 : Math.round(base + delta);
      if (min !== undefined && next < min) next = min;
      if (max !== undefined && next > max) next = max;
      const nextStr = String(next);
      rawRef.current = nextStr;
      setRawText(nextStr);
      onCommitRef.current(next);
    }
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      role="spinbutton"
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Number.isFinite(Number(rawText)) && rawText.trim() !== '' ? Number(rawText) : defaultValue}
      data-numeric-input="true"
      placeholder={placeholder}
      value={rawText}
      onFocus={() => {
        isFocusedRef.current = true;
      }}
      onChange={(e) => {
        const next = e.target.value;
        rawRef.current = next;
        setRawText(next);
        onChangeRaw?.();
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        commitNow();
      }}
      onKeyDown={handleKeyDown}
      className={className}
    />
  );
};

export interface DateTimeSplitInputProps {
  dateId?: string;
  timeId?: string;
  labelPrefix: string;
  value: string;
  defaultTime: string;
  className?: string;
  onChangeRaw?: () => void;
  onCommit: (nextDateTimeStr: string) => void;
  registerCommit?: (key: string, fn: (() => string) | null) => void;
  commitKey?: string;
}

function splitDateTimeValue(val: string): { date: string; time: string } {
  if (!val || !val.includes('T')) {
    return { date: '', time: '' };
  }
  const [datePart, timePart] = val.split('T');
  return {
    date: datePart || '',
    time: (timePart || '').slice(0, 5),
  };
}

export const DateTimeSplitInput: React.FC<DateTimeSplitInputProps> = ({
  dateId,
  timeId,
  labelPrefix,
  value,
  defaultTime,
  className = '',
  onChangeRaw,
  onCommit,
  registerCommit,
  commitKey,
}) => {
  const initial = splitDateTimeValue(value);
  const [dateDraft, setDateDraft] = useState(initial.date);
  const [timeDraft, setTimeDraft] = useState(initial.time);
  const dateRef = useRef(dateDraft);
  const timeRef = useRef(timeDraft);
  const focusedFieldRef = useRef<'date' | 'time' | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  useEffect(() => {
    if (!focusedFieldRef.current) {
      const next = splitDateTimeValue(value);
      dateRef.current = next.date;
      timeRef.current = next.time;
      setDateDraft(next.date);
      setTimeDraft(next.time);
    }
  }, [value]);

  const commitNow = useCallback((): string => {
    const d = dateRef.current.trim();
    const t = timeRef.current.trim();
    let combined = '';
    if (d) {
      const effectiveTime = t || defaultTime;
      combined = `${d}T${effectiveTime}`;
      if (!t) {
        timeRef.current = effectiveTime;
        setTimeDraft(effectiveTime);
      }
    }
    if (combined !== valueRef.current) {
      onCommitRef.current(combined);
    }
    return combined;
  }, [defaultTime]);

  useEffect(() => {
    if (!registerCommit || !commitKey) return;
    registerCommit(commitKey, commitNow);
    return () => registerCommit(commitKey, null);
  }, [registerCommit, commitKey, commitNow]);

  return (
    <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2">
      <input
        id={dateId}
        type="date"
        aria-label={`${labelPrefix} date`}
        data-datetime-input="true"
        value={dateDraft}
        onFocus={() => {
          focusedFieldRef.current = 'date';
        }}
        onChange={(e) => {
          const nextDate = e.target.value;
          dateRef.current = nextDate;
          setDateDraft(nextDate);
          onChangeRaw?.();
          if (nextDate && timeRef.current) {
            onCommitRef.current(`${nextDate}T${timeRef.current}`);
          } else if (!nextDate && !timeRef.current) {
            onCommitRef.current('');
          }
        }}
        onBlur={() => {
          focusedFieldRef.current = null;
          commitNow();
        }}
        className={className}
      />
      <input
        id={timeId}
        type="time"
        aria-label={`${labelPrefix} time`}
        data-datetime-input="true"
        value={timeDraft}
        onFocus={() => {
          focusedFieldRef.current = 'time';
        }}
        onChange={(e) => {
          const nextTime = e.target.value;
          timeRef.current = nextTime;
          setTimeDraft(nextTime);
          onChangeRaw?.();
          if (dateRef.current && nextTime) {
            onCommitRef.current(`${dateRef.current}T${nextTime}`);
          }
        }}
        onBlur={() => {
          focusedFieldRef.current = null;
          commitNow();
        }}
        className={className}
      />
    </div>
  );
};
