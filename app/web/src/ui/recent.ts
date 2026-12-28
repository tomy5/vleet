'use strict'

// Store only identifiers, handles and timestamps. Never cache document contents.
type RecentHandle = FileSystemDirectoryHandle | FileSystemFileHandle
type RecentItem = {handle:RecentHandle,time:number,id?:string}
function createRecents(reopen:(handle:RecentHandle)=>Promise<void>) {
  // 既存の履歴を引き継ぐため、データベース名は変更しない。
  const transaction = VleetUI.singleStore('MarkZ','history')
  function dateLabel(time:number) {
    const now = new Date()
    const then = new Date(time)
    if (now.toDateString() === then.toDateString()) return VleetUI.t('今日')
    now.setDate(now.getDate()-1)
    if (now.toDateString() === then.toDateString()) return VleetUI.t('昨日')
    return then.toLocaleDateString(VleetUI.locale)
  }
  function render(items:RecentItem[]) {
    VleetUI.recentItems.set({rows:items.map(({handle,time})=>({
      handle,date:dateLabel(time),
      async open() {
        try {
          if (await handle.requestPermission({mode:'read'}) !== 'granted') return
          await reopen(handle)
        } catch {
          await VleetUI.notify('開けませんでした。ファイルまたはフォルダを選び直してください。','最近開いた項目')
        }
      }
    }))})
  }
  let pending = Promise.resolve()
  function update(handle?:RecentHandle|null, reset = false) {
    pending = pending.then(async () => {
      let items:RecentItem[] = reset ? [] : await transaction('readonly',store => store.get('recent')) || []
      if (handle) {
        const matches = await Promise.all(items.map(item => handle.isSameEntry(item.handle).catch(() => false)))
        const id=items.find((_,i)=>matches[i])?.id ?? crypto.randomUUID()
        recentIds.set(handle,id)
        items = [{handle,id,time:Date.now()}, ...items.filter((_,i) => !matches[i])].slice(0,8)
      }
      if (handle || reset) await transaction('readwrite',store => store.put(items,'recent'))
      for(const item of items) if(item.id) recentIds.set(item.handle,item.id)
      render(items)
    }).catch(() => { VleetUI.recentItems.set({rows:[],error:'このブラウザでは履歴を保存できませんでした。'}) })
    return pending
  }
  update()
  return update
}
