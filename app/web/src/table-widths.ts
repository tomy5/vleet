import type {MarkdownIt} from 'markdown-it'

// Approximate em widths without measuring DOM. Bound the influence of long values.
export function measureCell(widths:number[],column:number,text:string){
  let width=0
  for(const char of text.trim()){
    width+=char.charCodeAt(0)<128?0.6:1
    if(width>=24)break
  }
  widths[column]=Math.max(widths[column]??4,Math.min(width,24))
}

export function percentages(widths:number[]){
  const total=widths.reduce((sum,width)=>sum+width,0)
  return widths.map(width=>(100*width/total).toFixed(5)+'%')
}

// Carry the same proportions through print and both export formats.
export function installTableWidths(md:MarkdownIt){
  md.renderer.rules.table_open=(tokens,index)=>{
    const widths:number[]=[]
    let column=0
    for(let i=index+1;i<tokens.length && tokens[i].type!=='table_close';i++){
      const token=tokens[i]
      if(token.type==='tr_open')column=0
      if(token.type==='inline')measureCell(widths,column++,token.content)
    }
    return '<table><colgroup>'+percentages(widths).map(width=>'<col style="width:'+width+'">').join('')+'</colgroup>\n'
  }
}
