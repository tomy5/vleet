import {test,expect} from '@playwright/test'
import {languages,messages} from '../src/i18n'
for(const [index,lang] of Object.keys(languages).entries())test(lang+' 起動と本文の保護',async({page})=>{
  await page.goto('/dist/?lang='+lang)
  await expect(page.locator('html')).toHaveAttribute('lang',lang)
  await expect(page.locator('#startNew')).toHaveText(index?messages['新規作成'][index-1]:'新規作成')
  await page.click('#startNew')
  await page.keyboard.insertText('新規作成 مرحبا 👩‍💻')
  expect(await page.evaluate(()=>editor.value)).toBe('新規作成 مرحبا 👩‍💻')
})

test('表を追加し一度で元に戻す。折りたたみは原文を変えない',async({page})=>{
  await page.goto('/dist/')
  await page.click('#startNew')
  await page.click('#editTable')
  const tool=page.locator('.document-tool[open]')
  await tool.getByText('行を追加').click()
  await tool.getByText('列を追加').click()
  await tool.getByText('適用').click()
  expect(await page.evaluate(()=>editor.value.split('\n').length)).toBe(4)
  await page.click('#undo')
  expect(await page.evaluate(()=>editor.value)).toBe('')
  await page.evaluate(()=>editor.replace(0,0,'# 表題\n\n本文\n\n# 次'))
  await page.click('#fold')
  await expect(page.locator('.cm-foldPlaceholder')).toBeVisible()
  await page.click('#fold')
  await expect(page.locator('.cm-foldPlaceholder')).toHaveCount(0)
  expect(await page.evaluate(()=>editor.value)).toBe('# 表題\n\n本文\n\n# 次')
})

test('別タブの未保存の本文と比較し編集内容を保持する',async({page})=>{
  await page.goto('/dist/')
  await page.evaluate(()=>{newTab();editor.replace(0,0,'元の案');newTab();editor.replace(0,0,'新案')})
  await page.click('#compare')
  await page.getByText('差分を見る',{exact:true}).click()
  await expect(page.locator('.compare > pre')).toContainText('+ 元の案')
  await expect(page.locator('.compare > pre')).toContainText('− 新案')
  await page.keyboard.press('Escape')
  expect(await page.evaluate(()=>editor.value)).toBe('新案')
})

test('言語メニューをキーボードで開き、配色と選択の保持を確認する',async({page})=>{
  await page.goto('/dist/')
  const chooser=page.locator('.language select')
  await chooser.press('Enter')
  const list=page.getByRole('listbox',{name:'言語'})
  await expect(list).toBeVisible()
  expect(await list.evaluate(menu=>{
    const css=getComputedStyle(menu)
    return css.backgroundColor!=='rgba(0, 0, 0, 0)' && css.boxShadow!=='none' && css.borderTopWidth!=='0px'
  })).toBeTruthy()
  await list.getByRole('option',{name:'English'}).press('Enter')
  await expect(page.locator('#startNew')).toHaveText('New')
  await page.goto('/dist/')
  await expect(chooser).toHaveValue('en')
  await expect(page.locator('#startNew')).toHaveText('New')
})

test('Markdown入門の表で折り返した行の下端と各列の境界が揃う',async({page})=>{
  await page.goto('/dist/')
  await page.click('#startNew')
  const original=await page.evaluate(()=>{
    const table=VleetSamples.first.text.split('\n\n').find(part=>part.startsWith('| 時刻 | 場所 |'))!
    editor.value=table
    return table
  })
  await page.evaluate(()=>document.fonts.ready)
  const rows=page.locator('#reader .editing-table-head,#reader .editing-table')
  await expect(rows).toHaveCount(4)
  for(const width of [1120,1440,720]){
    await page.setViewportSize({width,height:800})
    const bounds=await rows.evaluateAll(lines=>lines.map(line=>[...line.querySelectorAll('.editing-cell')].map(el=>{
      const {left,right,top,bottom}=el.getBoundingClientRect()
      return {left,right,top,bottom}
    })))
    const [time,place,memo]=bounds[0].map(cell=>cell.right-cell.left)
    expect(memo).toBeGreaterThan(2*Math.max(time,place))
    if(width===1440)expect(bounds[3][2].bottom-bounds[3][2].top).toBeLessThan(60)
    for(const row of bounds){
      expect(row).toHaveLength(3)
      for(const [i,cell] of row.entries()){
        expect(cell.top).toBe(row[0].top)
        expect(cell.bottom).toBe(row[0].bottom)
        expect(cell.left).toBe(bounds[0][i].left)
        expect(cell.right).toBe(bounds[0][i].right)
      }
    }
  }
  await rows.last().locator('.editing-cell').first().click()
  await page.keyboard.insertText('追記')
  expect(await page.evaluate(()=>editor.value.replace('追記',''))).toBe(original)
  await page.click('#undo')
  expect(await page.evaluate(()=>editor.value)).toBe(original)
})

test('日本語の変換中も表の列が揃い、確定時に入力を保持する',async({page,browserName})=>{
  test.skip(browserName!=='chromium','IMEの再現にChromiumの入力APIを使用')
  await page.goto('/dist/')
  await page.click('#startNew')
  await page.evaluate(()=>{
    editor.value=VleetSamples.first.text.split('\n\n').find(part=>part.startsWith('| 時刻 | 場所 |'))!
  })
  const rows=page.locator('#reader .editing-table-head,#reader .editing-table')
  await rows.nth(2).locator('.editing-cell').nth(1).click()
  const session=await page.context().newCDPSession(page)
  for(const text of ['あ','ああああ','新しい橋の近くの公園']){
    await session.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length})
    await expect.poll(()=>page.evaluate(()=>editor.value)).toContain(text)
    const widths=await rows.evaluateAll(lines=>lines.map(row=>[...row.querySelectorAll('.editing-cell')].map(c=>c.getBoundingClientRect().right)))
    expect(widths).toEqual(Array(4).fill(widths[0]))
  }
  await session.send('Input.insertText',{text:'新しい橋'})
  await expect.poll(()=>page.evaluate(()=>editor.value)).toContain('新しい橋')
  expect(await page.evaluate(()=>editor.value)).not.toContain('近くの公園')
})

test('表の画像がスクロール・リサイズ・編集の取り消し後も一致する',async({page},info)=>{
  await page.setViewportSize({width:1280,height:840})
  await page.goto('/dist/')
  await page.click('#startNew')
  await page.evaluate(()=>{
    const sample=VleetSamples.first.text.split('\n\n').find(part=>part.startsWith('| 時刻 | 場所 |'))!
    editor.value=sample+'\n\n'+'本文\n\n'.repeat(60)
  })
  const rows=page.locator('#reader .editing-table-head,#reader .editing-table')
  await expect(rows).toHaveCount(4)
  await page.evaluate(()=>document.fonts.ready)
  const capture=async(name:string)=>{
    const first=(await rows.first().boundingBox())!,last=(await rows.last().boundingBox())!
    return page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled',caret:'hide',
      clip:{x:first.x,y:first.y,width:first.width,height:last.y+last.height-first.y}})
  }
  const contents=await page.evaluate(()=>editor.value)
  const cells=()=>rows.evaluateAll(lines=>lines.flatMap(row=>[...row.querySelectorAll('.editing-cell')].map(cell=>cell.getBoundingClientRect().toJSON())))
  const initialCells=await cells()
  const initialBounds=await rows.first().boundingBox()
  const original=await capture('initial')
  const scroller=page.locator('#reader .cm-scroller')
  await scroller.evaluate(el=>el.scrollTop=900)
  await expect(rows.first()).not.toBeInViewport()
  await scroller.evaluate(el=>el.scrollTop=0)
  await expect(rows.first()).toBeInViewport()
  expect((await capture('returned')).equals(original)).toBe(true)
  await page.setViewportSize({width:480,height:840})
  await expect.poll(async()=> (await rows.last().boundingBox())!.height).toBeGreaterThan(60)
  await capture('narrow')
  await page.setViewportSize({width:1280,height:840})
  // Both side panels return asynchronously after leaving the compact layout.
  await expect.poll(()=>rows.first().boundingBox()).toEqual(initialBounds)
  expect((await capture('resized')).equals(original)).toBe(true)
  await rows.nth(2).locator('.editing-cell').nth(1).click()
  await page.keyboard.insertText('遊歩道に続く長い橋')
  expect((await capture('edited')).equals(original)).toBe(false)
  await page.click('#undo')
  await expect.poll(()=>page.evaluate(()=>editor.value)).toBe(contents)
  await expect.poll(cells).toEqual(initialCells)
  // Setting editor.value blurs the editor, whereas Undo focuses it. Compare the same state.
  await page.locator('.cm-content').blur()
  await page.mouse.move(0,0)
  expect((await capture('restored')).equals(original)).toBe(true)
})
