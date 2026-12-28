// A path is always relative to the selected root, never to the page URL.
export function relativeParts(base:string[],href:string) {
  if(!href || href.startsWith('/') || href.includes('?') || href.includes('#')) throw Error('relative')
  const path=base.slice()
  for(const part of href.split('/')) {
    const name=decodeURIComponent(part)
    if(name==='.')continue
    if(name==='..'){
      if(!path.length)throw Error('root')
      path.pop()
    } else {
      if(!name || name.startsWith('.') || name==='node_modules' || /[\\/:?\u0000-\u001f]/.test(name))throw Error('path')
      path.push(name)
    }
  }
  return path
}

type Location={root:TreeFolder,parts:string[]}
const paths=new WeakMap<TreeFolder|TreeFile,Location>()
export function rememberPath(root:TreeFolder,parent:TreeFolder,item:TreeFolder|TreeFile) {
  const parts=parent===root?[]:paths.get(parent)?.parts
  if(parts) paths.set(item,{root,parts:[...parts,item.name]})
}
export async function relativeFile(source:TreeFile|undefined,href:string) {
  const location=source && paths.get(source)
  if(!location)throw Error('folder')
  const parts=relativeParts(location.parts.slice(0,-1),href)
  let dir=location.root
  for(const [index,name] of parts.entries()){
    let found:TreeFile|TreeFolder|undefined
    for await(const entry of dir.values())if(entry.name===name){found=entry as TreeFile|TreeFolder;break}
    if(!found)throw Error('missing')
    paths.set(found,{root:location.root,parts:parts.slice(0,index+1)})
    if(found.kind==='file'){
      if(index!==parts.length-1)throw Error('file')
      return found
    }
    dir=found
  }
  throw Error('missing')
}

export async function imageData(file:Blob) {
  if(file.size>8*1024*1024)throw Error('size')
  const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer())
  const png=bytes[0]===137 && bytes[1]===80 && bytes[2]===78 && bytes[3]===71
  if(!png && !(bytes[0]===255 && bytes[1]===216 && bytes[2]===255))throw Error('type')
  const image=await createImageBitmap(file)
  try {
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,1600/Math.max(image.width,image.height))
    canvas.width=Math.max(1,Math.round(image.width*scale))
    canvas.height=Math.max(1,Math.round(image.height*scale))
    canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height)
    return canvas.toDataURL(png?'image/png':'image/jpeg',0.9)
  } finally {image.close()}
}
export async function resolveImage(source:TreeFile|undefined,path:string){
  if(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/i.test(path) && path.length<11000000){
    const raw=atob(path.slice(path.indexOf(',')+1))
    return imageData(new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))]))
  }
  if(!/\.(png|jpe?g)$/i.test(path))throw Error('image')
  return imageData(await (await relativeFile(source,path)).getFile())
}

export async function embedImages(html:string,source?:TreeFile){
  if(!html.includes('data-vleet-image='))return html
  const template=document.createElement('template')
  template.innerHTML=html
  let failed=0
  for(const item of template.content.querySelectorAll<HTMLElement>('[data-vleet-image]')){
    try {
      if(item.closest('a,strong,em,s,th,td,h1,h2,h3,h4,h5,h6'))throw Error('inline')
      const image=document.createElement('img')
      image.src=await resolveImage(source,item.dataset.vleetImage!)
      image.alt=item.textContent??''
      item.replaceWith(image)
    } catch {failed++;item.removeAttribute('data-vleet-image')}
  }
  if(failed && !await VleetUI.ask({title:'画像を読み込めません',message:VleetUI.t('{0} 件の画像は説明文だけになります。',String(failed)),action:'書き出す'}))return
  const div=document.createElement('div')
  div.append(template.content)
  return div.innerHTML
}
