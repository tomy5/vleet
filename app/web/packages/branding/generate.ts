import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type Renderer = (svg: string, size: number, background?: string) => Buffer | Promise<Buffer>;
export type Target = { file: string; size: number; background?: string };

export function brandSvg(app: "bluut" | "vleet", file = "icon.svg"): string {
  return readFileSync(new URL('./' + app + '/' + file, import.meta.url), "utf8");
}

// App-specific renderers keep the existing antialiasing and transparency.
export async function generateIcons(svg: string, render: Renderer, targets: Target[], copies: string[] = []) {
  const outputs = new Map<string, string | Buffer>();
  for (const file of copies) outputs.set(file, svg);
  for (const { file, size, background } of targets) {
    const png = await render(svg, size, background);
    if (png.toString("ascii", 1, 4) !== "PNG" || png.readUInt32BE(16) !== size || png.readUInt32BE(20) !== size) {
      throw Error("アイコンの形式またはサイズが不正です " + file);
    }
    outputs.set(file, png);
  }
  for (const [file, data] of outputs) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
}
