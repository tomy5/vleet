import {test,expect} from '@playwright/test'

test('タブ順・選択・未保存の本文を再読み込み後に復元する',async({page})=>{
  page.on('dialog',d=>d.accept())
  await page.goto('/dist/')
  await page.evaluate(async()=>{
    await saveBrowserDoc()
    async function saveBrowserDoc(){
      const db=browserDocuments()
      const rev=await db.save('会議.md','議事録')
      openDocument('会議.md','議事録',undefined,rev)
    }
    newTab()
    editor.replace(0,0,'か\u3099😀abc')
    editor.locate({anchor:2,head:4,top:0})
  })
  const tabs=page.getByRole('tab')
  await tabs.last().press('Alt+ArrowLeft')
  await expect(tabs.first()).toContainText('Untitled')
  await page.waitForTimeout(1100)
  await page.reload()
  await page.click('#restoreWorkspace')
  await expect(tabs).toHaveCount(2)
  await expect(tabs.first()).toHaveAttribute('aria-selected','true')
  expect(await page.evaluate(()=>editor.selected())).toBe('😀')
  expect(await page.evaluate(()=>editor.value)).toBe('か\u3099😀abc')
  await tabs.last().click()
  expect(await page.evaluate(()=>editor.value)).toBe('議事録')
})

test('権限喪失でも未保存の本文と保存元を保持する',async({page})=>{
  await page.goto('/dist/')
  await page.evaluate(()=>{
    openDocument('x.md','old',{kind:'file',name:'x.md',getFile:async()=>{throw new DOMException('','NotAllowedError')},createWritable(){throw Error()}})
    editor.replace(0,3,'new')
    void save(false)
  })
  await expect(page.locator('#confirmationText')).toContainText('権限')
  await page.click('#confirmAccept')
  expect(await page.evaluate(()=>[editor.value,current.raw,current.dirty])).toEqual(['new','old',true])
})

test('容量不足、保存中の終了要求、書き出し失敗でも編集を残す',async({page})=>{
  await page.goto('/dist/')
  await page.click('#startNew')
  await page.keyboard.insertText('保存前')
  await page.evaluate(()=>{
    documents.save=async()=>{
      const leave=new Event('beforeunload',{cancelable:true})
      window.dispatchEvent(leave)
      if(!leave.defaultPrevented)throw Error('no guard')
      throw new DOMException('full','QuotaExceededError')
    }
    void saveBrowser('x.md')
  })
  await expect(page.locator('#confirmationText')).toContainText('容量')
  await page.click('#confirmAccept')
  for(const format of ['Word','PDF']){
    await page.evaluate(format=>{
      window['Vleet'+format]={['create'+format]:async()=>{throw Error('export')}}
      void exportFile(format,'bin')
    },format)
    await expect(page.locator('#confirmationTitle')).toHaveText('書き出しエラー')
    await page.click('#confirmAccept')
  }
  expect(await page.evaluate(()=>[editor.value,current.dirty])).toEqual(['保存前',true])
})

test('破損した保存文書を上書きせず正常な文書だけ開ける',async({page})=>{
  await page.goto('/dist/')
  const result=await page.evaluate(async()=>{
    const db=VleetUI.singleStore('LeetDocuments','documents',{keyPath:'name'})
    await db('readwrite',s=>s.put({name:'broken.md',contents:42}))
    await documents.save('good.md','')
    const items=await documents.list()
    const refused=await documents.save('broken.md','bad').then(()=>false,()=>true)
    return [items.map(i=>i.name),refused,(await db('readonly',s=>s.get('broken.md'))).contents]
  })
  expect(result).toEqual([['good.md'],true,42])
})

test('削除・移動済みのファイルを勝手に作り直さない',async({page})=>{
  await page.goto('/dist/')
  await page.evaluate(()=>{
    openDocument('moved.md','old',{kind:'file',name:'moved.md',
      getFile:async()=>{throw new DOMException('missing','NotFoundError')},
      createWritable(){document.body.dataset.attempt='write';throw Error()}})
    editor.replace(0,3,'keep')
    void save(false)
  })
  await expect(page.locator('#confirmationText')).toContainText('移動または削除')
  await page.click('#confirmAccept')
  expect(await page.evaluate(()=>[editor.value,current.dirty,!!document.body.dataset.attempt])).toEqual(['keep',true,false])
})

test('外部変更との差分を確認し、編集を残すか最新を読むか選ぶ',async({page})=>{
  await page.goto('/dist/')
  await page.evaluate(()=>{
    openDocument('paper.md','first')
    editor.replace(0,5,'mine')
    void reopenDocument(current,'theirs')
  })
  await page.locator('#confirmationText summary').click()
  const diff=page.locator('#confirmationText pre')
  await expect(diff).toContainText('− mine')
  await expect(diff).toContainText('+ theirs')
  await page.click('#confirmCancel')
  expect(await page.evaluate(()=>[editor.value,current.raw,current.dirty])).toEqual(['mine','first',true])
  await page.evaluate(()=>{void reopenDocument(current,'theirs')})
  await page.click('#confirmAccept')
  await expect.poll(()=>page.evaluate(()=>[editor.value,current.raw,current.dirty])).toEqual(['theirs','theirs',false])
})
