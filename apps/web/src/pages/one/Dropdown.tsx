import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export type DropdownOption = {
  value: string;
  label: string;
};

export function Dropdown({
  label,
  value,
  options,
  onChange,
  disabled,
  searchable,
}: {
  label: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const showSearch = searchable ?? options.length > 5;
  const filtered = query.trim()
    ? options.filter((o) =>
        o.label.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : options;
  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    if (showSearch) searchRef.current?.focus();
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, showSearch]);

  useEffect(() => {
    if (open) {
      const i = filtered.findIndex((o) => o.value === value);
      setActive(i >= 0 ? i : 0);
    }
  }, [open, query, value]);

  function commit(val: string) {
    setOpen(false);
    setQuery('');
    if (val !== value) onChange(val);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery('');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[active]) {
      e.preventDefault();
      commit(filtered[active]!.value);
    }
  }

  return (
    <div className="dropdown" ref={wrap} onKeyDown={onKeyDown}>
      <button
        type="button"
        className="dropdownTrigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{selected?.label ?? ''}</span>
        <ChevronDown size={20} aria-hidden="true" />
      </button>
      {open && (
        <div className="dropdownMenu" role="listbox" id={listId} aria-label={label}>
          {showSearch && (
            <div className="dropdownSearch">
              <Search size={18} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                aria-label={label}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}
          {filtered.map((opt, idx) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={
                  'dropdownOption ' + (idx === active ? 'isActive' : '')
                }
                onMouseEnter={() => setActive(idx)}
                onClick={() => commit(opt.value)}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={20} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
