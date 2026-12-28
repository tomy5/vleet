// タブの移動先と並び順だけを扱い、表示・フォーカス・変更履歴は各アプリで管理する。
export function adjacentTabIndex(index: number, count: number, step: -1 | 1, wrap = false): number | null {
  if (index < 0 || index >= count) return null;
  const next = index + step;
  if (wrap) return (next + count) % count;
  return next < 0 || next >= count ? null : next;
}

export function tabKeyIndex(index: number, count: number, key: string, orientation: "horizontal" | "vertical" = "horizontal"): number | null {
  if (!count) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === (orientation === "horizontal" ? "ArrowLeft" : "ArrowUp")) return adjacentTabIndex(index, count, -1, true);
  if (key === (orientation === "horizontal" ? "ArrowRight" : "ArrowDown")) return adjacentTabIndex(index, count, 1, true);
  return null;
}

/** to は移動後の位置。同名のタブも区別できるよう、対象は参照で探す。 */
export function moveTab<T>(items: T[], item: T, to: number): boolean {
  const from = items.indexOf(item);
  if (from < 0 || from === to || !Number.isInteger(to) || to < 0 || to >= items.length) return false;
  items.splice(from, 1);
  items.splice(to, 0, item);
  return true;
}
