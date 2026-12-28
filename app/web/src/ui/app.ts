'use strict'
function $<T extends HTMLElement = HTMLElement>(selector:string):T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error('Missing element: '+selector)
  return element
}
function setHint(button:HTMLElement,label:string) {
  button.dataset.hint = label
}

const compact = matchMedia('(max-width: 900px)')
const narrow = matchMedia('(max-width: 1080px)')
const levels = VleetUI.levels
VleetUI.mount()
const toggleTheme = setupThemes()
const message = VleetUI.message
function panelDefault(key:string) {
  return VleetUI.getPreference(key) !== 'false'
}
function showStyles(show:boolean) {
  VleetUI.right.set(show)
  if (show && compact.matches) sidebar(false)
}
showStyles(!narrow.matches && panelDefault('vleet.styles'))
narrow.onchange = () => showStyles(!narrow.matches && panelDefault('vleet.styles'))
function toggleStyles() {
  showStyles(!VleetUI.right.get())
  if (!narrow.matches) VleetUI.setPreference('vleet.styles',String(VleetUI.right.get()))
}
function applyFormat(key:number|string) {
  if (typeof key==='number') editor.applyStyle(key)
  else editor.format(key)
  if (narrow.matches) showStyles(false)
}
function updateStyle(current:number|null, enabled:boolean, titleAllowed:boolean, context:ReturnType<typeof import('../format.ts').formatContext>) {
  // Cursor moves within one paragraph usually leave all controls unchanged.
  const {code,table,empty,active,mixedQuote} = context
  const fence = !!context.fence
  const prev = VleetUI.formatting.get()
  if (prev && prev.current===current && prev.enabled===enabled && prev.titleAllowed===titleAllowed &&
      prev.mixedQuote===mixedQuote && prev.code===code && prev.fence===fence && prev.table===table && prev.empty===empty &&
      prev.active.size===active.size && [...active].every(key=>prev.active.has(key))) return
  VleetUI.formatting.set({current,enabled,titleAllowed,code,fence,table,empty,active,mixedQuote})
}
function updateHistoryButtons() {
  const {undo,redo} = VleetUI.historyState.get()
  if (undo!==editor.canUndo || redo!==editor.canRedo) VleetUI.historyState.set({undo:editor.canUndo,redo:editor.canRedo})
}
const editor = createEditor($('#reader'), '', () => {
  updateHistoryButtons()
  searchPanel.changed()
  const changed = updateCounts()
  updateDraft()
  if (changed) updateLabel()
  outline()
  if (changed && !saving) message.set(current.dirty ? '未保存' : '')
},updateStyle)
const drafts = setupDrafts()
const searchPanel = setupSearch()
const fontSettings = setupFonts()
interface FileTab {
  filename:string
  raw:string
  original:typeof editor.doc
  handle:FileSystemFileHandle|null
  browserRevision?:string
  source?:TreeFile
  position?:ReturnType<typeof editor.position>
  snapshot?:ReturnType<typeof editor.snapshot>
  draft:ReturnType<typeof drafts.track>
  recovered:boolean
  dirty:boolean
  placeholder:boolean
  id:string
}
const tabs:FileTab[] = []
const tabList = $('#tabs')
let current:FileTab
let tabId = 0
let saving = false

function sidebar(show:boolean) {
  if (show && compact.matches) showStyles(false)
  VleetUI.left.set(show)
}
sidebar(!compact.matches && panelDefault('vleet.sidebar'))
compact.onchange = () => sidebar(!compact.matches && panelDefault('vleet.sidebar'))
function toggleSidebar() {
  sidebar(!VleetUI.left.get())
  if (!compact.matches) VleetUI.setPreference('vleet.sidebar',String(VleetUI.left.get()))
}

function highlight(index:number) {
  VleetUI.currentHeading.set(index)
}
function reorderHeading(source:number,target:number,after:boolean) {
  const moved=editor.moveHeading(source,target,after)
  if(moved===undefined) {
    message.set('移動できません。見出しやコードブロックの区切りを確認してください。')
    return
  }
  jumpToHeading(moved)
}
function jumpToHeading(index:number) {
  editor.jump(editor.headings[index].from)
  highlight(index)
  if (compact.matches) sidebar(false)
}
editor.scroll.onscroll = () => {
  const top = editor.top()
  highlight(Math.max(0,editor.headings.findLastIndex(h => h.from <= top)))
}
function outline() {
  const headings = editor.headings
  const displayed = VleetUI.outlineState.get()
  if (headings.length===displayed.length && headings.every(({name,level},i)=>
      name===displayed[i].name && level===displayed[i].level)) return
  VleetUI.outlineState.set(headings)
  if (VleetUI.currentHeading.get()>=headings.length) highlight(0)
}
$('#reader').onclick = event => {
  if (narrow.matches) showStyles(false)
  if (compact.matches) sidebar(false)
  const link = event.target instanceof Element && event.target.closest('a')
  if (!link) return
  event.preventDefault()
  const href = link.getAttribute('href') ?? ''
  if (href.startsWith('#')) return jumpAnchor(href)
  else if (/^(https?:\/\/|mailto:)/i.test(href)) window.open(href,'_blank','noopener,noreferrer')
  else void followDocument(href)
  function jumpAnchor(href:string) {
    // Prefer GitHub-style anchors, then accept links made with older Vleet slugs.
    for (const legacy of [false,true]) {
      const ids = new Set<string>()
      for (const {name,from} of editor.headings) {
        const lower = name.toLowerCase()
        const slug = '#' + (legacy ? lower.replace(/\s+/g,'-')
          : lower.replace(/[^\p{L}\p{M}\p{N}_\s-]/gu,'').replace(/\s/g,'-'))
        let id = slug
        for (let i=1; ids.has(id); i++) id = slug + '-' + i
        ids.add(id)
        if (href === id || href === encodeURI(id)) return editor.jump(from)
      }
    }
    void VleetUI.notify('リンク先の見出しが見つかりません。','リンクを開けません')
  }
  async function followDocument(path:string) {
    const origin=current
    try {
      const [name,anchor]=path.split('#')
      if(!/\.(md|mdown|markdown|txt)$/i.test(name))throw Error()
      const item=await VleetUI.relativeFile(origin.source,name)
      const file=await item.getFile()
      if(current===origin && await loadFile(file,item) && anchor)jumpAnchor('#'+anchor)
    } catch { await VleetUI.notify('リンク先の文書が見つかりません。フォルダを開き、相対パスを確認してください。','リンクを開けません') }
  }
}

function togglePreview() {
  editor.preview = !editor.preview
  VleetUI.preview.set(editor.preview)
  editor.focus()
}

const tree = createTree(loadFile)
const folderInput = $<HTMLInputElement>('#directory')
const recent = createRecents(async item => {
  if (item.kind === 'directory') showFolder(item)
  else await loadFile(await item.getFile(), item)
})
const documents = browserDocuments()
const refreshLibrary = browserLibrary(documents,entry => {
  const existing = tabs.find(tab => tab.browserRevision && tab.filename === entry.name)
  if (existing) reopenDocument(existing,entry.contents,entry.revision)
  else openDocument(entry.name,entry.contents,undefined,entry.revision)
})
refreshLibrary()
drafts.refresh()
window.addEventListener('pagehide',rememberWorkspace)
window.addEventListener('visibilitychange',()=>{ if(document.hidden) rememberWorkspace() })
window.addEventListener('focus',() => {
  if (document.body.classList.contains('home')) {
    refreshLibrary()
    drafts.refresh()
  }
})

function showFolder(folder:FileSystemDirectoryHandle|LocalFolder) {
  if (!tabs.length) openDocument('Untitled.md','',undefined,undefined,true)
  else if (document.body.classList.contains('home')) activate(current)
  if ('isSameEntry' in folder) recent(folder)
  tree.open(folder)
  sidebar(true)
}
async function openFolder() {
  try {
    const selected = VleetUI.pickBrowserFolder()
    if (!selected) return folderInput.click()
    showFolder(await selected)
  } catch (error) { if (!VleetUI.pickerCancelled(error)) folderInput.click() }
}
folderInput.onchange = () => {
  const folder = folderInput.files && directoryFromFiles(folderInput.files)
  if (folder) showFolder(folder)
  folderInput.value = ''
}
function stats() {
  updateCounts()
  updateLabel()
}
function updateDraft() {
  if (!current.dirty) return current.draft.clear()
  current.draft.schedule(()=>({
    name:current.filename,
    contents:serializeMarkdown(editor.value,current.raw,editor.endings)
  }))
}
function updateCounts() {
  const number=(n:number)=>VleetUI.locale==='ja'?String(n):n.toLocaleString(VleetUI.locale)
  VleetUI.counts.set(VleetUI.t('{0} 文字　 · 　 {1} 行',number(editor.characters),number(editor.doc.lines)))
  const wasDirty = current.dirty
  current.dirty = current.recovered || !current.original.eq(editor.doc)
  return wasDirty !== current.dirty
}
function updateLabel() {
  if (current.dirty || current.handle || current.browserRevision) current.placeholder = false
  const label = current.filename + (current.dirty ? ' *' : '')
  updateTabs()
  document.title = label + ' — Vleet'
}

function showHome() {
  if (saving) return
  searchPanel.close()
  document.body.classList.add('home')
  document.title = 'Vleet'
  recent()
  refreshLibrary()
  drafts.refresh()
  $('#startNew').focus()
}

function activate(tab:FileTab) {
  if (saving || browserDialog.open || !tabs.includes(tab)) return false
  searchPanel.close()
  document.body.classList.remove('home')
  if (current !== tab || tab.snapshot) {
    if (current !== tab && tabs.includes(current)) {
      current.draft.flush()
      current.position = editor.position()
      current.snapshot = editor.snapshot()
    }
    current = tab
    if (tab.snapshot) {
      editor.restore(tab.snapshot)
      tab.snapshot = undefined
    } else {
      editor.value = tab.raw.replace(/^\uFEFF/, '')
      tab.original = editor.doc
    }
  }
  if (tab.position) { editor.locate(tab.position); tab.position=undefined }
  updateHistoryButtons()
  tree.select(tab.source)
  message.set(tab.dirty ? '未保存' : '')
  stats()
  $('#'+tab.id).scrollIntoView({block:'nearest',inline:'nearest'})
  outline()
  highlight(0)
  if (compact.matches) sidebar(false)
  return true
}

function removeTab(tab:FileTab) {
  const index = tabs.indexOf(tab)
  tabs.splice(index,1)
  if(!tabs.length) forgetWorkspace()
  return index
}
// Keep snapshots only in this page. The persisted recovery copy is cleared
// when a user intentionally closes a document.
const closedTabs:{tab:FileTab,index:number}[] = []
function updateTabs() {
  VleetUI.workspace.set({items:tabs.slice(),selected:tabs.includes(current)?current:undefined,canReopen:!!closedTabs.length})
}
async function reopenTab() {
  const last = closedTabs.at(-1)
  if (!last || saving || browserDialog.open) return
  const {tab,index} = last
  const source = tab.handle ?? tab.source
  const existing = source ? await findOpenFile(source).catch(()=>true)
    : tabs.some(t=>t.filename===tab.filename && (tab.browserRevision ? t.browserRevision : !t.handle && !t.browserRevision))
  if (last!==closedTabs.at(-1) || saving || browserDialog.open) return
  // Never give two tabs the same save target, even after a manual reopen.
  if (existing) {
    tab.recovered = !!source || !!tab.browserRevision || tab.recovered
    tab.handle = null
    tab.source = undefined
    tab.browserRevision = undefined
    tab.filename = restoredCopyName(tab.filename)
  }
  closedTabs.pop()
  tabs.splice(index,0,tab)
  activate(tab)
  updateDraft()
  editor.focus()
}

function restoredCopyName(name:string) {
  const stem = name.replace(/\.(md|mdown|markdown|txt)$/i,'')
  let copy = stem+' のコピー.md'
  for (let i=2;tabs.some(tab=>tab.filename===copy);i++) copy = stem+' のコピー '+i+'.md'
  return copy
}

async function closeTab(tab:FileTab) {
  if (saving || browserDialog.open || !tabs.includes(tab)) return
  if (tab.dirty) {
    const original=tab.original
    if (!await VleetUI.ask({title:'変更を保存せずに閉じますか？',action:'保存せずに閉じる',danger:true,
      message:VleetUI.t('「{0}」の下書きは削除されます。この画面を開いている間は「閉じたタブを復元」から戻せます。',tab.filename)})) return
    if (saving || !tabs.includes(tab) || original!==tab.original) return
  }
  if (tab===current) {
    searchPanel.close()
    tab.snapshot = editor.snapshot()
  }
  tab.draft.clear()
  const index = removeTab(tab)
  closedTabs.push({tab,index})
  if (closedTabs.length>10) closedTabs.shift()
  updateTabs()
  if (tab !== current) return
  if (tabs.length) activate(tabs[index] ?? tabs[index-1])
  else {
    tree.clear()
    showHome()
    editor.value = ''
  }
}

function openDocument(filename:string,raw:string,source?:TreeFile,revision?:string,placeholder=false,restored?:Draft) {
  if (saving || browserDialog.open) return false
  const existing = source && tabs.find(tab => tab.source === source)
  if (existing) return activate(existing)
  if (tabs.length && current.placeholder && !current.dirty) removeTab(current)
  const tab:FileTab = {
    filename, raw, original:editor.doc, source, browserRevision:revision,
    handle:source && 'createWritable' in source ? source : null,
    draft:drafts.track(restored), recovered:!!restored,
    dirty:false, placeholder, id:'fileTab'+(++tabId)
  }
  tabs.push(tab)
  if (tab.handle) recent(tab.handle)
  return activate(tab)
}

function tabKey(tab:FileTab,event:KeyboardEvent) {
  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.isComposing && ['ArrowLeft','ArrowRight'].includes(event.key)) {
    event.preventDefault()
    if (!saving && VleetUI.moveTab(tabs,tab,tabs.indexOf(tab)+(event.key==='ArrowRight'?1:-1))) updateTabs()
    return
  }
  if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
  const target = VleetUI.tabKeyIndex(tabs.indexOf(tab),tabs.length,event.key)
  if (event.key === 'Delete' || event.key === 'Backspace') closeTab(tab)
  else if (target !== null) activate(tabs[target])
  else return
  event.preventDefault()
  if (tabs.length) $('#'+current.id).focus()
}

async function findOpenFile(source:TreeFile) {
  for (const tab of tabs) {
    if (tab.source === source || tab.handle === source) return tab
    if (tab.handle && 'isSameEntry' in source && await source.isSameEntry(tab.handle)) return tab
  }
}
async function reopenDocument(tab:FileTab,raw:string,revision?:string) {
  if (!activate(tab)) return false
  if (tab.raw===raw) {
    tab.browserRevision = revision
    return true
  }
  if (tab.dirty) {
    const doc=editor.doc
    const original=tab.raw
    const diff=await VleetUI.compareText(doc.toString(),raw)
    if (saving || current!==tab || editor.doc!==doc || original!==tab.raw) return false
    if (!await VleetUI.ask({title:'最新の内容を読み込みますか？',action:'最新版を読み込む',cancel:'編集を残す',danger:true,
      diff,message:VleetUI.t('「{0}」が外部で更新されました。最新版を読み込むと、未保存の編集は失われます。',tab.filename)})) return true
    if (saving || tab!==current || editor.doc!==doc || !tabs.includes(tab)) return false
  }
  tab.draft.clear()
  editor.value = raw.replace(/^\uFEFF/,'')
  tab.original = editor.doc
  tab.raw = raw
  tab.browserRevision = revision
  return activate(tab)
}

async function loadFile(file:File|undefined, source?:TreeFile) {
  if (!file) return
  try {
    const existing = source && await findOpenFile(source)
    if (existing) {
      const original = existing.original
      const raw = await readMarkdown(file)
      // A save or a different reopen may have finished during the read.
      if (existing.original !== original || saving || !tabs.includes(existing)) return false
      existing.source = source
      return reopenDocument(existing,raw)
    }
    return openDocument(file.name, await readMarkdown(file),source)
  } catch {
    await VleetUI.notify('読み込めませんでした。UTF-8 のテキストファイルを選択してください。','文書を開けません')
  }
}

const picker = $<HTMLInputElement>('#picker')
async function openFiles() {
  if (saving) return
  try {
    const selected = VleetUI.pickBrowserFiles({types,multiple:true})
    if (!selected) return picker.click()
    for (const item of await selected) await loadFile(await item.getFile(),item)
  } catch (error) {
    if (!VleetUI.pickerCancelled(error)) picker.click()
  }
}
picker.onchange = async () => {
  const files = Array.from(picker.files ?? [])
  picker.value = ''
  for (const file of files) await loadFile(file)
}
function newTab() {
  let name = 'Untitled.md'
  for (let n=2;tabs.some(tab => tab.filename === name);n++) name = 'Untitled '+n+'.md'
  openDocument(name,'')
}

const types:FilePickerAcceptType[] = [{description:'Markdown', accept:{'text/markdown':['.md','.markdown','.mdown','.txt']}}]
function download(name:string,blob:Blob) {
  VleetUI.downloadBlob(blob,name)
}

const browserDialog = $<HTMLDialogElement>('#browserDialog')
const browserName = $<HTMLInputElement>('#browserName')
function openBrowserDialog() {
  $('#options').hidePopover()
  if (saving) return
  const title = editor.headings.find(item => item.level === 1)?.name
  browserName.value = current.browserRevision ? exportName()+' のコピー' :
    /^Untitled(?: \d+)?\.md$/.test(current.filename) && title ? title : exportName()
  VleetUI.browserSave.set({busy:false,warning:''})
  browserDialog.showModal()
  browserName.select()
}
function submitBrowser(event:Event) {
  event.preventDefault()
  const name = browserName.value.trim()
  if (!name || /[/\\]/.test(name)) {
    VleetUI.browserSave.set({busy:false,warning:name?'スラッシュとバックスラッシュは使えません。':'文書名を入力してください。'})
    browserName.focus()
    return
  }
  saveBrowser(/\.(md|markdown|mdown|txt)$/i.test(name) ? name : name+'.md')
}

async function saveBrowser(name:string,revision?:string) {
  if (saving) return
  const saved = editor.doc
  const text = saved.toString()
  const contents = serializeMarkdown(text,current.raw,editor.endings)
  saving = true
  message.set('保存中…')
  VleetUI.browserSave.set({busy:true,warning:''})
  try {
    current.browserRevision = await documents.save(name,contents,revision)
    current.filename = name
    current.handle = null
    current.recovered = false
    current.original = saved
    current.raw = contents
    current.source = undefined
    tree.clear()
    if (browserDialog.open) browserDialog.close()
    stats()
    updateDraft()
    message.set(!current.dirty ? 'ブラウザに保存しました' : '未保存')
  } catch (error) {
    message.set(current.dirty ? '未保存' : '')
    if (browserDialog.open) VleetUI.browserSave.set({busy:false,warning:browserError(error)})
    else await VleetUI.notify(browserError(error)+' 編集内容は残っています。別名で保存してください。','保存時の問題')
  } finally {
    saving = false
    VleetUI.browserSave.set({...VleetUI.browserSave.get(),busy:false})
  }
}

async function save(asCopy:boolean) {
  if (saving || browserDialog.open || !tabs.length) return
  if (!asCopy && current.browserRevision) return saveBrowser(current.filename,current.browserRevision)
  const saved = editor.doc
  const text = saved.toString()
  const contents = serializeMarkdown(text,current.raw,editor.endings)
  const suggestedName = current.filename
  saving = true
  message.set('保存中…')
  let selectedTarget=false
  const picked = asCopy || !current.handle
  try {
    let target = asCopy ? null : current.handle
    if (!target && !window.showSaveFilePicker) {
      download(suggestedName,new Blob([contents], {type:'text/markdown;charset=utf-8'}))
      message.set('ダウンロードを確認してください')
      return
    }
    target ??= await window.showSaveFilePicker({suggestedName, types})
    selectedTarget=true
    const same = current.handle && (target === current.handle || await target.isSameEntry(current.handle))
    const other = !same && await findOpenFile(target)
    if (other) {
      message.set(current.dirty ? '未保存' : '')
      // Save pickers can truncate an existing file before returning its handle.
      const warning = '保存先は別のタブで開いています。別のファイル名を選んでください。'
      try {
        if (other.raw && (await target.getFile()).size === 0) {
          await writeMarkdown(target,other.raw,'')
          await VleetUI.notify(warning+' 別タブで最後に読み込んだ、または保存した内容を復元しました。外部での変更は復元できない場合があります。','保存時の問題')
        } else await VleetUI.notify(warning,'保存時の問題')
      } catch {
        await VleetUI.notify(warning+' 保存先を復元できませんでした。空になっている可能性があります。別タブの内容を別名で保存してください。','保存時の問題')
      }
      return
    }
    await writeMarkdown(target, contents, picked ? undefined : current.raw)
    current.browserRevision = undefined
    current.handle = target
    current.filename = target.name
    current.raw = contents
    current.recovered = false
    current.original = saved
    recent(current.handle)
    if (!same) {
      current.source = undefined
      tree.clear()
    }
    stats()
    updateDraft()
    message.set(!current.dirty ? '保存しました' : '未保存')
  } catch (error) {
    message.set(current.dirty ? '未保存' : '')
    if (!(error instanceof DOMException && error.name === 'AbortError' && picked && !selectedTarget)) {
      const reason=error instanceof Error ? ({NotAllowedError:'書き込み権限がありません。',NotFoundError:'保存元が移動または削除されました。',QuotaExceededError:'保存容量が不足しています。'} as Record<string,string>)[error.name] : ''
      await VleetUI.notify((reason||'')+(picked
        ? '保存できませんでした。選択したファイルが空になっている可能性があります。編集内容は残っています。別名で保存してください。'
        : '保存できませんでした。ファイルの変更や書き込み権限を確認し、「名前を付けて保存」で別の場所に保存してください。編集内容は残っています。'),'保存時の問題')
    }
  } finally {
    saving = false
  }
}
function saveAs() {
  $('#options').hidePopover()
  save(true)
}

function exportName() {
  return current.filename.replace(/\.(md|mdown|markdown|txt)$/i,'') || 'Untitled'
}

// Load the converter only when its export format is requested.
type ExportFormat = 'Word' | 'PDF'
function loadScript(file:string) {
  return new Promise<void>((resolve,reject) => {
    const script = document.createElement('script')
    script.src = 'vendor/'+file+'.js'
    script.onload = () => resolve()
    script.onerror = reject
    document.head.append(script)
  })
}
async function loadConverter(format:ExportFormat) {
  const get = () => format === 'Word' ? window.VleetWord?.createWord : window.VleetPDF?.createPDF
  const cached = get()
  if (cached) return cached
  await loadScript(format.toLowerCase()+'.min')
  const convert = get()
  if (!convert) throw new Error('Missing converter: '+format)
  return convert
}

async function exportFile(format:ExportFormat,extension:string) {
  $('#options').hidePopover()
  const name = exportName()
  try {
    const html = await VleetUI.embedImages($<HTMLInputElement>('#includeToc').checked ? editor.exportHtml : editor.html,current.source)
    if(html===undefined)return
    const [converter,fonts] = await Promise.all([loadConverter(format),fontSettings.exportFonts()])
    const file = await converter(html,name,fonts)
    if (file) download(name+'.'+extension,file)
  } catch {
    await VleetUI.notify(format+' ファイルを作成できませんでした。編集内容は残っています。','書き出しエラー')
  }
}

// CodeMirror renders only the viewport. Print the entire Markdown snapshot.
window.addEventListener('beforeprint',() => {
  if (document.body.classList.contains('home')) return
  $('#printDocument').innerHTML = editor.html
  document.title = exportName()
})
window.addEventListener('afterprint',() => {
  $('#printDocument').replaceChildren()
  if (!document.body.classList.contains('home')) stats()
})

async function insertImage(file:File) {
  const tab=current,doc=editor.doc,{anchor,head}=editor.position()
  try {
    const data=await VleetUI.imageData(file)
    if(data.length>1000000)throw Error()
    if(current!==tab || editor.doc!==doc || !tabs.includes(tab)){
      await VleetUI.notify('文書が変更されました。もう一度画像を選択してください。')
      return
    }
    const alt=file.name.replace(/[\\[\]\r\n]/g,' ')
    editor.replace(Math.min(anchor,head),Math.max(anchor,head),'!['+alt+']('+data+')')
    editor.focus()
  } catch {await VleetUI.notify('小さな PNG または JPEG を選択してください。大きな画像は相対パスで参照してください。','画像を挿入できません')}
}
$('#reader').addEventListener('paste',event=>{
  const image=event.clipboardData?.files[0]
  if(!image?.type.startsWith('image/') || event.clipboardData?.getData('text/plain'))return
  event.preventDefault()
  event.stopPropagation()
  void insertImage(image)
},true)

window.ondragover = event => {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  document.body.classList.add('drag')
}
window.ondragleave = event => {
  if (!event.relatedTarget) document.body.classList.remove('drag')
}
window.addEventListener('drop', async event => {
  document.body.classList.remove('drag')
  const transfer = event.dataTransfer
  if (!transfer?.files.length) return
  event.preventDefault()
  event.stopPropagation()
  for (const {file,handle} of VleetUI.droppedFiles(transfer)) {
    if(file?.type.startsWith('image/') && tabs.length && !document.body.classList.contains('home')){
      await insertImage(file)
      continue
    }
    const dropped = await handle
    if (dropped?.kind === 'directory') showFolder(dropped)
    else await loadFile(file, dropped?.kind === 'file' ? dropped : undefined)
  }
}, true)
window.onbeforeunload = event => {
  rememberWorkspace()
  if (saving || document.querySelector('#gitHistory[open][aria-busy=true]') || tabs.some(tab => tab.dirty)) {
    event.preventDefault()
    event.returnValue = true
  }
}

function openSample() {
  const {folder,first} = VleetSamples
  if (!openDocument(first.name,first.text,first)) return
  tree.open(folder,first)
  if (!compact.matches) sidebar(true)
}
