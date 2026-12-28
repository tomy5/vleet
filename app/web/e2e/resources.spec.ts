import {test,expect} from '@playwright/test'
import {unzipSync} from 'fflate'

test('フォルダ内の画像と文書リンク、検索、PDF と Word 埋込',async({page})=>{
  const external:string[]=[]
  page.on('request',r=>{if(r.url().startsWith('https://'))external.push(r.url())})
  await page.goto('/dist/')
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=32
    const image=await new Promise<Blob>(resolve=>canvas.toBlob(b=>resolve(b!)))
    const file=(name:string,data:Blob|string)=>({kind:'file',name,getFile:()=>new File([data],name)})
    const files=[file('画像.png',image),file('文書 A.md','## 見出し\n\nApple\n\nBANANA'),
      file('入口.md','![写真](画像.png)\n\n![拒否](https://example.org/no.png)\n\n[次へ](文書%20A.md#見出し)')]
    showFolder({name:'資料',kind:'directory',values:()=>files.values()})
  })
  await page.getByRole('button',{name:'入口.md',exact:true}).click()
  await expect(page.locator('.illustration img')).toHaveCount(1)
  await expect(page.locator('.illustration')).toHaveCount(2)
  await page.getByRole('link',{name:'次へ'}).click()
  await expect(page.locator('.cm-content')).toContainText('Apple')
  await page.click('#folderSearch')
  await page.fill('[name=term]','ban.na')
  await page.check('[name=regex]')
  await page.fill('[name=path]',' A.md')
  await page.locator('.document-tool form button').first().click()
  await page.click('.file-hit')
  await expect.poll(()=>page.evaluate(()=>editor.cursor())).toBe('## 見出し\n\nApple\n\n'.length)
  await page.getByRole('tab',{name:'入口.md'}).click()
  const docx=await page.evaluate(async()=>{
    const html=await VleetUI.embedImages(editor.html.replace(/<span [^>]*>[^<]*拒否[^<]*<\/span>/,''),current.source)
    const word=await (await loadConverter('Word'))(html,'test')
    const pdf=await (await loadConverter('PDF'))(html,'test',await fontSettings.exportFonts())
    if(!/\/Subtype\s*\/Image/.test(await pdf.text()))throw Error('PDF image')
    return Array.from(new Uint8Array(await word.arrayBuffer()))
  })
  expect(Object.keys(unzipSync(Uint8Array.from(docx))).some(k=>/^word\/media\/.+png$/.test(k))).toBeTruthy()
  expect(external).toEqual([])
})

test('画像の貼り付けとドロップを原文に保存し、破損画像を拒否する',async({page})=>{
  await page.goto('/dist/')
  await page.click('#startNew')
  for(const method of ['paste','drop','broken']){
    const previous=await page.evaluate(()=>editor.value)
    await page.evaluate(async method=>{
      const data=new DataTransfer()
      const image=await new Promise<Blob>(resolve=>document.createElement('canvas').toBlob(b=>resolve(b!)))
      data.items.add(new File([method==='broken'?'invalid':image],'図.png',{type:'image/png'}))
      document.querySelector('.cm-content')!.dispatchEvent(method==='drop'?
        new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}):
        new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    },method)
    if(method==='broken'){
      await expect(page.locator('#confirmationText')).toBeVisible()
      expect(await page.evaluate(()=>editor.value)).toBe(previous)
    }else await expect.poll(()=>page.evaluate(()=>editor.value.split('data:image/png;base64,').length)).toBe(method==='paste'?2:3)
  }
})

test('フォルダ検索を中断すると次のファイルを読まない',async({page})=>{
  await page.goto('/dist/')
  await page.evaluate(()=>{
    newTab()
    const files=Array.from({length:25},(_,n)=>({kind:'file',name:n+'.md',getFile:async()=>{
      document.body.dataset.lastRead=String(n)
      if(n===1)await new Promise<void>(resolve=>window.addEventListener('finishRead',()=>resolve(),{once:true}))
      return new File(['literal (a+)+'],n+'.md')
    }}))
    showFolder({name:'資料',kind:'directory',values:()=>files.values()})
  })
  await page.click('#folderSearch')
  await page.fill('[name=term]','(a+)+')
  await page.locator('.document-tool form button').first().click()
  await expect(page.locator('.document-tool[open] [role=status]')).toContainText('1.md')
  await page.getByRole('button',{name:'中断'}).click()
  await page.evaluate(()=>window.dispatchEvent(new Event('finishRead')))
  await expect(page.locator('.document-tool[open] [role=status]')).toContainText('中断')
  await expect(page.locator('.file-hit')).toHaveCount(1)
  await expect(page.locator('body')).toHaveAttribute('data-last-read','1')
})
