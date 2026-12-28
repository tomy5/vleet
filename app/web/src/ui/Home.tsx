import {channel} from './channel'

function list<T>() {
  return channel<{rows: T[]; error?: string}>({rows: []})
}
export const recentItems = list<{handle: RecentHandle; date: string; open: () => void}>()
export const library = list<{name: string; date: string; open: () => void; remove: () => void}>()
export const recovery = list<Draft>()

export function Home({workspace}: {workspace: typeof import('./view').workspace}) {
  const {items, canReopen} = workspace.useValue()
  const history = recentItems.useValue()
  const saved = library.useValue()
  const backup = recovery.useValue()
  return (
    <section id="start" aria-label="起動画面">
      <div className="welcome">
        <h1>
          <img src="assets/icons/128.png" alt="" />
          Vleet
        </h1>
        <section id="recovery" hidden={!backup.error && !backup.rows.length}>
          <div className="recentTitle">
            <h2>保存していない下書き</h2>
          </div>
          <p>復元すると、元の文書とは別のタブで開きます。</p>
          <div id="draftList">
            {backup.error ||
              backup.rows.map((item) => (
                <div className="savedRow" key={item.id}>
                  <button className="recent" onClick={() => drafts.take(item, true)}>
                    <span>{item.name}</span>
                    <time>{new Date(item.time).toLocaleString('ja-JP')}</time>復元
                  </button>
                  <button
                    className="remove"
                    onClick={() => {
                      if (confirm('「' + item.name + '」の下書きを破棄しますか？')) drafts.take(item, false)
                    }}
                  >
                    破棄
                  </button>
                </div>
              ))}
          </div>
        </section>
        <button id="dropZone" onClick={() => openFiles()}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#upload" />
          </svg>
          <strong>ファイルまたはフォルダをドロップ</strong>
          <span>クリックしてファイルを選択</span>
        </button>
        <div className="actions">
          <button id="startNew" onClick={() => newTab()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <use href="#plus" />
            </svg>
            新規作成
          </button>
          <button id="startFile" onClick={() => openFiles()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <use href="#file" />
            </svg>
            ファイルを開く
          </button>
          <button id="startFolder" onClick={() => openFolder()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <use href="#folder" />
            </svg>
            フォルダを開く
          </button>
        </div>
        <button id="resume" onClick={() => activate(current)} title="編集に戻る" hidden={!items.length}>
          {items.length ? '編集に戻る（' + items.length + ' タブ）' : ''}
        </button>
        <button id="startReopen" onClick={() => reopenTab()} disabled={!canReopen} hidden={!canReopen}>
          閉じたタブを復元
        </button>
        <div className="startHelp">
          <button id="startSample" onClick={() => openSample()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <use href="#book" />
            </svg>
            サンプルを開く
          </button>
          <a
            className="handbook"
            href="docs/index.html"
            target="_blank"
            rel="noopener"
            aria-label="ハンドブックを別のタブで開く"
          >
            ハンドブック ↗
          </a>
        </div>
        <section id="library" hidden={!saved.error && !saved.rows.length}>
          <div className="recentTitle">
            <h2>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <use href="#saveIcon" />
              </svg>
              ブラウザに保存した文書
            </h2>
          </div>
          <div id="savedDocuments">
            {saved.error ||
              saved.rows.map((row) => (
                <div className="savedRow" key={row.name}>
                  <button className="recent" onClick={row.open}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <use href="#file" />
                    </svg>
                    <span>{row.name}</span>
                    <time>{row.date}</time>
                  </button>
                  <button className="remove" aria-label={row.name + ' を削除'} onClick={row.remove}>
                    削除
                  </button>
                </div>
              ))}
          </div>
        </section>
        <div className="recentTitle">
          <h2>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <use href="#clock" />
            </svg>
            最近開いた項目
          </h2>
          <button id="clearRecent" onClick={() => recent(null, true)} hidden={!history.rows.length}>
            履歴を消去
          </button>
        </div>
        <div id="recent">
          {history.rows.map(({handle, date, open}, i) => (
            <button className={'recent ' + handle.kind} key={i} onClick={open}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <use href={handle.kind === 'directory' ? '#folder' : '#file'} />
              </svg>
              <span>{handle.name}</span>
              <time>{date}</time>
            </button>
          ))}
        </div>
        <p id="empty" hidden={!!history.rows.length}>
          開いたファイルやフォルダがここに表示されます。
        </p>
        <small>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <use href="#lock" />
          </svg>
          {history.error || '履歴はこのブラウザ内に保存されます'}
        </small>
      </div>
    </section>
  )
}
