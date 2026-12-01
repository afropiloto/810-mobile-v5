'use client';

import {useEffect, useId, useRef, useState} from 'react';
import {Check, ChevronDown} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  shortLabel?: string;
}

interface CustomSelectProps<T extends string = string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  leadingIcon?: React.ReactNode;
  prefix?: string;
  size?: 'compact' | 'header' | 'md' | 'lg';
  accent?: 'subtle' | 'lime' | 'gold';
  align?: 'left' | 'right';
  fullWidth?: boolean;
  iconOnly?: boolean;
  id?: string;
}

export default function CustomSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  leadingIcon,
  prefix,
  size = 'compact',
  accent = 'subtle',
  align = 'left',
  fullWidth = false,
  iconOnly = false,
  id,
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const selectedOption =
    options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const sizeClasses = iconOnly
    ? 'min-h-[36px] min-w-[36px] rounded-lg px-2 justify-center'
    : size === 'lg'
      ? 'min-h-[44px] rounded-xl px-3.5 text-sm'
      : size === 'md'
        ? 'min-h-[40px] rounded-xl px-3 text-xs'
        : size === 'header'
          ? 'min-h-[36px] rounded-lg px-2 text-[11px]'
          : 'min-h-[30px] rounded-xl px-2.5 text-xs';

  const isGold = accent === 'lime' || accent === 'gold';

  const toneClasses = isGold
    ? open
      ? 'border-[#FEC70A] bg-[#100F12] text-[#FEC70A]'
      : 'border-[#FEC70A]/40 bg-[#100F12] text-[#FEC70A] hover:border-[#FEC70A]'
    : open
      ? 'border-[#FEC70A]/75 bg-[#100F12] text-[#FAF4EA]'
      : 'border-white/15 bg-[#100F12] text-[#FAF4EA] hover:border-[#F7DBB0]/35';

  const triggerLabel =
    size === 'header' && selectedOption?.shortLabel
      ? selectedOption.shortLabel
      : selectedOption?.label;

  return (
    <div
      ref={rootRef}
      className={`relative ${fullWidth ? 'w-full' : 'shrink-0'}`}
    >
      <button
        id={id}
        type="button"
        aria-label={
          iconOnly ? `${ariaLabel}: ${selectedOption?.label}` : ariaLabel
        }
        title={iconOnly ? `${ariaLabel}: ${selectedOption?.label}` : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center ${
          iconOnly ? 'justify-center' : 'justify-between gap-1.5'
        } border font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] ${
          fullWidth ? 'w-full' : ''
        } ${sizeClasses} ${toneClasses}`}
      >
        {iconOnly ? (
          <span className="shrink-0 flex items-center justify-center">
            {leadingIcon}
          </span>
        ) : (
          <>
            <span className="flex items-center gap-1 min-w-0">
              {leadingIcon && <span className="shrink-0">{leadingIcon}</span>}
              <span className="truncate">
                {prefix ? (
                  <>
                    <span className="text-zinc-400 font-medium">{prefix} </span>
                    <span>{triggerLabel}</span>
                  </>
                ) : (
                  triggerLabel
                )}
              </span>
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                isGold ? 'text-[#FEC70A]' : 'text-zinc-400'
              } ${open ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            initial={{opacity: 0, y: -4, scale: 0.98}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: -4, scale: 0.98}}
            transition={{duration: 0.14, ease: [0.16, 1, 0.3, 1]}}
            className={`absolute top-full mt-1.5 z-50 rounded-2xl border border-[#F7DBB0]/15 bg-[#09090B]/95 backdrop-blur-xl p-1.5 shadow-2xl shadow-black/85 ${
              fullWidth ? 'left-0 right-0' : 'min-w-[172px]'
            } ${align === 'right' ? 'right-0' : 'left-0'}`}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <li key={opt.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full min-h-[38px] items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#FEC70A]/15 text-[#FEC70A] font-bold'
                        : 'text-zinc-300 font-medium hover:bg-white/[0.06] hover:text-[#FAF4EA]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-[#FEC70A]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
