import type {EditorState} from '@codemirror/state'
import {isolateHistory} from '@codemirror/commands'
import type {Heading} from './model.ts'
import {endings,restoreEndings} from './endings.ts'

type Level=Pick<Heading,'level'>

function sectionEnd(items:Level[],index:number) {
  let end=index+1
  while(end<items.length && items[end].level>items[index].level) end++
  return end
}

export function placement(items:Level[],source:number,target:number,after:boolean) {
  if(!items[source] || items[source].level!==items[target]?.level) return
  const end=sectionEnd(items,source)
  const dest=after?sectionEnd(items,target):target
  if(dest>=source && dest<=end) return
  return {end,dest,index:dest<source?dest:dest-(end-source)}
}

// Rotate the two ranges, leaving the separator and final newline at their
// original boundaries, including when the document has no final newline.
export function moveSection(state:EditorState,items:Heading[],source:number,target:number,after:boolean) {
  const plan=placement(items,source,target,after)
  if(!plan) return
  const {end,dest,index}=plan
  const {doc}=state
  const down=dest>source
  const from=items[down?source:dest].from
  const middle=items[down?end:source].from
  const until=items[down?dest:end]?.from??doc.length
  const a=state.sliceDoc(from,middle)
  const b=state.sliceDoc(middle,until)
  function withoutBreaks(text:string) {
    let length=text.length
    while(length && text[length-1]==='\n') length--
    return text.slice(0,length)
  }
  const left=withoutBreaks(a)
  const right=withoutBreaks(b)
  const gap=a.slice(left.length)
  const to=middle+right.length
  const insert=right+gap+left
  const anchor=down?from+right.length+gap.length:from
  const breaks=state.field(endings,false)
  const effects=[]
  if(breaks) {
    const line=(pos:number)=>doc.lineAt(pos).number-1
    const start=line(from),split=line(from+left.length),next=line(middle),last=line(to)
    effects.push(restoreEndings.of(breaks.slice(0,start)+breaks.slice(next,last)+
      breaks.slice(split,next)+breaks.slice(start,split)+breaks.slice(last)))
  }
  return {index,spec:{changes:{from,to,insert},selection:{anchor},effects,
    annotations:isolateHistory.of('full'),userEvent:'move.section',scrollIntoView:true}}
}
