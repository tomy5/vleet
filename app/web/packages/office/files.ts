// webkitdirectory で選択したファイルには上書き用のハンドルがない。
export type InputFile = { kind: "file"; name: string; getFile(): File };
export type InputDirectory = {
  name: string;
  kind: "directory";
  items: Map<string, InputDirectory | InputFile>;
  values(): IterableIterator<InputDirectory | InputFile>;
};

function directory(name: string): InputDirectory {
  return { name, kind: "directory", items: new Map(), values() { return this.items.values(); } };
}

export function inputDirectory(files: FileList | File[], accept?: (name: string) => boolean) {
  const name = files[0]?.webkitRelativePath.split("/")[0];
  if (!name) return null;
  const root = directory(name);
  for (const file of files) {
    if (accept && !accept(file.name)) continue;
    let parent = root;
    for (const part of file.webkitRelativePath.split("/").slice(1, -1)) {
      const child = parent.items.get(part) ?? directory(part);
      if (child.kind !== "directory") throw new Error("Invalid directory path");
      parent.items.set(part, child);
      parent = child;
    }
    parent.items.set(file.name, { kind: "file", name: file.name, getFile: () => file });
  }
  return root;
}

type Entry = { kind: "file" | "directory"; name: string };

// 展開された階層だけを列挙する。子フォルダや個々のファイルの中身は開かない。
export async function listDirectory<T extends Entry>(
  folder: { values(): Iterable<T> | AsyncIterable<T> },
  include: (item: T) => boolean,
  order: Intl.Collator,
) {
  const entries: T[] = [];
  for await (const item of folder.values()) {
    if (include(item)) entries.push(item);
  }
  return entries.sort((a, b) =>
    a.kind === b.kind ? order.compare(a.name, b.name) : a.kind === "directory" ? -1 : 1);
}

export type BrowserDirectory = FileSystemDirectoryHandle & {
  values(): AsyncIterable<BrowserDirectory | FileSystemFileHandle>;
};
type PickerOptions = {
  id?: string;
  multiple: boolean;
  types: { description?: string | undefined; accept?: Record<string, string | string[]> | undefined }[];
};
type Pickers = {
  showDirectoryPicker?(options: { mode: "read" }): Promise<BrowserDirectory>;
  showOpenFilePicker?(options: PickerOptions): Promise<FileSystemFileHandle[]>;
};

// API がない場合は null を返し、呼び出し元が同じクリックで input を開けるようにする。
export function pickBrowserFolder() {
  return (window as Pickers).showDirectoryPicker?.({ mode: "read" }) ?? null;
}

export function pickBrowserFiles(options: PickerOptions) {
  return (window as Pickers).showOpenFilePicker?.(options) ?? null;
}

export function pickerCancelled(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

type DropItem = { getAsFileSystemHandle?(): Promise<FileSystemHandle | null> };

async function droppedHandle(item?: DropItem) {
  try {
    const handle = await item?.getAsFileSystemHandle?.();
    // FileSystemHandle の実体は kind に対応する2種類のハンドルのみ。
    return (handle ?? null) as FileSystemFileHandle | FileSystemDirectoryHandle | null;
  } catch {
    return null; // 権限を取得できなくてもドロップされた File は読み込める。
  }
}

// 最初の await より前に、必要なハンドルをすべて要求する。文字列データは files に含まれない。
export function droppedFiles(data: DataTransfer, firstOnly = false) {
  const items = Array.from(data.items ?? []).filter(item => item.kind === "file");
  const files = firstOnly ? (data.files[0] ? [data.files[0]] : []) : Array.from(data.files);
  return files.map((file, index) => ({ file, handle: droppedHandle(items[index] as DropItem | undefined) }));
}

export function downloadBlob(data: Blob, fileName: string) {
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
