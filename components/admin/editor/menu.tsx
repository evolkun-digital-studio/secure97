"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

/** Toolbar button. mousedown is prevented so the editor keeps its selection. */
export function ToolButton({
  onClick,
  active,
  disabled,
  title,
  children,
  className = "",
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg px-1.5 text-[#3c4149] transition hover:bg-[#f1f2f4] disabled:opacity-35 ${
        active ? "bg-[#e8f0fd] text-[#0b6bde]" : ""
      } ${className}`}
    >
      {children}
    </button>
  );
}

/** Dropdown anchored to a trigger. Closes on outside click, Escape, or item click. */
export function Dropdown({
  trigger,
  title,
  children,
  align = "left",
  width = "w-56",
  active,
  up,
}: {
  trigger: ReactNode;
  title: string;
  children: (close: () => void) => ReactNode;
  align?: "left" | "right";
  width?: string;
  active?: boolean;
  up?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <ToolButton title={title} onClick={() => setOpen((o) => !o)} active={open || active}>
        {trigger}
      </ToolButton>
      {open && (
        <div
          role="menu"
          className={`absolute z-50 ${up ? "bottom-full mb-2" : "top-full mt-2"} ${align === "right" ? "right-0" : "left-0"} ${width} max-h-[70vh] overflow-y-auto rounded-2xl border border-[#e4e6ea] bg-white p-1.5 shadow-[0_12px_40px_-8px_rgba(16,24,40,0.18)]`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  icon,
  label,
  hint,
  onClick,
  active,
  disabled,
  danger,
}: {
  icon?: ReactNode;
  label: ReactNode;
  hint?: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[15px] transition hover:bg-[#f1f2f4] disabled:opacity-40 ${
        danger ? "text-[#d92d20]" : active ? "text-[#0b6bde]" : "text-[#15181d]"
      }`}
    >
      {icon && <span className="flex w-5 justify-center text-[#50565f]">{icon}</span>}
      <span className="flex-1">{label}</span>
      {hint && <kbd className="rounded-md bg-[#f1f2f4] px-1.5 py-0.5 font-sans text-xs text-[#50565f]">{hint}</kbd>}
    </button>
  );
}

export const MenuLabel = ({ children }: { children: ReactNode }) => <p className="px-2.5 pb-1 pt-2 text-xs font-medium text-[#8a9099]">{children}</p>;
export const MenuSep = () => <div className="my-1.5 border-t border-[#eceef1]" />;

export function Dialog({ title, onClose, children, width = "max-w-md" }: { title: string; onClose: () => void; children: ReactNode; width?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`w-full ${width} rounded-2xl bg-white p-5 shadow-2xl`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#15181d]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-[#8a9099] hover:bg-[#f1f2f4] hover:text-[#15181d]">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
