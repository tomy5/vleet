import {rememberPath} from '../resources'
import {listDirectory} from '@office/core/files'
import {useState} from 'react'
import {channel} from './channel'

type Folder = {
  handle: TreeFolder
  openFile: (file: File, item: TreeFile) => Promise<boolean | undefined>
  version: number
}
export const folder = channel<Folder | null>(null)
export const selectedFile = channel<TreeFile | undefined>(undefined)
const collator = new Intl.Collator('ja', {numeric: true})

function Label({item}: {item: TreeFile | TreeFolder}) {
  return (
    <>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <use href={item.kind === 'directory' ? '#folder' : '#file'} />
      </svg>
      <span>{item.name}</span>
    </>
  )
}

function Directory({handle, openFile, root = false}: Omit<Folder, 'version'> & {root?: boolean}) {
  const [children, setChildren] = useState<(TreeFile | TreeFolder)[] | string | null>(null)
  const selected = selectedFile.useValue()
  async function load() {
    if (children !== null) return
    setChildren('読み込み中…')
    try {
      const base=folder.get()?.handle
      const entries = await listDirectory<TreeFolder | TreeFile>(handle, item => {
        if (!('values' in item || 'getFile' in item)) return false
        if (item.name.startsWith('.') || item.name === 'node_modules') return false
        return item.kind === 'directory' || /\.(md|mdown|markdown|txt)$/i.test(item.name)
      }, collator)
      if(base)for(const item of entries)rememberPath(base,handle,item)
      setChildren(entries.length ? entries : '対象ファイルなし')
    } catch {
      setChildren('フォルダを読み込めません')
    }
  }
  async function open(item: TreeFile) {
    try {
      if (await openFile(await item.getFile(), item)) selectedFile.set(item)
    } catch {
      await VleetUI.notify('ファイルを開けません。フォルダを開き直してください。','ファイルを開けません')
    }
  }
  return (
    <details
      open={root}
      onToggle={(event) => {
        if (event.currentTarget.open) void load()
      }}
    >
      <summary data-hint={handle.name}>
        <Label item={handle} />
      </summary>
      <div>
        {Array.isArray(children)
          ? children.map((item) =>
              item.kind === 'directory' ? (
                <Directory key={item.name} handle={item} openFile={openFile} />
              ) : (
                <button
                  key={item.name}
                  data-hint={item.name}
                  aria-current={item === selected || undefined}
                  onClick={() => open(item)}
                >
                  <Label item={item} />
                </button>
              )
            )
          : children}
      </div>
    </details>
  )
}

export function FolderTree() {
  const tree = folder.useValue()
  return <div id="tree">{tree && <Directory key={tree.version} {...tree} root />}</div>
}
