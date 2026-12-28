import test from 'node:test'
import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import {EditorState} from '@codemirror/state'
import {installCallouts,callouts} from '../src/callouts.ts'
import {parse} from '../src/markdown.ts'
import {formatTransaction} from '../src/format.ts'
import {exportHtml} from '../src/export.ts'
import {createWord} from '../src/word.ts'
import {strFromU8,unzipSync} from 'fflate'

const md=new MarkdownIt({breaks:true,html:false})
installCallouts(md)
function apply(state,key){
  return state.update(formatTransaction(state,parse(md,state.doc).blocks,'callout:'+key)).state
}

test('選択行の注意書きを切り替え、改行と装飾を維持して本文に戻す',()=>{
  const doc='前\n\n**手順**\n\n詳細\n\n後'
  const state=EditorState.create({doc,selection:{anchor:doc.indexOf('詳細')+2,head:3}})
  const alert=apply(state,'WARNING')
  assert.equal(alert.doc.toString(),'前\n\n> [!WARNING]\n> **手順**\n> \n> 詳細\n\n後')
  const danger=apply(alert,'CAUTION')
  assert.equal(danger.doc.toString(),alert.doc.toString().replace('WARNING','CAUTION'))
  assert.equal(apply(danger,'none').doc.toString(),doc)
})

test('未選択の行を巻き込まず、既存の引用には見出しだけを加える',()=>{
  const state=EditorState.create({doc:'前\n本文\n後',selection:{anchor:2}})
  const result=apply(state,'NOTE')
  assert.equal(result.doc.toString(),'前\n\n> [!NOTE]\n> 本文\n\n後')
  assert.equal(result.selection.main.from,result.doc.toString().indexOf('本文'))
  const quote=EditorState.create({doc:'> そのまま\n> 次の行'})
  assert.equal(apply(quote,'TIP').doc.toString(),'> [!TIP]\n'+quote.doc.toString())
})

test('通常の引用、インライン表記、コード、未知の記号は変換しない',()=>{
  const source='> 引用\n> [!NOTE]\n\n> [!TIP] 続き\n\n> [!UNKNOWN]\n\n~~~\n> [!CAUTION]\n~~~'
  assert.equal(md.render(source),new MarkdownIt({breaks:true,html:false}).render(source))
})

test('5種類を目次付きWordに出力し、見出し・文字色・罫線・背景色を確認する',async()=>{
  const text='# 文書\n\n## 手順\n\n'+Object.keys(callouts).map(key=>'> [!'+key+']\n> **内容** と [詳細](https://example.org)\n>\n> - 手順').join('\n\n')
  const html=exportHtml(md,text)
  assert.equal(html.match(/data-callout=/g).length,5)
  assert.doesNotMatch(html,/\[!/)
  const file=await createWord(html,'文書')
  const xml=strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['word/document.xml'])
  for(const {ink,fill,title} of Object.values(callouts)){
    const color=ink.slice(1).toUpperCase()
    const cell=xml.match(/<w:tc>.*?<\/w:tc>/g).find(part=>part.includes('>'+title+'<'))
    assert.ok(cell)
    const body=cell.match(/<w:r>.*?<\/w:r>/g).find(run=>run.includes('>内容<'))
    assert.ok(body.includes('<w:color w:val="393B3E"'))
    assert.ok(xml.includes('<w:color w:val="'+color+'"'))
    assert.ok(xml.includes('<w:left w:val="single" w:color="'+color+'"'))
    assert.ok(xml.includes('<w:shd w:fill="'+fill.slice(1).toUpperCase()+'"'))
  }
})
