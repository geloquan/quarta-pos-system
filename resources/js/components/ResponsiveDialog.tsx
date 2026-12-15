import {type ReactNode, useEffect, useId, useRef} from "react";
import {HotkeyScopeProvider} from "../pages/POS/Hotkeys";

interface ResponsiveDialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  size?: "sm" | "md";
}

const SIZES = {
  sm: "md:max-w-lg",
  md: "md:max-w-2xl",
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Centered modal at md+, bottom sheet below md. */
export default function ResponsiveDialog({open, onClose, title, children, size = "sm"}: ResponsiveDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const items = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <HotkeyScopeProvider scopeRef={panelRef}>
      <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
        <div className="absolute inset-0 bg-[#172a24]/40" onClick={onClose} aria-hidden="true"/>
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={`relative flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl md:max-h-[80vh] md:rounded-2xl ${SIZES[size]}`}
        >
          <div className="flex items-center justify-between border-b border-[#edf1ed] px-6 py-4">
            <h2 id={titleId} className="font-semibold text-[#263a30]">
              {title}
            </h2>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-sm font-medium text-[#63736a] hover:bg-[#f1f5ef] focus-visible:outline-2 focus-visible:outline-[#6c8b73]"
            >
              Close
            </button>
          </div>
          <div className="overflow-y-auto px-6 pb-[env(safe-area-inset-bottom)]">{children}</div>
        </div>
      </div>
    </HotkeyScopeProvider>
  );
}
