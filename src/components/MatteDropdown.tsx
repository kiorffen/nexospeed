import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
  sublabel?: string;
  dotColor?: string;
  rightText?: string;
}

interface MatteDropdownProps {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  align?: "left" | "right";
  menuWidth?: string;
  footer?: ReactNode;
}

/**
 * 自定义哑光扁平下拉菜单（替代系统原生亮面 <select>）
 */
export function MatteDropdown({
  value,
  options,
  onChange,
  disabled = false,
  align = "right",
  menuWidth = "w-64",
  footer,
}: MatteDropdownProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={wrapRef} className="relative no-drag">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="matte-btn h-7 px-2.5 rounded-md border flex items-center gap-1.5 text-xs disabled:opacity-50 cursor-pointer"
        style={{
          backgroundColor: "var(--card)",
          borderColor: open ? "var(--accent)" : "var(--border)",
          color: "var(--fg)",
        }}
      >
        {current?.dotColor && (
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: current.dotColor }}
          />
        )}
        <span className="max-w-[144px] truncate">{current?.label ?? "选择"}</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
      </button>

      {open && (
        <div
          className={`popover-shadow absolute top-full mt-1.5 ${align === "right" ? "right-0" : "left-0"} ${menuWidth} rounded-lg border p-1 z-40`}
          style={{
            backgroundColor: "var(--card)",
            borderColor: "var(--border)",
          }}
        >
          <div className="max-h-60 overflow-y-auto slim-scroll space-y-0.5">
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-md text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? "var(--card-hover)" : "transparent",
                    color: "var(--fg)",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {opt.dotColor && (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: opt.dotColor }}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-medium">{opt.label}</div>
                      {opt.sublabel && (
                        <div
                          className="truncate text-[11px] mt-0.5"
                          style={{ color: "var(--fg-subtle)" }}
                        >
                          {opt.sublabel}
                        </div>
                      )}
                    </div>
                  </div>
                  {opt.rightText && (
                    <span
                      className="font-mono text-[11px] shrink-0"
                      style={{ color: active ? "var(--accent)" : "var(--fg-muted)" }}
                    >
                      {opt.rightText}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {footer && (
            <div
              className="mt-1 pt-1 border-t"
              style={{ borderColor: "var(--border)" }}
              onClick={() => setOpen(false)}
            >
              {footer}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
