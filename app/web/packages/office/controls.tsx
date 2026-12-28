import * as React from "react";

export function SettingRow({ children }: { children: React.ReactNode }) {
  return <label className="office-setting">{children}</label>;
}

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
      const button = event.target instanceof Element && event.target.closest<HTMLElement>("[data-hint],button[data-keys]");
      const canvas = event.target instanceof HTMLCanvasElement && "clientX" in event;
      if (canvas) hide();
      if (!button || anchor === button) return;
      if (event.type === "focusin" && !button.matches(":focus-visible")) return;
      hide();
      anchor = button;
      timer = window.setTimeout(() => {
        if ((!button.dataset.keys && !button.dataset.hint) || !button.getClientRects().length) return;
        const hint = button.dataset.hint;
        const shortcut = button.dataset.keys;
        tip.querySelector("span")!.textContent = shortcut && hint?.includes(shortcut)
          ? button.getAttribute("aria-label") ?? button.textContent?.trim() ?? ""
          : hint ?? button.getAttribute("aria-label");
        const keys = tip.querySelector("kbd")!;
        keys.hidden = !button.dataset.keys;
        keys.textContent = button.dataset.keys ?? "";
        const box = button.getBoundingClientRect();
        tip.showPopover();
        const x = canvas ? event.clientX + 10 : box.left + (box.width - tip.offsetWidth) / 2;
        const below = canvas ? event.clientY + 18 : box.bottom + 7;
        tip.style.left = Math.max(6, Math.min(x, innerWidth - tip.offsetWidth - 6)) + "px";
        tip.style.top = (below + tip.offsetHeight + 6 <= innerHeight ? below : Math.max(6, (canvas ? event.clientY : box.top) - tip.offsetHeight - 7)) + "px";
      }, 250);
    };
    function leave(event: MouseEvent | FocusEvent) {
      if (anchor && !(event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget))) hide();
    }
    document.addEventListener("pointerover", enter, { signal });
    // 同じ canvas の中でも、指している列やボタンによって説明が変わる。
    document.addEventListener("pointermove", event => {
      if (event.target instanceof HTMLCanvasElement && !event.buttons) enter(event);
    }, { signal });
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
  return <OfficeButton data-hint={label} {...props} aria-expanded={open} aria-label={label} />;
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

export { Choice, OfficeSelect } from "./Choice";

type ConfirmationProps = {
  title: string;
  message: React.ReactNode;
  action: string;
  cancel?: string | undefined;
  danger?: boolean | undefined;
  busy?: boolean;
  onAnswer: (accepted: boolean) => void;
};

// キャンセルを先頭に置き、確定操作にフォーカスした状態で開かない。
export function Confirmation({ title, message, action, cancel, danger, busy, onAnswer }: ConfirmationProps) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  React.useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} id="confirmation" role="dialog" className="modal"
      aria-labelledby="confirmationTitle" aria-describedby="confirmationText"
      onCancel={event => { event.preventDefault(); if (!busy) onAnswer(false); }}>
      <h2 className="modal-title" id="confirmationTitle">{title}</h2>
      <div className="modal-body" id="confirmationText">{message}</div>
      <DialogActions className="modal-footer">
        {cancel && <OfficeButton id="confirmCancel" className="btn" disabled={busy}
          onClick={() => onAnswer(false)}>{cancel}</OfficeButton>}
        <OfficeButton id="confirmAccept" className={`btn primary${danger ? " danger" : ""}`}
          data-danger={danger} disabled={busy} onClick={() => onAnswer(true)}>{action}</OfficeButton>
      </DialogActions>
    </dialog>
  );
}
