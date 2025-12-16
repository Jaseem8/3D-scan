import { useEffect, useRef, useState } from "react";
import type { SampleDataset } from "../types";

interface SampleSelectProps {
  id: string;
  samples: SampleDataset[];
  selectedId: string;
  disabled?: boolean;
  onSelect: (sampleId: string) => void;
}

export function SampleSelect({
  id,
  samples,
  selectedId,
  disabled = false,
  onSelect,
}: SampleSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const selected = samples.find((s) => s.id === selectedId) ?? samples[0];

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const filtered = query.trim()
    ? samples.filter(
        (s) =>
          s.name.toLowerCase().includes(query.toLowerCase()) ||
          s.description.toLowerCase().includes(query.toLowerCase())
      )
    : samples;

  return (
    <div className="sample-select" ref={wrapRef}>
      <button
        id={id}
        type="button"
        className="sample-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="sample-trigger-text">
          {selected ? selected.name : "Select sample model"}
        </span>
        <span className="sample-trigger-meta">
          {selected ? `${Math.round(selected.points_approx / 1000)}k` : ""} ▾
        </span>
      </button>

      {open && (
        <div className="sample-popover" role="listbox" aria-labelledby={id}>
          <input
            type="text"
            className="sample-search"
            placeholder="Filter models..."
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="sample-options">
            {filtered.length === 0 ? (
              <div className="sample-empty">No matching models</div>
            ) : (
              filtered.map((s) => {
                const isSelected = s.id === selectedId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`sample-option ${isSelected ? "selected" : ""}`}
                    onClick={() => {
                      onSelect(s.id);
                      setOpen(false);
                      setQuery("");
                    }}
                  >
                    <div className="sample-opt-top">
                      <strong>{s.name}</strong>
                      <span>{s.points_approx.toLocaleString()} pts</span>
                    </div>
                    <small>{s.description}</small>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
