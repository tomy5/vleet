import test from 'node:test'
import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import {unzipSync,strFromU8} from 'fflate'
import {exportHtml} from '../src/export.ts'
import {installTableWidths} from '../src/table-widths.ts'
import {createWord} from '../src/word.ts'

test('Wordの引用に段落をまたぐグレーの左罫線を付け、本文と通常の表を分ける',async () => {
  const html = new MarkdownIt({html:false}).render(
    '> 引用の**冒頭**\n>\n> 2段落目\n\n通常の本文\n\n| 項目 |\n|---|\n| 値 |')
  const blob = await createWord(html,'確認')
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
  const xml = strFromU8(files['word/document.xml'])
  const [quote,rest] = xml.split('</w:tbl>')
  assert.match(quote,/<w:tcBorders>.*<w:left w:val="single" w:color="757575" w:sz="24"/)
  assert.match(quote,/<w:shd w:fill="F5F5F5"/)
  assert.match(quote,/冒頭.*2段落目/)
  assert.match(rest,/通常の本文.*<w:tbl>.*項目.*値/)
  assert.doesNotMatch(rest,/757575/)
})


test('書き出しの目次はタイトルを除外し、同名の章にも別々のリンクを作る',async () => {
  const md = new MarkdownIt({html:false})
  const html = exportHtml(md,'# 題名\n\n## **章**\n\n### 小項目\n\n## 章\n\n~~~\n## コード\n~~~')
  assert.ok(html.startsWith('<h1>題名</h1>\n<nav>'))
  assert.equal(html.match(/<a href=/g).length,3)
  const blob = await createWord(html,'文書')
  const xml = strFromU8(unzipSync(new Uint8Array(await blob.arrayBuffer()))['word/document.xml'])
  assert.match(xml,/題名.*目次.*章/)
  assert.equal(xml.match(/w:leader="dot"/g)?.length,3)
  assert.match(xml,/<w:ind w:left="320"\/>/)
  assert.equal(xml.match(/w:val="right" w:pos="9026"/g)?.length,3)
  for (const index of [1,2,3]) {
    assert.ok(xml.includes('w:anchor="VleetSection'+index+'"'))
    assert.ok(xml.includes('PAGEREF VleetSection'+index+' \\h'))
    assert.ok(xml.includes('w:name="VleetSection'+index+'"'))
  }
})
test('章のない文書には空の目次を付けない',() => {
  const md = new MarkdownIt()
  for (const text of ['','# タイトル\n\n本文','本文だけ']) assert.equal(exportHtml(md,text),md.render(text))
})

test('Wordの見出し2だけに下線を付け、コードの背景と字下げを保つ',async () => {
  const html = '<h1>題名</h1><h2>実装例</h2><h3>補足</h3>'+
    '<pre><code class="language-js"><span class="hljs-keyword">if</span> (a &lt; b) {\n\t処理()\n}\n</code></pre>'
  const blob = await createWord(html,'確認')
  const xml = strFromU8(unzipSync(new Uint8Array(await blob.arrayBuffer()))['word/document.xml'])
  assert.equal(xml.match(/<w:pBdr>/g).length,1)
  assert.match(xml,/Heading2"\/><w:pBdr><w:bottom w:val="single" w:color="D5D5D5" w:sz="5" w:space="0"/)
  assert.match(xml,/<w:cantSplit\/>/)
  assert.match(xml,/<w:shd w:fill="F5F5F5".*<w:tcMar>.*JetBrains Mono.*w:sz w:val="19"/)
  assert.match(xml,/if \(a &lt; b\) \{.*    処理\(\)/)
  assert.equal(xml.match(/<w:br\b/g).length,2)
  assert.doesNotMatch(xml,/hljs-keyword/)
})

test('タイトルなしのWordでも目次のリンクと更新できるページ番号を付け、本文を残す',async () => {
  const label = '検索 & 比較 <例> '.repeat(8).trim()
  const html = exportHtml(new MarkdownIt({html:false}),'## '+label+'\n\n本文の先頭\n\n### 補足\n\n末尾')
  const blob = await createWord(html,'確認')
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
  const xml = strFromU8(files['word/document.xml'])
  assert.match(strFromU8(files['word/settings.xml']),/w:updateFields/)
  assert.match(xml,/目次.*検索 &amp; 比較 &lt;例&gt;.*PAGEREF VleetSection1.*本文の先頭.*末尾/)
  assert.equal(xml.match(/w:fldCharType="separate"\/><w:t xml:space="preserve">\d+<\/w:t>/g)?.length,2)
})

test('Wordは見出し・本文の和文と欧文を指定し、同じ書体を重複して埋め込まない',async () => {
  const face = name => ({name,normal:btoa('A'.repeat(64)),bold:btoa('B'.repeat(64))})
  const heading = face('Zen Old Mincho')
  const body = face('Zen Kaku Gothic New')
  const html = exportHtml(new MarkdownIt(),'# 題名 Title\n\n## 章 Chapter\n\n本文 Text')
  for (const selected of [heading,body]) {
    const blob = await createWord(html,'確認',{heading:selected,body})
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    const xml = strFromU8(files['word/document.xml'])
    const styles = strFromU8(files['word/styles.xml'])
    const table = strFromU8(files['word/fontTable.xml'])
    const count = selected === body ? 1 : 2
    assert.equal(table.match(/<w:embedRegular /g)?.length,count)
    assert.equal(table.match(/<w:embedBold /g)?.length,count)
    assert.equal(Object.keys(files).filter(name => name.endsWith('.odttf')).length,2*count)
    assert.match(styles,/<w:docDefaults>.*?<w:rFonts w:ascii="Zen Kaku Gothic New"[^>]*w:eastAsia="Zen Kaku Gothic New"/)
    for (const text of ['題名 Title','目次','章 Chapter']) {
      const run = xml.split('<w:r>').findLast(part => part.includes('>'+text+'</w:t>'))
      assert.ok(run.includes('w:ascii="'+selected.name+'"') && run.includes('w:eastAsia="'+selected.name+'"'))
    }
  }
})

test('表ごとの幅をWordの列とセルに反映する',async()=>{
  const md=new MarkdownIt()
  installTableWidths(md)
  const source='| 時刻 | メモ |\n|---|---|\n| 10時 | 長い文章が入っている列です |\n\n| 左 | 右 |\n|---|---|\n| A | B |'
  for(const html of [md.render(source),exportHtml(md,'## 表\n\n'+source)]){
    const blob=await createWord(html,'表')
    const xml=strFromU8(unzipSync(new Uint8Array(await blob.arrayBuffer()))['word/document.xml'])
    const widths=[...xml.matchAll(/<w:gridCol w:w="(\d+)"/g)].map(m=>Number(m[1]))
    assert.equal(widths.length,4)
    assert.ok(widths[1]>widths[0]*2)
    assert.equal(widths[2],widths[3])
    assert.ok(Math.abs(widths[0]+widths[1]-9026)<=1)
    assert.match(xml,/<w:tblLayout w:type="fixed"/)
    assert.deepEqual([...xml.matchAll(/<w:tcW w:type="dxa" w:w="(\d+)"/g)].slice(0,4).map(m=>Number(m[1])),[...widths.slice(0,2),...widths.slice(0,2)])
  }
})
