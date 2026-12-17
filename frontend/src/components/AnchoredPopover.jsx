import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function AnchoredPopover({
  anchorRect,
  onClose,
  onMouseEnter,
  onMouseLeave,
  title,
  subtitle,
  children,
}) {
  const popRef = useRef(null);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    const handleClickOutside = (e) => {
      if (popRef.current && !popRef.current.contains(e.target)) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    const timer = setTimeout(() => {
      window.addEventListener("mousedown", handleClickOutside);
    }, 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, [onClose]);

  if (!anchorRect) return null;

  const POP_WIDTH = 360;
  const POP_HEIGHT_EST = 350;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  let left = anchorRect.left + 8;
  if (left + POP_WIDTH > vw - 16) {
    left = Math.max(16, vw - POP_WIDTH - 16);
  }

  // Prefer opening above the hovered element; fall back below if near top edge
  let top = anchorRect.top - POP_HEIGHT_EST - 8;
  if (top < 12) {
    top = Math.min(vh - POP_HEIGHT_EST - 12, anchorRect.bottom + 8);
  }

  const maxHeight = Math.max(220, vh - top - 16);

  return (
    <div
      ref={popRef}
      className="anchored-popover"
      style={{
        top: `${top}px`,
        left: `${left}px`,
        width: `${POP_WIDTH}px`,
        maxHeight: `${maxHeight}px`,
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      role="dialog"
      aria-label={title}
    >
      <div className="anchored-popover-head">
        <div>
          <div className="anchored-popover-title">{title}</div>
          {subtitle && <div className="muted small">{subtitle}</div>}
        </div>
        <button
          type="button"
          className="icon-btn-sm"
          onClick={onClose}
          aria-label="Close popup"
        >
          <X size={14} />
        </button>
      </div>
      <div className="anchored-popover-body">{children}</div>
    </div>
  );
}
