import {test} from 'node:test'
import assert from 'node:assert/strict'
import {relativeParts} from '../src/resources.ts'
test('相対リンクは選択したフォルダの中だけを解決する',()=>{
  assert.deepEqual(relativeParts(['資料'],'../%E8%AA%AC%E6%98%8E%20A.md'),['説明 A.md'])
  for(const href of ['//host/a.jpg','https://host/a.png','../out.md','%2e%2e/a.jpg','.git/config','data:text/html','a%2fb','%','\\a'])assert.throws(()=>relativeParts([],href))
})
