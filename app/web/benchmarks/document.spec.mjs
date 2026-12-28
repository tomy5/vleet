import {test,expect} from '@playwright/test'
import {readFileSync} from 'node:fs'
test('文書の代表操作',async({page,browser},info)=>{
  const start=Date.now()
  await page.goto('/dist/')
  await page.waitForSelector('#startNew')
  const startup=Date.now()-start
  const values=await page.evaluate(async()=>{
    const times={}
    const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    async function measure(key,run){
      const start=performance.now()
      await run()
      times[key]=Math.round(performance.now()-start)
    }
    const cases={
      short:'メモ',long:'原稿。\n\n'.repeat(3000),huge:('あ'.repeat(198)+'\n\n').repeat(10000),
      line:'文'.repeat(200000),headings:'## 第1章\n\n'.repeat(1200),
      table:'|列|値|\n|---|---|\n'+'|語|1|\n'.repeat(2000),
      list:Array.from({length:50},(_,i)=>'  '.repeat(i)+'- 本文').join('\n'),
      code:'~~~\n'+'let a=1\n'.repeat(8000)+'~~~'
    }
    newTab()
    for(const [key,text] of Object.entries(cases)){
      await measure(key,async()=>{editor.value=text;await frame()})
      if(key!=='huge')continue
      await measure('renderMarkdown',()=>editor.html)
      await measure('input',async()=>{editor.replace(0,0,'字');await frame()})
      await measure('scroll',async()=>{for(let i=1;i<=5;i++){editor.scroll.scrollTop=editor.scroll.scrollHeight*i/5;await frame()}})
      await measure('save',()=>documents.save('bench.md',editor.value))
      if((await documents.get('bench.md')).contents!=='字'+text)throw Error('save')
    }
    editor.value='検索語 '.repeat(25000)
    searchPanel.open()
    await measure('search',()=>{$('#query').value='検索語';searchPanel.refresh()})
    await measure('replace',async()=>{
      searchPanel.editReplacement('置換')
      const done=searchPanel.replace(true)
      $('#confirmAccept').click()
      await done
      if(editor.value!=='置換 '.repeat(25000))throw Error('replace')
    })
    searchPanel.close()
    await measure('tabs50',()=>{for(let i=0;i<50;i++)newTab()})
    await measure('directory5000',()=>VleetUI.listDirectory(Array.from({length:5000},(_,i)=>({kind:'file',name:i+'.md'})),()=>true,new Intl.Collator('ja',{numeric:true})))
    const {repository}=await import('/dist/src/git.js')
    const root=await navigator.storage.getDirectory()
    const repo=repository(root,'bench.md')
    await repo.start()
    const file=await root.getFileHandle('bench.md',{create:true})
    for(let n=0;n<100;n++){
      const out=await file.createWritable()
      await out.write(String(n));await out.close()
      await repo.record(await repo.inspect(1),String(n),'v'+n)
    }
    await measure('git100',async()=>{if((await repo.inspect()).entries.length!==100)throw Error('history')})
    editor.value='# 文書\n\n'+'本文。\n\n'.repeat(100)
    for(const format of ['Word','PDF'])await measure(format,async()=>{
      const convert=await loadConverter(format)
      if(!(await convert(editor.html,'bench',await fontSettings.exportFonts())).size)throw Error(format)
    })
    times.heapMiB=Math.round(performance.memory?.usedJSHeapSize/1048576)||0
    return times
  })
  const metrics={startup,...values}
  console.log(browser.version(),JSON.stringify(metrics))
  await info.attach('metrics',{body:JSON.stringify(metrics),contentType:'application/json'})
  const baseline=JSON.parse(readFileSync('benchmarks/baseline.json','utf8'))
  for(const [key,value] of Object.entries(baseline)){
    const limit=key==='heapMiB'?value*3:Math.max(500,value*6)
    expect.soft(metrics[key],key).toBeLessThan(limit)
  }
})
