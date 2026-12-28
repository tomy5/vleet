import {test,expect} from '@playwright/test'
import {readdirSync} from 'node:fs'

for(const file of readdirSync('tests').filter(name=>name.endsWith('.test.html'))) {
  test(file,async({page})=>{
    const errors:string[]=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.on('dialog',dialog=>{
      if(dialog.type()!=='beforeunload') errors.push(dialog.message())
      void dialog.accept()
    })
    await page.goto('/tests/'+file)
    const log=page.locator('output,pre').first()
    await expect(log).toHaveText(/DONE|FAIL/,{timeout:80000})
    expect(await log.textContent()).not.toContain('FAIL')
    await expect(log).toContainText('PASS')
    expect(errors).toEqual([])
  })
}

test('オフラインでも起動して編集できる',async({page,context})=>{
  await page.goto('/dist/')
  await page.evaluate(async()=>{await navigator.serviceWorker.ready})
  await context.setOffline(true)
  await page.reload()
  await page.click('#startNew')
  await page.keyboard.insertText('下書き')
  await expect(page.locator('.cm-content')).toContainText('下書き')
})
