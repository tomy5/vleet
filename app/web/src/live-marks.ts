import {measureCell,percentages} from './table-widths.ts'
import {callouts,icon,calloutTitle} from './callouts.ts'
import type {MarkdownIt} from 'markdown-it'
import {markdownLanguage} from '@codemirror/lang-markdown'
import {Decoration,WidgetType} from '@codemirror/view'
import {findClusterBreak,type Text,type Range,type SelectionRange} from '@codemirror/state'
import type {MarkdownBlock} from './model.ts'

class Label extends WidgetType {
  constructor(readonly text:string,readonly style='') { super() }
  eq(other:Label) { return other.text===this.text && other.style===this.style }
  toDOM() {
    const span=document.createElement('span')
    span.textContent=this.text
    span.className=this.style
    return span
  }
}

class Illustration extends WidgetType {
  constructor(readonly path:string,readonly alt:string){super()}
  toDOM() {
    const span=document.createElement('span')
    span.className='illustration'
    span.textContent='[画像：'+this.alt+']'
    if(typeof VleetUI!=='undefined')void VleetUI.resolveImage(current?.source,this.path).then(data=>{
      const image=document.createElement('img')
      image.alt=this.alt
      image.src=data
      image.onload=()=>editor.measure()
      span.replaceChildren(image)
    }).catch(()=>{span.dataset.hint='画像を読み込めません。フォルダと相対パスを確認してください。'})
    return span
  }
}

type Pair={from:number,start:number,end:number,to:number}
type Marks={hidden:Range<Decoration>[],styles:Range<Decoration>[],pairs:Pair[]}
const cache=new WeakMap<MarkdownBlock,Marks>()
const inline:Record<string,string>={
  StrongEmphasis:'strong',Emphasis:'em',Strikethrough:'s',InlineCode:'code'
}

// A block keeps the same editable decorations as focus moves through the document.
export function editingMarks(block:MarkdownBlock,doc:Text,md:MarkdownIt) {
  const saved=cache.get(block)
  if(saved) return saved
  const result:Marks={hidden:[],styles:[],pairs:[]}
  const {hidden,styles,pairs}=result
  const {from:base,to}=block
  const source=doc.sliceString(base,to)
  function hide(from:number,to:number,widget?:WidgetType) {
    if(to>from) hidden.push(Decoration.replace({widget}).range(from,to))
  }
  function heading(pos:number,level:string) {
    styles.push(Decoration.line({class:'editing-h'+level,attributes:{role:'heading','aria-level':level}}).range(pos))
  }
  if(block.heading) heading(base,block.heading[1])
  const quotes=new Set<number>()
  const kind=block.callout
  const markerEnd=kind?doc.lineAt(base).to:-1
  if(kind){
    const {ink,fill,dark,night}=callouts[kind]
    const style='--alert-ink:'+ink+';--alert-fill:'+fill+';--alert-dark:'+dark+';--alert-night:'+night
    const start=doc.lineAt(base).number,last=doc.lineAt(to).number
    for(let n=start;n<=last;n++){
      const line=doc.line(n)
      quotes.add(line.from)
      styles.push(Decoration.line({class:'editing-quote callout',attributes:{
        'data-callout':kind,style:n===start?style+';--alert-icon:url('+icon(kind)+')':style
      }}).range(line.from))
    }
    hide(base,markerEnd,new Label(calloutTitle(kind),'callout-title'))
  }
  // Rows are separate editor lines. Share column proportions across the whole table.
  let widths:number[]=[]
  const tableLines:number[]=[]
  markdownLanguage.parser.parse(source).iterate({enter(ref) {
    const from=base+ref.from,end=base+ref.to
    if(end<=markerEnd)return false
    const tag=inline[ref.name]
    if(ref.name==='TableHeader' || ref.name==='TableRow') {
      // Use the parser's delimiters so escaped pipes remain part of a cell.
      const header=ref.name==='TableHeader'
      const cells=[]
      let start=from
      for(const mark of ref.node.getChildren('TableDelimiter')) {
        if(base+mark.from>start) cells.push({start,end:base+mark.from})
        start=base+mark.to
      }
      if(start<end) cells.push({start,end})
      if(header) widths=cells.map(()=>4)
      tableLines.push(doc.lineAt(from).from)
      cells.forEach(({start,end},column)=>{
        if(column<widths.length)measureCell(widths,column,source.slice(start-base,end-base))
        styles.push(Decoration.mark({class:'editing-cell',attributes:{
          style:'flex-basis:var(--col-'+column+',auto)'
        }}).range(start,end))
      })
    } else if(ref.name==='TableDelimiter') {
      hide(from,end)
      if(ref.node.parent?.name==='Table') styles.push(Decoration.line({class:'editing-divider'}).range(doc.lineAt(from).from))
    } else if(ref.name.startsWith('ATXHeading') && !block.heading) {
      heading(doc.lineAt(from).from,ref.name.at(-1)!)
    } else if(ref.name==='HeaderMark' && !block.heading && ref.node.parent?.name.startsWith('ATXHeading')) {
      hide(from,end+Number(/[ \t]/.test(source.charAt(ref.to))))
    } else if(ref.name.startsWith('SetextHeading')) {
      for(let n=doc.lineAt(from).number;n<doc.lineAt(end).number;n++) {
        heading(doc.line(n).from,ref.name.at(-1)!)
      }
    } else if(ref.name==='HorizontalRule') {
      styles.push(Decoration.line({class:'editing-rule'}).range(doc.lineAt(from).from))
      hide(from,end)
    } else if(tag) {
      const first=ref.node.firstChild,last=ref.node.lastChild
      if(!first || !last || first.to>=last.from) return
      const start=base+first.to,finish=base+last.from
      hide(from,start)
      hide(finish,end)
      pairs.push({from,start,end:finish,to:end})
      styles.push(Decoration.mark({tagName:tag}).range(start,finish))
    } else if(ref.name==='HeaderMark' && ref.node.parent?.name.startsWith('SetextHeading')) {
      hide(from,end)
    } else if(ref.name==='HeaderMark' && block.heading) {
      if(ref.from===source.search(/\S/)) {
        const prefix=source.match(/^ {0,3}#{1,6}[ \t]+/)
        if(prefix) hide(base,base+prefix[0].length)
      } else hide(from,end)
    } else if(ref.name==='QuoteMark') {
      const line=doc.lineAt(from)
      if(!quotes.has(line.from)) styles.push(Decoration.line({class:'editing-quote'}).range(line.from))
      quotes.add(line.from)
      hide(from,end+Number(/[ \t]/.test(source.charAt(ref.to))))
    } else if(ref.name==='ListMark') {
      const marker=source.slice(ref.from,ref.to)
      styles.push(Decoration.line({class:'editing-item'}).range(doc.lineAt(from).from))
      if(/^[-*+]$/.test(marker)) hide(from,end,new Label('•','editing-bullet'))
    } else if(ref.name==='Link' || ref.name==='Autolink' || ref.name==='Image') {
      // Resolve references and validate destinations with the same parser as exports.
      const tokens=md.parseInline(source.slice(ref.from,ref.to),{references:block.references})[0]?.children
      const link=tokens?.[0]
      if(link?.type==='image') {
        hide(from,end,new Illustration(String(link.attrGet('src')??''),link.content||'説明なし'))
        return false
      }
      const close=ref.node.getChild('LinkMark','LinkMark')
      const href=link?.attrGet('href')
      if(link?.type==='link_open' && href && close && close.from>ref.from+1) {
        pairs.push({from,start:from+1,end:base+close.from,to:end})
        hide(from,from+1)
        hide(base+close.from,end)
        styles.push(Decoration.mark({tagName:'a',attributes:{href:String(href)}}).range(from+1,base+close.from))
      }
    } else if(ref.name==='Escape' || ref.name==='Entity') {
      const raw=source.slice(ref.from,ref.to)
      const value=md.utils.unescapeAll(raw)
      if(value!==raw) hide(from,end,new Label(value))
    } else if(ref.name==='CodeMark' && ref.node.parent?.name==='FencedCode') {
      hide(from,end)
    }
  },leave(ref){
    if(ref.name!=='Table')return
    // CodeMirror preserves the composing cell during IME input. Resize via its parent.
    const style=percentages(widths).map((width,i)=>'--col-'+i+':'+width).join(';')
    tableLines.forEach((pos,i)=>{
      styles.push(Decoration.line({class:i?'editing-table':'editing-table-head',attributes:{style}}).range(pos))
    })
    tableLines.length=0
  }})
  for(const pos of quotes) {
    const line=doc.lineAt(pos)
    if(line.number===1 || !quotes.has(doc.line(line.number-1).from)) styles.push(Decoration.line({class:'quote-first'}).range(pos))
    if(!quotes.has(line.to+1)) styles.push(Decoration.line({class:'quote-last'}).range(pos))
  }
  cache.set(block,result)
  return result
}

// Deleting beside an invisible delimiter must not leave half a pair behind.
export function inlineDeletion(doc:Text,selection:SelectionRange,pairs:Pair[],forward:boolean) {
  if(!pairs.length) return
  let {from,to}=selection
  if(selection.empty) {
    let pos=from
    for(;;) {
      const pair=pairs.find(p=>forward ? p.from===pos || p.end===pos : p.start===pos || p.to===pos)
      if(!pair) break
      pos=forward ? (pos===pair.from?pair.start:pair.to) : (pos===pair.to?pair.end:pair.from)
    }
    const line=doc.lineAt(pos)
    if(pos===(forward?line.to:line.from)) {
      if(pos===from) return
      if(forward) return pos<doc.length?[{from:pos,to:pos+1}]:[]
      return pos>0?[{from:pos-1,to:pos}]:[]
    }
    const next=line.from+findClusterBreak(line.text,pos-line.from,forward)
    from=Math.min(pos,next)
    to=Math.max(pos,next)
  }
  for(const pair of [...pairs].reverse()) {
    if(from<=pair.start && to>=pair.end) {
      from=Math.min(from,pair.from)
      to=Math.max(to,pair.to)
    }
  }
  // Keep delimiters around the surviving part of a partially selected span.
  const keep=pairs.flatMap(p=>{
    if(from<=p.from && to>p.start && to<p.end) return [{from:p.from,to:p.start}]
    if(from>p.start && from<p.end && to>=p.to) return [{from:p.end,to:p.to}]
    return []
  }).sort((a,b)=>a.from-b.from)
  const changes=[]
  for(const mark of keep) {
    if(from<mark.from) changes.push({from,to:mark.from})
    from=mark.to
  }
  if(from<to) changes.push({from,to})
  return changes
}
