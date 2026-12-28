import {Buffer} from 'buffer'
import * as git from 'isomorphic-git'

export type Connection={repository:string,branch:string,token:string,signal?:AbortSignal}
export type Options={fs:git.FsClient,dir:string,gitdir:string}
type Person={name:string,email:string,date:string}
type RemoteCommit={tree:{sha:string},parents:{sha:string}[],author:Person,committer:Person,message:string,
  verification?:{payload:string|null,signature:string|null}}
type RemoteTree={truncated:boolean,tree:{path:string,mode:string,type:git.TreeEntry['type'],sha:string}[]}
type Sha={sha:string}
const incompatible='GitHub と履歴の ID が一致しません。ブランチは更新していません。標準 Git を使用してください。'
const diverged='履歴が分岐しているか、別の履歴です。標準 Git で統合するか、別のブランチを指定してください。'
const unsupported='通常の文書用 Git リポジトリを指定してください。特殊なファイルや履歴には標準 Git を使用してください。'
function id(value:string) {
  if(!/^[0-9a-f]{40}$/.test(value)) throw Error(unsupported)
  return value
}

export function github(connection:Connection) {
  const repo=connection.repository.trim().replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'').replace(/\.git$/,'')
  const branch=connection.branch.trim()
  if(!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repo)||repo.split('/')[1].match(/^\.+$/)) throw Error('GitHub の所有者名/リポジトリ名を指定してください。')
  if(!branch || /[\x00-\x20~^:?*\[\\\x7f]|\.\.|@\{/.test(branch) || branch.endsWith('.') ||
    branch.split('/').some(x=>!x||x.startsWith('.')||x.endsWith('.lock'))) throw Error('ブランチ名を確認してください。')
  const ref='heads/'+branch.split('/').map(encodeURIComponent).join('/')
  const token=connection.token.trim()
  async function api<T>(path:string,method='GET',body?:unknown,optional=false):Promise<T> {
    const headers:Record<string,string>={Accept:'application/vnd.github+json'}
    if(token) headers.Authorization='Bearer '+token
    if(body) headers['Content-Type']='application/json'
    const response=await fetch('https://api.github.com/repos/'+repo+path,{
      headers,method,body:body?JSON.stringify(body):undefined,signal:connection.signal,
      credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'
    }).catch(()=>{throw Error('GitHub への通信が中断されました。再実行前にブランチの状態を確認してください。')})
    if(optional && response.status===404) return null as T
    if(response.status===401) throw Error('GitHub の認証に失敗しました。トークンの期限と権限を確認してください。')
    if(response.status===429 || (response.status===403 && response.headers?.get('x-ratelimit-remaining')==='0'))
      throw Error('GitHub API の利用制限に達しました。しばらく待ち、ブランチの状態を確認してから再試行してください。')
    if(response.status===409) throw Error('空のリポジトリまたは競合です。GitHub に最初の履歴を用意し、ブランチを確認してください。')
    if(response.status===422) throw Error('GitHub が更新を拒否しました。履歴の分岐、ブランチ保護、入力内容を確認してください。')
    if(!response.ok) throw Error('GitHub に接続できません（'+response.status+'）。名前、トークンの権限、API の利用制限を確認してください。')
    return response.json()
  }
  async function head() {
    const result=await api<{object:Sha}|null>('/git/ref/'+ref,'GET',undefined,true)
    return result?id(result.object.sha):''
  }
  async function info() {
    const metadata=await api<{full_name:string,visibility:string}>('')
    if(metadata.full_name.toLowerCase()!==repo.toLowerCase()) throw Error('転送先を確認してください。')
    const remote=await head()
    if(!remote && !(await api<unknown[]>('/branches?per_page=1')).length) throw Error('空のリポジトリには標準 Git で初回 Push してください。')
    return {remote,where:metadata.full_name+'（'+(metadata.visibility==='private'?'非公開':'公開または組織内')+'） / '+branch}
  }
  async function advance(old:string,value:string) {
    if(await head()!==old) throw Error('GitHub 側が変更されました。もう一度確認してください。')
    const result=old?await api<{object:Sha}>('/git/refs/'+ref,'PATCH',{sha:value,force:false}):
      await api<{object:Sha}>('/git/refs','POST',{ref:'refs/heads/'+branch,sha:value})
    if(result.object.sha!==value) throw Error('GitHub のブランチを確認してください。')
  }
  return {api,info,head,advance}
}
type Client=ReturnType<typeof github>

function person(p:git.CommitObject['author']) {
  const zone=p.timezoneOffset
  const date=new Date((p.timestamp-zone*60)*1000).toISOString().slice(0,19)
  const two=(n:number)=>String(n).padStart(2,'0')
  return {name:p.name,email:p.email,date:date+(zone>0?'-':'+')+two(Math.floor(Math.abs(zone)/60))+':'+two(Math.abs(zone)%60)}
}

// Only upload objects reachable from the selected branch. Never force-update a ref.
export async function push(opts:Options,client:Client,local:string,approve:(summary:string)=>boolean|Promise<boolean>,check:()=>Promise<void>) {
  if(!local) throw Error('先に文書の履歴を残してください。')
  const {remote,where}=await client.info()
  if(remote===local) return 'GitHub と同じ状態です。'
  const commits:git.ReadCommitResult[]=[]
  let cursor=local
  while(cursor!==remote) {
    if(!cursor) throw Error(diverged)
    const item=await git.readCommit({...opts,oid:cursor})
    if(item.commit.parent.length>1 || item.commit.gpgsig) throw Error('マージや署名を含む履歴の送信には標準 Git を使用してください。')
    commits.push(item)
    cursor=item.commit.parent[0]??''
  }
  if(!await approve(where+'\n'+(remote?'':'新規ブランチを作成します。\n')+commits.length+' 件の履歴を Push します。\nこのブランチの他のファイル、過去に削除した内容、作成者情報も GitHub に送信されます。続けますか？')) return ''
  await check()
  const known=new Set<string>()
  const cache={}
  async function sendTree(oid:string,base?:string) {
    if(oid===base||known.has(oid)) return
    const {tree}=await git.readTree({...opts,oid,cache})
    const old=new Map(base?(await git.readTree({...opts,oid:base,cache})).tree.map(t=>[t.path,t.oid]):[])
    for(const item of tree) {
      const prior=old.get(item.path)
      if(prior===item.oid||known.has(item.oid)) continue
      if(item.type==='tree') await sendTree(item.oid,prior)
      else {
        if(item.type!=='blob'||item.mode==='120000') throw Error(unsupported)
        const {blob}=await git.readBlob({...opts,oid:item.oid,cache})
        const result=await client.api<Sha>('/git/blobs','POST',{content:Buffer.from(blob).toString('base64'),encoding:'base64'})
        if(result.sha!==item.oid) throw Error(incompatible)
        known.add(item.oid)
      }
    }
    const result=await client.api<Sha>('/git/trees','POST',{tree:tree.map(({path,type,mode,oid})=>({path,type,mode,sha:oid}))})
    if(result.sha!==oid) throw Error(incompatible)
    known.add(oid)
  }
  let base=remote?(await git.readCommit({...opts,oid:remote})).commit.tree:undefined
  for(const {oid,commit} of commits.reverse()) {
    await sendTree(commit.tree,base)
    const result=await client.api<Sha>('/git/commits','POST',{tree:commit.tree,parents:commit.parent,
      message:commit.message,author:person(commit.author),committer:person(commit.committer)})
    if(result.sha!==oid) throw Error(incompatible)
    base=commit.tree
  }
  await check()
  await client.advance(remote,local)
  return commits.length+' 件を Push しました。'
}

// GitHub normalizes dates to UTC. Rebuild only verifiable, byte-identical Git objects.
async function importCommit(opts:Options,oid:string,c:RemoteCommit) {
  const {payload,signature}=c.verification??{}
  const header='tree '+id(c.tree.sha)+'\n'+c.parents.map(p=>'parent '+id(p.sha)+'\n').join('')
  const line=(p:Person,offset:number)=>{
    const n=Math.abs(offset)
    const zone=(offset>0?'-':'+')+String(Math.floor(n/60)).padStart(2,'0')+String(n%60).padStart(2,'0')
    return p.name+' <'+p.email+'> '+Date.parse(p.date)/1000+' '+zone
  }
  const candidates:string[]=[]
  if(payload&&signature&&payload.startsWith(header)) {
    for(const value of [signature,signature.trimEnd()]) {
      const key='gpgsig '+value.replaceAll('\n','\n ')
      candidates.push(payload.replace('\n\n',()=>'\n'+key+'\n\n'))
    }
  } else {
    const local=(p:Person)=>new Date(p.date).getTimezoneOffset()
    for(const [a,b] of [[0,0],[local(c.author),local(c.committer)]]) {
      const content=header+'author '+line(c.author,a)+'\ncommitter '+line(c.committer,b)+'\n\n'+c.message
      candidates.push(content,content+'\n')
    }
  }
  for(const content of new Set(candidates)) {
    const bytes=Buffer.from(content)
    const wrapped=Buffer.concat([Buffer.from('commit '+bytes.length+'\0'),bytes])
    const hash=await crypto.subtle.digest('SHA-1',new Uint8Array(wrapped))
    if(Buffer.from(hash).toString('hex')===oid) {
      if(await git.writeObject({...opts,type:'commit',format:'content',object:bytes})!==oid) throw Error(incompatible)
      return
    }
  }
  throw Error(incompatible)
}

export async function fetchHistory(opts:Options,client:Client,local:string,remote:string) {
  if(!remote) throw Error('GitHub に指定したブランチがありません。')
  const pending=new Map<string,RemoteCommit>()
  const cache={}
  const exists=async(oid:string)=>{
    try { await git.readObject({...opts,oid,format:'content',cache}); return true }
    catch(e) { if(e instanceof git.Errors.NotFoundError) return false; throw e }
  }
  let cursor=remote
  while(cursor!==local) {
    if(!cursor || await exists(cursor) && local && await git.isDescendent({...opts,oid:local,ancestor:cursor})) throw Error(diverged)
    const c=await client.api<RemoteCommit>('/git/commits/'+id(cursor))
    if(c.parents.length>1 || pending.has(cursor)) throw Error(unsupported)
    pending.set(cursor,c)
    cursor=c.parents[0]?.sha??''
  }
  const seen=new Set<string>()
  async function tree(oid:string) {
    if(seen.has(oid)||await exists(oid)) return
    const result=await client.api<RemoteTree>('/git/trees/'+id(oid))
    if(result.truncated) throw Error(unsupported)
    const entries:git.TreeEntry[]=[]
    for(const entry of result.tree) {
      const {path,mode,type}=entry
      const sha=id(entry.sha)
      if(!path || /[\\/\0]/.test(path) || ['.','..','.git'].includes(path.toLowerCase())) throw Error(unsupported)
      if(type==='tree') await tree(sha)
      else if(type==='blob'&&mode==='100644') {
        if(!seen.has(sha)&&!await exists(sha)) {
          const blob=await client.api<{encoding:string,content:string}>('/git/blobs/'+sha)
          if(blob.encoding!=='base64'||await git.writeBlob({...opts,blob:Buffer.from(blob.content,'base64')})!==sha) throw Error(incompatible)
          seen.add(sha)
        }
      } else throw Error(unsupported)
      entries.push({path,mode,type,oid:sha})
    }
    if(await git.writeTree({...opts,tree:entries})!==oid) throw Error(incompatible)
    seen.add(oid)
  }
  for(const [oid,c] of [...pending].reverse()) {
    await tree(id(c.tree.sha))
    await importCommit(opts,oid,c)
  }
  return pending.size
}
