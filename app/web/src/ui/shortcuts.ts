'use strict'

type ShortcutRow = import('@office/core/commands').Command & {enabled:()=>boolean}

function setupShortcuts() {
  type Shortcut = import('@office/core/keyboard').Shortcut
  const {IS_MAC:mac, OFFICE_SHORTCUTS:office, primaryShortcut, matchesShortcut, formatShortcut, ariaShortcut} = VleetUI
  const preview:Shortcut = {keys:['Enter'],mod:true}
  const next = primaryShortcut(office.findNext)
  const previous = primaryShortcut(office.findPrevious)
  const dialog = $<HTMLDialogElement>('#keys')
  const home = () => document.body.classList.contains('home')
  const bindings:{shortcut:Shortcut,run:()=>void,global:boolean}[] = []
  const rows:ShortcutRow[] = []
  let category = ""
  function group(title:string) { category = VleetUI.label(title) }
  function bind(keys:Shortcut|Shortcut[],label:string,action:string|(()=>void),global=false,aliases='') {
    label=VleetUI.label(label)
    const target = typeof action === 'string' ? $<HTMLButtonElement>(action) : null
    const run = typeof action === 'function' ? action : () => target!.click()
    const shortcuts = Array.isArray(keys) ? keys : [keys]
    for (const shortcut of shortcuts) {
      bindings.push({shortcut,run,global})
      // 旧版の Mac 向け Control 操作も引き続き受け付ける。
      if (mac && (shortcut === office.open || shortcut === office.save || shortcut === office.saveAs || shortcut === preview)) {
        bindings.push({shortcut:{...shortcut,mod:false,ctrl:true},run,global})
      }
    }
    const aria = shortcuts.map(key => ariaShortcut(key))
    const hint = shortcuts.map(key => formatShortcut(key)).join(' / ')
    const controls = aliases ? Array.from(document.querySelectorAll<HTMLElement>(aliases)) : []
    if (target && hint) controls.push(target)
    for (const control of controls) {
      control.dataset.keys = hint
      control.setAttribute('aria-keyshortcuts',aria.join(' '))
      const name = control.dataset.hint || label
      if (!control.textContent?.trim() && !control.hasAttribute('aria-label')) control.setAttribute('aria-label',name)
      setHint(control,name)
    }
    rows.push({id:'action-'+rows.length,group:category,label,shortcut:hint,run:()=>{
      if (target?.id !== 'helpKeys') run()
    },enabled:() => (global || !home()) && !target?.disabled})
  }
  function switchTab(delta:-1|1,move=false) {
    if (tabs.length < 2 || saving) return
    const index = tabs.indexOf(current)
    const next = VleetUI.adjacentTabIndex(index,tabs.length,delta,!move)
    if (next === null) return
    if (move) {
      VleetUI.moveTab(tabs,current,next)
      updateTabs()
      $('#'+current.id).scrollIntoView({block:'nearest',inline:'nearest'})
    } else {
      activate(tabs[next])
    }
    editor.focus()
  }
  group('編集')
  bind({keys:['KeyF'],mod:true,shift:true},'フォルダ内検索','#folderSearch')
  bind(office.find,'検索と置換','#find')
  bind(primaryShortcut(office.replace),'置換の欄を切り替え',()=>{
    if ($('#search').hidden) searchPanel.open()
    searchPanel.toggle('expanded')
  })
  bind(office.undo,'元に戻す','#undo')
  bind(mac ? office.redo : [office.redo.windows, primaryShortcut(office.redo,true)],'やり直す','#redo')
  group('タブ')
  bind({keys:['KeyT'],mod:true,alt:true,shift:true},'閉じたタブを復元','#reopen',true,'#startReopen')
  bind([office.newTab,office.newDocument],'タブを追加','#new',true,'#startNew')
  bind(office.previousTab,'前のタブ',() => switchTab(-1))
  bind(office.nextTab,'次のタブ',() => switchTab(1))
  bind(office.moveTabBackward,'タブを左へ移動',() => switchTab(-1,true))
  bind(office.moveTabForward,'タブを右へ移動',() => switchTab(1,true))
  bind(VleetUI.closeShortcut,'現在のタブを閉じる',() => {
    closeTab(current)
    if (tabs.length) editor.focus()
  },false,'#tabs')
  group('表示')
  bind(office.toggleSidebar,'左パネル（ファイル・目次）','#toggle')
  bind(office.togglePanel,'右パネル（スタイル）','#styleToggle')
  bind(preview,'通常（プレビュー）・ソース切り替え','#preview')
  bind([office.toggleTheme,{keys:['KeyL'],ctrl:true,shift:true}],'ライト・ダーク切替','#theme',true)
  bind({keys:['KeyM'],mod:true,alt:true,shift:true},'起動画面と編集画面の切替',() => {
    if (!home()) showHome()
    else if (tabs.length) activate(current)
  },true,'.brand,#resume')
  bind(office.commandPalette,'ショートカット','#helpKeys',true)
  bind([],'変更履歴','#gitOpen')
  bind([],'設定','#openSettings')
  group('ファイル')
  bind(office.open,'ファイルを開く','.open',true,'#startFile,#dropZone')
  bind({keys:['KeyO'],mod:true,alt:true},'フォルダを開く','#folderOpen',true,'#startFolder')
  bind(office.openSample,'サンプルを開く','#startSample',true)
  bind(office.save,'保存','#save')
  bind(office.saveAs,'名前を付けて保存','#saveAs')
  bind({keys:['KeyS'],mod:true,alt:true},'ブラウザに保存','#saveBrowser')
  bind({keys:['KeyS'],mod:true,alt:true,shift:true},'保存メニュー','#more')
  bind({keys:['KeyW'],mod:true,alt:true,shift:true},'Word で保存','#word')
  bind({keys:['KeyP'],mod:true,alt:true,shift:true},'PDF で保存','#pdf')
  group('書式')
  bind({keys:['KeyK'],mod:true},'リンクを編集','#editLink')
  bind({keys:['KeyB'],mod:true},'太字','[data-format=bold]')
  bind({keys:['KeyI'],mod:true},'斜体','[data-format=italic]')
  bind({keys:['KeyX'],mod:true,shift:true},'取り消し線','[data-format=strike]')
  bind({keys:['KeyE'],mod:true,alt:true,shift:true},'インラインコード','[data-format=inline]')
  bind({keys:['Digit8'],mod:true,shift:true},'箇条書き','[data-format=bullet]')
  bind({keys:['Digit7'],mod:true,shift:true},'番号付きリスト','[data-format=ordered]')
  bind({keys:['KeyQ'],mod:true,alt:true},'引用','[data-format=quote]')
  bind({keys:['KeyC'],mod:true,alt:true,shift:true},'コードブロック','[data-format=fence]')
  levels.forEach((name,index) => bind({keys:['Digit'+index],mod:true,alt:true,shift:true},name,'#styleList [data-level="'+index+'"]'))

  document.addEventListener('contextmenu',event => event.preventDefault())
  window.addEventListener('keydown',event => {
    if (event.isComposing || event.keyCode === 229 || event.defaultPrevented || event.getModifierState('AltGraph')) return
    if (document.querySelector('dialog[open]')) return
    if (event.key === 'Escape' && !$('#search').hidden) {
      event.preventDefault()
      event.stopPropagation()
      $('#endSearch').click()
      return
    }
    if (!$('#search').hidden) {
      if (event.target instanceof HTMLInputElement && event.target.closest('#search') &&
          ['z','y','b','i','enter'].includes(event.key.toLowerCase())) return
      // 検索中は従来どおり Ctrl を無視し、Windows の F3 は Meta と併用しても受け付ける。
      const step = {code:event.code,key:event.key,metaKey:mac && event.metaKey,ctrlKey:false,
        altKey:event.altKey,shiftKey:event.shiftKey}
      if (matchesShortcut(step,next) || matchesShortcut(step,previous)) {
        event.preventDefault()
        searchPanel.move(event.shiftKey?-1:1)
        return
      }
    }
    if (event.key === 'Escape') {
      if (narrow.matches) showStyles(false)
      if (compact.matches) sidebar(false)
      return
    }
    if (event.metaKey === event.ctrlKey) return
    // 一部のキーボードは code を返さない。非 Mac では Meta も Ctrl と同じ操作に使える。
    const code = /^(Key[A-Z]|Digit\d)$/.test(event.code) ? event.code
      : /^[a-z]$/i.test(event.key) ? 'Key'+event.key.toUpperCase()
      : /^\d$/.test(event.key) ? 'Digit'+event.key : event.code
    const input = {code,key:event.key,metaKey:mac && event.metaKey,ctrlKey:!mac || event.ctrlKey,
      altKey:event.altKey,shiftKey:event.shiftKey}
    const command = bindings.find(({shortcut}) => (!shortcut.ctrl || event.ctrlKey) && matchesShortcut(input,shortcut))
    if (!command || (!command.global && home())) return
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) command.run()
  },true)
  // Let the editor handle its own bindings before cancelling browser defaults.
  const browserKeys = new Set([
    'R','Shift+R','P','Shift+P','D','Shift+D','F','G','Shift+G',
    'H','J','Shift+J','L','K','U','O','S','Shift+S','Shift+B','Shift+O'
  ])
  window.addEventListener('keydown',event => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.getModifierState('AltGraph')) return
    const backOrForward = mac
      ? event.metaKey && ['BracketLeft','BracketRight'].includes(event.code)
      : event.altKey && ['ArrowLeft','ArrowRight'].includes(event.key)
    if (backOrForward || ['BrowserBack','BrowserForward','F5','F3'].includes(event.key)) {
      event.preventDefault()
      return
    }
    if (event.altKey || !(mac ? event.metaKey : event.ctrlKey)) return
    const key = /^Key[A-Z]$/.test(event.code) ? event.code.slice(-1) : event.key.toUpperCase()
    if (key === 'P' && !event.shiftKey && !home() && !document.querySelector('dialog[open]')) return
    if (browserKeys.has((event.shiftKey ? 'Shift+' : '') + key)) event.preventDefault()
  })
  return () => {
    const version = VleetUI.commands.get().version + 1
    const choices = rows.map(({enabled,...command}) => ({
      ...command, disabledReason:enabled() ? null : VleetUI.t('現在は使えません')
    }))
    VleetUI.commands.set({version,rows:choices})
    dialog.showModal()
    dialog.querySelector("input")?.focus()
  }
}
const showKeys = setupShortcuts()
