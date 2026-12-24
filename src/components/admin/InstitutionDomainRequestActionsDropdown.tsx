"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, MoreHorizontal, X } from "lucide-react";

export function InstitutionDomainRequestActionsDropdown({
  institutionName,
  disabled,
  onReview,
}: {
  institutionName: string;
  disabled: boolean;
  onReview: (nextStatus: "APPROVED" | "REJECTED") => void;
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onScrollOrResize = () => setOpen(false);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="sb-menu-trigger inline-flex items-center justify-center disabled:opacity-50"
        aria-label={`Actions for ${institutionName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          const rect = buttonRef.current?.getBoundingClientRect();
          if (rect) setMenuPos({ top: rect.bottom + 6, right: Math.max(8, window.innerWidth - rect.right) });
          setOpen((value) => !value);
        }}
      >
        {disabled ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
      </button>
      {open && !disabled && menuPos
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              className="sb-menu fixed z-menu w-44"
              style={{ top: menuPos.top, right: menuPos.right }}
            >
              <button
                type="button"
                role="menuitem"
                className="sb-menu-item flex items-center gap-2"
                onClick={() => { setOpen(false); onReview("APPROVED"); }}
              >
                <Check className="h-4 w-4 text-emerald-600" />
                <span>Approve request</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="sb-menu-item flex items-center gap-2"
                onClick={() => { setOpen(false); onReview("REJECTED"); }}
              >
                <X className="h-4 w-4 text-rose-600" />
                <span>Reject request</span>
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
