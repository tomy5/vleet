'use strict'

type Draft = {id:string,owner:string,name:string,contents:string,time:number,revision:string}

// Each page owns its records while it is alive. A browser crash releases
// the lock without requiring an unload handler to run.
function setupDrafts() {
  const token = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  const owner = 'vleet-drafts-'+token()
  const locks = navigator.locks
  if (locks) void locks.request(owner,()=>new Promise<void>(()=>{})).catch(()=>{})
  const transaction = VleetUI.singleStore('VleetDrafts','drafts',{keyPath:'id'})
  function failed() {
    VleetUI.draftWarning.set('下書きの退避に失敗しました。文書を保存してください。')
  }
  function track(restored?:Draft) {
    const id = restored?.id ?? token()
    let stored = !!restored
    let pending:(()=>{name:string,contents:string})|undefined
    const timer = VleetUI.recoveryTimer(flush,800)
    function flush() {
      timer.cancel()
      if (!pending) return
      const data:Draft = {...pending(),owner,id,time:Date.now(),revision:token()}
      pending = undefined
      stored = true
      void transaction('readwrite',s=>s.put(data)).catch(failed)
    }
    function schedule(read:NonNullable<typeof pending>) {
      pending = read
      // Throttle rather than debounce so continuous typing also gets backed up.
      timer.schedule()
    }
    function clear() {
      timer.cancel()
      pending = undefined
      if (!stored) return
      stored = false
      void transaction('readwrite',s=>s.delete(id)).catch(failed)
    }
    return {id,schedule,flush,clear}
  }

  let generation = 0
  async function refresh() {
    const version = ++generation
    try {
      const items:Draft[] = await transaction('readonly',s=>s.getAll())
      const active = locks ? await VleetUI.heldRecoveryLocks(locks) : new Set<string>()
      if (generation!==version) return
      const valid=items.filter(item=>item && typeof item.id==='string' && typeof item.name==='string' &&
        typeof item.contents==='string' && typeof item.revision==='string' && typeof item.owner==='string' && Number.isFinite(item.time))
      if (valid.length!==items.length) VleetUI.draftWarning.set('読み込めない下書きがあります。保存領域を消去しないでください。')
      const drafts = valid.filter(item=>item.owner!==owner && !active.has(item.owner)).sort((a,b)=>b.time-a.time)
      VleetUI.recovery.set({rows:drafts})
    } catch {
      if (generation===version) VleetUI.recovery.set({rows:[],error:'この環境では下書きの自動退避を利用できません。'})
    }
  }

  // Changing ownership and removing the old key are one atomic operation.
  // A stale recovery list cannot delete a newer revision or restore it twice.
  async function take(item:Draft,restore:boolean) {
    const next = {...item,id:token(),owner,revision:token()}
    try {
      const actual:Draft|undefined = await transaction('readwrite',s=>{
        const request = s.get(item.id)
        request.onsuccess = () => {
          if (request.result?.revision!==item.revision) return
          if (restore) s.add(next)
          s.delete(item.id)
        }
        return request
      })
      if (actual?.revision!==item.revision) await VleetUI.notify('この下書きは別の画面で更新または復元されました。','下書きの確認')
      else if (restore && !openDocument(item.name,item.contents,undefined,undefined,false,next)) {
        await transaction('readwrite',s=>s.put({...next,owner:item.owner}))
      }
    } catch { await VleetUI.notify('下書きを処理できませんでした。もう一度お試しください。','下書きの確認') }
    refresh()
  }
  return {track,refresh,take}
}
