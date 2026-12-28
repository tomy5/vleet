import {t} from '../i18n'
import {useState,useRef} from 'react'
import {OfficeSelect} from '@office/core/controls'
import {notify} from './Confirmation'

type Range={from:number,to:number,doc:typeof editor.doc}
function apply(range:Range,text:string){
  if(range.doc!==editor.doc)return void notify('文書が変更されました。もう一度選択してください。')
  editor.replace(range.from,range.to,text)
  editor.focus()
}
export function WritingTools({workspace}:{workspace:typeof import('./view').workspace}){
  const {items,selected}=workspace.useValue()
  const others=items.filter(tab=>tab!==selected)
  const compare=useRef<HTMLDialogElement>(null)
  const [pair,setPair]=useState<{left:string,right:string,id:string}>()
  const generation=useRef(0)
  const [diff,setDiff]=useState('')
  function choose(other:FileTab){
    generation.current++
    setDiff('')
    setPair({left:editor.value,right:(other.snapshot?.state.doc??other.original).toString(),id:other.id})
  }
  const link=useRef<HTMLDialogElement>(null)
  const table=useRef<HTMLDialogElement>(null)
  const range=useRef<Range|null>(null)
  const [rows,setRows]=useState<string[][]>([])
  const [row,setRow]=useState(0),[col,setCol]=useState(0)
  const [target,setTarget]=useState(''),[label,setLabel]=useState('')
  function openLink(){
    const {anchor,head}=editor.position(),doc=editor.doc
    const line=doc.lineAt(anchor)
    if(doc.lineAt(head).number!==line.number || Math.abs(head-anchor)>1024)
      return void notify('リンクにする短い文字列を選んでください。')
    const match=[...line.text.matchAll(/(?<!!)\[([^\[\]]+)\]\(([^()\n]+)\)/g)].find(m=>
      line.from+m.index<=Math.min(anchor,head) && line.from+m.index+m[0].length>=Math.max(anchor,head))
    const from=match?line.from+match.index:Math.min(anchor,head)
    range.current={from,to:match?from+match[0].length:Math.max(anchor,head),doc}
    setTarget(match?.[2]??'')
    setLabel(match?.[1]??editor.selected())
    link.current!.showModal()
  }
  function openTable(){
    const doc=editor.doc,block=editor.table()
    const line=doc.lineAt(editor.cursor())
    if(!block && line.text.trim())return void notify('空行または表にカーソルを置いてください。')
    const grid=block?doc.sliceString(block.from,block.to).split('\n').map(line=>
      line.trim().replace(/^\||\|$/g,'').split('|').map(cell=>cell.trim())):[['A','B'],['---','---'],['','']]
    if(grid.length>202 || grid[0].length>30 || grid.some(r=>r.length!==grid[0].length || r.some(c=>c.includes('\\'))) ||
       !grid[1]?.every(cell=>/^:?-+:?$/.test(cell)))return void notify('複雑な表や大きな表はソースで編集してください。')
    grid[1]=grid[1].map(cell=>cell.replace(/-+/,'---'))
    range.current={from:block?.from??line.from,to:block?.to??line.to,doc}
    setRows(grid);setRow(0);setCol(0)
    table.current!.showModal()
  }
  function move(column:boolean,delta:number,action:'add'|'delete'|'move'){
    const next=rows.map(r=>r.slice())
    const i=column?col:row
    const index=action==='add'?Math.max(column?0:1,i)+1:i+delta
    function update<T>(list:T[],empty:T){
      if(action==='add')list.splice(index,0,empty)
      else if(action==='delete')list.splice(i,1)
      else list.splice(index,0,list.splice(i,1)[0])
    }
    if(column)next.forEach((r,n)=>update(r,n===1?'---':''))
    else update(next,next[0].map(()=>''))
    setRows(next)
    if(column)setCol(Math.min(index,next[0].length-1))
    else setRow(next.length===2?0:Math.min(index,next.length-1))
  }
  return <>
    <button id="editLink" onClick={openLink}>{t('リンクを編集')}</button>
    <button id="editTable" onClick={openTable}>{t('表を編集')}</button>
    <button id="fold" onClick={()=>{if(!editor.foldSection())void notify('本文のある見出しを選択してください。')}}>{t('折りたたみ・展開')}</button>
    <button id="compare" disabled={!others.length} onClick={()=>{choose(others[0]);compare.current!.showModal()}}>{t('文書を比較')}</button>
    <dialog ref={compare} aria-label={t('文書を比較')} className="document-tool compare" onClose={()=>{setPair(undefined);setDiff('')}}>
      {pair && <>
        <div className="pair">
          <section><strong>{selected?.filename}</strong><pre dir="auto" tabIndex={0}>{pair.left}</pre></section>
          <section><OfficeSelect aria-label={t('比較対象')} value={pair.id} onChange={e=>{
            const other=others.find(item=>item.id===e.target.value)
            if(other)choose(other)
          }}>{others.map(item=><option key={item.id} value={item.id}>{item.filename}</option>)}</OfficeSelect>
          <pre dir="auto" tabIndex={0}>{pair.right}</pre></section>
        </div>
        <button onClick={async()=>{
          const version=generation.current
          const result=await VleetUI.compareText(pair.left,pair.right)
          if(compare.current?.open && generation.current===version)setDiff(result||t('差分なし'))
        }}>{t('差分を見る')}</button>
        <button onClick={()=>compare.current!.close()}>{t('閉じる')}</button>
        {diff && <pre tabIndex={0} dir="auto">{diff}</pre>}
      </>}
    </dialog>
    <dialog ref={link} className="document-tool" aria-label={t('リンクを編集')}>
      <form noValidate onSubmit={e=>{
        e.preventDefault()
        if(!label.trim() || /[\[\]\n]/.test(label)||/[<>\n]/.test(target)||!target.trim() || !markdownit().validateLink(target.trim()))
          return void notify('リンクの文字とアドレスを確認してください。')
        link.current!.close()
        apply(range.current!,'['+label+']('+target.trim().replaceAll(' ','%20')+')')
      }}>
        <input aria-label={t('表示名')} placeholder={t('表示名')} required value={label} onChange={e=>setLabel(e.target.value)}/>
        <input aria-label={t('リンク先')} placeholder={t('リンク先')} required value={target} onChange={e=>setTarget(e.target.value)}/>
        <button type="button" onClick={()=>link.current!.close()}>{t('キャンセル')}</button><button>{t('適用')}</button>
      </form>
    </dialog>
    <dialog ref={table} className="document-tool" aria-label={t('表を編集')}>
      <form noValidate onSubmit={e=>{
        e.preventDefault()
        if(rows.some(r=>r.some(cell=>cell.includes('|') || cell.endsWith('\\'))))return void notify('区切り文字を含む表はソースで編集してください。')
        table.current!.close()
        apply(range.current!,rows.map(r=>'| '+r.join(' | ')+' |').join('\n'))
      }}>
        <div className="table-editor"><table><tbody>
          {rows.map((r,i)=>i!==1 && <tr key={i}>{r.map((cell,j)=><td key={j}>
            <input value={cell} aria-label={(i||1)+' / '+(j+1)} onFocus={()=>{setRow(i);setCol(j)}}
              onChange={e=>{const next=rows.map(r=>r.slice());next[i][j]=e.target.value;setRows(next)}}/>
          </td>)}</tr>)}
        </tbody></table></div>
        {[false,true].map(column=><div key={String(column)}>
          <button type="button" disabled={column?rows[0]?.length>=30:rows.length>=202} onClick={()=>move(column,0,'add')}>{column?t('列を追加'):t('行を追加')}</button>
          <button type="button" disabled={column?rows[0]?.length===1:!row} onClick={()=>move(column,0,'delete')}>{column?t('列を削除'):t('行を削除')}</button>
          <button type="button" disabled={column?col===0:row<=2} onClick={()=>move(column,-1,'move')}>{column?'←':'↑'}</button>
          <button type="button" disabled={column?col===rows[0]?.length-1:!row||row===rows.length-1} onClick={()=>move(column,1,'move')}>{column?'→':'↓'}</button>
        </div>)}
        {rows.length>0 && <OfficeSelect aria-label={t('配置')} value={rows[1][col]} onChange={e=>{
          const next=rows.map(r=>r.slice());next[1][col]=e.target.value;setRows(next)
        }}><option value="---">{t('配置')}</option><option value=":---">{t('左')}</option><option value=":---:">{t('中央')}</option><option value="---:">{t('右')}</option></OfficeSelect>}
        <button type="button" onClick={()=>table.current!.close()}>{t('キャンセル')}</button><button>{t('適用')}</button>
      </form>
    </dialog>
  </>
}
