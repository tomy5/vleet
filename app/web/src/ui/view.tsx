import {t,locale,label as localLabel} from '../i18n'
export {t,locale,label} from '../i18n'
import {Confirmation} from './Confirmation'
export {ask,notify} from './Confirmation'
import {callouts} from '../callouts'
import {OfficeSelect} from '@office/core/controls'
import {WritingTools} from './WritingTools'
import {FolderSearch} from './FolderSearch'
import {GitHistory} from './GitHistory'
import {PanelResizer} from '@office/core/panels'
import {formatShortcut} from '@office/core/keyboard'
import {Palette} from '@office/core/palette'
import type {Command} from '@office/core/commands'
import {Icons} from '@office/icons/vleet'
import {glyphs} from '@office/icons/common'
import {PanelButton, DialogActions, OfficeButton, ShortcutHint} from '@office/core/controls'
export {getPreference, setPreference} from '@office/core/preferences'
import {useState, useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {SearchPanel} from './SearchPanel'
import {Home} from './Home'
import {FolderTree} from './FolderTree'
import {channel} from './channel'
export * from '@office/core/files'
export * from '../resources'
export * from '@office/core/storage/browser'
export * from '@office/core/keyboard'
export * from '@office/core/tabs'
export {recentItems, library, recovery} from './Home'
export {folder, selectedFile} from './FolderTree'

// Only publish UI data. The document, selection and undo history stay in CodeMirror.
export async function compareText(left:string,right:string) {
  try {
    const {differences}=await import('./git.js')
    const changes=differences(left,right.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'))
    if(!changes.some(change=>change.added||change.removed))return t('差分なし')
    let text=''
    for(const change of changes){
      if(!change.added&&!change.removed){text+='…\n';continue}
      const prefix=change.added?'+ ':'− '
      text+=prefix+change.value.slice(0,60001).replace(/\n$/, '').replaceAll('\n','\n'+prefix)+'\n'
      if(text.length>60000)return text.slice(0,60000)+'\n'+t('差分の一部を省略しました')
    }
    return text
  } catch { return '差分を表示できません。編集を残し、別名で保存してください。' }
}

export const levels = [t('本文'), t('タイトル'), ...[2,3,4,5,6].map(n=>t('見出し')+(['ja','zh'].includes(locale)?'':' ')+n)]
export const workspace = channel({
  items: [] as FileTab[],
  selected: undefined as FileTab | undefined,
  canReopen: false
})
export const settingsChanged = channel(false)
export const historyState = channel({undo: false, redo: false})
export const preview = channel(true)
export const outlineState = channel<{name: string; level: number}[]>([])
export const currentHeading = channel(0)
export const counts = channel('')
export const message = channel('')
export const draftWarning = channel('')
export const searchOpen = channel(false)
export {findOffsets} from '../documentSearch'
export const searchOptions = channel({expanded:false, sensitive:false, regex:false})
export const search = channel({result: '', count: 0, problem: null as string|null})
type FormatState = {
  mixedQuote:boolean
  current: number | null
  enabled: boolean
  titleAllowed: boolean
  code: boolean
  fence: boolean
  table: boolean
  empty: boolean
  active: Set<string>
}
export const formatting = channel<FormatState | null>(null)
export const commands = channel<{rows:Command[],version:number}>({rows:[],version:0})
export const offline = channel('')
export const installPrompt = channel<InstallPrompt | null>(null)
export const browserSave = channel({busy: false, warning: ''})
export const left = channel(true)
export const right = channel(true)
export const darkMode = channel(false)

async function installApp() {
  const prompt = installPrompt.get()
  installPrompt.set(null)
  try {
    await prompt?.prompt()
  } catch {
    await VleetUI.notify('ブラウザのメニューからインストールしてください。','インストール方法')
  }
}

function Header() {
  const {selected, canReopen} = workspace.useValue()
  const browser = !!selected?.browserRevision
  const live = preview.useValue()
  const searching = searchOpen.useValue()
  const prompt = installPrompt.useValue()
  const dark = darkMode.useValue()
  const themeLabel = dark ? t('ライトモード') : t('ダークモード')
  const sidebarOpen = left.useValue(),
    stylesOpen = right.useValue()
  const leftLabel = t('左パネル（ファイル・目次）') + (locale!=='ja'?'':sidebarOpen ? 'を閉じる' : 'を開く')
  const rightLabel = t('右パネル（スタイル）') + (locale!=='ja'?'':stylesOpen ? 'を閉じる' : 'を開く')
  return (
    <header>
      <PanelButton
        id="toggle"
        onClick={() => toggleSidebar()}
        aria-controls="sidebar"
        open={sidebarOpen}
        label={leftLabel}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href="#panel" />
        </svg>
      </PanelButton>
      <button className="brand" onClick={() => showHome()} data-hint={t('起動画面に戻る')}>
        <img src="assets/icons/128.png" alt="" />
        Vleet
      </button>
      <div
        id="tabStrip"
        onDoubleClick={(e) => {
          if (e.target === tabList || e.target === e.currentTarget) newTab()
        }}
      >
        <div id="tabs" role="tablist" aria-label={t('開いている文書')}>
          <Tabs />
        </div>
        <button id="new" onClick={() => newTab()} aria-label={t('タブを追加')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#plus" />
          </svg>
        </button>
        <button
          id="reopen"
          onClick={() => reopenTab()}
          aria-label={t('閉じたタブを復元')}
          disabled={!canReopen}
          hidden={!canReopen}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {glyphs.history}
          </svg>
        </button>
        <div className="historyButtons" role="group" aria-label={t('編集履歴')}>
          <button
            id="find"
            onClick={() => searchPanel.open()}
            aria-label={t('検索と置換')}
            aria-expanded={searching}
            aria-controls="search"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {glyphs.search}
            </svg>
          </button>
          <HistoryButtons />
        </div>
      </div>
      <small id="browserBadge" hidden={!browser}>
        ブラウザ内
      </small>
      <div className="modes">
        <button id="preview" onClick={() => togglePreview()} aria-pressed={live} aria-label={live?t('通常モード（ソースに切り替え）'):t('ソースモード（通常に切り替え）')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#eye" />
          </svg>
          <span>{live?t('通常'):t('ソース')}</span>
        </button>
      </div>
      <button id="installApp" onClick={() => installApp()} hidden={!prompt}>
        {t('インストール')}
      </button>
      <button
        id="theme"
        onClick={() => toggleTheme()}
        aria-keyshortcuts="Control+Shift+L"
        aria-label={themeLabel}
        data-hint={themeLabel}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href={dark ? '#sun' : '#moon'} />
        </svg>
      </button>
      <button className="open" onClick={() => openFiles()} data-hint={t('ファイルを開く')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href="#folder" />
        </svg>
        <span>{t('開く')}</span>
      </button>
      <div className="saveGroup">
        <button id="save" onClick={() => save(false)} data-hint={browser ? t('ブラウザに保存') : t('保存')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#saveIcon" />
          </svg>
          <span>{t('保存')}</span>
        </button>
        <button id="more" aria-label={t('保存方法')} data-hint={t('保存方法')} popoverTarget="options">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#down" />
          </svg>
        </button>
        <div id="options" popover="auto">
          <button id="saveAs" onClick={() => saveAs()}>
            {t('名前を付けて保存')}
          </button>
          <button id="saveBrowser" onClick={() => openBrowserDialog()}>
            {browser ? t('ブラウザに別名で保存') : t('ブラウザに保存')}
          </button>
          <label className="tocOption">
            <input type="checkbox" id="includeToc" defaultChecked />
            {t('目次を付ける')} <small>Word・PDF</small>
          </label>
          <ExportButton format="Word" extension="docx" />
          <ExportButton format="PDF" extension="pdf" />
        </div>
      </div>
      <input id="picker" multiple type="file" hidden accept=".md,.markdown,.mdown,.txt,text/markdown,text/plain" />
      <PanelButton
        id="styleToggle"
        onClick={() => toggleStyles()}
        aria-controls="styles"
        open={stylesOpen}
        label={rightLabel}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href="#panel" />
        </svg>
      </PanelButton>
    </header>
  )
}

function HistoryButtons() {
  const {undo, redo} = historyState.useValue()
  return (
    <>
      {(['undo', 'redo'] as const).map((action) => (
        <button
          key={action}
          id={action}
          aria-label={action === 'undo' ? t('元に戻す') : t('やり直す')}
          disabled={!(action === 'undo' ? undo : redo)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor[action]()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {action === 'undo' ? glyphs.undoIcon : glyphs.redo}
          </svg>
        </button>
      ))}
    </>
  )
}

export const closeShortcut = {keys:['Backspace'],mod:true,alt:true}

function Tabs() {
  const {items, selected} = workspace.useValue()
  const [moving,setMoving]=useState<FileTab>()
  return items.map((tab) => {
    const active = tab === selected
    return (
      <div
        key={tab.id}
        className={'fileTab' + (active ? ' current' : '') + (tab.dirty ? ' dirty' : '')}
        role="presentation"
      >
        <button
          id={tab.id}
          role="tab" draggable
          onDragStart={e=>{setMoving(tab);e.dataTransfer.setData('application/x-vleet-tab',tab.id)}}
          onDragEnd={()=>setMoving(undefined)}
          onDragOver={e=>{if(moving)e.preventDefault()}}
          onDrop={e=>{
            if(!moving || saving) return
            e.preventDefault()
            if(VleetUI.moveTab(tabs,moving,tabs.indexOf(tab)))updateTabs()
            setMoving(undefined)
          }}
          aria-controls="reader"
          aria-selected={active}
          tabIndex={active ? 0 : -1}
          data-hint={tab.filename + (tab.dirty ? ' *' : '')}
          aria-label={tab.filename + (tab.dirty ? ' '+t('未保存') : '')}
          onClick={() => activate(tab)}
          onKeyDown={(event) => tabKey(tab, event.nativeEvent)}
        >
          {tab.filename}
        </button>
        <button
          className="closeTab"
          data-hint={active ? t('現在のタブを閉じる') : t('閉じる')}
          data-keys={active ? formatShortcut(closeShortcut) : undefined}
          tabIndex={-1}
          aria-label={tab.filename + ' · '+t('閉じる')}
          onClick={() => closeTab(tab)}
        >
          ×
        </button>
      </div>
    )
  })
}

function ExportButton({format, extension}: {format: ExportFormat; extension: string}) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      id={format.toLowerCase()}
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await exportFile(format, extension)
        } finally {
          flushSync(() => setBusy(false))
        }
      }}
    >
      {locale==='ja'?format+' で保存':t('保存')+' · '+format} <small>.{extension}</small>
    </button>
  )
}

function BrowserDialog() {
  const {busy, warning} = browserSave.useValue()
  return (
    <dialog
      onCancel={(e) => {
        if (saving) e.preventDefault()
      }}
      id="browserDialog"
      aria-labelledby="browserHeading"
    >
      <form noValidate onSubmit={(e) => submitBrowser(e.nativeEvent)} id="browserForm">
        <h2 id="browserHeading">{t('ブラウザに保存')}</h2>
        <label htmlFor="browserName">{t('文書名')}</label>
        <input id="browserName" disabled={busy} aria-describedby="browserWarning" aria-invalid={!!warning} required maxLength={180} autoComplete="off" />
        <p>{t('このブラウザの起動画面から開けます。サイトデータを消去すると、保存した文書も消えることがあります。')}</p>
        <p id="browserWarning" role="alert">
          {localLabel(warning)}
        </p>
        <DialogActions>
          <OfficeButton id="cancelBrowser" disabled={busy} onClick={() => browserDialog.close()}>
            {t('キャンセル')}
          </OfficeButton>
          <OfficeButton type="submit" id="confirmBrowser" disabled={busy}>
            {t('保存')}
          </OfficeButton>
        </DialogActions>
      </form>
    </dialog>
  )
}

function PanelEdge({side}: {side:'left'|'right'}) {
  const first = side === 'left'
  const visibility = first ? left : right
  const open = visibility.useValue()
  const [width, resize] = useState(first ? 252 : 194)
  useLayoutEffect(() => {
    document.body.style.setProperty(first ? '--files-width' : '--styles-width', width+'px')
  },[first,width])
  return open ? <PanelResizer side={side} label={first ? '左パネルの幅' : '右パネルの幅'}
    min={first ? 180 : 194} ratio={0.3} width={width} onResize={resize} /> : null
}

function Sidebar() {
  return (
    <aside hidden={!left.useValue()} id="sidebar">
      <button id="folderOpen" onClick={() => openFolder()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href="#folder" />
        </svg>
        {t('フォルダを開く')}
      </button>
      <input id="directory" type="file" hidden {...{webkitdirectory: ''}} multiple />
      <FolderSearch />
      <GitHistory />
      <FolderTree />
      <h2>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href="#list" />
        </svg>
        {t('目次')}
      </h2>
      <Outline />
    </aside>
  )
}

function Outline() {
  const headings = outlineState.useValue()
  const active = currentHeading.useValue()
  const [drag,setDrag]=useState<{source:number,doc:typeof editor.doc}>()
  const [line,setLine]=useState<number>()
  function clear() {
    setDrag(undefined)
    setLine(undefined)
  }
  function destination(event:React.DragEvent<HTMLButtonElement>,target:number) {
    if(!drag || drag.doc!==editor.doc) return
    const rect=event.currentTarget.getBoundingClientRect()
    const after=event.clientY>=rect.top+rect.height/2
    const plan=editor.headingPlacement(drag.source,target,after)
    if(!plan) return
    event.preventDefault()
    event.dataTransfer.dropEffect='move'
    return {...plan,after}
  }
  return (
    <nav aria-label={t('目次')} onDragLeave={e=>{
      if(!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setLine(undefined)
    }}>
      {headings.length
        ? headings.map(({name, level}, i) => (
            <button
              key={i}
              data-hint={name+'（ドラッグで同じレベルの見出しの前後に移動）'}
              data-level={level}
              draggable
              data-moving={drag?.source===i || undefined}
              data-insert={line===i?'before':line===headings.length && i===line-1?'after':undefined}
              onDragStart={e=>{
                e.dataTransfer.effectAllowed='move'
                e.dataTransfer.setData('application/x-vleet-section',String(i))
                setDrag({source:i,doc:editor.doc})
              }}
              onDragOver={e=>setLine(destination(e,i)?.dest)}
              onDragEnd={clear}
              onDrop={e=>{
                const plan=destination(e,i)
                if(plan && drag) reorderHeading(drag.source,i,plan.after)
                clear()
              }}
              style={{paddingLeft: 9 + 10 * (level - 1)}}
              aria-current={i === active || undefined}
              onClick={() => jumpToHeading(i)}
            >
              {name}
            </button>
          ))
        : t('見出しがありません')}
    </nav>
  )
}

function Search() {
  return <SearchPanel open={searchOpen.useValue()} {...search.useValue()} {...searchOptions.useValue()} />
}

function Styles() {
  const context = formatting.useValue()
  const {current, enabled, titleAllowed} = context ?? {}
  const kind=Object.keys(callouts).find(key=>context?.active.has('callout:'+key))
  function format(key: string, label?: string) {
    const disabled =
      !context ||
      (context.code
        ? !(context.fence && key === 'fence')
        : !label
          ? context.table
          : context.empty && !context.active.has(key))
    return {
      'data-format': key,
      'aria-label': label,
      disabled,
      'data-hint': label && (disabled && !context?.code ? '文字を選択して' : '') + label,
      'aria-pressed': !!context?.active.has(key),
      onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
      onClick: () => applyFormat(key)
    }
  }
  return (
    <aside id="styles" aria-label={t('スタイル')} hidden={!right.useValue()}>
      <h2>{t('スタイル')}</h2>
      <div id="characters" role="group" aria-label={t('文字の装飾')}>
        <button {...format('bold', t('太字'))}>
          <b>B</b>
        </button>
        <button {...format('italic', t('斜体'))}>
          <i>I</i>
        </button>
        <button {...format('strike', t('取り消し線'))}>
          <s>S</s>
        </button>
        <button {...format('inline', t('インラインコード'))}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#code" />
          </svg>
        </button>
      </div>
      <div id="styleList">
        {levels.map((name, level) => (
          <button
            key={level}
            data-level={level}
            aria-label={name}
            disabled={!enabled || (level === 1 && !titleAllowed)}
            data-hint={
              level === 1
                ? titleAllowed
                  ? 'タイトル（見出し1）'
                  : 'タイトルは文書に1つ、1行だけ指定できます'
                : name
            }
            aria-pressed={level === current}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyFormat(level)}
          >
            {name}
          </button>
        ))}
      </div>
      <div id="blocks" role="group" aria-label={t('行の書式')}>
        <button {...format('bullet')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#list" />
          </svg>
          {t('箇条書き')}
        </button>
        <button {...format('ordered')}>
          <span aria-hidden="true">1.</span>{t('番号付きリスト')}
        </button>
        <button {...format('quote')}>
          <span aria-hidden="true">❝</span>{t('引用')}
        </button>
        <OfficeSelect id="callout" aria-label={t('注意書き')} value={kind??''}
          disabled={!context||context.code||context.table||context.mixedQuote}
          onChange={event=>applyFormat('callout:'+event.target.value)}>
          {kind?<option value="none">{t('注意書きを解除')}</option>:<option disabled value="">{t('注意書き')}</option>}
          {Object.entries(callouts).map(([key,item])=><option key={key} value={key}>{t(item.title)}</option>)}
        </OfficeSelect>
        <button {...format('fence')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#code" />
          </svg>
          {t('コードブロック')}
        </button>
        <WritingTools workspace={workspace} />
        <button onClick={()=>$('#imagePicker').click()}>{t('画像を挿入')}</button>
        <input type="file" hidden id="imagePicker" accept="image/png,image/jpeg" onChange={e=>{
          const file=e.target.files?.[0]
          if(file) void insertImage(file)
          e.target.value=''
        }}/>
      </div>
    </aside>
  )
}

function FontOptions({id,label}:{id:string,label:string}) {
  return <div className="font-row" role="radiogroup" aria-label={label} id={id}>
    <span>{label}</span>
    <div>{['ゴシック体','明朝体'].map(name=>
      <label key={name}>
        <input type="radio" name={id} value={name} />
        <span>{t(name as "明朝体"|"ゴシック体")}</span>
      </label>
    )}</div>
  </div>
}

function Settings() {
  return (
    <dialog onChange={() => fontSettings.changed()} id="settings" aria-labelledby="settingsTitle">
      <h2 id="settingsTitle">{t('設定')}</h2>
      <p id="offlineStatus" role="status">
        {offline.useValue()}
      </p>
      <h3>{t('フォント')}</h3>
      <p>{t('すべてのタブと、PDF・Wordの書き出しに適用されます。')}</p>
      <FontOptions id="headingFont" label={t('見出し')} />
      <FontOptions id="bodyFont" label={t('本文')} />
      <a
        className="handbook"
        href="docs/index.html"
        target="_blank"
        rel="noopener"
        aria-label={t('ハンドブックを別のタブで開く')}
      >
        {t('ハンドブック ↗')}
      </a>
      <a className="handbook" href="licenses.txt" target="_blank" rel="noopener" aria-label={t('ライセンスを別のタブで開く')}>
        {t('ライセンス ↗')}
      </a>
      <DialogActions>
        <OfficeButton id="cancelSettings" onClick={() => fontSettings.cancel()}>
          {t('キャンセル')}
        </OfficeButton>
        <OfficeButton id="applySettings" disabled={!settingsChanged.useValue()} onClick={() => fontSettings.commit()}>
          {t('適用')}
        </OfficeButton>
      </DialogActions>
    </dialog>
  )
}

const paletteLabels = {
  title:t('操作を探す'), list:t('操作とショートカット'), placeholder:t('操作を検索（例　太字、見出し、PDF）'),
  hint:t('↑ ↓ で選択　Enter で実行　Esc で閉じる'), none:(query:string) => t('「{0}」に一致する操作はありません',query)
}

function Keys() {
  const {rows,version} = commands.useValue()
  const close = () => $<HTMLDialogElement>('#keys').close()
  return (
    <dialog id="keys" aria-labelledby="keysTitle">
      <div>
        <h2 id="keysTitle">{t('操作を探す・ショートカット')}</h2>
        <OfficeButton id="dismissKeys" onClick={close} aria-label={t('閉じる')}>×</OfficeButton>
      </div>
      {/* 開くたびに前回の検索語と選択位置をリセットする。 */}
      <Palette key={version} id="commands" embedded commands={rows} labels={paletteLabels}
        hint={hint=>hint} onClose={close} run={command=>{
          if (command.disabledReason) return
          close()
          void command.run()
        }} />
    </dialog>
  )
}

function Footer() {
  const warning = draftWarning.useValue()
  return (
    <footer>
      <span id="draftStatus" role="alert" hidden={!warning}>
        {warning}
      </span>
      <span id="stats">{counts.useValue()}</span>
      <span role="status" id="message">
        {localLabel(message.useValue())}
      </span>
      <button id="helpKeys" onClick={() => showKeys()} aria-label={t('操作を探す・ショートカット')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {glyphs.keyboard}
        </svg>
      </button>
      <button
        id="openSettings"
        onClick={() => fontSettings.open()}
        data-hint={t('設定')}
        aria-label={t('設定')}
        aria-haspopup="dialog"
        aria-controls="settings"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {glyphs.gear}
        </svg>
      </button>
      <span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href="#lock" />
        </svg>
        {t('ローカル処理')}
      </span>
    </footer>
  )
}

function Reader() {
  const {selected} = workspace.useValue()
  return <div id="reader" role="tabpanel" aria-labelledby={selected?.id} />
}

export function App() {
  return (
    <>
      <Icons />
      <Header />
      <BrowserDialog />
      <Confirmation />
      <Sidebar />
      <PanelEdge side="left" />
      <main>
        <Search />
        <Reader />
        <Home workspace={workspace} warning={draftWarning.useValue()} />
      </main>
      <PanelEdge side="right" />
      <Styles />
      <Settings />
      <Keys />
      <article id="printDocument" />
      <Footer />
      <ShortcutHint id="shortcutHint" />
    </>
  )
}

export function mount() {
  document.documentElement.lang=locale
  const root = createRoot(document.body)
  flushSync(() => root.render(<App />))
}
