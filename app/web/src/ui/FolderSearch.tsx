import {t} from '../i18n'
import {useRef,useState} from 'react'
import {folder} from './FolderTree'
import {rememberPath} from '../resources'
import type {Reply} from '../documentSearch'

type Hit={item:TreeFile,path:string,from:number,sample:string}
async function* walk(root:TreeFolder,signal:AbortSignal,dir=root,prefix=''):AsyncGenerator<{item:TreeFile,path:string}> {
  for await(const entry of dir.values()){
    if(signal.aborted)return
    const item=entry as TreeFolder|TreeFile
    if(item.name.startsWith('.') || item.name==='node_modules')continue
    rememberPath(root,dir,item)
    const path=prefix+item.name
    if(item.kind==='directory') yield* walk(root,signal,item,path+'/')
    else if(/\.(md|markdown|mdown|txt)$/i.test(path)) yield {item,path}
  }
}

export function FolderSearch(){
  const tree=folder.useValue()
  const dialog=useRef<HTMLDialogElement>(null)
  const task=useRef<AbortController|null>(null)
  const [hits,setHits]=useState<Hit[]>([])
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  async function run(data:FormData){
    if(!tree || task.current)return
    const filter=String(data.get('path')).toLowerCase()
    const term=String(data.get('term'))
    if(!term)return setStatus(t('検索語'))
    const literal=!data.has('regex')
    const controller=new AbortController()
    const {signal}=controller
    task.current=controller
    setBusy(true);setHits([]);setStatus(t('検索中…'))
    const found:Hit[]=[]
    let count=0,failed=0
    let worker:Worker|undefined
    try{
      worker=new Worker('src/searchWorker.js')
      for await(const {item,path} of walk(tree.handle,signal)){
        if(!path.toLowerCase().includes(filter))continue
        setStatus(++count+' · '+path)
        let text:string
        try { text=(await readMarkdown(await item.getFile())).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n') }
        catch {failed++;continue}
        if(signal.aborted)break
        const reply=await new Promise<Reply>((resolve,reject)=>{
          const abort=()=>finish({error:t('中断しました')})
          const timer=setTimeout(()=>finish({error:'検索に時間がかかりました。条件を絞ってください。'}),1500)
          function finish(result:Reply){
            clearTimeout(timer)
            signal.removeEventListener('abort',abort)
            resolve(result)
          }
          signal.addEventListener('abort',abort,{once:true})
          worker!.onerror=()=>{clearTimeout(timer);reject(Error())}
          worker!.onmessage=e=>finish(e.data)
          worker!.postMessage({query:term,literal,text,sensitive:data.has('sensitive'),limit:500-found.length})
        })
        if('error' in reply){setStatus(reply.error);return}
        if('positions' in reply) for(const from of reply.positions)
          found.push({item,path,from,sample:text.slice(Math.max(0,from-18),from+60)})
        if(found.length>=500)break
      }
      setStatus((signal.aborted?t('中断')+' · ':'')+t('{0} 文書 · {1} 件',String(count),String(found.length))+(found.length===500?t('（上限）'):'')+(failed?' · '+t('読込失敗')+' '+failed:''))
    }catch{setStatus(t('検索できません。フォルダの権限を確認してください。'))}
    finally{worker?.terminate();task.current=null;setHits(dialog.current?.open?found:[]);setBusy(false)}
  }
  async function jump(hit:Hit){
    if(tree!==folder.get() || !tree)return setStatus('フォルダを選び直してください。')
    try{
      const file=await hit.item.getFile()
      if(!dialog.current?.open || tree!==folder.get())return
      dialog.current.close()
      if(!await tree.openFile(file,hit.item))return
      if(editor.value.slice(Math.max(0,hit.from-18),hit.from+60)!==hit.sample){
        await VleetUI.notify('内容が変わりました。もう一度検索してください。')
        return
      }
      editor.jump(hit.from);editor.focus()
    }catch{await VleetUI.notify('リンク先を開けません。フォルダを選び直してください。')}
  }
  return <>
    <button id="folderSearch" disabled={!tree||busy} onClick={()=>{setHits([]);setStatus('');dialog.current?.showModal()}}>{t('フォルダ内検索')}</button>
    <dialog ref={dialog} className="document-tool" aria-label={t('フォルダ内検索')} onClose={()=>{task.current?.abort();setHits([])}}>
      <h2>{t('フォルダ内検索')}</h2>
      <form noValidate onSubmit={e=>{e.preventDefault();void run(new FormData(e.currentTarget))}}>
        <input name="term" aria-label={t('検索語')} placeholder={t('検索語')} required maxLength={1000} disabled={busy}/>
        <input name="path" aria-label={t('パスを絞り込む')} placeholder={t('パスを絞り込む')} disabled={busy}/>
        <label><input type="checkbox" name="regex" disabled={busy}/>{t('正規表現')}</label>
        <label><input type="checkbox" name="sensitive" disabled={busy}/>{t('大文字・小文字を区別')}</label>
        <button disabled={busy}>{t('検索')}</button>
        {busy && <button type="button" onClick={()=>task.current?.abort()}>{t('中断')}</button>}
        <button type="button" onClick={()=>dialog.current?.close()}>{t('閉じる')}</button>
      </form>
      <p role="status">{status}</p>
      {hits.map((hit,i)=><button className="file-hit" key={i} onClick={()=>void jump(hit)}><b>{hit.path}</b> {hit.sample}</button>)}
    </dialog>
  </>
}
