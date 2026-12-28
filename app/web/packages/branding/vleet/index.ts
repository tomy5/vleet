import { join } from "node:path";
import { brandSvg, generateIcons, type Renderer } from "../generate.ts";

export async function generateVleet(dir: string, render: Renderer, syncSite = false) {
  const svg = brandSvg("vleet");
  // Maskable の背景を端まで広げ、マークを中央の安全範囲に収める。
  const maskable = svg.replace('rx="29"', 'rx="0"')
    .replace("<path", '<g transform="translate(16 16) scale(.75)"><path').replace("</svg>", "</g></svg>");
  if (!maskable.includes('rx="0"') || !maskable.includes('scale(.75)')) {
    throw Error("Vleet の背景とマークの形を確認してください");
  }
  await generateIcons(svg, render, [32, 128, 180, 192, 512].map(size => ({
    file: join(dir, size + ".png"), size,
  })), syncSite ? ["../../site/images/icon.svg"] : []);
  await generateIcons(maskable, render, [{ file: join(dir, "maskable.png"), size: 512 }]);
}
