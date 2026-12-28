import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtemp,rm,mkdir,stat,readFile,writeFile,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {repository,differences} from '../src/ui/git.ts'

function folder(path,fail=()=>false) {
  async function open(name,create,dir) {
    const file=join(path,name)
    if(create && dir) await mkdir(file,{recursive:true})
    else if(create) await writeFile(file,'',{flag:'a'})
    const info=await stat(file).catch(()=>{throw new DOMException(name,'NotFoundError')})
    if(info.isDirectory()!==dir) throw new DOMException(name,'TypeMismatchError')
    return file
  }
  return {
    async *keys(){yield* await readdir(path)},
    async removeEntry(name){await rm(join(path,name))},
    async getDirectoryHandle(name,{create}={}){return folder(await open(name,create,true),fail)},
    async getFileHandle(name,{create}={}) {
      const target=await open(name,create,false)
      return {
        async getFile(){return new File([await readFile(target)],name)},
        async createWritable(){
          let data
          return {async write(bytes){data=bytes},async close(){if(fail(target))throw Error("write failed"); await writeFile(target,data)},async abort(){}}
        }
      }
    }
  }
}
async function setup(t) {
  const dir=await mkdtemp(join(tmpdir(),'vleet-history-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'}}).trim()
  const path='文書/note.md'
  await mkdir(join(dir,'文書'))
  const save=text=>writeFile(join(dir,path),text)
  const repo=repository(folder(dir),path)
  assert.equal(await repo.inspect(),null)
  await repo.start()
  const record=async text=>{await save(text);await repo.record(await repo.inspect(),text,'記録 '+text)}
  return {dir,git,path,save,repo,record}
}

test('前のページの履歴件数は他の文書を含めず、統合後も現在の履歴から数える',async t=>{
  const {repo,record,dir,git}=await setup(t)
  await record('一')
  await writeFile(join(dir,'other.md'),'別文書')
  git('add','other.md')
  git('-c','user.name=test','-c','user.email=test@example.com','commit','-m','other')
  await record('二')
  await record('三')
  const signal=new AbortController().signal
  for(const limit of [1,2,3,4]){
    const page=await repo.inspect(limit)
    assert.equal(await repo.countOlder(page.older,signal)+page.entries.length,3)
  }
  await assert.rejects(repo.countOlder((await repo.inspect(1)).older,AbortSignal.abort()),{name:'AbortError'})
  await repo.combine(await repo.inspect(),2,'まとめ')
  assert.equal(await repo.countOlder((await repo.inspect(1)).older,signal),1)
})

test('標準 Git で読める記録・比較・統合と退避',async t=>{
  const {repo,record,git,path}=await setup(t)
  await record('一')
  await record('二')
  await record('三')
  const log=await repo.inspect()
  assert.equal(log.combinable,3)
  assert.equal(await repo.text(log.entries[1].blob),'二')
  assert.equal(git('status','--porcelain'),'')
  const backup=await repo.combine(log,2,'まとめ')
  assert.equal(git('rev-list','--count','HEAD'),'2')
  assert.equal(git('show','HEAD:'+path),'三')
  assert.equal(git('show','HEAD^:'+path),'一')
  assert.equal(git('rev-parse',backup),log.head)
  assert.equal(git('status','--porcelain'),'')
  await assert.rejects(repo.record(log,'三','古い履歴'))
  await repo.combine(await repo.inspect(),2,'最初から')
  assert.equal(git('rev-list','--count','HEAD'),'1')
  git('fsck','--full')
})

test('外部変更、除外設定、他ファイルのステージと履歴を保護する',async t=>{
  const {dir,repo,record,save,git}=await setup(t)
  await record('元')
  const log=await repo.inspect()
  await save('外部')
  await assert.rejects(repo.record(log,'未保存','失敗'),/変更/)
  await writeFile(join(dir,'other.md'),'他')
  git('add','other.md')
  await assert.rejects(record('変更'),/ステージ/)
  assert.equal(git('diff','--cached','--name-only'),'other.md')
  git('-c','user.name=Test','-c','user.email=test@localhost','commit','-m','別文書')
  await record('新')
  assert.equal((await repo.inspect()).combinable,1)
  await assert.rejects(repo.combine(await repo.inspect(),2,'不可'))
  assert.equal(git('show','HEAD:other.md'),'他')
  await writeFile(join(dir,'.gitignore'),'secret.md\n')
  await writeFile(join(dir,'secret.md'),'秘密')
  const ignored=repository(folder(dir),'secret.md')
  await assert.rejects(ignored.record(await ignored.inspect(),'秘密','不可'),/除外/)
})

test('行単位で追加と削除を区別する',()=>{
  assert.deepEqual(differences('一\n二','一\n三').map(c=>[c.value,c.added,c.removed]),
    [['一\n',false,false],['二',false,true],['三',true,false]])
})

test('参照の更新に失敗したらインデックスを戻し、再試行できる',async t=>{
  const {dir,path,repo,save,git,record}=await setup(t)
  const failing=repository(folder(dir,file=>file===join(dir,'.git','refs','heads','main')),path)
  await save('初版')
  await assert.rejects(failing.record(await repo.inspect(),'初版','失敗'),/write failed/)
  assert.equal((await repo.inspect()).head,'')
  await record('初版')
  const original=await readFile(join(dir,'.git/index'))
  await save('二版')
  await assert.rejects(failing.record(await repo.inspect(),'二版','失敗'),/write failed/)
  assert.deepEqual(await readFile(join(dir,'.git/index')),original)
  assert.equal(git('show','HEAD:'+path),'初版')
  await record('二版')
  git('fsck','--full')
})

test('標準 Git で追加し圧縮した既存の履歴を読み、他の文書を変えずに追記する',async t=>{
  const {dir,path,repo,save,git,record}=await setup(t)
  await save('初版')
  await writeFile(join(dir,'other.md'),'維持')
  git('add','.')
  git('-c','user.name=Test','-c','user.email=test@localhost','commit','-m','既存')
  git('gc','--quiet')
  const log=await repo.inspect()
  assert.equal(log.combinable,0)
  assert.equal(await repo.text(log.entries[0].blob),'初版')
  await record('二版')
  assert.equal(git('show','HEAD:'+path),'二版')
  assert.equal(git('show','HEAD:other.md'),'維持')
  assert.equal(git('status','--porcelain'),'')
})

// The mock keeps Git objects from HTTP requests; the receiving repository never
// shares its filesystem with the sending one.
function mockGitHub(t) {
  const objects=new Map()
  const refs=new Map()
  const calls=[]
  const hash=async(type,bytes)=>{
    const body=Buffer.from(bytes)
    const digest=await crypto.subtle.digest('SHA-1',Buffer.concat([Buffer.from(type+' '+body.length+'\0'),body]))
    return Buffer.from(digest).toString('hex')
  }
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const base='https://api.github.com/repos/owner/notes'
    assert.ok(url.startsWith(base))
    assert.equal(init.redirect,'error')
    assert.equal(init.credentials,'omit')
    assert.equal(init.headers.Authorization,'Bearer test')
    const path=url.slice(base.length)
    calls.push([init.method,path])
    const body=init.body?JSON.parse(init.body):null
    const ok=x=>Response.json(x)
    if(path==='') return ok({full_name:'owner/notes',visibility:'private'})
    if(path.startsWith('/branches')) return ok([{name:'main'}])
    if(path==='/git/ref/heads/notes') return refs.has('notes')?ok({object:{sha:refs.get('notes')}}):new Response(null,{status:404})
    if(path==='/git/refs'||path==='/git/refs/heads/notes') {
      if(init.method==='PATCH') assert.equal(body.force,false)
      else assert.equal(body.ref,'refs/heads/notes')
      refs.set('notes',body.sha)
      return ok({object:{sha:body.sha}})
    }
    if(init.method==='GET') {
      const object=objects.get(path)
      return object?ok(object):new Response(null,{status:404})
    }
    let sha,result=body
    if(path==='/git/blobs') sha=await hash('blob',Buffer.from(body.content,'base64'))
    else if(path==='/git/trees') {
      sha=await hash('tree',Buffer.concat(body.tree.flatMap(item=>[
        Buffer.from(item.mode.replace(/^0/,'')+' '+item.path+'\0'),Buffer.from(item.sha,'hex')])))
    } else if(path==='/git/commits'){
      const person=p=>p.name+' <'+p.email+'> '+Date.parse(p.date)/1000+' +0000'
      const raw='tree '+body.tree+'\n'+body.parents.map(id=>'parent '+id+'\n').join('')+
        'author '+person(body.author)+'\ncommitter '+person(body.committer)+'\n\n'+body.message
      sha=await hash('commit',raw)
      result={...body,tree:{sha:body.tree},parents:body.parents.map(sha=>({sha}))}
    } else throw Error(path)
    objects.set(path+'/'+sha,result)
    return ok({sha})
  })
  return {objects,refs,calls}
}
const target={repository:'https://github.com/owner/notes.git',token:'test',branch:'notes'}
const sync=async(repo,dir,approve=()=>true,connection=target)=>repo.sync(await repo.inspect(),connection,dir,approve,async()=>{})

test('GitHub に新しいブランチを作成し、別フォルダと双方向に記録を同期する',async t=>{
  const remote=mockGitHub(t)
  const a=await setup(t), b=await setup(t)
  await a.record('一')
  await a.record('二')
  await sync(a.repo,'push',async()=>false)
  assert.ok(!remote.calls.some(([method])=>method!=='GET'))
  await sync(a.repo,'push')
  assert.equal(remote.refs.get('notes'),a.git('rev-parse','HEAD'))
  await sync(b.repo,'pull')
  assert.equal(b.git('rev-parse','HEAD'),a.git('rev-parse','HEAD'))
  assert.equal(await readFile(join(b.dir,b.path),'utf8'),'二')
  assert.equal(b.git('status','--porcelain'),'')
  await b.record('三')
  await sync(b.repo,'push')
  await sync(a.repo,'pull',async()=>false)
  assert.equal(await readFile(join(a.dir,a.path),'utf8'),'二')
  await a.repo.sync(await a.repo.inspect(),target,'pull',()=>true,async(deleted,paths)=>{
    assert.deepEqual(deleted,[])
    assert.deepEqual(paths,[a.path])
  })
  assert.equal(await readFile(join(a.dir,a.path),'utf8'),'三')
  assert.equal(a.git('status','--porcelain'),'')
  a.git('fsck','--full')
})

test('GitHub との分岐・未記録の編集・不正な送信先を拒否する',async t=>{
  const remote=mockGitHub(t)
  const a=await setup(t), b=await setup(t)
  await a.record('一')
  await assert.rejects(sync(a.repo,'push',()=>true,{...target,repository:'https://example.com/owner/notes'}),/所有者/)
  assert.equal(remote.calls.length,0)
  await sync(a.repo,'push')
  await sync(b.repo,'pull')
  await a.record('二')
  await sync(a.repo,'push')
  await b.save('作業中')
  await assert.rejects(sync(b.repo,'pull'),/履歴に残していない/)
  assert.equal(await readFile(join(b.dir,b.path),'utf8'),'作業中')
  await b.record('分岐')
  await assert.rejects(sync(b.repo,'push'),/分岐/)
  await assert.rejects(sync(b.repo,'pull'),/分岐/)
  assert.equal(remote.refs.get('notes'),a.git('rev-parse','HEAD'))
  assert.equal(b.git('show','HEAD:'+b.path),'分岐')
})

test('空フォルダへの Pull、複数文書の更新、失敗時の巻き戻しと削除',async t=>{
  mockGitHub(t)
  const a=await setup(t),b=await setup(t)
  await a.record('元')
  const other=repository(folder(a.dir),'second.md')
  const second=join(a.dir,'second.md')
  await writeFile(second,'別文書')
  await other.record(await other.inspect(),'別文書','追加')
  await sync(a.repo,'push')
  const empty=repository(folder(b.dir),'')
  await sync(empty,'pull')
  assert.equal(b.git('status','--porcelain'),'')
  const old=b.git('rev-parse','HEAD')
  await a.record('更新')
  await writeFile(second,'変更')
  await other.record(await other.inspect(),'変更','更新')
  await sync(a.repo,'push')
  let fail=true
  const failure=repository(folder(b.dir,path=>{
    if(fail && path.endsWith('/index')) {fail=false;return true}
    return false
  }),'')
  await assert.rejects(sync(failure,'pull'),/write failed/)
  assert.equal(b.git('rev-parse','HEAD'),old)
  assert.equal(b.git('status','--porcelain'),'')
  await sync(empty,'pull')
  assert.equal(b.git('status','--porcelain'),'')
  assert.equal(await readFile(join(b.dir,'second.md'),'utf8'),'変更')
  a.git('rm','second.md')
  a.git('-c','user.name=T','-c','user.email=t@example.com','commit','--date=2026-12-01T01:00:00Z','-m','削除')
  const env={...process.env,GIT_COMMITTER_DATE:'2026-12-02T01:00:00Z'}
  execFileSync('git',['-c','user.name=T','-c','user.email=t@example.com','commit','--amend','--no-edit'],{cwd:a.dir,env})
  await sync(a.repo,'push')
  await sync(empty,'pull')
  assert.equal(b.git('status','--porcelain'),'')
  await assert.rejects(readFile(join(b.dir,'second.md')),e=>e.code==='ENOENT')
})

test('ブラウザ文書の Git は本文を複製せず同名の単独文書だけを同期する',async t=>{
  mockGitHub(t)
  const a=await setup(t),b=await setup(t)
  let contents='初稿'
  const adapter={read:async()=>contents,write:async value=>{contents=value}}
  const repo=repository(folder(a.dir),'原稿.md',adapter)
  await assert.rejects(repo.record(await repo.inspect(),'古い内容','初稿'),/変更/)
  await repo.record(await repo.inspect(),contents,'初稿')
  await sync(repo,'push')
  contents=''
  const other=repository(folder(b.dir),'別.md',adapter)
  await assert.rejects(sync(other,'pull'),/同じ名前/)
  const copy=repository(folder(b.dir),'原稿.md',adapter)
  contents='未記録'
  await assert.rejects(sync(copy,'pull'),/履歴に残していない/)
  contents=''
  await sync(copy,'pull')
  assert.equal(contents,'初稿')
  assert.equal((await copy.inspect()).head,(await repo.inspect()).head)
  for(const dir of [a.dir,b.dir]) assert.ok(!(await readdir(dir)).includes('原稿.md'))
})

test('GitHub 認証失敗、利用制限、切断はトークンを含めず通知する',async t=>{
  const {github}=await import('../src/history/github.ts')
  const client=github({repository:'test/docs',branch:'main',token:'private'})
  const mock=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:401}))
  await assert.rejects(client.head(),/認証/)
  mock.mock.mockImplementation(async()=>new Response(null,{status:429}))
  await assert.rejects(client.head(),/利用制限/)
  mock.mock.mockImplementation(async()=>{throw Error('private')})
  await assert.rejects(client.head(),e=>/中断/.test(e.message)&&!e.message.includes('private'))
})
