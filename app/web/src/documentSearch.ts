import {expandReplacement,hasNestedRepeat,MAX_QUERY_LENGTH,searchPattern} from '@office/search/pattern'

export type Request = {
  text:string
  query:string
  sensitive:boolean
  literal?:boolean
  limit?:number
  replace?:{index:number|'all', value:string}
}

export type Reply =
  | {error:string}
  | {positions:Uint32Array,lengths:Uint32Array}
  | {from:number,to:number,insert:string,next:number}

export function findOffsets(text:string,query:string,sensitive:boolean) {
  const positions:number[] = []
  if (!query) return positions
  const pattern = searchPattern(query,false,sensitive)
  for (const match of text.matchAll(pattern)) positions.push(match.index)
  return positions
}

// Only the worker runs user-supplied patterns. Keep the indices in UTF-16,
// the same units as CodeMirror, including across line breaks.
export function runRegex({text,query,sensitive,replace,limit,literal}:Request):Reply {
  if (!query || query.length>MAX_QUERY_LENGTH) return {error:'正規表現は1〜1,000文字で入力してください。'}
  if (!literal && hasNestedRepeat(query)) return {error:'繰り返しが入れ子になっています。式を短くしてください。'}
  let pattern:RegExp
  try { pattern = searchPattern(query,!literal,sensitive) }
  catch { return {error:'正規表現が正しくありません。括弧や記号を確認してください。'} }
  const positions:number[] = [], lengths:number[] = []
  let index = 0, last = 0, output = ''
  for (const match of text.matchAll(pattern)) {
    const from = match.index, to = from+match[0].length
    if (!replace) {
      positions.push(from)
      lengths.push(to-from)
      if(limit && positions.length>=limit)break
      continue
    }
    if (replace.index!=='all' && index++!==replace.index) continue
    const insert = expandReplacement(replace.value,text,match)
    if (replace.index!=='all') {
      // Skip the original code point after a zero-width insertion.
      const advance = from===to ? ((text.codePointAt(to) ?? 0)>0xffff ? 2 : 1) : 0
      return {from,to,insert,next:from+insert.length+advance}
    }
    output += text.slice(last,from)+insert
    if (output.length>text.length+16_000_000) return {error:'置換結果が大きすぎます。条件を絞ってください。'}
    last = to
  }
  if (replace) {
    if (replace.index!=='all') return {error:'置換する位置を確認できませんでした。'}
    return {from:0,to:text.length,insert:output+text.slice(last),next:0}
  }
  return {positions:Uint32Array.from(positions),lengths:Uint32Array.from(lengths)}
}
