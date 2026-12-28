'use strict'

// Only identifiers and view state belong here. Do not cache clean file contents.
const recentIds = new WeakMap<RecentHandle,string>()
const workspaceKey='vleet.workspace.1'
type WorkspaceRow={draft?:string,file?:string,browser?:string,blank?:string,active:boolean,position?:ReturnType<typeof editor.position>}
function hasWorkspace() {
  try { return !!sessionStorage.getItem(workspaceKey) } catch { return false }
}
function forgetWorkspace() {
  try { sessionStorage.removeItem(workspaceKey) } catch { /* storage disabled */ }
}
function rememberWorkspace() {
  if(!tabs.length) return
  current.draft.flush()
  const rows:WorkspaceRow[]=tabs.map(tab=>({
    active:tab===current,position:tab===current?editor.position():tab.position,
    ...(tab.dirty ? {draft:tab.draft.id} : tab.browserRevision ? {browser:tab.filename} :
      tab.handle ? {file:recentIds.get(tab.handle)} : !tab.raw && !tab.source ? {blank:tab.filename} : {})
  }))
  try { sessionStorage.setItem(workspaceKey,JSON.stringify(rows)) }
  catch { VleetUI.draftWarning.set('タブの状態を記録できません。文書を保存してください。') }
}
let restoring=false
async function restoreWorkspace() {
  if(restoring || tabs.length) return
  restoring=true
  const progress=document.createElement('dialog')
  progress.className='document-tool'
  progress.textContent=VleetUI.t('前回のタブを復元')+'…'
  progress.oncancel=event=>event.preventDefault()
  document.body.append(progress)
  progress.showModal()
  let skipped=0
  let active:FileTab|undefined
  try {
    const rows:WorkspaceRow[]=JSON.parse(sessionStorage.getItem(workspaceKey)??'null')
    if(!Array.isArray(rows)) throw Error()
    await Promise.all([drafts.refresh(),recent()])
    if(tabs.length)return
    for(const row of rows){
      const count=tabs.length
      try {
        if(row.draft) {
          const item=VleetUI.recovery.get().rows.find(d=>d.id===row.draft)
          if(item) await drafts.take(item,true)
        } else if(row.browser) {
          const saved=await documents.get(row.browser)
          if(saved) openDocument(saved.name,saved.contents,undefined,saved.revision)
        } else if(row.file) {
          const item=VleetUI.recentItems.get().rows.find(item=>recentIds.get(item.handle)===row.file)
          if(item?.handle.kind==='file' && await item.handle.queryPermission({mode:'read'})==='granted')
            await loadFile(await item.handle.getFile(),item.handle)
        } else if(typeof row.blank==='string') openDocument(row.blank,'')
        if(tabs.length===count) {skipped++;continue}
        if(row.position)editor.locate(row.position)
        if(row.active) active=current
      } catch {skipped++}
    }
    if(active)activate(active)
    if(skipped) await VleetUI.notify(skipped+' 件は開けませんでした。下書きの一覧や元のファイルから開き直してください。','タブの復元')
  } catch {await VleetUI.notify('前回のタブの情報が壊れています。下書きや元の文書から開き直してください。')}
  finally { progress.close();progress.remove();restoring=false;if(tabs.length)editor.focus() }
}
