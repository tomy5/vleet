import {test} from 'node:test'
import assert from 'node:assert/strict'
import {languages,messages,t} from '../src/i18n.ts'
test('全言語に文言と同じ置換項目がある',()=>{
  const placeholders=s=>s.match(/\{\d+\}/g)?.sort()??[]
  for(const [key,row] of Object.entries(messages)){
    assert.equal(row.length,Object.keys(languages).length-1)
    for(const value of row){
      assert.ok(value.trim(),key)
      assert.deepEqual(placeholders(value),placeholders(key),key)
    }
  }
  assert.equal(t('{0} 文字　 · 　 {1} 行','$&','2'),'$& 文字　 · 　 2 行')
})

test('操作検索に登録する日本語の操作名に訳がある',async()=>{
  const {readFileSync}=await import('node:fs')
  const source=readFileSync('src/ui/shortcuts.ts','utf8')
  const labels=[...source.matchAll(/^\s*(?:bind|group)\(.*?'([^'\n]*[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}][^'\n]*)'/gmu)]
  assert.ok(labels.length>=20)
  for(const [,label] of labels)assert.ok(Object.hasOwn(messages,label),label)
})
