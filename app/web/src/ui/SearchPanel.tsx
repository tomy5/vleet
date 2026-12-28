import {SearchBar} from '@office/search/SearchBar'

interface SearchProps {
  open:boolean
  count:number
  result:string
  problem:string|null
  sensitive:boolean
  regex:boolean
  expanded:boolean
}

export function SearchPanel({open,count,result,problem,sensitive,regex,expanded}:SearchProps) {
  const mac = typeof navigator!=='undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
  const toggleLabel = expanded ? '置換の欄を閉じる' : '置換の欄を開く'
  const key = (e:React.KeyboardEvent<HTMLInputElement>)=>searchPanel.key(e.nativeEvent)
  return <SearchBar
    id="search" hidden={!open} region="検索と置換"
    expanded={expanded} toggleLabel={toggleLabel} toggleTitle={toggleLabel+(mac?'（⌘⌥F）':'（Ctrl+H）')}
    onToggle={()=>searchPanel.toggle('expanded')}
    query={<input id="query" type="text" placeholder="検索" aria-label="探す文字" spellCheck={false}
      autoComplete="off" onInput={()=>searchPanel.refresh()} onKeyDown={key}
      title={regex?'正規表現で検索します。例：第(\\d+)章':'文書の原文を検索します'}/>}
    options={<button id="caseSensitive" className={'find-option'+(sensitive?' on':'')}
      aria-pressed={sensitive} aria-label="大文字・小文字を区別" title="大文字・小文字を区別"
      onClick={()=>searchPanel.toggle('sensitive')}>Aa</button>}
    regex={regex} regexLabel="正規表現を使う" onRegex={()=>searchPanel.toggle('regex')}
    count={result} hasMatches={count>0}
    previous="前を検索" previousTitle="前を検索（Shift+Enter）"
    next="次を検索" nextTitle="次を検索（Enter）"
    close="検索を閉じる" closeTitle="閉じる（Esc）"
    onStep={delta=>searchPanel.move(delta)} onClose={()=>searchPanel.finish()}
    replacement={<input id="replacement" type="text" placeholder="置換" aria-label="置換後の文字" spellCheck={false}
      autoComplete="off" title={regex?'$1 で括弧内の文字、\\n で改行を挿入できます':undefined}
      onInput={e=>searchPanel.editReplacement(e.currentTarget.value)} onKeyDown={key}/>}
    actions={<>
      <button className="find-text-button" id="replaceOne" disabled={!count} title="置換（Enter）"
        onClick={()=>searchPanel.replace(false)}>置換</button>
      <button className="find-text-button" id="replaceAll" disabled={!count} title={mac?'すべて置換（⌘Enter）':'すべて置換（Ctrl+Enter）'}
        onClick={()=>searchPanel.replace(true)}>すべて置換</button>
    </>}
    problem={problem}
  />
}
