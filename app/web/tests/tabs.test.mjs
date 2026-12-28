import test from 'node:test'
import assert from 'node:assert/strict'
import {adjacentTabIndex, moveTab, tabKeyIndex} from '@office/core/tabs'

test('前後の選択は指定時だけ循環し、並べ替えは両端で止まる',()=>{
  assert.equal(adjacentTabIndex(0,3,-1),null)
  assert.equal(adjacentTabIndex(2,3,1),null)
  assert.equal(adjacentTabIndex(0,3,-1,true),2)
  assert.equal(adjacentTabIndex(2,3,1,true),0)
  assert.equal(adjacentTabIndex(1,3,-1),0)
  assert.equal(adjacentTabIndex(1,3,1),2)
  assert.equal(adjacentTabIndex(-1,3,1,true),null)
})

test('タブ列の向きに合う矢印と Home・End だけに応答する',()=>{
  assert.equal(tabKeyIndex(0,3,'ArrowLeft'),2)
  assert.equal(tabKeyIndex(2,3,'ArrowRight'),0)
  assert.equal(tabKeyIndex(0,3,'ArrowUp'),null)
  assert.equal(tabKeyIndex(0,3,'ArrowUp','vertical'),2)
  assert.equal(tabKeyIndex(2,3,'ArrowDown','vertical'),0)
  assert.equal(tabKeyIndex(0,3,'ArrowLeft','vertical'),null)
  assert.equal(tabKeyIndex(1,3,'Home'),0)
  assert.equal(tabKeyIndex(1,3,'End'),2)
  assert.equal(tabKeyIndex(0,1,'ArrowRight'),0)
  assert.equal(tabKeyIndex(-1,0,'Home'),null)
})

test('同名タブを参照で動かし、無効な操作ではタブを失わない',()=>{
  const a = {name:'same'}, b = {name:'same'}, c = {name:'other'}
  const tabs = [a,b,c]
  assert.equal(moveTab(tabs,a,2),true)
  assert.equal(tabs[0],b)
  assert.equal(tabs[2],a)
  assert.equal(moveTab(tabs,a,0),true)
  assert.equal(moveTab(tabs,{name:'same'},0),false)
  for (const to of [-1,0,1.5,3]) assert.equal(moveTab(tabs,a,to),false)
  assert.equal(tabs[0],a)
  assert.equal(tabs[1],b)
  assert.equal(tabs[2],c)
  assert.equal(tabs.length,3)
})
