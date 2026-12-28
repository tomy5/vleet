import {callouts,isCallout} from './callouts.ts'
import {unsupported} from './glyphs.ts'
import pdf from 'pdfmake/build/pdfmake.js'
import type {Alignment,ContentText,ContentTable,ContentStack,ContentColumns,ContentOrderedList,
  ContentUnorderedList,CustomTableLayout,TableCell,Style} from 'pdfmake/interfaces'

type BlockContent = ContentColumns | import("pdfmake/interfaces").ContentImage | ContentText | ContentTable | ContentOrderedList | ContentUnorderedList
type RunStyle = Style & {link?:string}
type Margins = [number,number,number,number]

pdf.addVirtualFileSystem({'mono.ttf':PDF_MONO})
pdf.setUrlAccessPolicy(() => false)
pdf.addFonts({Mono:{normal:'mono.ttf'}})
const registered = new Set<string>()
function register({name,normal,bold}:ExportFamily) {
  if (registered.has(name)) return
  const regularFile = name+'400.ttf', boldFile = name+'700.ttf'
  pdf.addVirtualFileSystem({[regularFile]:normal,[boldFile]:bold})
  pdf.addFonts({[name]:{normal:regularFile,bold:boldFile,italics:regularFile,bolditalics:boldFile}})
  registered.add(name)
}

const heading = '#27292c'
const line = '#d5d5d5'
// A single cell keeps the quote bar aligned with wrapped and paginated text.
const quoteLayout:CustomTableLayout = {
  hLineWidth:() => 0, vLineWidth:index => index === 0 ? 3 : 0,
  vLineColor:() => '#757575',
  paddingTop:() => 8, paddingBottom:() => 8, paddingLeft:() => 14, paddingRight:() => 14
}
const tableLayout = {
  hLineWidth:() => 0.6, vLineWidth:() => 0.6,
  hLineColor:() => line, vLineColor:() => line,
  paddingTop:() => 4, paddingBottom:() => 4, paddingLeft:() => 6, paddingRight:() => 6
}

const monoChars = new Set(PDF_MONO_CHARS)
function codeRuns(value:string) {
  const parts:{text:string,font?:string}[] = []
  for (const c of value) {
    const font = monoChars.has(c) || c === '\n' ? 'Mono' : undefined
    const last = parts.at(-1)
    if (last && last.font === font) last.text += c
    else parts.push(font ? {text:c,font} : {text:c})
  }
  return parts
}

function missingCharacters(root:Element,fonts:ExportFonts) {
  const used = new Map<string,Set<string>>()
  const walker = document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement!
    const isHeading = parent.closest('h1,h2,h3,h4,h5,h6')
    const bold = isHeading || parent.closest('strong,th')
    const family = isHeading ? fonts.heading : fonts.body
    const coverage = family.coverage[bold ? 'bold' : 'normal']
    const chars = used.get(coverage) ?? new Set<string>()
    used.set(coverage,chars)
    const code = parent.closest('pre')
    for (const c of node.textContent ?? '') if (!code || !monoChars.has(c)) chars.add(c)
  }
  return [...new Set([...used].flatMap(([coverage,chars])=>unsupported([...chars].join(''),coverage)))]
}

function isElement(node:Node):node is Element {
  return node.nodeType === 1
}

function runs(node:Node,style:RunStyle={}):ContentText[] {
  if (node.nodeType === 3) {
    const text = node.textContent ?? ''
    const value = node.previousSibling?.nodeName === 'BR' ? text.replace(/^\n/,'') : text
    return [{text:value,...style}]
  }
  if (!isElement(node)) return []
  switch (node.tagName) {
    case 'IMG': return [{text:node.getAttribute('alt')||'[画像]',...style}]
    case 'BR': return [{text:'\n'}]
    case 'STRONG': style = {...style,bold:true}; break
    case 'EM': style = {...style,color:'#454545',italics:true}; break
    case 'S': style = {...style,decoration:'lineThrough'}; break
    case 'CODE': style = {...style,background:'#f3f3f3',fontSize:10}; break
    case 'A': {
      const href = node.getAttribute('href') ?? ''
      style = {...style,color:'#393b3e',decoration:'underline'}
      if (/^(https?:\/\/|mailto:)/i.test(href)) style.link = href
      break
    }
  }
  return Array.from(node.childNodes).flatMap(child => runs(child,style))
}

const underline:CustomTableLayout = {
  vLineWidth:() => 0, hLineWidth:i => i === 1 ? 0.65 : 0,
  hLineColor:() => line,
  paddingLeft:() => 0, paddingRight:() => 0, paddingTop:() => 0, paddingBottom:() => 0
}

// The flexible column draws a leader only in the space left by the title.
// Drawing the dots keeps them out of copied text and PDF searches.
const leader:CustomTableLayout = {
  ...underline,
  hLineWidth:i => i === 0 ? 0.85 : 0,
  hLineStyle:() => ({dash:{length:0.9,space:3.1}}),
  hLineColor:() => '#b2b2b7'
}

function contents(nav:Element,headingFont:string):ContentTable {
  const rows:[ContentText | ContentColumns][] = [[
    {text:'目次',font:headingFont,fontSize:14,bold:true,color:heading,margin:[0,0,0,4]}
  ]]
  for (const target of nav.parentElement!.querySelectorAll(':scope > [id]')) {
    const depth = Math.max(0,Number(target.tagName[1])-2)
    const chapter = depth === 0
    const fontSize = chapter ? 11 : 10
    rows.push([{
      margin:[depth*16,chapter ? 5 : 1,0,0],
      columns:[
        {width:'auto',text:target.textContent ?? '',linkToDestination:target.id,
          fontSize,bold:chapter,color:chapter ? heading : '#585b60',wordBreak:'break-all'},
        {width:'*',table:{widths:['*'],body:[['']]},fontSize:1,layout:leader,margin:[8,fontSize,0,0]},
        {width:32,pageReference:target.id,fontSize,alignment:'right',bold:chapter,color:'#48484e'}
      ]
    }])
  }
  return {
    table:{widths:['*'],headerRows:1,keepWithHeaderRows:1,dontBreakRows:true,body:rows},
    layout:{...underline,hLineWidth:() => 0},
    margin:[0,4,0,22]
  }
}

function blocks(root:Element,headingFont:string):BlockContent[] {
  const result:BlockContent[] = []
  let inline:ContentText[] = []
  function flush() {
    if (inline.length) result.push({text:inline})
    inline = []
  }
  for (const el of root.childNodes) {
    if(isElement(el) && el.tagName==='IMG'){
      flush()
      result.push({image:el.getAttribute('src')!,fit:[420,440],margin:[0,6,0,9]})
      continue
    }
    if (el.nodeType === 3 && !el.textContent?.trim() && el.textContent?.includes('\n')) continue
    if (!isElement(el) || !/^(NAV|P|H[1-6]|UL|OL|BLOCKQUOTE|PRE|TABLE|HR)$/.test(el.tagName)) {
      inline.push(...runs(el))
      continue
    }
    flush()
    const margin:Margins = [0,0,0,9]
    switch (el.tagName) {
      case 'NAV': result.push(contents(el,headingFont)); break
      case 'P':
        if(el.classList.contains('callout-title')){
          const kind=el.parentElement?.dataset.callout??''
          const icon=el.querySelector('img')
          if(isCallout(kind))result.push({
            columns:[...(icon?[{image:icon.src,width:14}]:[]),{text:el.textContent!.trim(),bold:true,color:callouts[kind].ink}],
            columnGap:5,margin:[0,0,0,5]
          })
        } else if(el.querySelector('img'))result.push(...blocks(el,headingFont))
        else result.push({text:runs(el),preserveLeadingSpaces:true,margin})
        break
      case 'UL': case 'OL': {
        const items = Array.from(el.children, (li):ContentStack => ({stack:blocks(li,headingFont),margin:[0,0,0,3]}))
        result.push(el.tagName === 'UL' ? {ul:items,margin} : {ol:items,start:(el as HTMLOListElement).start,margin})
        break
      }
      case 'BLOCKQUOTE': {
        const stack = blocks(el,headingFont)
        const last = stack.at(-1)
        if (last && Array.isArray(last.margin) && last.margin.length === 4) last.margin[3] = 0
        const kind=el.getAttribute('data-callout')??''
        const theme=isCallout(kind)?callouts[kind]:undefined
        const cell = {stack,color:theme?'#393b3e':'#333333',fillColor:theme?.fill??'#f5f5f5'}
        const layout=theme?{...quoteLayout,vLineColor:()=>theme.ink}:quoteLayout
        result.push({table:{widths:['*'],body:[[cell]]},layout,margin})
        break
      }
      case 'PRE': {
        const code = el.textContent!.replace(/\n$/,'').replaceAll('\t','    ')
        const cell:TableCell = {
          text:codeRuns(code),fontSize:9.5,lineHeight:1.15,bold:false,italics:false,
          wordBreak:'break-all',preserveLeadingSpaces:true,fillColor:'#f5f5f5',color:'#303030'
        }
        result.push({
          table:{widths:['*'],body:[[cell]]},
          layout:{hLineWidth:() => 0,vLineWidth:() => 0,
            paddingLeft:() => 12,paddingRight:() => 12,paddingTop:() => 9,paddingBottom:() => 9},
          margin:[0,2,0,12]
        })
        break
      }
      case 'TABLE': {
        const table = el as HTMLTableElement
        const body = Array.from(table.rows,row => Array.from(row.cells,(cell):TableCell => ({
          text:runs(cell),wordBreak:'break-all',bold:cell.tagName === 'TH',fillColor:cell.tagName === 'TH' ? '#efefef' : undefined,
          alignment:(cell.style.textAlign || 'left') as Alignment
        })))
        const widths=Array.from(table.querySelectorAll(':scope > colgroup > col'),col=>(col as HTMLTableColElement).style.width)
        if (body.length) result.push({table:{headerRows:table.tHead ? 1 : 0,
          widths:widths.length===body[0].length ? widths : body[0].map(() => '*'),body},layout:tableLayout,margin})
        break
      }
      case 'HR':
        result.push({table:{widths:['*'],body:[['']]},layout:{...tableLayout,
          vLineWidth:()=>0,hLineWidth:i=>i===0 ? 1 : 0},margin})
        break
      default: {
        const level = Number(el.tagName[1])
        const label:ContentText & {id?:string} = {text:runs(el),font:headingFont,bold:true,color:heading,fontSize:[0,22,17,14,13,12,11][level]}
        if (level === 2) label.lineHeight = 1
        if (el.id) label.id = el.id
        const block:ContentTable|ContentText = level === 2
          ? {table:{widths:['*'],body:[[label]],dontBreakRows:true},layout:underline}
          : label
        result.push({...block,margin:[0,result.length ? 9 : 0,0,7],headlineLevel:level})
      }
    }
  }
  flush()
  return result
}

export async function createPDF(html:string,title:string,fonts:ExportFonts) {
  register(fonts.heading)
  register(fonts.body)
  const root = document.createElement('article')
  root.innerHTML = html
  const missing = missingCharacters(root,fonts)
  if (missing.length) {
    const list = missing.map(c=>c+' (U+'+c.codePointAt(0)!.toString(16).toUpperCase()+')').join('、')
    if (!await VleetUI.ask({title:'PDF に表示できない文字があります',action:'このまま書き出す',
      message:'次の文字は PDF に表示されません。\n'+list})) return
  }
  return pdf.createPdf({
    info:{title,author:'Vleet'}, pageSize:'A4',pageMargins:[50,48,50,52],
    defaultStyle:{font:fonts.body.name,fontSize:11,lineHeight:1.35,color:'#393b3e'},
    content:blocks(root,fonts.heading.name),
    footer:(page,total) => total > 1 ? {text:page+' / '+total,alignment:'center',font:fonts.body.name,
      fontSize:9,color:'#606060',margin:[0,14,0,0]} : null,
    pageBreakBefore:(node,following) => {
      if (!node.headlineLevel) return false
      // An underlined heading includes its own text cell in the following nodes.
      return following.getFollowingNodesOnPage().length <= (node.table ? 1 : 0) &&
        following.getNodesOnNextPage().length > 0
    }
  }).getBlob()
}
