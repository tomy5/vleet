import fs from 'node:fs'
import * as esbuild from 'esbuild'
import wawoff2 from 'wawoff2'
import {CliProc,FontIo,Ot} from 'ot-builder'

async function readFace(file:string) {
  const ttf = Buffer.from(await wawoff2.decompress(fs.readFileSync('node_modules/'+file+'.woff2')))
  return FontIo.readFont(FontIo.readSfntOtf(ttf),Ot.ListGlyphStoreFactory)
}
type Face = Awaited<ReturnType<typeof readFace>>
function encode(font:Face) {
  CliProc.consolidateFont(font)
  const coverage = Array.from(font.cmap!.unicode.entries(),([cp]) => String.fromCodePoint(cp)).join('')
  return {coverage,data:FontIo.writeSfntOtf(FontIo.writeFont(font)).toString('base64')}
}

// Both Zen families and Noto Sans JP use 1000 units per em. Freeze only
// missing simple outlines at the requested weight, without a variable font.
async function supplement(font:Face,weight:number) {
  const glyphs = [...font.glyphs.decideOrder()]
  const cmap = font.cmap!.unicode
  function add(cp:number,contours:Ot.Glyph.Contour[],width:number) {
    const glyph = new Ot.Glyph()
    glyph.horizontal = {start:0,end:width}
    glyph.vertical = {start:880,end:-120}
    glyph.geometry = new Ot.Glyph.ContourSet(contours)
    glyphs.push(glyph)
    cmap.set(cp,glyph)
  }
  for (const part of ['extra-wght-normal','japanese-wght-normal-5','japanese-wght-normal-60','japanese-wght-normal-119']) {
    const fallback = await readFace('@fontsource-variable/noto-sans-jp/files/noto-sans-jp-'+part)
    const axis = fallback.fvar!.axes[0].dim
    const instance = new Map([[axis,(weight-axis.default)/(axis.max-axis.default)]])
    const value = (n:Ot.Var.Value) => Math.round(Ot.Var.Ops.evaluate(n,instance))
    for (const [cp,g] of fallback.cmap!.unicode.entries()) {
      if (cmap.get(cp) || !/[～✓𠮷\p{Script=Greek}]/u.test(String.fromCodePoint(cp))) continue
      if (g.geometry?.type !== Ot.Glyph.GeometryType.ContourSet) continue
      add(cp,g.geometry.contours.map(path=>path.map(p=>Ot.Glyph.Point.create(value(p.x),value(p.y),p.kind))),value(g.horizontal.end))
    }
  }
  // Compose the missing ballot box with the face's square and a fitted check.
  const square = cmap.get(0x25a1)?.geometry, check = cmap.get(0x2713)?.geometry
  if (!cmap.get(0x2611) && square?.type === Ot.Glyph.GeometryType.ContourSet && check?.type === Ot.Glyph.GeometryType.ContourSet) {
    const tick = check.contours.map(path=>path.map(p=>Ot.Glyph.Point.create(
      Math.round(Number(p.x)*0.8+220),Math.round(Number(p.y)*0.8+80),p.kind)))
    add(0x2611,[...square.contours,...tick],1000)
  }
  font.glyphs = Ot.ListGlyphStoreFactory.createStoreFromList(glyphs)
}

async function face(pkg:string,weight:number) {
  const base = '@fontsource/'+pkg+'/'
  const read = (subset:string,suffix='') => readFace(base+'files/'+pkg+'-'+subset+'-'+weight+'-normal'+suffix)
  const font = await read('japanese')
  const merge = (part:Face) => CliProc.mergeFonts(font,part,Ot.ListGlyphStoreFactory)
  for (const subset of ['latin','latin-ext','cyrillic']) merge(await read(subset))
  if (pkg==='zen-old-mincho') merge(await read('greek'))
  // The numbered Japanese shards contain punctuation and symbols omitted
  // from the standalone Japanese subset. Keep only these extra glyphs.
  for (let i=1;i<=118;i++) {
    const part = await read('japanese','-'+i)
    const chars = Array.from(part.cmap!.unicode.entries(),([cp])=>cp)
      .filter(cp=>!font.cmap!.unicode.get(cp) && /[髙﨑\u2000-\u27ff\u3000-\u303f\u3200-\u33ff\uff00-\uffef]/u.test(String.fromCodePoint(cp)))
    if (!chars.length) continue
    CliProc.subsetFont(part,String.fromCodePoint(...chars),Ot.ListGlyphStoreFactory)
    merge(part)
  }
  await supplement(font,weight)
  return encode(font)
}

export async function buildExports(vendor:string) {
  // Load only the families selected for export.
  for (const [pkg,name] of Object.entries({
    'zen-kaku-gothic-new':'Zen Kaku Gothic New',
    'zen-old-mincho':'Zen Old Mincho'
  })) {
    const normal = await face(pkg,400), bold = await face(pkg,700)
    const data = {name,normal:normal.data,bold:bold.data,coverage:{normal:normal.coverage,bold:bold.coverage}}
    fs.writeFileSync(vendor+'/font-'+pkg+'.js',
      'window.VleetFontData["'+pkg+'"]='+JSON.stringify(data)+';\n')
  }
  const monoFace = (subset:string) => readFace('@fontsource-variable/jetbrains-mono/files/jetbrains-mono-'+subset+'-wght-normal')
  const mono = await monoFace('latin')
  CliProc.mergeFonts(mono,await monoFace('extra'),Ot.ListGlyphStoreFactory)
  const {data:monoFont,coverage} = encode(mono)
  await esbuild.build({
    entryPoints:['src/word.ts'], bundle:true,minify:true,globalName:'VleetWord',
    define:{WORD_MONO:JSON.stringify(monoFont)}, outfile:vendor+'/word.min.js'
  })
  await esbuild.build({
    entryPoints:['src/pdf.ts'], bundle:true,minify:true,globalName:'VleetPDF',
    define:{PDF_MONO:JSON.stringify(monoFont),PDF_MONO_CHARS:JSON.stringify(coverage)}, outfile:vendor+'/pdf.min.js'
  })
}
