import * as React from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { searchCommands, type Command } from "./commands";

type PaletteProps<S extends string> = {
  commands: readonly Command<S>[];
  labels: { title: string; list: string; placeholder: string; hint: string; none: (query: string) => string };
  hint: (id: S | undefined) => string | undefined;
  onClose: () => void;
  run: (command: Command<S>) => void;
  id?: string;
  embedded?: boolean;
};

// ネイティブの dialog では検索欄以外にも閉じるボタンがあり、フォーカス管理はブラウザに任せる。
export function Palette<S extends string>({ commands, labels, hint, onClose, run, id, embedded }: PaletteProps<S>): React.ReactElement {
  const [query, setQuery] = useState("");
  // ↑↓ やマウスで選んだ位置。まだ選んでいなければ null で、使える最初の操作を選んでおく
  const [active, setActive] = useState<number | null>(null);
  const generated = useId();
  const listId = id ?? generated;
  const listRef = useRef<HTMLUListElement>(null);
  const shown = useMemo(() => searchCommands(commands, query), [commands, query]);
  const index = active === null ? Math.max(0, shown.findIndex((c) => !c.disabledReason)) : Math.min(active, shown.length - 1);
  const current = shown[index] ?? null;

  useEffect(() => {
    if (!current) return;
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current, query]);

  return <>
    <input
      className="palette-input"
      role="combobox"
      aria-label={labels.title}
      aria-expanded="true"
      aria-controls={listId}
      aria-activedescendant={current ? `${listId}-${current.id}` : undefined}
      placeholder={labels.placeholder}
      value={query}
      type={embedded ? "search" : "text"}
      autoFocus={!embedded}
      onChange={(e) => { setQuery(e.target.value); setActive(null); }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Tab" && !embedded) {
          // 検索欄だけがフォーカスを持ち、候補は矢印で移動する。
          e.preventDefault();
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (shown.length === 0) return;
          setActive((index + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length);
        } else if (e.key === "Enter") {
          e.preventDefault();
          if (current) run(current);
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    />
    <ul ref={listRef} id={listId} className="palette-list" role="listbox" aria-label={labels.list}>
      {shown.length === 0 && <li className="palette-empty">{labels.none(query)}</li>}
      {shown.map((c, i) => {
        const disabled = !!c.disabledReason;
        return (
          <li
            key={c.id}
            id={`${listId}-${c.id}`}
            data-command={c.id}
            role="option"
            aria-selected={i === index}
            aria-disabled={disabled || undefined}
            data-hint={embedded ? undefined : hint(c.shortcut)}
            aria-description={c.disabledReason ?? c.description}
            className={`palette-item${i === index ? " active" : ""}${disabled ? " disabled" : ""}`}
            onMouseMove={() => setActive(i)}
            onClick={() => run(c)}
          >
            <span className="palette-group">{c.group}</span>
            <span className="palette-label">{c.label}</span>
            {c.shortcut && <kbd className="palette-shortcut">{hint(c.shortcut)}</kbd>}
          </li>
        );
      })}
    </ul>
    <p className="palette-hint">{labels.hint}</p>
  </>;
}
