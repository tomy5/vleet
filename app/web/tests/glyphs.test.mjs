import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {FontIo,Ot} from 'ot-builder'

for (const name of ['zen-kaku-gothic-new','zen-old-mincho']) {
  const window = {VleetFontData:{}}
  runInNewContext(readFileSync('dist/vendor/font-'+name+'.js','utf8'),{window})
  const family = window.VleetFontData[name]
  for (const weight of ['normal','bold']) test(name+' '+weight+' の書き出し用文字',async () => {
    const font = FontIo.readFont(FontIo.readSfntOtf(Buffer.from(family[weight],'base64')),Ot.ListGlyphStoreFactory)
    const required = '①②※→←⇒■□△○★℃㎡㈱～髙﨑αβД├└│─☑✓𠮷'
    assert.equal([...required].filter(c=>!font.cmap.unicode.get(c.codePointAt(0))?.geometry).join(''),'')
    const {unsupported} = await import('../src/glyphs.ts')
    assert.deepEqual(unsupported(required+'\n😀😀\t',family.coverage[weight]),['😀'])
  })
}

test('起動画面のロゴと日本語の操作名は外部フォントの取得前から使える',async()=>{
  const {default:codec} = await import('wawoff2')
  const css = readFileSync('dist/src/style.css','utf8')
  const faces = [...css.matchAll(/font-family:"(Vleet (?:Logo|Start))";font-weight:(\d+);font-display:block;src:url\("data:font\/woff2;base64,([^"]+)/g)]
  assert.deepEqual(faces.map(m=>m[1]+m[2]),['Vleet Logo700','Vleet Start400','Vleet Start500','Vleet Start700'])
  for (const [,family,,base64] of faces) {
    const ttf = Buffer.from(await codec.decompress(Buffer.from(base64,'base64')))
    const font = FontIo.readFont(FontIo.readSfntOtf(ttf),Ot.ListGlyphStoreFactory)
    const text = family==='Vleet Logo' ? 'Vleet' : '新規作成ファイルを開くフォルダサンプルハンドブック最近いた項目'
    for (const c of text) assert.ok(font.cmap.unicode.get(c.codePointAt(0)),c)
  }
})
