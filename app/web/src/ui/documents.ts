'use strict'

// Browser documents live separately from the disposable file-handle history.
type SavedInfo = {name:string,revision:string,time:number}
type SavedDocument = SavedInfo & {contents:string,historyId?:string}
function browserDocuments() {
  // 改名前に保存した文書を引き続き開けるようにする。
  const transact = VleetUI.singleStore('LeetDocuments','documents',{keyPath:'name'})

  function valid(item:SavedDocument) {
    return item && typeof item.name==='string' && typeof item.contents==='string' && typeof item.revision==='string' &&
      !!item.revision && Number.isFinite(item.time) && (item.historyId===undefined || /^[a-f0-9-]{36}$/i.test(item.historyId))
  }
  async function historyRoot() {
    if(!navigator.storage?.getDirectory || !navigator.locks) throw Error('このブラウザでは文書の履歴管理を利用できません。')
    return (await navigator.storage.getDirectory()).getDirectoryHandle('vleet-documents',{create:true})
  }

  // Compare and write in one transaction so another tab cannot overwrite a newer edit.
  async function change(name:string,revision:string|undefined,next:SavedDocument|null) {
    let conflict = false
    let historyId:string|undefined
    await transact('readwrite',store => {
      const request = store.get(name)
      request.onsuccess = () => {
        if (request.result !== undefined && !valid(request.result) || request.result?.revision !== revision) conflict = true
        else {
          historyId=request.result?.historyId
          if(next) store.put({...next,historyId})
          else store.delete(name)
        }
      }
      return request
    })
    if (conflict) throw new Error(revision
      ? '別のタブで更新または削除されました。'
      : '同じ名前の文書があります。')
    return historyId
  }
  return {
    async list() {
      const items:SavedDocument[] = await transact('readonly',store => store.getAll())
      const readable=items.filter(valid)
      if (readable.length!==items.length) VleetUI.draftWarning.set('読み込めない保存文書があります。ブラウザのデータを消去しないでください。')
      return readable.map(({name,revision,time}) => ({name,revision,time})).sort((a,b) => b.time-a.time)
    },
    async get(name:string) {
      const item=await transact<SavedDocument|undefined>('readonly',store => store.get(name))
      if (item!==undefined && !valid(item)) throw Error('保存データが破損しています。別名で保存してください。')
      return item
    },
    async save(name:string,contents:string,revision?:string) {
      const next = {name,contents,time:Date.now(),revision:crypto.randomUUID()}
      await change(name,revision,next)
      return next.revision
    },
    async history(name:string,revision:string) {
      const root=await historyRoot()
      let id:string|undefined
      await transact('readwrite',store=>{
        const request=store.get(name)
        request.onsuccess=()=>{
          const item:SavedDocument|undefined=request.result
          if(!item || !valid(item) || item.revision!==revision) return
          id=item.historyId??crypto.randomUUID()
          if(!item.historyId) store.put({...item,historyId:id})
        }
        return request
      })
      if(!id) throw Error('文書が更新または削除されました。開き直してください。')
      return root.getDirectoryHandle(id,{create:true})
    },
    async remove({name,revision}:SavedInfo) {
      const remove=async()=>{
        const id=await change(name,revision,null)
        if(!id) return
        try { await (await historyRoot()).removeEntry(id,{recursive:true}) }
        catch(e) {
          if(!(e instanceof DOMException && e.name==='NotFoundError')) throw Error('文書を削除しましたが、ブラウザ内の Git 履歴を削除できませんでした。')
        }
      }
      if(navigator.locks) await navigator.locks.request('vleet-local-git',remove)
      else await remove()
    }
  }
}

function browserError(error:unknown) {
  if (!(error instanceof Error)) return 'ブラウザの保存領域にアクセスできません。'
  if (error.name === 'QuotaExceededError') return 'ブラウザの保存容量が不足しています。'
  return error.name === 'Error' ? error.message : 'ブラウザの保存領域にアクセスできません。'
}

function browserLibrary(documents:ReturnType<typeof browserDocuments>,onOpen:(entry:SavedDocument)=>void) {
  let displayed:SavedInfo[]|undefined
  let request = 0
  async function refresh() {
    const id = ++request
    try {
      const items = await documents.list()
      if (id!==request) return
      // Keep the button under the pointer while the window regains focus.
      if (displayed?.length===items.length && displayed.every((item,i)=>
        item.name===items[i].name && item.revision===items[i].revision && item.time===items[i].time)) return
      displayed = items
      VleetUI.library.set({rows:items.map(item=>({
        name:item.name,date:new Date(item.time).toLocaleDateString(VleetUI.locale),
        async open() {
          try {
            const entry = await documents.get(item.name)
            if (!entry) throw new Error('この文書は削除されました。')
            onOpen(entry)
          } catch (error) { await VleetUI.notify(browserError(error),'ブラウザ保存の文書'); refresh() }
        },
        async remove() {
          if (!await VleetUI.ask({title:'文書を削除しますか？',action:'削除',danger:true,
            message:VleetUI.t('「{0}」とその変更履歴をこのブラウザから削除します。この操作は取り消せません。',item.name)})) return
          try { await documents.remove(item) }
          catch (error) { await VleetUI.notify(browserError(error),'ブラウザ保存の文書') }
          refresh()
        }
      }))})
    } catch (error) {
      if (id!==request) return
      displayed = undefined
      VleetUI.library.set({rows:[],error:browserError(error)})
    }
  }
  return refresh
}
