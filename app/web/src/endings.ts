import {StateEffect,StateField} from '@codemirror/state'
import {invertedEffects} from '@codemirror/commands'

// One character per line break. CodeMirror itself normalizes every break to LF.
export const restoreEndings = StateEffect.define<string>()
export const endings = StateField.define<string>({
  create:()=>'',
  update(value,tr) {
    const saved = tr.effects.filter(effect=>effect.is(restoreEndings)).at(-1)
    if (saved) return saved.value
    if (!tr.docChanged) return value
    const doc = tr.startState.doc
    let result = '', cursor = 0
    tr.changes.iterChanges((from,to,_a,_b,inserted)=>{
      const first = doc.lineAt(from).number-1
      const last = doc.lineAt(to).number-1
      const added = inserted.lines-1
      if (last-first===added) return
      result += value.slice(cursor,first)+value.slice(first,Math.min(first+added,last))
      result += (value[0] || '\n').repeat(Math.max(0,added-(last-first)))
      cursor = last
    })
    return result + value.slice(cursor)
  }
})

export function trackEndings(raw:string) {
  if (!raw.includes('\r')) return []
  const breaks = raw.match(/\r\n?|\n/g)!
  if (breaks.every(c=>c===breaks[0])) return []
  const encoded = breaks.map(c=>c==='\r\n' ? 'B' : c).join('')
  return [
    endings.init(()=>encoded),
    invertedEffects.of(tr=>tr.docChanged && (tr.startState.doc.lines!==tr.newDoc.lines || tr.effects.some(e=>e.is(restoreEndings)))
      ? [restoreEndings.of(tr.startState.field(endings))] : [])
  ]
}
