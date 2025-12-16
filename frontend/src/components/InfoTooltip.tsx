import { useState } from "react";

interface InfoTooltipProps {
  title: string;
  layman: string;
  technical: string;
  tradeoff: string;
}

export function InfoTooltip({ title, layman, technical, tradeoff }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="info-wrap">
      <button
        type="button"
        className="info-btn"
        aria-label={`Info about ${title}`}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
      >
        i
      </button>
      {open && (
        <div className="info-card" role="note">
          <div className="info-card-head">
            <strong>{title}</strong>
            <button
              type="button"
              className="info-close"
              aria-label="Close"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
              }}
            >
              ×
            </button>
          </div>
          <p>
            <span className="info-tag">Layman:</span> {layman}
          </p>
          <p>
            <span className="info-tag">Technical:</span> {technical}
          </p>
          <p>
            <span className="info-tag">Tradeoff:</span> {tradeoff}
          </p>
        </div>
      )}
    </span>
  );
}
