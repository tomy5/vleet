import {t} from '../i18n'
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
  const toggleLabel = expanded ? t('置換の欄を閉じる') : t('置換の欄を開く')
  const key = (e:React.KeyboardEvent<HTMLInputElement>)=>searchPanel.key(e.nativeEvent)
  return <SearchBar
    id="search" hidden={!open} region={t('検索と置換')}
    expanded={expanded} toggleLabel={toggleLabel} toggleTitle={toggleLabel+(mac?'（⌘⌥F）':'（Ctrl+H）')}
    onToggle={()=>searchPanel.toggle('expanded')}
    query={<input id="query" type="text" placeholder={t('検索')} aria-label={t('探す文字')} spellCheck={false}
      autoComplete="off" onInput={()=>searchPanel.refresh()} onKeyDown={key}
      data-hint={regex?'正規表現で検索します。例：第(\\d+)章':t('文書の原文を検索します')}/>}
    options={<button id="caseSensitive" className={'find-option'+(sensitive?' on':'')}
      aria-pressed={sensitive} aria-label={t('大文字・小文字を区別')} data-hint={t('大文字・小文字を区別')}
      onClick={()=>searchPanel.toggle('sensitive')}>Aa</button>}
    regex={regex} regexLabel={t('正規表現を使う')} onRegex={()=>searchPanel.toggle('regex')}
    count={result} hasMatches={count>0}
    previous={t('前を検索')} previousTitle={t('前を検索')+'（Shift+Enter）'}
    next={t('次を検索')} nextTitle={t('次を検索')+'（Enter）'}
    close={t('検索を閉じる')} closeTitle={t('閉じる')+'（Esc）'}
    onStep={delta=>searchPanel.move(delta)} onClose={()=>searchPanel.finish()}
    replacement={<input id="replacement" type="text" placeholder={t('置換')} aria-label={t('置換後の文字')} spellCheck={false}
      autoComplete="off" data-hint={regex?'$1 で括弧内の文字、\\n で改行を挿入できます':undefined}
      onInput={e=>searchPanel.editReplacement(e.currentTarget.value)} onKeyDown={key}/>}
    actions={<>
      <button className="find-text-button" id="replaceOne" disabled={!count} data-hint={t('置換')+'（Enter）'}
        onClick={()=>searchPanel.replace(false)}>{t('置換')}</button>
      <button className="find-text-button" id="replaceAll" disabled={!count} data-hint={t('すべて置換')+(mac?'（⌘Enter）':'（Ctrl+Enter）')}
        onClick={()=>searchPanel.replace(true)}>{t('すべて置換')}</button>
    </>}
    problem={problem}
  />
}
