import test from 'node:test'
import assert from 'node:assert/strict'
import {getPreference, setPreference} from '@office/core/preferences'

test('表示設定はアプリごとのキーと旧版の値を保つ',()=>{
  const values = new Map([['leet.appearance','{"dark":true}']])
  const storage = {getItem:key=>values.get(key), setItem:(key,value)=>values.set(key,value)}
  setPreference('bluut.colorScheme','light',storage)
  assert.equal(getPreference('bluut.colorScheme',storage),'light')
  assert.equal(getPreference('leet.appearance',storage),'{"dark":true}')
})

test('設定を読み書きできない環境でも編集を続けられる',()=>{
  const unavailable = ()=>{throw new Error('blocked')}
  for (const storage of [null,{getItem:unavailable,setItem:unavailable}]) {
    assert.equal(getPreference('vleet.bodyFont',storage),null)
    assert.doesNotThrow(()=>setPreference('vleet.bodyFont','明朝体',storage))
  }
})
