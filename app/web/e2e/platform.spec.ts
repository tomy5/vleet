import {test,expect} from '@playwright/test'

test('タッチ・キーボード、IME中の操作保護と混在文字の往復',async({page,hasTouch})=>{
  await page.goto('/dist/?lang=ja')
  const start=page.getByRole('button',{name:'新規作成'})
  await page.evaluate(()=>document.fonts.ready)
  if(hasTouch)await start.tap()
  else await start.press('Enter')
  const body=page.locator('.cm-content')
  await expect(body).toHaveAccessibleName('本文')
  await body.focus()
  await body.dispatchEvent('keydown',{key:'s',ctrlKey:true,isComposing:true,bubbles:true})
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  const value='日本語 é 👨‍👩‍👧‍👧 🇯🇵 𠮷 مرحبا'
  await page.keyboard.insertText(value)
  await expect.poll(()=>page.evaluate(()=>editor.value)).toBe(value)
  await page.evaluate(()=>saveBrowser('原稿.md'))
  expect(await page.evaluate(async()=>(await documents.get('原稿.md')).contents)).toBe(value)
  await page.locator('#openSettings').press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#openSettings')).toBeFocused()
})
