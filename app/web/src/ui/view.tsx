import {PanelResizer} from '@office/core/panels'
import {formatShortcut} from '@office/core/keyboard'
import {Palette} from '@office/core/palette'
import type {Command} from '@office/core/commands'
import {glyphs, SettingRow, PanelButton, DialogActions, OfficeButton, ShortcutHint} from '@office/core/controls'
export {getPreference, setPreference} from '@office/core/preferences'
import {useState, useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {SearchPanel} from './SearchPanel'
import {Home} from './Home'
import {FolderTree} from './FolderTree'
import {channel} from './channel'
export * from '@office/core/files'
export * from '@office/core/storage/browser'
export * from '@office/core/keyboard'
export * from '@office/core/tabs'
export {recentItems, library, recovery} from './Home'
export {folder, selectedFile} from './FolderTree'

// Only publish UI data. The document, selection and undo history stay in CodeMirror.
export const levels = ['本文', 'タイトル', '見出し2', '見出し3', '見出し4', '見出し5', '見出し6']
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

function Icons() {
  return (
    <svg style={{display: 'none'}} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <g id="clock">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l4 2" />
        </g>
        <path id="panel" d="M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 4v16" />
        <g id="file">{glyphs.file}</g>
        <g id="eye">
          <path d="M2 12Q12-4 22 12Q12 28 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </g>
        <path id="code" d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />
        <g id="moon">{glyphs.moon}</g>
        <g id="sun">{glyphs.sun}</g>
        <g id="folder">{glyphs.folder}</g>
        <path id="list" d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5" />
        <path id="upload" d="M12 16V3M7 8l5-5 5 5M3 14v6h18v-6" />
        <path id="lock" d="M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3" />
        <g id="saveIcon">{glyphs.saveIcon}</g>
        <path id="book" d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" />
        <g id="undoIcon">{glyphs.undoIcon}</g>
        <g id="plus">{glyphs.plus}</g>
        <g id="down">{glyphs.down}</g>
      </defs>
    </svg>
  )
}

async function installApp() {
  const prompt = installPrompt.get()
  installPrompt.set(null)
  try {
    await prompt?.prompt()
  } catch {
    alert('ブラウザのメニューからインストールしてください。')
  }
}

function Header() {
  const {selected, canReopen} = workspace.useValue()
  const browser = !!selected?.browserRevision
  const live = preview.useValue()
  const searching = searchOpen.useValue()
  const prompt = installPrompt.useValue()
  const dark = darkMode.useValue()
  const themeLabel = dark ? 'ライトモード' : 'ダークモード'
  const sidebarOpen = left.useValue(),
    stylesOpen = right.useValue()
  const leftLabel = '左パネル（ファイル・目次）' + (sidebarOpen ? 'を閉じる' : 'を開く')
  const rightLabel = '右パネル（スタイル）' + (stylesOpen ? 'を閉じる' : 'を開く')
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
      <button className="brand" onClick={() => showHome()} title="起動画面に戻る">
        <img src="assets/icons/128.png" alt="" />
        Vleet
      </button>
      <div
        id="tabStrip"
        onDoubleClick={(e) => {
          if (e.target === tabList || e.target === e.currentTarget) newTab()
        }}
      >
        <div id="tabs" role="tablist" aria-label="開いている文書">
          <Tabs />
        </div>
        <button id="new" onClick={() => newTab()} aria-label="タブを追加">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#plus" />
          </svg>
        </button>
        <button
          id="reopen"
          onClick={() => reopenTab()}
          aria-label="閉じたタブを復元"
          disabled={!canReopen}
          hidden={!canReopen}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2" />
          </svg>
        </button>
        <div className="historyButtons" role="group" aria-label="編集履歴">
          <button
            id="find"
            onClick={() => searchPanel.open()}
            aria-label="検索と置換"
            aria-expanded={searching}
            aria-controls="search"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10" cy="10" r="6.5" />
              <path d="m15 15 6 6" />
            </svg>
          </button>
          <HistoryButtons />
        </div>
      </div>
      <small id="browserBadge" hidden={!browser}>
        ブラウザ内
      </small>
      <div className="modes">
        <button id="preview" onClick={() => togglePreview()} aria-pressed={live} aria-label="プレビュー">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#eye" />
          </svg>
          <span>プレビュー</span>
        </button>
      </div>
      <button id="installApp" onClick={() => installApp()} hidden={!prompt}>
        インストール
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
      <button className="open" onClick={() => openFiles()} title="ファイルを開く">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href="#folder" />
        </svg>
        <span>開く</span>
      </button>
      <div className="saveGroup">
        <button id="save" onClick={() => save(false)} data-hint={browser ? 'ブラウザに保存' : '保存'}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#saveIcon" />
          </svg>
          <span>保存</span>
        </button>
        <button id="more" title="保存方法" popoverTarget="options">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#down" />
          </svg>
        </button>
        <div id="options" popover="auto">
          <button id="saveAs" onClick={() => saveAs()}>
            名前を付けて保存
          </button>
          <button id="saveBrowser" onClick={() => openBrowserDialog()}>
            {browser ? 'ブラウザに別名で保存' : 'ブラウザに保存'}
          </button>
          <label className="tocOption">
            <input type="checkbox" id="includeToc" defaultChecked />
            目次を付ける <small>Word・PDF</small>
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
          aria-label={action === 'undo' ? '元に戻す' : 'やり直す'}
          disabled={!(action === 'undo' ? undo : redo)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor[action]()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#undoIcon" />
          </svg>
        </button>
      ))}
    </>
  )
}

export const closeShortcut = {keys:['Backspace'],mod:true,alt:true}

function Tabs() {
  const {items, selected} = workspace.useValue()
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
          role="tab"
          aria-controls="reader"
          aria-selected={active}
          tabIndex={active ? 0 : -1}
          title={tab.filename + (tab.dirty ? ' *' : '')}
          aria-label={tab.filename + (tab.dirty ? ' 未保存' : '')}
          onClick={() => activate(tab)}
          onKeyDown={(event) => tabKey(tab, event.nativeEvent)}
        >
          {tab.filename}
        </button>
        <button
          className="closeTab"
          title={active ? undefined : '閉じる'}
          data-hint="現在のタブを閉じる"
          data-keys={active ? formatShortcut(closeShortcut) : undefined}
          tabIndex={-1}
          aria-label={tab.filename + ' を閉じる'}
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
      {format} で保存 <small>.{extension}</small>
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
      <form onSubmit={(e) => submitBrowser(e.nativeEvent)} id="browserForm">
        <h2 id="browserHeading">ブラウザに保存</h2>
        <label htmlFor="browserName">文書名</label>
        <input id="browserName" disabled={busy} required maxLength={180} autoComplete="off" />
        <p>このブラウザの起動画面から開けます。サイトデータを消去すると、保存した文書も消えることがあります。</p>
        <p id="browserWarning" role="alert">
          {warning}
        </p>
        <DialogActions>
          <OfficeButton id="cancelBrowser" disabled={busy} onClick={() => browserDialog.close()}>
            キャンセル
          </OfficeButton>
          <OfficeButton type="submit" id="confirmBrowser" disabled={busy}>
            保存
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
        フォルダを開く
      </button>
      <input id="directory" type="file" hidden {...{webkitdirectory: ''}} multiple />
      <FolderTree />
      <h2>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href="#list" />
        </svg>
        目次
      </h2>
      <Outline />
    </aside>
  )
}

function Outline() {
  const headings = outlineState.useValue()
  const active = currentHeading.useValue()
  return (
    <nav>
      {headings.length
        ? headings.map(({name, level}, i) => (
            <button
              key={i}
              title={name}
              data-level={level}
              style={{paddingLeft: 9 + 10 * (level - 1)}}
              aria-current={i === active || undefined}
              onClick={() => jumpToHeading(i)}
            >
              {name}
            </button>
          ))
        : '見出しがありません'}
    </nav>
  )
}

function Search() {
  return <SearchPanel open={searchOpen.useValue()} {...search.useValue()} {...searchOptions.useValue()} />
}

function Styles() {
  const context = formatting.useValue()
  const {current, enabled, titleAllowed} = context ?? {}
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
    <aside id="styles" aria-label="スタイル" hidden={!right.useValue()}>
      <h2>スタイル</h2>
      <div id="characters" role="group" aria-label="文字の装飾">
        <button {...format('bold', '太字')}>
          <b>B</b>
        </button>
        <button {...format('italic', '斜体')}>
          <i>I</i>
        </button>
        <button {...format('strike', '取り消し線')}>
          <s>S</s>
        </button>
        <button {...format('inline', 'インラインコード')}>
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
      <div id="blocks" role="group" aria-label="行の書式">
        <button {...format('bullet')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#list" />
          </svg>
          箇条書き
        </button>
        <button {...format('ordered')}>
          <span aria-hidden="true">1.</span>番号付きリスト
        </button>
        <button {...format('quote')}>
          <span aria-hidden="true">❝</span>引用
        </button>
        <button {...format('fence')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#code" />
          </svg>
          コードブロック
        </button>
      </div>
    </aside>
  )
}

function Settings() {
  return (
    <dialog onChange={() => fontSettings.changed()} id="settings" aria-labelledby="settingsTitle">
      <h2 id="settingsTitle">設定</h2>
      <p id="offlineStatus" role="status">
        {offline.useValue()}
      </p>
      <h3>フォント</h3>
      <p>すべてのタブと、PDF・Wordの書き出しに適用されます。</p>
      <SettingRow>
        見出し
        <select id="headingFont">
          <option>ゴシック体</option>
          <option>明朝体</option>
        </select>
      </SettingRow>
      <SettingRow>
        本文
        <select id="bodyFont">
          <option>ゴシック体</option>
          <option>明朝体</option>
        </select>
      </SettingRow>
      <a
        className="handbook"
        href="docs/index.html"
        target="_blank"
        rel="noopener"
        aria-label="ハンドブックを別のタブで開く"
      >
        ハンドブック ↗
      </a>
      <a className="handbook" href="licenses.txt" target="_blank" rel="noopener" aria-label="ライセンスを別のタブで開く">
        ライセンス ↗
      </a>
      <DialogActions>
        <OfficeButton id="cancelSettings" onClick={() => fontSettings.cancel()}>
          キャンセル
        </OfficeButton>
        <OfficeButton id="applySettings" disabled={!settingsChanged.useValue()} onClick={() => fontSettings.commit()}>
          適用
        </OfficeButton>
      </DialogActions>
    </dialog>
  )
}

const paletteLabels = {
  title:'操作を探す', list:'操作とショートカット', placeholder:'操作を検索（例　太字、見出し、PDF）',
  hint:'↑ ↓ で選択　Enter で実行　Esc で閉じる', none:(query:string) => '「'+query+'」に一致する操作はありません'
}

function Keys() {
  const {rows,version} = commands.useValue()
  const close = () => $<HTMLDialogElement>('#keys').close()
  return (
    <dialog id="keys" aria-labelledby="keysTitle">
      <div>
        <h2 id="keysTitle">操作を探す・ショートカット</h2>
        <OfficeButton id="dismissKeys" onClick={close} aria-label="閉じる">×</OfficeButton>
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
        {message.useValue()}
      </span>
      <button id="helpKeys" onClick={() => showKeys()} aria-label="操作を探す・ショートカット">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="1" y="5" width="22" height="14" rx="2" />
          <path d="M5 9h.2M9 9h.2M13 9h.2M17 9h.2M5 12h.2M9 12h.2M13 12h.2M17 12h.2M8 15h8" />
        </svg>
      </button>
      <button
        id="openSettings"
        onClick={() => fontSettings.open()}
        title="設定"
        aria-label="設定"
        aria-haspopup="dialog"
        aria-controls="settings"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="3.4" />
          <path d="M10 2h4l.6 2.6 2.2 1.2 2.5-.7 2 3.5-1.9 1.8v3.2l1.9 1.8-2 3.5-2.5-.7-2.2 1.2L14 22h-4l-.6-2.6-2.2-1.2-2.5.7-2-3.5 1.9-1.8v-3.2L2.7 8.6l2-3.5 2.5.7 2.2-1.2Z" />
        </svg>
      </button>
      <span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <use href="#lock" />
        </svg>
        ローカル処理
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
      <Sidebar />
      <PanelEdge side="left" />
      <main>
        <Search />
        <Reader />
        <Home workspace={workspace} />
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
  const root = createRoot(document.body)
  flushSync(() => root.render(<App />))
}
