import test from 'node:test'
import assert from 'node:assert/strict'
import {runRegex} from '../src/documentSearch.ts'

const text = '第1章\n第123章\n😀'
const search = (query,replace)=>runRegex({text,query,sensitive:false,replace})
test('一致ごとの文字数、行頭、絵文字の位置を原文の単位で返す',()=>{
  const matches = search('^第\\d+章')
  assert.deepEqual([...matches.positions],[0,4])
  assert.deepEqual([...matches.lengths],[3,5])
  assert.deepEqual([...search('(?:)').positions],[0,1,2,3,4,5,6,7,8,9,10,12])
  assert.deepEqual([...search('(?=😀)').positions],[10])
  assert.equal(search('(?=😀)',{index:0,value:'☆'}).next,13)
})
test('部分置換でも前後の文脈と名前付きキャプチャを保つ',()=>{
  const match = search('(?<=第)(?<number>\\d+)(?=章)',{index:1,value:'$<number>・$1・$&・$$'})
  assert.deepEqual(match,{from:5,to:8,insert:'123・123・123・$',next:18})
  assert.equal(search('^第(\\d+)章',{index:'all',value:'$1\\t章\\n'}).insert,'1\t章\n\n123\t章\n\n😀')
})
test('無効な式・繰り返しの入れ子・長すぎる式を拒否する',()=>{
  for(const query of ['[','(a+)+','a'.repeat(1001)]) assert.ok(search(query).error)
})
test('正規表現でも大文字と小文字の区別を選べる',()=>{
  const args={text:'abc ABC',query:'[A-Z]+'}
  assert.deepEqual([...runRegex({...args,sensitive:true}).positions],[4])
  assert.deepEqual([...runRegex({...args,sensitive:false}).positions],[0,4])
})
