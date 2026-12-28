import {test,expect} from '@playwright/test'
import {unzipSync,strFromU8} from 'fflate'
import {callouts} from '../src/callouts'
import {writeFileSync} from 'node:fs'

test('注意書きの挿入・編集中の装飾・変更・解除・Undo・ソース切替',async({page})=>{
  await page.goto('/dist/')
  await page.click('#startNew')
  const picker=page.locator('#callout')
  await picker.click()
  await page.getByRole('listbox',{name:'注意書き'}).getByRole('option',{name:'警告'}).click()
  const title=page.locator('.cm-content .callout-title')
  await expect(title).toHaveText('警告')
  await page.keyboard.insertText('作業前に保存')
  expect(await page.evaluate(()=>editor.value)).toBe('> [!WARNING]\n> 作業前に保存')
  await expect(page.locator('.cm-content')).not.toContainText('[!WARNING]')
  await picker.selectOption('CAUTION')
  await expect(title).toHaveText('危険')
  await page.click('#preview')
  await expect(page.locator('.cm-content')).toContainText('[!CAUTION]')
  await page.click('#preview')
  await picker.selectOption('none')
  expect(await page.evaluate(()=>editor.value)).toBe('作業前に保存')
  await page.click('#undo')
  await expect(title).toHaveText('危険')
  await page.click('[data-format=quote]')
  expect(await page.evaluate(()=>editor.value)).toBe('> 作業前に保存')
})

test('全種類の色とアイコンをプレビュー・PDF・Wordに出力する',async({page},info)=>{
  await page.goto('/dist/')
  const source=Object.keys(callouts).map((key,i)=>'> [!'+key+']\n> '+[
    '既定の保存先はブラウザ内です。','よく使う操作はショートカットで呼び出せます。',
    '共有する前に、**公開範囲**を確認してください。','作業前に[手順](https://example.org)を確認してください。',
    '削除したデータは復元できません。'][i]).join('\n\n')
  await page.evaluate(text=>{newTab();editor.value=text},source)
  const titles=page.locator('.cm-content .callout-title')
  await expect(titles).toHaveText(Object.values(callouts).map(x=>x.title))
  for(const dark of [false,true]){
    await page.evaluate(v=>document.body.classList.toggle('dark',v),dark)
    await page.screenshot({path:info.outputPath(dark?'dark.png':'light.png')})
    const colors=await titles.evaluateAll(items=>items.map(item=>{
      const line=getComputedStyle(item.closest('.cm-line')!)
      const body=item.closest('.cm-line')!.nextElementSibling!
      const bodyColor=getComputedStyle(body.querySelector('strong')??body).color
      return [getComputedStyle(item).color,bodyColor,line.backgroundColor,line.borderLeftColor,getComputedStyle(item,'::before').maskImage!=='none']
    }))
    expect(new Set(colors.map(c=>c[0])).size).toBe(5)
    const prose=await page.locator('#reader .cm-editor').evaluate(el=>getComputedStyle(el).color)
    for(const [heading,bodyColor,fill,border,icon] of colors){
      expect(bodyColor).toBe(prose)
      expect(bodyColor).not.toBe(heading)
      expect(border).toBe(heading)
      expect(fill).not.toBe('rgba(0, 0, 0, 0)')
      expect(icon).toBe(true)
    }
  }
  const result=await page.evaluate(async()=>{
    const html=editor.exportHtml
    const pdf=await (await loadConverter('PDF'))(html,'注意書き',await fontSettings.exportFonts())
    const doc=await (await loadConverter('Word'))(html,'注意書き')
    return {pdf:await new Response(pdf).bytes(),word:await new Response(doc).bytes()}
  })
  const pdf=Buffer.from(result.pdf),word=Buffer.from(result.word)
  expect(pdf.toString('latin1').match(/\/Subtype\s*\/Image/g)?.length).toBeGreaterThanOrEqual(5)
  const xml=strFromU8(unzipSync(word)['word/document.xml'])
  expect(xml.match(/<w:drawing>/g)).toHaveLength(5)
  expect(xml).toContain('危険')
  writeFileSync(info.outputPath('callouts.pdf'),pdf)
  writeFileSync(info.outputPath('callouts.docx'),word)
})

test('英語表示でも原文は同じ',async({page})=>{
  await page.goto('/dist/?lang=en')
  await page.evaluate(()=>{newTab();editor.value='> [!WARNING]\n> 注意'})
  await expect(page.locator('.cm-content .callout-title')).toHaveText('Warning')
  expect(await page.evaluate(()=>editor.value)).toBe('> [!WARNING]\n> 注意')
})
