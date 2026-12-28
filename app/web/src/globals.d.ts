declare module '*.md' {
  const text: string
  export default text
}
declare const WORD_MONO: string
declare const PDF_MONO: string
declare const PDF_MONO_CHARS: string
interface ExportFamily { coverage:Record<"normal"|"bold",string>, name:string, normal:string, bold:string }
interface ExportFonts { heading:ExportFamily, body:ExportFamily }
declare const VleetUI: typeof import('./ui/view.tsx')
declare const VleetSamples: typeof import('./samples.ts')
declare const markdownit: typeof import('markdown-it').default
declare const createEditor: typeof import('./editor.ts').createEditor
interface Window {
  VleetFontData: Record<string,ExportFamily>
  createEditor: typeof createEditor
  VleetWord?: typeof import('./word.ts')
  VleetPDF?: typeof import('./pdf.ts')
}
declare module 'wawoff2' {
  const codec: {decompress(data:Uint8Array): Promise<Uint8Array>,compress(data:Uint8Array): Promise<Uint8Array>}
  export default codec
}
