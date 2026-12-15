import {createContext, type ReactNode, type RefObject, useContext, useEffect, useRef} from "react";

/* -------------------------------------------------------------------------- */
/* Key normalisation                                                          */
/* "f1", "F1", "ctrl+k", "Control+K" all resolve to the same canonical combo. */
/* -------------------------------------------------------------------------- */

const MODIFIERS = ["Ctrl", "Alt", "Shift", "Meta"] as const;

const KEY_ALIASES: Record<string, string> = {
  ESCAPE: "Esc",
  ESC: "Esc",
  RETURN: "Enter",
  ENTER: "Enter",
  SPACE: "Space",
  DELETE: "Del",
  DEL: "Del",
  BACKSPACE: "Backspace",
  TAB: "Tab",
  PLUS: "+",
  CONTROL: "Ctrl",
  CTRL: "Ctrl",
  OPTION: "Alt",
  ALT: "Alt",
  SHIFT: "Shift",
  CMD: "Meta",
  COMMAND: "Meta",
  WIN: "Meta",
  META: "Meta",
  PAGEUP: "PgUp",
  PAGEDOWN: "PgDn",
  ARROWUP: "Up",
  ARROWDOWN: "Down",
  ARROWLEFT: "Left",
  ARROWRIGHT: "Right",
};

const ARIA_NAMES: Record<string, string> = {
  Ctrl: "Control",
  Esc: "Escape",
  Del: "Delete",
  PgUp: "PageUp",
  PgDn: "PageDown",
  Up: "ArrowUp",
  Down: "ArrowDown",
  Left: "ArrowLeft",
  Right: "ArrowRight",
};

function normalizePart(part: string) {
  const upper = part.trim().toUpperCase();
  return KEY_ALIASES[upper] ?? upper;
}

/** Turns "ctrl+k" into "Ctrl+K" so any spelling of a combo compares equal. */
export function canonicalCombo(combo: string) {
  const parts = combo.split("+").map(normalizePart).filter(Boolean);
  const modifiers = MODIFIERS.filter((modifier) => parts.includes(modifier));
  const key = [...parts].reverse().find((part) => !(MODIFIERS as readonly string[]).includes(part));
  return [...modifiers, key ?? ""].filter(Boolean).join("+");
}

/** Value for the `aria-keyshortcuts` attribute, e.g. "Control+K". */
export function ariaKeyShortcuts(combo: string) {
  return canonicalCombo(combo)
    .split("+")
    .map((part) => ARIA_NAMES[part] ?? part)
    .join("+");
}

function comboFromEvent(event: KeyboardEvent) {
  let key: string;
  if (event.code.startsWith("Key")) key = event.code.slice(3);
  else if (event.code.startsWith("Digit")) key = event.code.slice(5);
  else key = normalizePart(event.key === " " ? "Space" : event.key);

  if ((MODIFIERS as readonly string[]).includes(key)) return undefined; // modifier pressed on its own

  const modifiers = [
    event.ctrlKey && "Ctrl",
    event.altKey && "Alt",
    event.shiftKey && "Shift",
    event.metaKey && "Meta",
  ].filter(Boolean) as string[];

  return [...modifiers, key].join("+");
}

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

type HotkeyScopeRef = RefObject<HTMLElement | null>;

const hotkeyScopeContext = createContext<HotkeyScopeRef | null>(null);

export function HotkeyScopeProvider({
  scopeRef,
  children,
}: {
  scopeRef: HotkeyScopeRef;
  children: ReactNode;
}) {
  return <hotkeyScopeContext.Provider value={scopeRef}>{children}</hotkeyScopeContext.Provider>;
}

function openModal() {
  const modals = document.querySelectorAll<HTMLElement>('[aria-modal="true"]');
  return modals.item(modals.length - 1);
}

/* -------------------------------------------------------------------------- */
/* useHotkeys                                                                 */

/* -------------------------------------------------------------------------- */

export interface Hotkey {
  /** "F1"–"F12", a letter ("A"), or a combo ("Ctrl+K"). */
  keys: string;
  /** Called when the key is pressed. */
  onTrigger?: (event: KeyboardEvent) => void;
  /**
   * An element to operate: inputs, textareas and selects are focused (and selected),
   * everything else (a button, a div with an onClick, a link) is clicked.
   * Runs before `onTrigger` if both are given.
   */
  target?: RefObject<HTMLElement | null>;
  /**
   * Fire while the person is typing in a field. Defaults to true for F-keys and
   * combos with a modifier, false for plain letters so typing a search never
   * triggers an action.
   */
  allowInInput?: boolean;
}

export function useHotkeys(hotkeys: Hotkey[], enabled = true) {
  const latest = useRef(hotkeys);
  latest.current = hotkeys;
  const scopeRef = useContext(hotkeyScopeContext);

  useEffect(() => {
    if (!enabled) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.isComposing) return;

      const modal = openModal();
      if (scopeRef?.current) {
        if (!(event.target instanceof Node) || !scopeRef.current.contains(event.target)) return;
      } else if (modal) {
        return;
      }

      const combo = comboFromEvent(event);
      if (!combo) return;

      const match = latest.current.find((hotkey) => canonicalCombo(hotkey.keys) === combo);
      if (!match) return;

      const allowInInput = match.allowInInput ?? (combo.includes("+") || /^F\d{1,2}$/.test(combo));
      if (!allowInInput && isTyping(event.target)) return;

      // Stops the browser's own handling (F1 help, F3 find, F5 reload, ...).
      event.preventDefault();
      if (event.repeat) return; // holding a key never fires an action twice

      const element = match.target?.current;
      if (element) {
        if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
          element.focus();
          try {
            element.select();
          } catch {
            /* some input types do not support select() */
          }
        } else if (element instanceof HTMLSelectElement) {
          element.focus();
        } else {
          element.click();
        }
      }
      match.onTrigger?.(event);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, scopeRef]);
}

/* -------------------------------------------------------------------------- */
/* KeyTag and KeyLabel                                                        */
/* -------------------------------------------------------------------------- */

export type KeyTone = "onLight" | "onDark" | "onAccent";

const toneClasses: Record<KeyTone, string> = {
  onLight: "border-[#c5d0c7] bg-white text-[#40564a]",
  onDark: "border-white/30 bg-white/15 text-white",
  onAccent: "border-[#173b32]/30 bg-[#173b32]/10 text-[#173b32]",
};

/** A small keycap showing a value such as "F1", "A" or "Ctrl+K". */
export function KeyTag({
                         value,
                         tone = "onLight",
                         className = "",
                       }: {
  value: string;
  tone?: KeyTone;
  className?: string;
}) {
  return (
    <kbd
      className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md border px-1.5 font-sans text-[11px] font-bold normal-case leading-none tracking-wide tabular-nums ${toneClasses[tone]} ${className}`}
    >
      {canonicalCombo(value)}
    </kbd>
  );
}

/** Button label with an optional trailing key tag: <KeyLabel hotkey="F9">Checkout</KeyLabel> */
export function KeyLabel({
                           children,
                           hotkey,
                           tone = "onLight",
                           className = "",
                         }: {
  children: ReactNode;
  hotkey?: string;
  tone?: KeyTone;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center justify-center gap-2 ${className}`}>
      <span>{children}</span>
      {hotkey && <KeyTag tone={tone} value={hotkey}/>}
    </span>
  );
}
