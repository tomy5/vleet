import {isCallout} from './callouts.ts'
import type {Text as CMText, Transaction} from '@codemirror/state'
import type {MarkdownIt} from 'markdown-it'
import type {Heading,MarkdownBlock} from './model.ts'

// Keep the Markdown document as the only editable value. Widgets only change its presentation.
export function parse(md:MarkdownIt,doc:CMText) {
  const env:{references?:MarkdownBlock['references']} = {}
  const tokens = md.parse(doc.toString(), env)
  const blocks:MarkdownBlock[] = [], outline:Heading[] = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (!token.map) continue
    const from = doc.line(token.map[0]+1).from
    if (token.type === 'heading_open') {
      const name = tokens[i+1].children!.map(t => t.content).join('') || '無題'
      outline.push({name, level:Number(token.tag[1]), from})
    }
    if (token.level || token.nesting < 0) continue
    let end = i+1
    if (token.nesting) {
      while (end < tokens.length && tokens[end].level) end++
      end++
    }
    const to = doc.line(token.map[1]).to
    // Keep ordinary text in CodeMirror so moving the caret cannot reflow it.
    if (token.type === 'paragraph_open' &&
        tokens[i+1].children!.every(t => t.type === 'text' || t.type === 'softbreak') &&
        tokens[i+1].children!.map(t => t.type === 'softbreak' ? '\n' : t.content).join('') === doc.sliceString(from,to)) {
      blocks.push({from,to,type:token.type,stylable:true})
      continue
    }
    const html = md.renderer.render(tokens.slice(i,end),md.options,env)
    const heading = token.type === 'heading_open' && token.markup.startsWith('#')
    const stylable = heading || token.type === 'paragraph_open'
    const callout=token.type==='blockquote_open' ? token.attrGet('data-callout') : null
    blocks.push({from,to,html,callout:typeof callout==='string'&&isCallout(callout)?callout:undefined,references:env.references,type:token.type,fence:token.type === 'fence',stylable,heading:heading && token.tag})
  }
  return {blocks,outline,plainEdit:false}
}

type Parsed = ReturnType<typeof parse>

// Only reparse a self-contained paragraph or heading. Lists, fences, reference
// definitions and ambiguous boundaries need the full Markdown context.
export function updateMarkdown(md:MarkdownIt, previous:Parsed, tr:Transaction):Parsed {
  const old = tr.startState.doc, doc = tr.newDoc
  let start = old.length, end = 0
  tr.changes.iterChangedRanges((from,to) => {
    start = Math.min(start,from)
    end = Math.max(end,to)
  })
  const {blocks,outline} = previous
  const found = blocks.findIndex(b => b.to >= start)
  const index = found < 0 ? blocks.length : found
  const blank = start === end && old.lineAt(start).length === 0 && (!blocks[index] || blocks[index].from > start)
  // A blank line can still be part of an unterminated fence or a list.
  if (blank && index > 0 && !blocks[index-1].stylable) return parse(md,doc)
  const block = blank ? {from:start,to:start,stylable:true,html:undefined} : blocks[index]
  if (!block?.stylable || start < block.from || end > block.to ||
      (block.from && old.sliceString(block.from-2,block.from) !== '\n\n') ||
      (block.to < old.length-1 && old.sliceString(block.to,block.to+2) !== '\n\n')) {
    return parse(md,doc)
  }

  const delta = doc.length-old.length
  const part = doc.slice(block.from,block.to+delta)
  // A new indent can extend a preceding list. References may resolve elsewhere.
  if (/^[ \t]|\[/m.test(part.toString())) return parse(md,doc)
  const local = parse(md,part)
  // Removing the entire paragraph can join the lists on either side.
  if (local.blocks[0]?.from !== 0 || local.blocks.some(b => !b.stylable)) return parse(md,doc)

  const next = blocks.slice(0,index)
  for (const b of local.blocks) next.push({...b,from:b.from+block.from,to:b.to+block.from})
  for (let i=blank ? index : index+1; i<blocks.length; i++) {
    const b = blocks[i]
    // Cached code highlights use absolute document offsets.
    if (!delta) next.push(b)
    else if (b.html == null) next.push({from:b.from+delta,to:b.to+delta,type:b.type,stylable:b.stylable})
    else next.push({from:b.from+delta,to:b.to+delta,type:b.type,stylable:b.stylable,
      html:b.html,callout:b.callout,references:b.references,heading:b.heading,fence:b.fence})
  }
  const headings = outline.filter(h => h.from < block.from)
  for (const h of local.outline) headings.push({...h,from:h.from+block.from})
  for (const h of outline) {
    if (h.from > block.to) headings.push(delta ? {...h,from:h.from+delta} : h)
  }
  const before = tr.startState.selection.main, after = tr.newSelection.main
  const plainEdit = block.html == null && local.blocks.every(b => b.html == null) &&
    before.from >= block.from && before.to <= block.to &&
    after.from >= block.from && after.to <= block.to+delta
  return {blocks:next,outline:headings,plainEdit}
}

// CodeMirror offsets count UTF-16 units; the status bar counts Unicode code points.
export function characters(doc:CMText) {
  return doc.length - (doc.toString().match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0)
}

export function updateCharacters(count:number,tr:Transaction) {
  const old = tr.startState.doc
  let splitPair = false
  const insidePair = (doc:CMText,pos:number) => pos > 0 && pos < doc.length &&
    /[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(doc.sliceString(pos-1,pos+1))
  tr.changes.iterChanges((from,to,fromB,toB,inserted) => {
    splitPair ||= insidePair(old,from) || insidePair(old,to) || insidePair(tr.newDoc,fromB) || insidePair(tr.newDoc,toB)
    count += characters(inserted) - characters(old.slice(from,to))
  })
  return splitPair ? characters(tr.newDoc) : count
}
