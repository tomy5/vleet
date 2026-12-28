import {Buffer} from 'buffer'
import * as git from 'isomorphic-git'
import {diffLines} from 'diff'
import {github,fetchHistory,push,type Connection} from '../history/github.ts'
import {browserFiles} from '../history/files.ts'

export type Revision={oid:string, blob:string, message:string, time:number, author:string, parent:string[]}
type Tip={ref:string,head:string}
export type History=Tip & {entries:Revision[], older:string, combinable:number}
const author={name:'Vleet',email:'vleet@localhost',timezoneOffset:0}
const changed='履歴またはファイルが変更されました。閉じて開き直してください。'
const invalid='対応していない Git の構成です。通常の作業フォルダを開いてください。'
const indexPath='/.git/index'

export function differences(from:string,to:string) {
  return diffLines(from,to,{timeout:350,maxEditLength:3000}) ??
    [{value:from,removed:true,added:false},{value:to,added:true,removed:false}]
}

type BrowserDocument={read:()=>Promise<string>,write:(value:string)=>Promise<void>}
export function repository(folder:FileSystemDirectoryHandle,filepath:string,document?:BrowserDocument) {
  if(filepath && (!/\.(md|markdown|mdown|txt)$/i.test(filepath) || filepath.split('/').some(p=>!p||p.startsWith('.')||/[\\\0]/.test(p)))) {
    throw Error('対象の文書を選んでください。')
  }
  const io=browserFiles(folder)
  // The working copy of a browser document stays in IndexedDB. Only .git lives in OPFS.
  const readWorking=(path:string)=>document?document.read().then(value=>Buffer.from(value)):io.optional(path)
  async function writeWorking(path:string,before:Buffer|undefined,after:Buffer|undefined) {
    if(!document) return io.writeDocument(path,before,after)
    if(path!==filepath || !after || await document.read()!==before?.toString()) throw Error(changed)
    await document.write(after.toString())
  }
  const opts={fs:io.fs,dir:'/',gitdir:'/.git'}
  async function exists(path:string) {
    try { return await io.stat(path) }
    catch(e) { if((e as NodeJS.ErrnoException).code!=='ENOENT') throw e }
  }
  async function tip():Promise<Tip> {
    const headText=(await io.optional('/.git/HEAD'))?.toString().trim()
    if(!headText) throw Error(invalid)
    if(/^[a-f0-9]{40}$/.test(headText)) return {head:headText,ref:''}
    const ref=headText.match(/^ref: (refs\/heads\/[^\s]+)$/)?.[1]
    if(!ref || ref.includes('..') || ref.includes('\\')) throw Error(invalid)
    let head=''
    try { head=await git.resolveRef({...opts,ref}) }
    catch(e) {
      if(!(e instanceof git.Errors.NotFoundError) || await exists('/.git/'+ref)) throw e
    }
    return {head,ref}
  }
  async function start() {
    if(await exists('/.git')) throw Error(changed)
    await git.init({...opts,defaultBranch:'main',noHooks:true})
  }
  const segments=filepath.split('/')
  function otherFiles(levels:git.TreeEntry[][]) {
    while(levels.length && !levels.at(-1)!.length) levels.pop()
    return JSON.stringify(levels)
  }
  async function version(oid:string,cache:object) {
    if(!oid) return {blob:'',siblings:'[]'}
    const {commit}=await git.readCommit({...opts,oid,cache})
    let tree=commit.tree
    const siblings:git.TreeEntry[][]=[]
    for(const [i,name] of segments.entries()) {
      const items=(await git.readTree({...opts,oid:tree,cache})).tree
      siblings.push(items.filter(x=>x.path!==name))
      const item=items.find(x=>x.path===name)
      if(!item) break
      if(i===segments.length-1) {
        if(item.type!=='blob'||item.mode==='120000') throw Error(invalid)
        return {commit,blob:item.oid,siblings:otherFiles(siblings)}
      }
      if(item.type!=='tree') throw Error(invalid)
      tree=item.oid
    }
    // A newly added path may introduce directories containing only this file.
    return {commit,blob:'',siblings:otherFiles(siblings)}
  }
  // Follow only the first parent. A squash must touch exactly this file at every step.
  async function inspect(limit=100):Promise<History|null> {
    const meta=await exists('/.git')
    if(!meta) return null
    if(!meta.isDirectory()) throw Error(invalid)
    const {head,ref}=await tip()
    if(!filepath) return {ref,head,entries:[],combinable:0,older:''}
    const entries:Revision[]=[]
    const cache={}
    let oid=head, item=await version(head,cache), combinable=0, linear=true
    for(let n=0;oid && item.commit && n<limit;n++) {
      const {parent,message,author,committer}=item.commit
      const next=parent[0]??''
      const previous=await version(next,cache)
      const touched=!!item.blob && item.blob!==previous.blob
      if(touched) entries.push({oid,blob:item.blob,message:message.trim(),time:committer.timestamp*1000,author:author.name,parent})
      if(!touched || parent.length>1 || item.siblings!==previous.siblings) linear=false
      if(linear) combinable++
      item=previous
      oid=next
    }
    return {ref,head,entries,combinable,older:oid}
  }
  // Count only earlier changes to this document, without loading their text.
  // The visible page stays usable while the remaining first-parent history is read.
  async function countOlder(oid:string,signal:AbortSignal) {
    const cache={}
    let count=0
    signal.throwIfAborted()
    let item=await version(oid,cache)
    while(item.commit) {
      signal.throwIfAborted()
      const previous=await version(item.commit.parent[0]??'',cache)
      if(item.blob && item.blob!==previous.blob)count++
      item=previous
    }
    return count
  }
  async function text(blob:string) {
    const bytes=(await git.readBlob({...opts,oid:blob})).blob
    const value=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(bytes)
    if(value.includes('\0')) throw Error('テキスト以外は復元できません。')
    return value
  }
  async function check(expected:Tip) {
    const {ref,head}=await tip()
    if(!ref) throw Error('ブランチを選択してから履歴を残してください。')
    if(expected.ref!==ref || expected.head!==head) throw Error(changed)
    for(const path of ['index.lock','HEAD.lock',ref+'.lock','MERGE_HEAD','CHERRY_PICK_HEAD','REVERT_HEAD','rebase-apply','rebase-merge']) {
      if(await exists('/.git/'+path)) throw Error('別の Git 操作が進行中です。完了後に開き直してください。')
    }
  }
  async function clean(expected:Tip) {
    await check(expected)
    const index=await io.optional(indexPath)
    if(index && (index.length<32 || index.toString('ascii',0,4)!=='DIRC' || index.readUInt32BE(4)!==2)) throw Error(invalid)
    const trees=expected.head?[git.TREE({ref:expected.head}),git.STAGE()]:[git.STAGE()]
    await git.walk({...opts,trees,map:async(path,items)=>{
      if(path==='.') return
      const [a,b]=items
      if(await a?.type()==='tree'||await b?.type()==='tree') return
      if(!a||!b||await a.oid()!==await b.oid()||await a.mode()!==await b.mode()) {
        throw Error('ステージ済みの変更があります。Git 側でコミットしてから開き直してください。')
      }
      if(path===filepath && await a.mode()!==0o100644) throw Error(invalid)
    }})
    return index
  }
  async function record(expected:Tip,raw:string,message:string) {
    if(!filepath) throw Error("文書を選択してください。")
    if(!message.trim()) throw Error('履歴の説明を入力してください。')
    const old=await clean(expected)
    if(await git.isIgnored({...opts,filepath}) && !(await version(expected.head,{})).blob) throw Error('Git の除外対象です。')
    const blob=Buffer.from(raw,'utf8')
    async function verify() {
      await check(expected)
      const index=await io.optional(indexPath)
      if((old?!index||!old.equals(index):!!index) || !(await readWorking(filepath))?.equals(blob)) throw Error(changed)
    }
    await verify()
    const oid=await git.writeBlob({...opts,blob})
    try {
      await git.updateIndex({...opts,filepath,oid,add:true})
      const value=await git.commit({...opts,author,message:message.trim(),noUpdateBranch:true,disallowEmpty:true})
      const index=io.takeIndex()
      const cache={}
      const before=await version(expected.head,cache)
      const after=await version(value,cache)
      if(!index || after.blob!==oid || before.siblings!==after.siblings) throw Error(invalid)
      await verify()
      await io.put(indexPath,index)
      try {
        await check(expected)
        await git.writeRef({...opts,ref:expected.ref,value,force:true})
      } catch(e) {
        if((await io.optional(indexPath))?.equals(index) && (await tip()).head===expected.head) {
          if(old) await io.put(indexPath,old)
          else await io.removeNewIndex()
        }
        throw e
      }
    } finally { io.takeIndex() }
  }
  async function combine(expected:Tip,count:number,message:string) {
    if(!Number.isInteger(count)||count<2||!message.trim()) throw Error('まとめる件数と説明を確認してください。')
    await clean(expected)
    const log=await inspect(count)
    if(!log||log.combinable<count||log.head!==expected.head) throw Error('この文書だけを変更した最新の連続した履歴を選んでください。')
    const tree=(await git.readCommit({...opts,oid:expected.head})).commit.tree
    const value=await git.commit({...opts,tree,parent:log.entries[count-1].parent,author,message:message.trim(),noUpdateBranch:true})
    const backup='vleet-backup-'+expected.head.slice(0,10)+'-'+Date.now()
    await git.writeRef({...opts,ref:'refs/heads/'+backup,value:expected.head})
    await check(expected)
    await git.writeRef({...opts,ref:expected.ref,value,force:true})
    return backup
  }
  async function sync(expected:Tip,connection:Connection,direction:'push'|'pull',
    approve:(summary:string)=>boolean|Promise<boolean>,guard:(deleted:string[],paths:string[])=>Promise<void>) {
    const client=github(connection)
    await check(expected)
    if(direction==='push') {
      if(!connection.token.trim()) throw Error('Push 用のトークンを入力してください。')
      return push(opts,client,expected.head,approve,()=>check(expected))
    }
    const old=await clean(expected)
    const {where,remote}=await client.info()
    if(remote===expected.head && remote) return 'GitHub と同じ状態です。'
    const count=await fetchHistory(opts,client,expected.head,remote)
    if(document) {
      let cursor=remote
      for(let i=0;i<count;i++) {
        const item=await version(cursor,{})
        if(!item.blob || item.siblings!=='[]') throw Error('ブラウザ保存では同じ名前の文書 1 件だけを Pull できます。')
        cursor=item.commit!.parent[0]
      }
    }
    const files=new Map<string,{before?:Buffer,after?:Buffer,oid?:string}>()
    const trees=expected.head?[git.TREE({ref:remote}),git.TREE({ref:expected.head})]:[git.TREE({ref:remote})]
    const names=new Set<string>()
    await git.walk({...opts,trees,map:async(path,[to,from])=>{
      if(path==='.') return
      if(await to?.type()==='tree'||await from?.type()==='tree') {
        if(to && from && await to.type()!==await from.type()) throw Error(invalid)
        return
      }
      const key=path.normalize().toLowerCase()
      if(names.has(key)) throw Error('大文字・小文字だけが異なるパスを含むため中止しました。')
      names.add(key)
      if(await to?.oid()===await from?.oid() && await to?.mode()===await from?.mode()) return
      if(!/\.(md|markdown|mdown|txt)$/i.test(path)||path.split('/').some(n=>!n||n.startsWith('.')||n==='node_modules'||/[\\:\x00-\x1f]/.test(n)) ||
        (from && await from.mode()!==0o100644) || (to && await to.mode()!==0o100644)) throw Error('文書以外の変更を含みます。標準 Git で Pull してください。')
      if(document && (path!==filepath || !to)) throw Error('ブラウザ保存では同じ名前の文書 1 件だけを Pull できます。')
      const before=from?Buffer.from(await text(await from.oid())):document?Buffer.alloc(0):undefined
      const after=to?Buffer.from(await text(await to.oid())):undefined
      files.set(path,{before,after,oid:await to?.oid()})
    }})
    const paths=[...files.keys()]
    const deleted=paths.filter(p=>!files.get(p)!.after)
    if(deleted.includes(filepath)) throw Error('開いている文書が削除されます。標準 Git で内容を確認してください。')
    async function verify() {
      await check(expected)
      const index=await io.optional(indexPath)
      if(old?!index||!old.equals(index):!!index) throw Error(changed)
      for(const [path,{before}] of files) {
        const actual=await readWorking(path)
        if(before?!actual?.equals(before):actual!==undefined) throw Error('履歴に残していない変更や同名のファイルがあります。先に確認してください。\n'+path)
      }
      await guard(deleted,paths)
    }
    await verify()
    const changes=paths.map(p=>(deleted.includes(p)?'削除　':files.get(p)!.before?'更新　':'追加　')+p)
    if(!await approve(where+'\n'+count+' 件の履歴を Pull します。対象文書 '+paths.length+' 件\n'+changes.slice(0,20).join('\n')+
      (paths.length>20?'\nほか '+(paths.length-20)+' 件':'')+'\n削除 '+deleted.length+' 件を含む変更を反映しますか？')) return ''
    const applied:string[]=[]
    let installed:Buffer|undefined
    try {
      for(const [path,{oid}] of files) {
        await git.updateIndex({...opts,filepath:path,...(oid?{oid,add:true}:{remove:true,force:true})})
      }
      const index=io.takeIndex()
      if(files.size && !index) throw Error(invalid)
      if(await client.head()!==remote) throw Error(changed)
      await verify()
      for(const [path,{before,after}] of files) {
        await writeWorking(path,before,after)
        applied.push(path)
      }
      await check(expected)
      if(index) {
        const actual=await io.optional(indexPath)
        if(old?!actual?.equals(old):!!actual) throw Error(changed)
        await io.put(indexPath,index)
        installed=index
      }
      await check(expected)
      await git.writeRef({...opts,ref:expected.ref,value:remote,force:true})
    } catch(error) {
      io.takeIndex()
      let failed=false
      if(installed) {
        try {
          if(!(await io.optional(indexPath))?.equals(installed)) throw Error(changed)
          if(old) await io.put(indexPath,old)
          else await io.removeNewIndex()
        } catch { failed=true }
      }
      for(const path of applied.reverse()) {
        const {after,before}=files.get(path)!
        try {await writeWorking(path,after,before)} catch { failed=true }
      }
      if(failed) throw Error('Pull を完全に取り消せませんでした。Git の状態と文書の内容を確認してください。')
      throw error
    }
    return count+' 件を Pull しました。'
  }
  return {start,inspect,countOlder,text,record,combine,sync}
}
