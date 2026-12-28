import * as React from "react";

type Option = { value: string; label: string; disabled?: boolean; hint?: string | undefined };
type Props = { label: string; options: Option[]; value: string; disabled: boolean; onChange: (value: string) => void };

function useChoice(prepare?: (target: HTMLElement) => void) {
  const list = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLElement | null>(null);
  const wasOpen = React.useRef(false);
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  function close() {
    list.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
    setOpen(false);
  }
  function show(target: HTMLElement) {
    if (list.current?.matches(":popover-open")) return close();
    prepare?.(target);
    trigger.current = target;
    setOpen(true);
  }
  React.useLayoutEffect(() => {
    const menu = list.current;
    const target = trigger.current;
    if (!open || !menu || !target) return;
    const box = target.getBoundingClientRect();
    const below = innerHeight - box.bottom;
    const above = below < 200 && box.top > below;
    menu.style.maxHeight = Math.max(48, Math.min(300, (above ? box.top : below) - 14)) + "px";
    menu.style.width = Math.min(innerWidth - 16, Math.max(220, box.width)) + "px";
    menu.showPopover();
    menu.style.left = Math.max(8, Math.min(box.left, innerWidth - menu.offsetWidth - 8)) + "px";
    menu.style.top = (above ? box.top - menu.offsetHeight - 5 : box.bottom + 5) + "px";
    const active = menu.querySelector<HTMLElement>("[aria-selected=true]:enabled") ?? menu.querySelector<HTMLElement>("button:enabled");
    if (active) {
      active.focus({ preventScroll: true });
      menu.scrollTop = active.offsetTop - (menu.clientHeight - active.offsetHeight) / 2;
    }
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && menu.contains(event.target)) return;
      menu.hidePopover();
    };
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [open]);
  return {
    list, id, open, close, show,
    triggerProps: {
      "aria-haspopup": "listbox" as const, "aria-controls": id, "aria-expanded": open,
      // ポインターを押してから click が届くまでの間に自動で閉じる場合がある。
      onPointerDown: () => { wasOpen.current = !!list.current?.matches(":popover-open"); },
      onClick: (event: React.MouseEvent<HTMLElement>) => {
        event.preventDefault();
        if (event.detail && wasOpen.current) close();
        else show(event.currentTarget);
      },
    },
    onToggle: () => { if (!list.current?.matches(":popover-open")) setOpen(false); },
  };
}

function ChoiceList({ menu, label, options, value, onChange }: Omit<Props, "disabled"> & { menu: ReturnType<typeof useChoice> }) {
  const search = React.useRef({ text: "", time: 0 });
  return <div popover="auto" id={menu.id} role="listbox" aria-label={label} ref={menu.list}
    className="choice-list" onToggle={menu.onToggle}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing) return;
      if (event.key === "Tab") { menu.close(); return; }
      event.stopPropagation();
      if (event.key === "Escape") { event.preventDefault(); menu.close(); return; }
      const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled")];
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const to = ({ ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: buttons.length - 1 } as Record<string, number>)[event.key];
      if (typeof to === "number") {
        event.preventDefault();
        buttons[to]?.focus();
      } else if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const now = Date.now();
        const text = (now - search.current.time < 700 ? search.current.text : "") + event.key.toLowerCase();
        search.current = { text, time: now };
        buttons.find(button => button.textContent?.toLowerCase().startsWith(text))?.focus();
      }
    }}>
    {options.map((item, index) => <button key={index} role="option" type="button" disabled={item.disabled}
      data-local-escape="" data-hint={item.hint} tabIndex={-1} aria-selected={item.value === value}
      onClick={event => { event.preventDefault(); menu.close(); onChange(item.value); }}>
      {item.label}
    </button>)}
  </div>;
}

export function Choice(props: Props) {
  const menu = useChoice();
  return <>
    <button type="button" className="choice" aria-label={props.label} disabled={props.disabled} {...menu.triggerProps}
      onKeyDown={e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); menu.show(e.currentTarget); } }}>
      <span>{props.options.find(item => item.value === props.value)?.label}</span>
    </button>
    <ChoiceList menu={menu} {...props} />
  </>;
}

// フォームの値、ラベル、閉じたままの矢印操作は select に任せる。候補は開いたときだけ作る。
export function OfficeSelect({ ref, onKeyDown, ...props }: React.ComponentProps<"select">) {
  const [items, setItems] = React.useState<{ options: Option[]; label: string; value: string }>();
  const menu = useChoice(target => {
    if (!(target instanceof HTMLSelectElement)) return;
    setItems({
      options: Array.from(target.options, option => ({
        value: option.value, label: option.label, disabled: option.disabled, hint: option.dataset.hint,
      })),
      label: target.getAttribute("aria-label") || target.labels?.[0]?.firstChild?.textContent?.trim() || target.value,
      value: target.value,
    });
  });
  const select = React.useRef<HTMLSelectElement>(null);
  React.useImperativeHandle(ref, () => select.current!, []);
  return <>
    <select {...props} ref={select} {...menu.triggerProps}
      onMouseDown={e => { if (e.button === 0) { e.preventDefault(); e.currentTarget.focus(); } }}
      onKeyDown={e => {
        if ([" ", "Enter", "F4"].includes(e.key) || (e.altKey && ["ArrowDown", "ArrowUp"].includes(e.key))) {
          e.preventDefault();
          e.stopPropagation();
          menu.show(e.currentTarget);
        } else onKeyDown?.(e);
      }} />
    {menu.open && items && <ChoiceList menu={menu} {...items} onChange={value => {
        const field = select.current;
        if (!field || field.disabled || field.value === value || !field.isConnected) return;
        if (!Array.from(field.options).some(option => !option.disabled && option.value === value)) return;
        field.value = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.dispatchEvent(new Event("change", { bubbles: true }));
      }} />}
  </>;
}
