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
  wrapperClassName?: string;
  placeholder?: string;
  disabled?: boolean;
  onChangeRaw?: () => void;
  onCommit: (nextValue: number) => void;
  registerCommit?: (key: string, fn: (() => number) | null) => void;
  commitKey?: string;
}

function useHoldRepeat(onTrigger: (direction: 1 | -1) => void) {
  const onTriggerRef = useRef(onTrigger);
  onTriggerRef.current = onTrigger;

  const delayTimerRef = useRef<number | null>(null);
  const repeatTimerRef = useRef<number | null>(null);
  const didPointerTriggerRef = useRef(false);

  const stopHold = useCallback(() => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (repeatTimerRef.current !== null) {
      window.clearInterval(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    window.addEventListener('blur', stopHold);
    return () => {
      stopHold();
      window.removeEventListener('blur', stopHold);
    };
  }, [stopHold]);

  const handlePointerDown = (direction: 1 | -1) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    stopHold();
    didPointerTriggerRef.current = true;
    onTriggerRef.current(direction);
    delayTimerRef.current = window.setTimeout(() => {
      repeatTimerRef.current = window.setInterval(() => {
        onTriggerRef.current(direction);
      }, 85);
    }, 380);
  };

  const handleClick = (direction: 1 | -1) => () => {
    if (didPointerTriggerRef.current) {
      didPointerTriggerRef.current = false;
      return;
    }
    onTriggerRef.current(direction);
  };

  return {
    stopHold,
    handlePointerDown,
    handleClick,
  };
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
  wrapperClassName = 'w-full',
  placeholder,
  disabled = false,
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

  const clampNumber = useCallback(
    (num: number): number => {
      let next = allowDecimal ? Math.round(num * 1000) / 1000 : Math.round(num);
      if (min !== undefined && next < min) next = min;
      if (max !== undefined && next > max) next = max;
      return next;
    },
    [allowDecimal, max, min]
  );

  const parseAndClamp = useCallback(
    (raw: string): number => {
      const trimmed = raw.trim();
      let parsed = trimmed === '' ? defaultValue : Number(trimmed);
      if (!Number.isFinite(parsed)) {
        parsed = defaultValue;
      }
      return clampNumber(parsed);
    },
    [clampNumber, defaultValue]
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

  const stepByDirection = useCallback(
    (direction: 1 | -1) => {
      const trimmed = rawRef.current.trim();
      const parsed = trimmed === '' ? NaN : Number(trimmed);
      let next: number;

      if (trimmed === '' || !Number.isFinite(parsed)) {
        const effectiveMin = min ?? 0;
        if (direction === 1) {
          next = effectiveMin > 0 ? effectiveMin : clampNumber(effectiveMin + step);
        } else {
          next = clampNumber(effectiveMin);
        }
      } else {
        next = clampNumber(parsed + (direction === 1 ? step : -step));
      }

      const nextStr = String(next);
      rawRef.current = nextStr;
      setRawText(nextStr);
      onChangeRaw?.();
      onCommitRef.current(next);
    },
    [clampNumber, min, onChangeRaw, step]
  );

  const { stopHold, handlePointerDown, handleClick } = useHoldRepeat(stepByDirection);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      stepByDirection(e.key === 'ArrowUp' ? 1 : -1);
    }
  };

  return (
    <div
      className={`inline-flex items-stretch rounded-xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 overflow-hidden focus-within:ring-2 focus-within:ring-blue-600/35 focus-within:border-blue-600 dark:focus-within:ring-blue-400/35 dark:focus-within:border-blue-400 transition-colors duration-200 ${
        disabled ? 'opacity-55 pointer-events-none' : ''
      } ${wrapperClassName}`}
    >
      <input
        id={id}
        type="text"
        inputMode={allowDecimal ? 'decimal' : 'numeric'}
        role="spinbutton"
        aria-label={ariaLabel}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={
          Number.isFinite(Number(rawText)) && rawText.trim() !== ''
            ? Number(rawText)
            : defaultValue
        }
        data-numeric-input="true"
        placeholder={placeholder}
        disabled={disabled}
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
        className={`flex-1 min-w-0 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none tabular-nums ${className}`}
      />
      <div className="flex flex-col justify-center gap-0.5 py-1 pr-1 pl-0.5 shrink-0">
        <button
          type="button"
          disabled={disabled}
          aria-label={`Increase ${ariaLabel || 'value'}`}
          onPointerDown={handlePointerDown(1)}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onClick={handleClick(1)}
          className="w-7 min-w-[28px] min-h-[18px] h-[18px] rounded flex items-center justify-center bg-slate-100 hover:bg-slate-200 active:bg-slate-300 dark:bg-slate-700/80 dark:hover:bg-slate-600 dark:active:bg-slate-500 border border-slate-200/90 dark:border-slate-600/80 text-slate-700 dark:text-slate-200 transition-colors select-none touch-manipulation"
        >
          <svg
            viewBox="0 0 10 6"
            className="w-2.5 h-1.5 fill-current"
            aria-hidden="true"
          >
            <path d="M5 0L10 6H0L5 0Z" />
          </svg>
        </button>
        <button
          type="button"
          disabled={disabled}
          aria-label={`Decrease ${ariaLabel || 'value'}`}
          onPointerDown={handlePointerDown(-1)}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onClick={handleClick(-1)}
          className="w-7 min-w-[28px] min-h-[18px] h-[18px] rounded flex items-center justify-center bg-slate-100 hover:bg-slate-200 active:bg-slate-300 dark:bg-slate-700/80 dark:hover:bg-slate-600 dark:active:bg-slate-500 border border-slate-200/90 dark:border-slate-600/80 text-slate-700 dark:text-slate-200 transition-colors select-none touch-manipulation"
        >
          <svg
            viewBox="0 0 10 6"
            className="w-2.5 h-1.5 fill-current"
            aria-hidden="true"
          >
            <path d="M5 6L0 0H10L5 6Z" />
          </svg>
        </button>
      </div>
    </div>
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

function parseMinutesFromHHMM(hhmm: string): number | null {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function formatHHMMFromMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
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

  const stepTimeBy15 = useCallback(
    (direction: 1 | -1) => {
      const currentMins = parseMinutesFromHHMM(timeRef.current);
      let nextTime: string;
      if (currentMins === null) {
        const fallbackMins = parseMinutesFromHHMM(defaultTime) ?? 0;
        nextTime = formatHHMMFromMinutes(fallbackMins);
      } else {
        nextTime = formatHHMMFromMinutes(currentMins + direction * 15);
      }
      timeRef.current = nextTime;
      setTimeDraft(nextTime);
      onChangeRaw?.();
      if (dateRef.current.trim()) {
        onCommitRef.current(`${dateRef.current.trim()}T${nextTime}`);
      }
    },
    [defaultTime, onChangeRaw]
  );

  const { stopHold, handlePointerDown, handleClick } = useHoldRepeat(stepTimeBy15);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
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
      <div className="inline-flex items-stretch w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 overflow-hidden focus-within:ring-2 focus-within:ring-blue-600/35 focus-within:border-blue-600 dark:focus-within:ring-blue-400/35 dark:focus-within:border-blue-400 transition-colors duration-200">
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
          className="flex-1 min-w-0 px-3 py-2 text-base sm:text-sm bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none tabular-nums"
        />
        <div className="flex flex-col justify-center gap-0.5 py-1 pr-1 pl-0.5 shrink-0">
          <button
            type="button"
            aria-label={`Increase ${labelPrefix} time by 15 minutes`}
            onPointerDown={handlePointerDown(1)}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onClick={handleClick(1)}
            className="w-7 min-w-[28px] min-h-[18px] h-[18px] rounded flex items-center justify-center bg-slate-100 hover:bg-slate-200 active:bg-slate-300 dark:bg-slate-700/80 dark:hover:bg-slate-600 dark:active:bg-slate-500 border border-slate-200/90 dark:border-slate-600/80 text-slate-700 dark:text-slate-200 transition-colors select-none touch-manipulation"
          >
            <svg
              viewBox="0 0 10 6"
              className="w-2.5 h-1.5 fill-current"
              aria-hidden="true"
            >
              <path d="M5 0L10 6H0L5 0Z" />
            </svg>
          </button>
          <button
            type="button"
            aria-label={`Decrease ${labelPrefix} time by 15 minutes`}
            onPointerDown={handlePointerDown(-1)}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onClick={handleClick(-1)}
            className="w-7 min-w-[28px] min-h-[18px] h-[18px] rounded flex items-center justify-center bg-slate-100 hover:bg-slate-200 active:bg-slate-300 dark:bg-slate-700/80 dark:hover:bg-slate-600 dark:active:bg-slate-500 border border-slate-200/90 dark:border-slate-600/80 text-slate-700 dark:text-slate-200 transition-colors select-none touch-manipulation"
          >
            <svg
              viewBox="0 0 10 6"
              className="w-2.5 h-1.5 fill-current"
              aria-hidden="true"
            >
              <path d="M5 6L0 0H10L5 6Z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};
