import type {MarkdownIt} from 'markdown-it'

// One set of colors and icon paths for editing, printing and both converters.
export const callouts={
  NOTE:{title:'補足',ink:'#1559a5',fill:'#eaf3ff',dark:'#94c8ff',night:'#192e45',
    path:'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20 M12 11v6 M12 7v.3'},
  TIP:{title:'ヒント',ink:'#176c47',fill:'#e7f7ee',dark:'#81dfac',night:'#16362b',
    path:'M9 17c0-3-4-4-4-8a7 7 0 0 1 14 0c0 4-4 5-4 8Z M10 21h4 M12 16v-5 M10 9l2 2 2-2'},
  IMPORTANT:{title:'重要',ink:'#7040ac',fill:'#f4edff',dark:'#cfacff',night:'#332645',
    path:'M12 2 22 12 12 22 2 12Z M12 7v6 M12 16.5v.2'},
  WARNING:{title:'警告',ink:'#a44600',fill:'#fff0d9',dark:'#ffbc65',night:'#432d16',
    path:'M12 2 23 21H1Z M12 9v5 M12 17v.2'},
  CAUTION:{title:'危険',ink:'#b51b2c',fill:'#ffe9eb',dark:'#ff98a1',night:'#461f29',
    path:'M8 2h8l6 6v8l-6 6H8l-6-6V8Z M8.5 8.5l7 7 M15.5 8.5l-7 7'}
} as const
export type Callout=keyof typeof callouts
export function isCallout(value:string):value is Callout {
  return Object.hasOwn(callouts,value)
}
export function calloutTitle(kind:Callout){
  const title=callouts[kind].title
  return typeof VleetUI==='undefined'?title:VleetUI.t(title)
}

const icons=new Map<Callout,string>()
export function icon(kind:Callout){
  const saved=icons.get(kind)
  if(saved)return saved
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d')!
  ctx.scale(4,4)
  ctx.strokeStyle=callouts[kind].ink
  ctx.lineWidth=2
  ctx.lineCap='round'
  ctx.lineJoin='round'
  ctx.stroke(new Path2D(callouts[kind].path))
  const url=canvas.toDataURL()
  icons.set(kind,url)
  return url
}

// Remove only the marker from the rendering tokens. CodeMirror retains the source.
export function installCallouts(md:MarkdownIt) {
  md.core.ruler.before('inline','callouts',state=>{
    if(!state.src.includes('[!'))return
    const tokens=state.tokens
    for(let i=0;i<tokens.length;i++){
      const token=tokens[i]
      if(token.type!=='blockquote_open'||token.level!==0||tokens[i+1]?.type!=='paragraph_open')continue
      const inline=tokens[i+2]
      if(inline.type!=='inline'||inline.map?.[0]!==token.map?.[0])continue
      const match=/^\[!([a-z]+)\][ \t]*(?:\n|$)/i.exec(inline.content)
      const kind=match?.[1].toUpperCase()
      if(!match || !kind || !isCallout(kind))continue
      token.attrSet('data-callout',kind)
      inline.content=inline.content.slice(match[0].length)
      if(!inline.content)tokens.splice(i+1,3)
    }
  })
  md.renderer.rules.blockquote_open=(tokens,i,options,_env,self)=>{
    const open=self.renderToken(tokens,i,options)
    const kind=String(tokens[i].attrGet('data-callout')??'')
    if(!kind||!isCallout(kind))return open
    const image=typeof document==='undefined'?'':'<img src="'+icon(kind)+'" width="16" height="16" alt=""> '
    const {ink,fill}=callouts[kind]
    const styled=open.replace('>',' style="border-left-color:'+ink+';background-color:'+fill+';color:#393b3e">')
    return styled+'<p class="callout-title">'+image+'<strong style="color:'+callouts[kind].ink+'">'+
      md.utils.escapeHtml(calloutTitle(kind))+'</strong></p>\n'
  }
}
