import {moveSection,placement} from './sections.ts'
import {installTableWidths} from './table-widths.ts'
import {installCallouts} from './callouts.ts'
import {editingMarks,inlineDeletion} from './live-marks.ts'
import {endings,trackEndings} from './endings.ts'
import type {Text as CMText,TransactionSpec} from '@codemirror/state'
import {parse,updateMarkdown,characters,updateCharacters} from './markdown.ts'
import type {MarkdownBlock} from './model.ts'
import {exportHtml} from './export.ts'
import {lineBreak,indentLines} from './typing.ts'
import {repeatHandlers} from './repeat.ts'
import {formatContext, formatTransaction} from './format.ts'
import {canSetTitle, styleLines, styleTransaction} from './heading-style.ts'
import {EditorState, StateField, StateEffect} from '@codemirror/state'
import {EditorView, Decoration, WidgetType, keymap, placeholder} from '@codemirror/view'
import {defaultKeymap, history, historyKeymap, isolateHistory, undo, redo, undoDepth, redoDepth} from '@codemirror/commands'
import {markdown, markdownLanguage} from '@codemirror/lang-markdown'
import {codeFolding,foldEffect,unfoldEffect,foldedRanges,syntaxHighlighting, HighlightStyle} from '@codemirror/language'
import {tags} from '@lezer/highlight'
import hljs from 'highlight.js/lib/common'

function highlight(text:string, language:string) {
  if (!language || !hljs.getLanguage(language)) return ''
  return hljs.highlight(text, {language, ignoreIllegals:true}).value
}
const md = markdownit({html:false, breaks:true, highlight})
installCallouts(md)
installTableWidths(md)
md.renderer.rules.image = (tokens, index) =>
  '<span data-vleet-image="'+md.utils.escapeHtml(String(tokens[index].attrGet('src')??''))+'">'+
  md.utils.escapeHtml('[画像：' + (tokens[index].content || '説明なし') + ']')+'</span>'

const colors = HighlightStyle.define([
  {tag:tags.heading, color:'var(--heading)', fontWeight:'bold'},
  {tag:tags.strong, fontWeight:'bold'},
  {tag:tags.emphasis, fontStyle:'italic'},
  {tag:tags.strikethrough, textDecoration:'line-through'},
  {tag:[tags.url, tags.link], color:'var(--link)'},
  {tag:tags.quote, color:'var(--quote-text)'},
  {tag:[tags.processingInstruction,tags.meta], color:'var(--muted)'}
])

function codeMarks(block:MarkdownBlock, doc:CMText) {
  if (block.marks) return block.marks
  const marks:NonNullable<MarkdownBlock["marks"]> = []
  block.marks = marks
  const container = document.createElement('div')
  container.innerHTML = block.html!
  const first = doc.lineAt(block.from)
  if (first.to >= block.to) return marks
  let pos = first.to + 1
  function visit(node:Node) {
    const start = pos
    if (node instanceof Text) pos += node.length
    else for (const child of node.childNodes) visit(child)
    if (node instanceof HTMLElement && node.tagName === 'SPAN' && pos > start && pos <= block.to) {
      marks.push(Decoration.mark({class:node.className}).range(start,pos))
    }
  }
  const code = container.querySelector('code')
  if (code && doc.sliceString(pos,block.to).startsWith(code.textContent!.trimEnd())) visit(code)
  return marks
}

class InsertionPoint extends WidgetType {
  toDOM() {
    const node = document.createElement('span')
    node.className = 'searchPoint'
    return node
  }
}

type Hit = {from:number,to:number}|null
const matchEffect = StateEffect.define<Hit>()
const focus = StateEffect.define<boolean>()
const toggle = StateEffect.define<boolean>()
function present(doc:CMText, parsed:ReturnType<typeof parse>, preview:boolean,hit:Hit=null) {
  const ranges = []
  const hidden = []
  for (const block of parsed.blocks) {
    const {from,to,html} = block
    if (html == null) continue
    if (preview) {
      const marks=editingMarks(block,doc,md)
      for(const range of marks.styles) ranges.push(range)
      for(const range of marks.hidden) {
        if(hit && hit.from<range.to && hit.to>range.from) continue
        hidden.push(range)
        ranges.push(range)
      }
    }
    if (block.fence || block.type === 'code_block') {
      if (preview) {
        const last = doc.lineAt(to).number
        for (let n = doc.lineAt(from).number; n <= last; n++) {
          const line=doc.line(n)
          const first=line.from===from
          const edge=(first?' code-first':'')+(n===last?' code-last':'')
          ranges.push(Decoration.line({class:'editing-code'+edge}).range(line.from))
        }
      }
      if (block.fence) ranges.push(...codeMarks(block,doc))
    }
  }
  if (hit) ranges.push(hit.from===hit.to
    ? Decoration.widget({widget:new InsertionPoint()}).range(hit.from)
    : Decoration.mark({class:'searchHit'}).range(hit.from,hit.to))
  return {...parsed,preview,hit,atomic:Decoration.set(hidden,true),decorations:Decoration.set(ranges,true)}
}

const characterCount = StateField.define<number>({
  create:state => characters(state.doc),
  update:(count,tr) => tr.docChanged ? updateCharacters(count,tr) : count
})

const live = StateField.define<ReturnType<typeof present>>({
  create(state) { return present(state.doc,parse(md,state.doc),true) },
  update(value,tr) {
    let {preview,hit} = value
    if (tr.docChanged) hit = null
    for (const effect of tr.effects) {
      if (effect.is(matchEffect)) hit = effect.value
      if (effect.is(toggle)) preview = effect.value
    }
    if (hit===value.hit && !tr.docChanged && preview === value.preview) return value
    const parsed = tr.docChanged ? updateMarkdown(md,value,tr) : value
    if (!value.hit && tr.docChanged && parsed.plainEdit && preview === value.preview) {
      return {...parsed,preview,hit,atomic:value.atomic.map(tr.changes),decorations:value.decorations.map(tr.changes)}
    }
    return present(tr.newDoc,parsed,preview,hit)
  },
  provide:field => EditorView.decorations.from(field,value => value.decorations)
})

function typingCommand(edit:(state:EditorState,blocks:MarkdownBlock[],shift:boolean)=>TransactionSpec,shift:boolean) {
  return (view:EditorView) => {
    if (view.composing || view.state.readOnly) return false
    view.dispatch(edit(view.state,view.state.field(live).blocks,shift))
    return true
  }
}
function headingStart(state:EditorState) {
  const {from,empty}=state.selection.main
  if(!empty || !state.field(live).preview) return
  const line=state.doc.lineAt(from)
  const prefix=line.text.match(/^ {0,3}#{1,6}[ \t]+/)
  if(!prefix) return
  const blocks=state.field(live).blocks
  const block=blocks.find(b=>b.from===line.from)
  if(!block?.heading) return
  let start=line.from+prefix[0].length
  if(from>start) {
    for(const pair of editingMarks(block,state.doc,md).pairs) {
      if(pair.from===start) start=pair.start
    }
  }
  if(from<=start) return styleLines(state,blocks)
}

function stepHeading(view:EditorView,delta:number) {
  if(view.composing || view.state.readOnly) return false
  const targets=headingStart(view.state)
  if(!targets) return false
  const level=targets[0].level+delta
  if(level>6) return true
  const titleTaken=level===1 && !canSetTitle(targets,view.state.field(live).outline)
  view.dispatch(styleTransaction(view.state,targets,titleTaken?0:level))
  return true
}

function erase(view:EditorView,forward:boolean) {
  const {state}=view
  if(view.composing || state.readOnly || !state.field(live).preview) return false
  if(!forward && stepHeading(view,-1)) return true
  const selection=state.selection.main
  const block=state.field(live).blocks.find(b=>b.html && b.from<=selection.from && b.to>=selection.to)
  if(!block) return false
  const changes=inlineDeletion(state.doc,selection,editingMarks(block,state.doc,md).pairs,forward)
  if(!changes) return false
  if(changes.length) view.dispatch({changes,selection:{anchor:changes[0].from},scrollIntoView:true,
    userEvent:forward?'delete.forward':'delete.backward'})
  return true
}

const typingKeys = [
  {key:'Backspace',run:(view:EditorView)=>erase(view,false)},
  {key:'Delete',run:(view:EditorView)=>erase(view,true)},
  {key:'Enter',run:typingCommand(lineBreak,false),shift:typingCommand(lineBreak,true)},
  {key:'Tab',run:typingCommand(indentLines,false),shift:typingCommand(indentLines,true)}
]

export function createEditor(parent:HTMLElement, initial:string, onChange:()=>void,
  onStyle:(level:number|null, enabled:boolean, titleAllowed:boolean, context:ReturnType<typeof formatContext>)=>void) {
  function lines(state:EditorState) { return styleLines(state,state.field(live).blocks) }
  function reportStyle(state:EditorState) {
    const targets = lines(state)
    const {outline,blocks} = state.field(live)
    const levels = new Set(targets.map(line => line.level))
    onStyle(levels.size === 1 ? [...levels][0] : null, levels.size > 0,
      canSetTitle(targets,outline), formatContext(state,blocks))
  }
  const extensions = [
    EditorView.domEventObservers(repeatHandlers()),
    EditorView.atomicRanges.of(view=>view.state.field(live).atomic),
    EditorView.domEventHandlers({
      keydown(event,view) {
        return event.key==='#' && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey && stepHeading(view,1)
      }
    }),
    EditorView.inputHandler.of((view,from,to,text)=>text==='#' && from===to && stepHeading(view,1)),
    EditorState.transactionFilter.of(tr=>{
      if(tr.docChanged || !tr.newSelection.main.empty ||
        (!tr.selection && !tr.effects.some(e=>e.is(toggle)||e.is(focus)))) return tr
      const target=headingStart(tr.state)?.[0]
      if(!target || tr.newSelection.main.from>=target.to) return tr
      const left=target.lineStart>0 && tr.isUserEvent('select') && !tr.isUserEvent('select.pointer') &&
        tr.startState.selection.main.from===target.to
      return [tr,{selection:{anchor:left?target.lineStart-1:target.to},sequential:true}]
    }),
    EditorState.tabSize.of(4),
    codeFolding(),history(), keymap.of([...typingKeys,...historyKeymap,...defaultKeymap]), markdown({base:markdownLanguage}), syntaxHighlighting(colors),
    EditorView.lineWrapping, placeholder(typeof VleetUI==='undefined'?'文章を入力してください。':VleetUI.t('文章を入力してください。')),
    EditorView.contentAttributes.of({'aria-label':typeof VleetUI==='undefined'?'本文':VleetUI.t('本文'),spellcheck:'false',dir:'auto'}),
    characterCount, live, EditorView.editorAttributes.from(live, value => ({class:value.preview ? 'live-preview' : ''})),
    EditorView.focusChangeEffect.of((state,focused) => focus.of(focused)),
    EditorView.updateListener.of(update => {
      if (update.docChanged) onChange()
      if (update.docChanged || update.selectionSet) reportStyle(update.state)
    })
  ]
  const state = (doc:string) => EditorState.create({doc,extensions:[...extensions,trackEndings(doc)]})
  const view = new EditorView({parent,state:state(initial)})
  return {
    get canUndo() { return undoDepth(view.state) > 0 },
    get canRedo() { return redoDepth(view.state) > 0 },
    undo() { if (undo(view)) view.focus() },
    redo() { if (redo(view)) view.focus() },
    snapshot() {
      return {state:view.state, scroll:view.scrollSnapshot()}
    },
    restore(saved:{state:EditorState,scroll:StateEffect<unknown>}) {
      const enabled = this.preview
      view.contentDOM.blur()
      view.setState(saved.state)
      view.dispatch({effects:[toggle.of(enabled),saved.scroll]})
      reportStyle(view.state)
    },
    get endings() { return view.state.field(endings,false) },
    get doc() { return view.state.doc },
    get characters() { return view.state.field(characterCount) },
    get value() { return view.state.doc.toString() },
    get exportHtml() { return exportHtml(md,view.state.doc.toString()) },
    get html() { return md.render(view.state.doc.toString()) },
    headingPlacement(source:number,target:number,after:boolean) {
      return placement(view.state.field(live).outline,source,target,after)
    },
    moveHeading(source:number,target:number,after:boolean) {
      if(view.composing || view.state.readOnly) return
      const items=view.state.field(live).outline
      const plan=moveSection(view.state,items,source,target,after)
      if(!plan) return
      const tr=view.state.update(plan.spec)
      const next=tr.state.field(live).outline
      if(next.length!==items.length || next[plan.index]?.from!==tr.newSelection.main.head) return
      view.dispatch(tr)
      return plan.index
    },
    get headings() { return view.state.field(live).outline },
    get preview() { return view.state.field(live).preview },
    set preview(enabled:boolean) { view.dispatch({effects:toggle.of(enabled)}) },
    set value(text:string) {
      const enabled = this.preview
      view.contentDOM.blur()
      view.setState(state(text))
      reportStyle(view.state)
      this.preview = enabled
      view.scrollDOM.scrollTop = 0
      if (!text) view.focus()
    },
    format(key:string) {
      const spec = formatTransaction(view.state,view.state.field(live).blocks,key)
      if (spec) view.dispatch(spec)
      view.focus()
    },
    applyStyle(level:number) {
      const targets = lines(view.state)
      if (!targets.length || (level === 1 && !canSetTitle(targets,this.headings))) return
      view.dispatch(styleTransaction(view.state,targets,level))
      view.focus()
    },
    table() {
      const pos=this.cursor()
      return view.state.field(live).blocks.find(b=>b.type==='table_open' && b.from<=pos && pos<=b.to)
    },
    foldSection() {
      const items=this.headings
      const index=items.findLastIndex(h=>h.from<=this.cursor())
      const heading=items[index]
      if(!heading)return false
      const from=view.state.doc.lineAt(heading.from).to
      const end=items.slice(index+1).find(h=>h.level<=heading.level)
      const to=end?end.from-1:view.state.doc.length
      if(to<=from)return false
      let folded=false
      foldedRanges(view.state).between(from,from,start=>{if(start===from)folded=true})
      view.dispatch({effects:(folded?unfoldEffect:foldEffect).of({from,to}),selection:{anchor:from}})
      view.focus()
      return true
    },
    position() {
      const {anchor,head}=view.state.selection.main
      return {anchor,head,top:view.scrollDOM.scrollTop}
    },
    locate(point:{anchor:number,head:number,top:number}) {
      const clamp=(n:number)=>Math.max(0,Math.min(view.state.doc.length,Math.trunc(n)||0))
      view.dispatch({selection:{anchor:clamp(point.anchor),head:clamp(point.head)}})
      view.scrollDOM.scrollTop=point.top
    },
    cursor() { return view.state.selection.main.from },
    selected() {
      const {from,to} = view.state.selection.main
      return to-from<=1024 ? view.state.sliceDoc(from,to) : ''
    },
    highlightMatch(from:number|undefined,length:number) {
      const hit = from===undefined ? null : {from,to:from+length}
      view.dispatch({effects:hit ? [matchEffect.of(hit),EditorView.scrollIntoView(hit.from,{y:'center'})] : matchEffect.of(null)})
    },
    replace(from:number,to:number,insert:string) {
      view.dispatch({changes:{from,to,insert},annotations:isolateHistory.of('full'),userEvent:'input.replace'})
    },
    focus() { view.focus() },
    measure() { view.requestMeasure() },
    jump(pos:number) { view.dispatch({selection:{anchor:pos},effects:EditorView.scrollIntoView(pos,{y:'start',yMargin:24})}) },
    get scroll() { return view.scrollDOM },
    top() { return view.lineBlockAtHeight(view.scrollDOM.scrollTop + 28 - view.documentPadding.top).from }
  }
}

window.createEditor = createEditor
