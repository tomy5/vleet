import {isCallout} from './callouts.ts'
import type {SyntaxNode} from '@lezer/common'
import type {EditorState, ChangeSpec} from '@codemirror/state'
import type {MarkdownBlock} from './model.ts'
import {EditorSelection} from '@codemirror/state'
import {syntaxTree} from '@codemirror/language'
import {isolateHistory} from '@codemirror/commands'

const marks = {
  bold:['StrongEmphasis','**'],
  italic:['Emphasis','*'],
  strike:['Strikethrough','~~'],
  inline:['InlineCode','`']
}
const prefixes = {
  bullet:/^[-*+](?:[ \t]+|$)/,
  ordered:/^\d+[.)](?:[ \t]+|$)/,
  quote:/^>[ \t]?/
}

function transaction(state:EditorState, edits:ChangeSpec, selection?:EditorSelection) {
  const changes = state.changes(edits)
  const {anchor,head} = state.selection.main
  return {
    changes,
    selection:selection ?? EditorSelection.single(changes.mapPos(anchor,1),changes.mapPos(head,1)),
    annotations:isolateHistory.of('full'), scrollIntoView:true
  }
}

function enclosing(state:EditorState, type:string, from:number, to:number) {
  let node:SyntaxNode | null = syntaxTree(state).resolveInner(from,1)
  while (node) {
    if (node.name === type && node.to >= to) return node
    node = node.parent
  }
}

// Close the outer style at the selection, keeping nested styles on both
// sides. Whitespace must remain outside Markdown delimiters.
function removeInline(state:EditorState,node:SyntaxNode,from:number,to:number) {
  const left = node.firstChild!.to, right = node.lastChild!.from
  const strip = [{from:node.from,to:left},{from:right,to:node.to}]
  if (from===to || from<left || to>right || node.name==='InlineCode') return strip
  const edits:ChangeSpec[] = []
  for (const start of [true,false]) {
    const pos = start ? from : to
    let open = '', close = ''
    let inner = syntaxTree(state).resolveInner(pos,start ? 1 : -1)
    while (inner.from>node.from || inner.to<node.to) {
      if (inner.firstChild && inner.lastChild && Object.values(marks).some(([type])=>type===inner.name)
          && inner.firstChild.to<=pos && pos<=inner.lastChild.from) {
        open = state.sliceDoc(inner.from,inner.firstChild.to)+open
        close += state.sliceDoc(inner.lastChild.from,inner.to)
      }
      if (!inner.parent) break
      inner = inner.parent
    }
    if (start) {
      const prefix = state.sliceDoc(left,from)
      if (prefix===open) edits.push(strip[0])
      else {
        const gap = prefix.match(/\s*$/)![0]
        edits.push({from:from-gap.length,to:from,insert:close+state.sliceDoc(right,node.to)+gap+open})
      }
    } else {
      const suffix = state.sliceDoc(to,right)
      if (suffix===close) edits.push(strip[1])
      else {
        const gap = suffix.match(/^\s*/)![0]
        edits.push({from:to,to:to+gap.length,insert:close+gap+state.sliceDoc(node.from,left)+open})
      }
    }
  }
  return edits
}

// A selection such as **売上**（**税込**） contains separate style nodes.
// Only strip them together if the intervening text is punctuation or space.
function markedParts(state:EditorState,type:string,from:number,to:number) {
  if (from===to || !/[\p{P}\p{S}]/u.test(state.sliceDoc(from,from+1))) return
  const edits:ChangeSpec[] = []
  let cursor = from
  const gap = (end:number) => /^[\s\p{P}\p{S}]*$/u.test(state.sliceDoc(cursor,end))
  syntaxTree(state).iterate({from,to,enter(ref) {
    if (ref.name!==type || ref.from<from || ref.to>to || !gap(ref.from)) return
    const node = ref.node
    edits.push({from:node.from,to:node.firstChild!.to},{from:node.lastChild!.from,to:node.to})
    cursor = node.to
    return false
  }})
  if (edits.length && gap(to)) return edits
}

function inlineEdit(state:EditorState, key:keyof typeof marks, from:number, to:number) {
  const [type,mark] = marks[key]
  const {doc} = state
  const node = enclosing(state,type,from,to)
  if (node && node.firstChild && node.lastChild) {
    return {remove:true as const, edits:removeInline(state,node,from,to)}
  }
  const marked = markedParts(state,type,from,to)
  if (marked) return {remove:true as const,edits:marked}
  if (key !== 'inline' && enclosing(state,'InlineCode',from,to)) return null
  const value = doc.sliceString(from,to)
  // A delimiter between a word and punctuation cannot flank emphasis.
  if (key==='bold' || key==='italic') {
    const word = /[^\s\p{P}\p{S}]/u
    const before = state.sliceDoc(Math.max(0,from-1),from)
    const after = state.sliceDoc(to,Math.min(doc.length,to+1))
    if ((word.test(before) && /^[\p{P}\p{S}]/u.test(value)) ||
        (word.test(after) && /[\p{P}\p{S}]$/u.test(value))) {
      if (!word.test(value)) return null
      const insert = value.replace(/[^\s\p{P}\p{S}]+/gu,text=>mark+text+mark)
      return {remove:false as const,edits:[{from,to,insert}],start:from,length:insert.length}
    }
  }
  let wrap = mark
  if (key === 'inline' && value.includes('`')) {
    wrap = '`'.repeat(Math.max(...value.match(/`+/g)!.map(run => run.length))+1)
  }
  const pad = key === 'inline' && /^`|`$/.test(value) ? ' ' : ''
  return {remove:false as const,edits:[{from,to,insert:wrap+pad+value+pad+wrap}],start:from+wrap.length+pad.length,length:value.length}
}

export function formatContext(state:EditorState, blocks:MarkdownBlock[]) {
  const {doc,selection} = state
  const {from,to,empty} = selection.main
  const first = doc.lineAt(from), last = doc.lineAt(empty ? to : to-1)
  const touched = blocks.filter(b => b.to >= first.from && b.from <= last.to)
  const fence = touched.length === 1 && touched[0].fence ? touched[0] : null
  const code = touched.some(b => b.fence || b.type === 'code_block')
  const table = touched.some(b => b.type === 'table_open')
  const lines = []
  for (let n = first.number; n <= last.number; n++) {
    const line = doc.line(n)
    if (first.number !== last.number && !line.text.trim()) continue
    const indent = line.text.match(/^[ \t]*/)![0].length
    lines.push({pos:line.from+indent,text:line.text.slice(indent),line})
  }
  const active = new Set<string>()
  for (const [key,re] of Object.entries(prefixes)) {
    if (lines.length && lines.every(l => re.test(l.text))) active.add(key)
  }
  const quote=touched.length===1 && touched[0].type==='blockquote_open' ? touched[0] : undefined
  if(quote?.callout){
    active.delete('quote')
    active.add('callout:'+quote.callout)
  }
  if (fence) active.add('fence')
  for (const [key,[type]] of Object.entries(marks)) {
    if (enclosing(state,type,from,to) || markedParts(state,type,from,to)) active.add(key)
  }
  return {first,last,lines,fence,code,table,active,empty,quote,mixedQuote:!quote&&touched.some(b=>b.type==='blockquote_open')}
}

function inlineTransaction(state:EditorState, key:keyof typeof marks, ctx:ReturnType<typeof formatContext>) {
  if (ctx.code || (ctx.empty && !ctx.active.has(key))) return
  const {from,to,empty,anchor,head} = state.selection.main
  const parts = []
  // An enclosing style can span several soft line breaks. Split it once.
  if (ctx.active.has(key)) {
    const part = inlineEdit(state,key,from,to)
    if (part) parts.push(part)
  }
  for (const {line} of ctx.active.has(key) ? [] : ctx.lines) {
    let start = Math.max(from,line.from), end = Math.min(to,line.to)
    if (!empty) {
      const prefix = line.text.match(/^[ \t]*(?:(?:#{1,6}|[-+*]|\d+[.)]|>)[ \t]+)*/)![0]
      start = Math.max(start,line.from+prefix.length)
      if (start >= end) continue
      const text = state.doc.sliceString(start,end)
      start += text.length-text.trimStart().length
      end -= text.length-text.trimEnd().length
      if (start >= end) continue
    }
    const part = inlineEdit(state,key,start,end)
    if (part) parts.push(part)
  }
  if (!parts.length) return
  const remove = parts.every(part => part.remove)
  const edits = parts.filter(part => !!part.remove === remove).flatMap(part => part.edits)
  if (parts.length === 1 && !parts[0].remove) {
    const {start,length} = parts[0]
    const end = start+length
    return transaction(state,edits,anchor <= head ? EditorSelection.single(start,end) : EditorSelection.single(end,start))
  }
  // Preserve the entire selection for repeated multi-line commands.
  const changes = state.changes(edits)
  const a = changes.mapPos(from,remove ? 1 : -1), b = changes.mapPos(to,remove ? -1 : 1)
  return transaction(state,edits,anchor <= head ? EditorSelection.single(a,b) : EditorSelection.single(b,a))
}

function fenceTransaction(state:EditorState, ctx:ReturnType<typeof formatContext>) {
  const {doc} = state
  const {first,last,fence} = ctx
  if (fence) {
    const open = doc.lineAt(fence.from), close = doc.lineAt(fence.to)
    const marker = open.text.trimStart().match(/^`+|^~+/)?.[0]
    if (!marker || open.number === close.number || !close.text.trim().startsWith(marker) ||
        [...close.text.trim()].some(c => c !== marker[0])) return
    if (open.number+1 === close.number) return transaction(state,[{from:open.from,to:close.to}])
    return transaction(state,[{from:open.from,to:open.to+1},{from:close.from-1,to:close.to}])
  }
  if (ctx.code || ctx.table) return
  const content = doc.sliceString(first.from,last.to)
  const runs = content.match(/`+/g) || []
  const marker = '`'.repeat(runs.reduce((size,run) => Math.max(size,run.length+1),3))
  const offset = marker.length+1
  const {anchor,head} = state.selection.main
  return transaction(state,[{from:first.from,to:last.to,insert:marker+'\n'+content+'\n'+marker}],
    EditorSelection.single(anchor+offset,head+offset))
}

function calloutTransaction(state:EditorState,ctx:ReturnType<typeof formatContext>,kind:string) {
  if(ctx.mixedQuote||(!isCallout(kind)&&kind!=='none'))return
  const {doc}=state
  const {quote,first,last}=ctx
  const marker='> [!'+kind+']'
  if(quote){
    const header=doc.lineAt(quote.from)
    if(!quote.callout)return kind==='none'?undefined:transaction(state,[{from:header.from,insert:marker+'\n'}])
    if(kind!=='none'){
      if(kind===quote.callout)return
      const start=header.from+header.text.indexOf('[!')+2
      return transaction(state,[{from:start,to:start+quote.callout.length,insert:kind}])
    }
    const edits:ChangeSpec[]=[{from:quote.from,to:Math.min(header.to+1,quote.to)}]
    for(let n=header.number+1;n<=doc.lineAt(quote.to).number;n++){
      const line=doc.line(n)
      const prefix=line.text.match(/^ {0,3}>[ \t]?/)
      if(prefix)edits.push({from:line.from,to:line.from+prefix[0].length})
    }
    return transaction(state,edits)
  }
  if(kind==='none')return
  const edits:ChangeSpec[]=[]
  const before=first.number>1 && doc.line(first.number-1).text.trim()?'\n':''
  for(let n=first.number;n<=last.number;n++)
    edits.push({from:doc.line(n).from,insert:(n===first.number?before+marker+'\n':'')+'> '})
  // Prevent Markdown lazy continuation from absorbing the next unselected line.
  const after=last.number<doc.lines && doc.line(last.number+1).text.trim()
  if(!after)return transaction(state,edits)
  const selection=state.selection.main.map(state.changes(edits),1)
  edits.push({from:last.to,insert:'\n'})
  return transaction(state,edits,EditorSelection.create([selection]))
}

export function formatTransaction(state:EditorState, blocks:MarkdownBlock[], key:string) {
  const ctx = formatContext(state,blocks)
  if (key in marks) return inlineTransaction(state,key as keyof typeof marks,ctx)
  if (key === 'fence') return fenceTransaction(state,ctx)
  if (ctx.code || ctx.table) return
  if(key.startsWith('callout:'))return calloutTransaction(state,ctx,key.slice(8))
  if(key==='quote' && ctx.quote?.callout){
    const line=state.doc.lineAt(ctx.quote.from)
    return transaction(state,[{from:line.from,to:Math.min(line.to+1,ctx.quote.to),insert:line.to===ctx.quote.to?'> ':''}])
  }
  const remove = ctx.active.has(key)
  const edits = ctx.lines.map(({pos,text},i) => {
    const prefix = key === 'quote' ? prefixes.quote : /^([-+*]|\d+[.)])(?:[ \t]+|$)/
    const existing = text.match(prefix)?.[0] ?? ''
    const insert = remove ? '' : key === 'ordered' ? (i+1)+'. ' : key === 'bullet' ? '- ' : '> '
    return {from:pos,to:pos+existing.length,insert}
  })
  return transaction(state,edits)
}
