// The Git engine can only write metadata. Document writes stay in Vleet's save path.
import {Buffer} from 'buffer'

function failure(code:string) { return Object.assign(Error(code),{code}) }
function parts(path:string) {
  if(path==='/') return []
  const names = path.replace(/^\//,'').split('/')
  if(names.some(n=>!n || n==='.' || n==='..' || /[\\\0]/.test(n))) throw failure('EINVAL')
  return names
}

export function browserFiles(root:FileSystemDirectoryHandle) {
  async function directory(names:string[],create=false) {
    let current=root
    for(const name of names) current=await current.getDirectoryHandle(name,{create})
    return current
  }
  async function at<T>(path:string,operation:(dir:FileSystemDirectoryHandle,name:string)=>Promise<T>,create=false) {
    const names=parts(path)
    const name=names.pop()!
    try { return await operation(await directory(names,create),name) }
    catch(e) {
      if(e instanceof DOMException && e.name==='NotFoundError') throw failure('ENOENT')
      if(e instanceof DOMException && e.name==='TypeMismatchError') throw failure('ENOTDIR')
      throw e
    }
  }
  const index='/.git/index'
  let pending:Buffer|undefined
  async function readFile(path:string,options?:string|{encoding?:string}) {
    const data=path===index && pending ? pending : await at(path,async (dir,name)=>
      Buffer.from(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer()))
    return (typeof options==='string'?options:options?.encoding) ? data.toString('utf8') : data
  }
  async function stat(path:string) {
    const file=path==='/' ? null : await at(path,async(dir,name)=>{
      try { return await (await dir.getFileHandle(name)).getFile() }
      catch(e) {
        if(!(e instanceof DOMException && e.name==='TypeMismatchError')) throw e
        await dir.getDirectoryHandle(name)
        return null
      }
    })
    const mtime=new Date(file?.lastModified ?? 0)
    return {isDirectory:()=>!file,isFile:()=>!!file,isSymbolicLink:()=>false,mode:file?0o100644:0o040755,
      size:file?.size ?? 0,mtime,ctime:mtime,mtimeMs:+mtime,ctimeMs:+mtime,dev:0,ino:0,uid:0,gid:0}
  }
  async function put(path:string,content:Uint8Array|string) {
    if(!/^\/?\.git\/(HEAD|config|index|objects\/[a-f0-9]{2}\/[a-f0-9]{38}|refs\/heads\/.+)$/.test(path)) throw failure('EACCES')
    await replace(path,await optional(path),content)
  }
  async function replace(path:string,before:Buffer|undefined,content:Uint8Array|string) {
    await at(path,async(dir,name)=>{
      const handle=await dir.getFileHandle(name,{create:true})
      let stream:FileSystemWritableFileStream|undefined
      try {
        stream=await handle.createWritable()
        await stream.write(typeof content==='string'?content:new Uint8Array(content))
        const latest=await optional(path)
        if(!latest || (before ? !before.equals(latest) : latest.length!==0)) {
          throw Error('Git のファイルが変更されました。開き直してください。')
        }
        await stream.close()
      } catch(e) {
        await stream?.abort().catch(()=>{})
        if(!before && (await optional(path))?.length===0) await dir.removeEntry(name)
        throw e
      }
    },true)
  }
  async function writeFile(path:string,content:Uint8Array|string) {
    if(path===index) pending=Buffer.from(content)
    else await put(path,content)
  }
  async function mkdir(path:string) {
    if(parts(path)[0]!=='.git') throw failure('EACCES')
    await directory(parts(path),true)
  }
  async function readdir(path:string) {
    try {
      const names=[]
      for await(const name of (await directory(parts(path))).keys()) names.push(name)
      return names
    } catch(e) {
      if(e instanceof DOMException && e.name==='NotFoundError') throw failure('ENOENT')
      throw e
    }
  }
  async function denied() { throw failure('EACCES') }
  async function optional(path:string) {
    try { return await readFile(path) as Buffer }
    catch(e) { if((e as NodeJS.ErrnoException).code!=='ENOENT') throw e }
  }
  return {
    fs:{promises:{readFile,writeFile,mkdir,stat,lstat:stat,readdir,unlink:denied,rmdir:denied,readlink:denied,symlink:denied}},
    optional,stat,put,
    async writeDocument(path:string,before:Buffer|undefined,after:Buffer|undefined) {
      if(!/\.(md|markdown|mdown|txt)$/i.test(path)||parts(path).some(n=>n.startsWith('.')||n==='node_modules'||/[:\x00-\x1f]/.test(n))) throw Error('安全に反映できないパスです。')
      if(after) await replace(path,before,after)
      else await at(path,async(dir,name)=>{
        if(!before || !(await optional(path))?.equals(before)) throw Error('文書が変更されました。')
        await dir.removeEntry(name)
      })
    },
    async removeNewIndex() {
      await (await root.getDirectoryHandle('.git')).removeEntry('index')
    },
    takeIndex() { const data=pending; pending=undefined; return data }
  }
}
