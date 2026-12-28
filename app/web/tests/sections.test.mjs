import test from 'node:test'
import assert from 'node:assert/strict'
import {EditorState} from '@codemirror/state'
import {history,undo,redo} from '@codemirror/commands'
import MarkdownIt from 'markdown-it'
import {parse} from '../src/markdown.ts'
import {moveSection} from '../src/sections.ts'
import {trackEndings,endings} from '../src/endings.ts'

function setup(text) {
  const md=new MarkdownIt()
  const state=EditorState.create({doc:text,extensions:[history(),trackEndings(text)]})
  const {outline}=parse(md,state.doc)
  return {state,move:(...args)=>moveSection(state,outline,...args)}
}

test('目次から章と小見出しを末尾に移動し改行の有無を保つ',()=>{
  const a='## A\n本文\n### 小見出し\n~~~\n## コード内\n~~~'
  const b='## B\n二'
  for(const tail of ['','\n','\n\n']) {
    const initial='# 本\n\n'+a+'\n\n'+b+tail
    const {state,move}=setup(initial)
    const plan=move(1,3,true)
    assert.equal(plan.index,2)
    const result=state.update(plan.spec).state.doc.toString()
    assert.equal(result,'# 本\n\n'+b+'\n\n'+a+tail)
    const second=setup(result)
    assert.equal(second.state.update(second.move(2,1,false).spec).state.doc.toString(),initial)
  }
})

test('目次で同位置・子見出し・異なる階層へのドロップを無視する',()=>{
  const {move}=setup('# 題\n## 章\n### 節\n## 章')
  for(const args of [[0,1,true],[1,2,true],[1,1,false],[1,3,false],[3,1,true]]) assert.equal(move(...args),undefined)
  assert.ok(move(3,1,false))
})

test('章を移動した後も混在する改行とUndo・Redoを維持する',()=>{
  const {state,move}=setup('## A\r\n一\n\n## B\n二')
  const target={state,dispatch:tr=>{target.state=tr.state}}
  target.state=state.update(move(1,0,false).spec).state
  assert.equal(target.state.field(endings),'\n\n\nB')
  assert.ok(undo(target))
  assert.equal(target.state.doc.toString(),state.doc.toString())
  assert.equal(target.state.field(endings),state.field(endings))
  assert.ok(redo(target))
  assert.equal(target.state.field(endings),'\n\n\nB')
})
