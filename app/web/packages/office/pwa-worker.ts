import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// どちらのビルドでも、外部スクリプトの読み込みが不要な単一の Classic Worker を生成する。
export function buildServiceWorker(template: string, files: string[], content?: (file: string) => Uint8Array | string | undefined) {
  const shared = readFileSync(new URL("./precache.js", import.meta.url), "utf8");
  const worker = readFileSync(template, "utf8");
  const hash = createHash("sha256").update(shared).update(worker).update(JSON.stringify(files));
  if (content) {
    for (const file of files) {
      const data = content(file);
      if (data !== undefined) hash.update(file).update(createHash("sha256").update(data).digest());
    }
  }
  const version = hash.digest("hex").slice(0, 20);
  const source = shared.replace("__PRECACHE__", () => JSON.stringify(files))
    + "\n" + worker.replace("__VERSION__", JSON.stringify(version));
  return { source, version };
}
