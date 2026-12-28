import * as React from "react";

export function SettingRow({ children }: { children: React.ReactNode }) {
  return <label className="office-setting">{children}</label>;
}

// 24×24。外側の SVG とアクセシブルな名前は各ボタンが指定する。
export const glyphs = {
  folder: <>
    <path d="M3 19V6a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v2" />
    <path d="M3 19l3-8h15l-3 8z" />
  </>,
  file: <>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 12h6M9 16h4" />
  </>,
  saveIcon: <>
    <path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
    <path d="M7 3v5h8V3" />
    <path d="M7 21v-7h10v7" />
  </>,
  undoIcon: <>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
  </>,
  plus: <>
    <path d="M12 5v14M5 12h14" />
  </>,
  down: <>
    <path d="M6 9l6 6 6-6" />
  </>,
  sun: <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </>,
  moon: <>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </>,
};

// 入力中の選択を保ち、利用できない操作には理由を返せるボタン。
export function OfficeButton({ blocked, ...props }: React.ComponentProps<"button"> & {
  blocked?: (() => void) | undefined;
}) {
  return React.createElement("button", {
    type: "button", ...props,
    "aria-disabled": blocked ? true : props["aria-disabled"],
    onMouseDown: blocked ? (event: React.MouseEvent) => event.preventDefault() : props.onMouseDown,
    onClick: blocked ?? props.onClick,
  });
}

// 表示中のタブなど、説明が変わるボタンにも対応するため表示時に属性を読む。
export function ShortcutHint({ id }: { id?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const tip = ref.current;
    if (!tip?.showPopover) return;
    const controller = new AbortController();
    const signal = controller.signal;
    let timer = 0;
    let anchor: HTMLElement | null = null;
    const hide = () => {
      window.clearTimeout(timer);
      anchor = null;
      if (tip.matches(":popover-open")) tip.hidePopover();
    };
    const enter = (event: PointerEvent | FocusEvent) => {
      if ("pointerType" in event && event.pointerType === "touch") return;
      const button = event.target instanceof Element && event.target.closest<HTMLElement>("button[data-keys]");
      if (!button || anchor === button) return;
      // title がある操作のマウス表示はブラウザに任せ、二重に表示しない。
      if (event.type === "pointerover" && button.title) return;
      if (event.type === "focusin" && !button.matches(":focus-visible")) return;
      hide();
      anchor = button;
      timer = window.setTimeout(() => {
        if (!button.dataset.keys || !button.getClientRects().length) return;
        tip.querySelector("span")!.textContent = button.dataset.hint ?? button.getAttribute("aria-label");
        tip.querySelector("kbd")!.textContent = button.dataset.keys;
        const box = button.getBoundingClientRect();
        tip.showPopover();
        const x = box.left + (box.width - tip.offsetWidth) / 2;
        const below = box.bottom + 7;
        tip.style.left = Math.max(6, Math.min(x, innerWidth - tip.offsetWidth - 6)) + "px";
        tip.style.top = (below + tip.offsetHeight + 6 <= innerHeight ? below : Math.max(6, box.top - tip.offsetHeight - 7)) + "px";
      }, 250);
    };
    function leave(event: MouseEvent | FocusEvent) {
      if (anchor && !(event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget))) hide();
    }
    document.addEventListener("pointerover", enter, { signal });
    document.addEventListener("focusin", enter, { signal });
    document.addEventListener("pointerout", leave, { signal });
    document.addEventListener("focusout", leave, { signal });
    for (const name of ["pointerdown", "keydown", "scroll", "resize", "blur"]) {
      window.addEventListener(name, hide, { capture: true, signal });
    }
    return () => { controller.abort(); hide(); };
  }, []);
  return <div className="office-hint" id={id} ref={ref} role="tooltip" popover="manual"><span /><kbd /></div>;
}

export function PanelButton({ open, label, ...props }: React.ComponentProps<typeof OfficeButton> & {
  open: boolean;
  label: string;
}) {
  return <OfficeButton {...props} aria-expanded={open} aria-label={label} data-hint={label} />;
}

/** 下のボタン（「キャンセル」「削除する」など）のあいだを ←→ で移る。端では止まる */
function moveAmongButtons(e: React.KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (e.nativeEvent.isComposing || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
  const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  e.preventDefault();
  buttons[index + (e.key === "ArrowLeft" ? -1 : 1)]?.focus();
}

export function DialogActions({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={"office-actions " + className} onKeyDown={moveAmongButtons}>{children}</div>;
}
