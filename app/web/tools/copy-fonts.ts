// Copy only the WOFF2 faces used by style.css, with each family's license.
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {Home} from '../src/ui/Home.tsx'
import {workspace} from '../src/ui/view.tsx'
import {appendFileSync,copyFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {CliProc,FontIo,Ot} from 'ot-builder'
import wawoff2 from 'wawoff2'
const families = {
  '@fontsource/outfit': ['latin-700-normal'],
  '@fontsource-variable/inter': ['latin-wght-normal', 'latin-wght-italic'],
  '@fontsource-variable/jetbrains-mono': ['latin-wght-normal', 'latin-wght-italic'],
  '@fontsource-variable/noto-sans-jp': ['japanese-wght-normal'],
  '@fontsource/zen-old-mincho': ['japanese-400-normal','japanese-700-normal','latin-400-normal','latin-700-normal'],
  '@fontsource/zen-kaku-gothic-new': ['japanese-400-normal', 'japanese-500-normal', 'japanese-700-normal']
}
export function copyFonts(vendor:string) {
  for (const [pkg, faces] of Object.entries(families)) {
    const name = pkg.split('/')[1]
    const dir = 'node_modules/' + pkg
    copyFileSync(dir + '/LICENSE', vendor+'/' + name + '-LICENSE.txt')
    for (const face of faces) {
      const file = name + '-' + face + '.woff2'
      copyFileSync(dir + '/files/' + file, vendor+'/' + file)
    }
  }
}

// Extract the labels from the actual start page so UI copy changes stay covered.
// Keep the full faces available for filenames, the editor and the handbook.
export async function embedStartFonts(dir:string) {
  const start = renderToStaticMarkup(createElement(Home,{workspace}))
  const labels = start.replace(/<[^>]*>/g,'')+'インストール 編集に戻る 復元 破棄'
  async function embed(family:string,weight:number,file:string,text:string) {
    const bytes = readFileSync(join(dir,'vendor',file+'.woff2'))
    const ttf = Buffer.from(await wawoff2.decompress(bytes))
    const font = FontIo.readFont(FontIo.readSfntOtf(ttf),Ot.ListGlyphStoreFactory)
    CliProc.subsetFont(font,text,Ot.ListGlyphStoreFactory)
    const data = await wawoff2.compress(FontIo.writeSfntOtf(FontIo.writeFont(font)))
    const url = 'data:font/woff2;base64,'+Buffer.from(data).toString('base64')
    appendFileSync(join(dir,'src/style.css'),
      '@font-face{font-family:"'+family+'";font-weight:'+weight+';font-display:block;src:url("'+url+'") format("woff2")}\n')
  }
  await embed('Vleet Logo',700,'outfit-latin-700-normal','Vleet')
  for (const weight of [400,500,700]) {
    await embed('Vleet Start',weight,'zen-kaku-gothic-new-japanese-'+weight+'-normal',labels)
  }
}
