import {callouts,isCallout} from './callouts.ts'
import {Document, Packer, Paragraph, InternalHyperlink, PageReference, TextRun, Tab, TabStopType, TabStopPosition, LeaderType} from 'docx'
import {estimatePageNumbersWith} from 'docx/layout'
import {htmlToContent, htmlToRuns} from 'docx/html'

const baseStyles = `
  h1,h2,h3,h4,h5,h6 {color:#27292c;font-weight:bold}
  h1 {font-size:22pt}
  a {color:#41648b}
  h2 {font-size:17pt;line-height:1;border-bottom:0.625pt solid #d5d5d5;padding-bottom:0;margin:9pt 0 7pt}
  h3 {font-size:14pt}
  code {font-family:Consolas;font-size:10pt;background-color:#f3f3f3}
  th,td {border:1px solid #d5d5d5;padding:5pt}
  th {background-color:#efefef;font-weight:bold}
  table {width:100%}
  table:not(.quote):not(.code-block) {table-layout:fixed}
  tr.short-code {break-inside:avoid}
  td.code-body {border:none;background-color:#f5f5f5;padding:9pt 12pt}
  pre {
    font-family:"JetBrains Mono";font-size:9.5pt;line-height:1.38;
    color:#303030;white-space:pre-wrap;margin:0
  }
  td.quote-body {
    border:none;border-left:3pt solid #757575;
    background-color:#f5f5f5;color:#333333;padding:8pt 12pt
  }
`

// Only exportHtml generates nav entries. Their labels are escaped plain text.
function contents(nav:string,heading:string) {
  const entries = [...nav.matchAll(/<p data-depth="(\d+)"><a href="#(VleetSection\d+)">([\s\S]*?)<\/a><\/p>/g)]
  const title = new Paragraph({
    keepNext:true,spacing:{before:80,after:80},
    children:[new TextRun({text:'目次',font:heading,size:28,bold:true,color:'27292C'})]
  })
  const rows = entries.map(([,level,anchor,label],index) => {
    const depth = Number(level)
    const chapter = depth === 0
    const style = chapter ? 'font-size:11pt;font-weight:bold;color:#27292c' : 'font-size:10pt;color:#585b60'
    return new Paragraph({
      keepLines:true,
      indent:{left:depth*320},
      spacing:{before:chapter ? 100 : 20,after:index === entries.length-1 ? 440 : 0,line:250},
      tabStops:[{type:TabStopType.RIGHT,position:TabStopPosition.MAX,leader:LeaderType.DOT}],
      children:[
        new InternalHyperlink({anchor,children:htmlToRuns('<span style="'+style+'">'+label+'</span>')}),
        new TextRun({children:['\u2002',new Tab(),'\u2002'],color:'B2B2B7',size:20}),
        new PageReference(anchor,{hyperlink:true})
      ]
    })
  })
  return [title,...rows]
}

// The browser version of docx accepts Uint8Array for embedded TrueType faces.
function decode(data:string) {
  return Uint8Array.from(atob(data),c => c.charCodeAt(0)) as Buffer
}
export function createWord(html:string,title:string,fonts?:ExportFonts) {
  const heading = fonts?.heading.name ?? 'Zen Kaku Gothic New'
  const body = fonts?.body.name ?? 'Zen Kaku Gothic New'
  const stylesheet = baseStyles+'h1,h2,h3,h4,h5,h6 {font-family:"'+heading+'"}'
  const embedded = fonts ? [...new Set([fonts.heading,fonts.body])].map(face => ({
    name:face.name,data:decode(face.normal),bold:decode(face.bold)
  })) : []
  const headingStyle = {run:{font:heading}}

  // A single Word cell keeps the left border continuous across paragraphs.
  // markdown-it escapes raw HTML, so these tags only come from Markdown quotes.
  // docx/html accepts pixel widths for colgroup. A4 minus the two 1-inch margins.
  const content = html.replace(/<col style="width:([\d.]+)%">/g,(_,percent)=>
    '<col width="'+(Number(percent)/100*(210/25.4-2)*96)+'">')
    .replace(/<blockquote(?: data-callout="([A-Z]+)"(?: style="[^"]*")?)?>/g,(_,kind:string)=>{
    const theme=isCallout(kind)?callouts[kind]:undefined
    const style=theme?' style="border-left:3pt solid '+theme.ink+';background-color:'+theme.fill+';color:#393b3e"':''
    return '<table class="quote"><tr><td class="quote-body"'+style+'>'
  })
    .replaceAll('</blockquote>','</td></tr></table>')
    .replace(/<pre><code\b[^>]*>([\s\S]*?)<\/code><\/pre>/g,(_,code) => {
      // Keep the escaped text, without the browser's highlighting spans.
      const text = code.replace(/<\/?span\b[^>]*>/g,'').replace(/\n$/,'').replaceAll('\t','    ')
      // Keep short examples together, but let large blocks span pages.
      const row = text.split('\n').length <= 12 && text.length <= 900 ? '<tr class="short-code">' : '<tr>'
      return '<table class="code-block">'+row+'<td class="code-body"><pre>'+text+'</pre></td></tr></table>'
    })
  // Convert all links and headings together so docx/html creates the target bookmarks.
  const children = [...htmlToContent(content,{stylesheet})]
  const nav = content.match(/<nav>[\s\S]*?<\/nav>/)?.[0]
  if (nav) {
    const first = htmlToContent(content.slice(0,content.indexOf(nav)),{stylesheet}).length
    const rows = contents(nav,heading)
    children.splice(first,rows.length,...rows)
  }
  const doc = new Document({
    creator:'Vleet', title,
    // Cache values for viewers that don't recalculate fields. Word can repaginate on open.
    pageNumbers:nav ? estimatePageNumbersWith({guess:true}) : undefined,
    features:{updateFields:!!nav},
    fonts:html.includes('<pre>') && typeof WORD_MONO !== 'undefined'
      ? [...embedded,{name:'JetBrains Mono',data:decode(WORD_MONO)}] : embedded,
    styles:{default:{
      heading1:headingStyle,heading2:headingStyle,heading3:headingStyle,
      heading4:headingStyle,heading5:headingStyle,heading6:headingStyle,
      document:{
        run:{font:body,size:22,color:'393B3E'},
        paragraph:{spacing:{line:340,after:120}}
      }
    }},
    sections:[{children:children.length ? children : [new Paragraph('')]}]
  })
  return Packer.toBlob(doc)
}
