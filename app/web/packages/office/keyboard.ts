export const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export type Shortcut = {
  /** 文字・数字のキーは e.code（"KeyN"、"Digit0"）、矢印などは e.key（"ArrowDown"）。keys に複数書けば、どれでもよい */
  keys: readonly string[];
  /** Mac は ⌘、Windows は Ctrl */
  mod?: boolean;
  /** Mac でも Command ではなく Control を使う互換キー */
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  /** Shift を押していてもいなくてもよい（「:」のように、キーボードによって Shift が要る文字） */
  anyShift?: boolean;
  /** Mac だけで使う（Windows では windows のキーだけ） */
  macOnly?: boolean;
  /** 画面に出すときのキーの書き方（keys[0] が "Quote" でも「:」と出すときなど） */
  label?: string;
  /** ほかに合うキー（キーボードによって押し方が違う文字など）。画面には出さない */
  also?: readonly ShortcutKeys[];
  /** Windows だけで使う別のキー（やり直す：Ctrl+Y） */
  windows?: ShortcutKeys;
};
type ShortcutKeys = Omit<Shortcut, "windows" | "also">;

export const OFFICE_SHORTCUTS = {
  commandPalette: { keys: ["KeyK"], mod: true },
  find: { keys: ["KeyF"], mod: true },
  replace: { keys: ["KeyF"], mod: true, alt: true, windows: { keys: ["KeyH"], mod: true } },
  findNext: { keys: ["KeyG"], mod: true, windows: { keys: ["F3"] } },
  findPrevious: { keys: ["KeyG"], mod: true, shift: true, windows: { keys: ["F3"], shift: true } },
  openSample: { keys: ["KeyN"], mod: true, alt: true, shift: true },
  open: { keys: ["KeyO"], mod: true },
  newDocument: { keys: ["KeyN"], mod: true, alt: true },
  save: { keys: ["KeyS"], mod: true },
  saveAs: { keys: ["KeyS"], mod: true, shift: true },
  undo: { keys: ["KeyZ"], mod: true },
  redo: { keys: ["KeyZ"], mod: true, shift: true, windows: { keys: ["KeyY"], mod: true } },
  newTab: { keys: ["KeyT"], mod: true, alt: true },
  previousTab: { keys: ["ArrowUp"], mod: true, alt: true },
  nextTab: { keys: ["ArrowDown"], mod: true, alt: true },
  moveTabBackward: { keys: ["ArrowUp"], mod: true, alt: true, shift: true },
  moveTabForward: { keys: ["ArrowDown"], mod: true, alt: true, shift: true },
  toggleTheme: { keys: ["KeyD"], mod: true, alt: true, shift: true },
  toggleSidebar: { keys: ["Digit1"], mod: true, alt: true },
  togglePanel: { keys: ["Digit2"], mod: true, alt: true },
} as const satisfies Record<string, Shortcut>;

export type KeyLike = Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

function matchesOne(e: KeyLike, s: ShortcutKeys, mac: boolean): boolean {
  if (s.macOnly && !mac) return false;
  if (e.metaKey !== (mac && !!s.mod) || e.ctrlKey !== (!!s.ctrl || (!mac && !!s.mod))) return false;
  if (e.altKey !== !!s.alt || (!s.anyShift && e.shiftKey !== !!s.shift)) return false;
  return s.keys.some((k) => k === e.code || k === e.key);
}

/** キーの押し方がショートカットに合うか */
export function matchesShortcut(e: KeyLike, s: Shortcut, mac = IS_MAC): boolean {
  if (matchesOne(e, s, mac) || s.also?.some((a) => matchesOne(e, a, mac))) return true;
  return !mac && s.windows !== undefined && matchesOne(e, s.windows, mac);
}

const KEY_LABELS: Record<string, string> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Equal: "+",
  Minus: "-",
  Semicolon: ";",
  Backspace: "⌫",
  Enter: "Enter",
};

function keyLabel(key: string): string {
  if (KEY_LABELS[key]) return KEY_LABELS[key];
  if (key.startsWith("Key")) return key.slice(3);
  if (key.startsWith("Digit")) return key.slice(5);
  return key;
}

/** 画面に出す書き方。Mac は「⌥⌘N」、Windows は「Ctrl+Alt+N」 */
export function formatShortcut(s: Shortcut, mac = IS_MAC): string {
  const target = primaryShortcut(s, mac);
  const key = target.label ?? keyLabel(target.keys[0]!);
  if (mac) return `${target.ctrl ? "⌃" : ""}${target.shift ? "⇧" : ""}${target.alt ? "⌥" : ""}${target.mod ? "⌘" : ""}${key}`;
  return [target.mod || target.ctrl ? "Ctrl" : "", target.alt ? "Alt" : "", target.shift ? "Shift" : "", key].filter(Boolean).join("+");
}

/** 表示用の第一候補。別の OS 向けのキーを受け付けない場合にも使う。 */
export function primaryShortcut({ windows, also, ...keys }: Shortcut, mac = IS_MAC): ShortcutKeys {
  return !mac && windows ? windows : keys;
}

/** aria-keyshortcuts は記号の代わりに KeyboardEvent.key の名前を使う。 */
export function ariaShortcut(s: Shortcut, mac = IS_MAC): string {
  const target = primaryShortcut(s, mac);
  const code = target.keys[0]!;
  const key = code.replace(/^(Key|Digit)(?=[A-Z0-9]$)/, "");
  const mod = target.ctrl ? "Control" : target.mod ? (mac ? "Meta" : "Control") : "";
  return [mod, target.alt ? "Alt" : "", target.shift ? "Shift" : "", key].filter(Boolean).join("+");
}
