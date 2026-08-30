import { useEffect, useRef, useState } from "react";
import type { ReactNode, SVGProps } from "react";
import type { Toast } from "../types";

/* ---------------- icons ---------------- */

type IP = SVGProps<SVGSVGElement> & { size?: number };

function I({ size = 15, children, ...rest }: IP & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      {children}
    </svg>
  );
}

export const IconLogo = ({ size = 20, ...r }: IP) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden {...r}>
    <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#101A30" stroke="#2C3F6B" />
    <path d="M10 23V9h11M10 16h8" stroke="#FF8A3D" strokeWidth="3" strokeLinecap="round" />
    <circle cx="23" cy="23" r="2.6" fill="#57D9E8" />
  </svg>
);
export const IconFolder = (p: IP) => <I {...p}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" /></I>;
export const IconFolderOpen = (p: IP) => <I {...p}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H7.5a2 2 0 0 0-1.9 1.4L3 18V7z" /><path d="M3 18l2.6-6.4A2 2 0 0 1 7.5 10H21l-2.4 7.2a2 2 0 0 1-1.9 1.3H5a2 2 0 0 1-2-1.5z" /></I>;
export const IconFilePy = (p: IP) => <I {...p}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6z" /><path d="M14 3v6h6" /><path d="M8.5 13.5h2.2a1.3 1.3 0 0 1 0 2.6H9.3v1.4M15.5 13.5h-2.2a1.3 1.3 0 0 0 0 2.6h1.4v1.4" strokeWidth={1.4} /></I>;
export const IconFile = (p: IP) => <I {...p}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6z" /><path d="M14 3v6h6" /></I>;
export const IconPlay = (p: IP) => <I {...p}><path d="M7 5.5v13l11-6.5-11-6.5z" /></I>;
export const IconZap = (p: IP) => <I {...p}><path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2z" /></I>;
export const IconLoop = (p: IP) => <I {...p}><path d="M17 2.5 21 6l-4 3.5" /><path d="M21 6H8a5 5 0 0 0-5 5v1" /><path d="M7 21.5 3 18l4-3.5" /><path d="M3 18h13a5 5 0 0 0 5-5v-1" /></I>;
export const IconBug = (p: IP) => <I {...p}><path d="M9 7a3 3 0 0 1 6 0v1H9V7z" /><path d="M8 8h8a3 3 0 0 1 3 3v3a7 7 0 0 1-14 0v-3a3 3 0 0 1 3-3z" /><path d="M12 8v13M5 12H2M22 12h-3M6 19l-2.5 2M18 19l2.5 2M6 6 3.5 4M18 6l2.5-2" /></I>;
export const IconWrench = (p: IP) => <I {...p}><path d="M14.7 6.3a4.5 4.5 0 0 0-6 5.6L3 17.6V21h3.4l5.7-5.7a4.5 4.5 0 0 0 5.6-6L14.5 12l-2.5-2.5 2.7-3.2z" /></I>;
export const IconSettings = (p: IP) => <I {...p}><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.64 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.09a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" /></I>;
export const IconSave = (p: IP) => <I {...p}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><path d="M17 21v-8H7v8M7 3v5h8" /></I>;
export const IconPlus = (p: IP) => <I {...p}><path d="M12 5v14M5 12h14" /></I>;
export const IconX = (p: IP) => <I {...p}><path d="M18 6 6 18M6 6l12 12" /></I>;
export const IconCheck = (p: IP) => <I {...p}><path d="M20 6 9 17l-5-5" /></I>;
export const IconAlert = (p: IP) => <I {...p}><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></I>;
export const IconInfo = (p: IP) => <I {...p}><circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" /></I>;
export const IconTerminal = (p: IP) => <I {...p}><path d="M4 17l6-5-6-5M12 19h8" /></I>;
export const IconChevron = (p: IP) => <I {...p}><path d="m9 6 6 6-6 6" /></I>;
export const IconCopy = (p: IP) => <I {...p}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></I>;
export const IconExternal = (p: IP) => <I {...p}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><path d="M15 3h6v6M10 14 21 3" /></I>;
export const IconSend = (p: IP) => <I {...p}><path d="m22 2-7 20-4-9-9-4 20-7z" /></I>;
export const IconBot = (p: IP) => <I {...p}><rect x="4" y="8" width="16" height="11" rx="3" /><path d="M12 8V4M8 4h8" /><path d="M9 13h.01M15 13h.01" strokeWidth={2.6} /></I>;
export const IconShield = (p: IP) => <I {...p}><path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10z" /><path d="m9 11.5 2 2 4-4.5" /></I>;
export const IconGauge = (p: IP) => <I {...p}><path d="M12 15l3.5-5.5" /><path d="M3.5 18a9 9 0 1 1 17 0" /></I>;
export const IconSearch = (p: IP) => <I {...p}><circle cx="11" cy="11" r="7" /><path d="m21 21-4-4" /></I>;
export const IconDownload = (p: IP) => <I {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></I>;
export const IconTree = (p: IP) => <I {...p}><path d="M4 4h6v6H4zM14 14h6v6h-6zM4 14v-2a2 2 0 0 1 2-2h10M17 14v-2a2 2 0 0 0-2-2h-2" /></I>;
export const IconSpark = (p: IP) => <I {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" /></I>;
export const IconBook = (p: IP) => <I {...p}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></I>;
export const IconEye = (p: IP) => <I {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></I>;
export const IconHammer = (p: IP) => <I {...p}><path d="m14 4 6 6-2.5 2.5-6-6L14 4z" /><path d="M11.5 6.5 3 15l3 3 8.5-8.5" /></I>;
export const IconSidebar = (p: IP) => <I {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9.5 4v16" /></I>;
export const IconPanelBottom = (p: IP) => <I {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 14.5h18" /></I>;
export const IconCommand = (p: IP) => <I {...p}><path d="M9 9V6a3 3 0 1 0-3 3h3zm0 0v6m0-6h6m-6 6H6a3 3 0 1 0 3 3v-3zm6-6V6a3 3 0 1 1 3 3h-3zm0 0v6m0 0h3a3 3 0 1 1-3 3v-3z" /></I>;
export const IconGitBranch = (p: IP) => <I {...p}><circle cx="6" cy="5" r="2.2" /><circle cx="6" cy="19" r="2.2" /><circle cx="18" cy="7" r="2.2" /><path d="M6 7.2v9.6M18 9.2c0 3.4-2.8 4.8-6 5.3-2 .35-3.6 1-4.3 2.3" /></I>;
export const IconLayout = (p: IP) => <I {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M10 10v10" /></I>;

/* ---------------- widgets ---------------- */

export function Led({ tone, pulse = false }: { tone: "ok" | "warn" | "err" | "arc" | "ember" | "off"; pulse?: boolean }) {
  return <span className={`led ${tone === "off" ? "" : `led-${tone}`} ${pulse ? "led-pulse" : ""}`} />;
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="relative inline-flex h-[20px] w-[36px] flex-none items-center rounded-full border transition-colors duration-200"
      style={{
        background: on ? "linear-gradient(180deg,#ffa463,#f0731f)" : "rgba(26,41,71,.6)",
        borderColor: on ? "#ffb87e" : "var(--color-line-700)",
      }}
    >
      <span
        className="absolute h-[14px] w-[14px] rounded-full bg-ink-950 shadow transition-all duration-200"
        style={{ left: on ? 18 : 3, background: on ? "#1b0d02" : "var(--color-fog-500)" }}
      />
    </button>
  );
}

export function useCountUp(target: number, dur = 900): number {
  const [val, setVal] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const from = prev.current;
    prev.current = target;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(from + (target - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, dur]);
  return val;
}

export function Meter({ value, tone, label }: { value: number; tone: "ember" | "arc" | "ok" | "warn" | "err" | "info"; label: string }) {
  const color =
    tone === "ember" ? "#ff8a3d" : tone === "arc" ? "#57d9e8" : tone === "ok" ? "#4ade80" : tone === "warn" ? "#ffc24b" : tone === "err" ? "#ff6b6b" : "#63b3ff";
  const shown = useCountUp(value);
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-fog-400">{label}</span>
        <span className="tabular font-mono text-[12px] font-semibold" style={{ color }}>{shown}</span>
      </div>
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${Math.max(2, value)}%`, background: `linear-gradient(90deg, ${color}66, ${color})` }} />
      </div>
    </div>
  );
}

export function GradeBadge({ grade, score }: { grade: string; score: number }) {
  const shown = useCountUp(score, 1100);
  const color = score >= 90 ? "#4ade80" : score >= 75 ? "#ffc24b" : "#ff6b6b";
  return (
    <div className="flex items-center gap-3">
      <div
        className="flex h-14 w-14 flex-none items-center justify-center rounded-xl border font-display text-2xl font-bold"
        style={{ color, borderColor: `${color}55`, background: `${color}14`, textShadow: `0 0 18px ${color}66` }}
      >
        {grade}
      </div>
      <div>
        <div className="tabular font-display text-3xl font-bold leading-none text-fog-100">
          {shown}
          <span className="text-base font-semibold text-fog-500">/100</span>
        </div>
        <div className="mt-1 text-[11px] uppercase tracking-[0.16em] text-fog-500">quality gate</div>
      </div>
    </div>
  );
}

export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="animate-spin" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function ToastStack({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: string) => void }) {
  return (
    <div className="pointer-events-none fixed bottom-10 right-4 z-[90] flex w-[320px] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="toast-in pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 shadow-xl"
          style={{
            background: "linear-gradient(180deg,#14203a,#101a30)",
            borderColor: t.kind === "ok" ? "rgba(74,222,128,.4)" : t.kind === "err" ? "rgba(240,74,74,.45)" : t.kind === "warn" ? "rgba(255,194,75,.4)" : "var(--color-line-600)",
          }}
        >
          <span className="mt-0.5">
            {t.kind === "ok" ? <IconCheck size={14} className="text-ok-400" /> : t.kind === "err" ? <IconAlert size={14} className="text-err-400" /> : t.kind === "warn" ? <IconAlert size={14} className="text-warn-400" /> : <IconInfo size={14} className="text-info-400" />}
          </span>
          <span className="min-w-0 flex-1 text-[12.5px] leading-snug text-fog-200">{t.text}</span>
          <button onClick={() => dismiss(t.id)} className="text-fog-500 transition-colors hover:text-fog-200" aria-label="Dismiss">
            <IconX size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, width = 560 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-6" role="dialog" aria-modal>
      <div className="absolute inset-0 bg-ink-950/70 backdrop-blur-[3px]" onClick={onClose} />
      <div className="rise-in panel relative max-h-[85vh] w-full overflow-hidden rounded-xl shadow-2xl" style={{ maxWidth: width }}>
        <div className="flex items-center justify-between border-b border-line-800 px-5 py-3.5">
          <h2 className="font-display text-[15px] font-bold text-fog-100">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-fog-500 transition-colors hover:bg-ink-700 hover:text-fog-100" aria-label="Close">
            <IconX size={16} />
          </button>
        </div>
        <div className="scroll-slim max-h-[calc(85vh-54px)] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="mb-2 font-display text-[11px] font-bold uppercase tracking-[0.16em] text-fog-500">{children}</div>;
}
