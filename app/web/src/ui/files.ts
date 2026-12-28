'use strict'

async function readMarkdown(file:File) {
  const raw = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(await file.arrayBuffer())
  if (raw.includes('\0')) throw Error('Binary file')
  return raw
}

function serializeMarkdown(text:string, previous:string, endings?:string) {
  const bom = previous.startsWith('\uFEFF') ? '\uFEFF' : ''
  const newline = previous.match(/\r\n?|\n/)?.[0] ?? '\n'
  if (endings!==undefined || (previous.includes('\r') && previous.replaceAll(newline,'').match(/[\r\n]/))) {
    const breaks = endings ?? previous.match(/\r\n?|\n/g)!
    let i = 0
    return bom + text.replaceAll('\n',()=>{
      const code = breaks[i++] ?? newline
      return code==='B' ? '\r\n' : code
    })
  }
  return bom + text.replaceAll('\n', newline)
}

async function writeMarkdown(handle:FileSystemFileHandle, contents:string, previous?:string) {
  async function checkVersion() {
    const current = await readMarkdown(await handle.getFile())
    if (current !== previous) throw Error('File changed')
  }
  const check = previous === undefined ? undefined : checkVersion
  async function commit() {
    if (check) await check()
    await VleetUI.writeBrowserFile(handle, contents, check)
  }
  // Serialize ordinary saves across same-origin windows; the picker must retain user activation.
  if (typeof navigator!=='undefined' && navigator.locks)
    await navigator.locks.request('vleet-file-save',commit)
  else await commit()
}
