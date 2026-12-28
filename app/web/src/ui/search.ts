'use strict'

function setupSearch() {
  const panel = $('#search')
  // Leave room for the first line even when the controls wrap on small screens.
  new ResizeObserver(()=>{
    if (!panel.hidden) $('#reader').style.setProperty('--search-space',panel.offsetHeight+12+'px')
  }).observe(panel)
  const query = $<HTMLInputElement>('#query')
  const replacement = () => $<HTMLInputElement>('#replacement')
  const options = VleetUI.searchOptions
  let positions:number[]|Uint32Array = []
  let lengths:Uint32Array|undefined
  let index = 0
  let timer = 0
  let worker:Worker|undefined
  let source = editor.doc
  let value = ''

  function cancel() {
    clearTimeout(timer)
    worker?.terminate()
    worker = undefined
  }
  function clear(problem:string|null=null,result='') {
    positions = []
    lengths = undefined
    VleetUI.search.set({count:0,result,problem})
    editor.highlightMatch(undefined,0)
  }
  function show() {
    const count = positions.length
    const result = count ? (index+1)+' / '+count : query.value ? '0 件' : ''
    VleetUI.search.set({count,result,problem:null})
    editor.highlightMatch(positions[index],lengths?.[index] ?? query.value.length)
  }
  function select(from:number) {
    index = Math.max(0,positions.findIndex(pos=>pos>=from))
    show()
  }
  function run(from:number,replace?:import('../documentSearch').Request['replace']) {
    cancel()
    clear(null,replace ? '置換中…' : '検索中…')
    try {
      const task = new Worker('src/searchWorker.js')
      worker = task
      function fail(problem:string) {
        if (task!==worker) return
        cancel()
        clear(problem)
      }
      timer = window.setTimeout(()=>fail('検索に時間がかかりました。条件を絞ってください。'),1500)
      task.onerror = () => fail('検索を実行できませんでした。')
      task.onmessage = ({data}:MessageEvent<import('../documentSearch').Reply>) => {
        if (task!==worker || source!==editor.doc) return
        cancel()
        if ('error' in data) return clear(data.error)
        if ('insert' in data) {
          if (replace?.value!==value) return refresh()
          editor.replace(data.from,data.to,data.insert)
          refresh(data.next)
        } else {
          positions = data.positions
          lengths = data.lengths
          select(from)
        }
      }
      task.postMessage({text:source.toString(),query:query.value,sensitive:options.get().sensitive,replace})
    } catch {
      cancel()
      clear('検索を開始できませんでした。')
    }
  }
  function refresh(from=0) {
    cancel()
    source = editor.doc
    const {regex,sensitive} = options.get()
    if (!query.value) return clear()
    if (regex) {
      clear()
      timer = window.setTimeout(()=>run(from),120)
      return
    }
    lengths = undefined
    positions = VleetUI.findOffsets(source.toString(),query.value,sensitive)
    select(from)
  }
  function move(delta:number) {
    if (source!==editor.doc) return refresh()
    if (!positions.length) return
    index = (index+delta+positions.length)%positions.length
    show()
  }
  async function replace(all:boolean) {
    if (source!==editor.doc) return refresh()
    if (!positions.length) return
    if (all) {
      const matches=positions
      if (!await VleetUI.ask({title:'すべて置換しますか？',action:'すべて置換',
        message:'この文書で一致した '+matches.length+' 件を置換します。1回の「元に戻す」で取り消せます。'})) return
      if (source!==editor.doc || matches!==positions) return
    }
    if (options.get().regex) return run(0,{index:all?'all':index,value})
    const from = positions[index]
    if (all) {
      if (positions.length*(value.length-query.value.length)>16_000_000) {
        await VleetUI.notify('置換結果が大きすぎます。条件を絞ってください。','置換できません')
        return
      }
      const parts = []
      let start = 0
      const text = source.toString()
      for (const pos of positions) {
        parts.push(text.slice(start,pos),value)
        start = pos+query.value.length
      }
      parts.push(text.slice(start))
      editor.replace(0,source.length,parts.join(''))
    } else editor.replace(from,from+query.value.length,value)
    refresh(all ? 0 : from+value.length)
  }
  function close() {
    if (panel.hidden) return
    cancel()
    VleetUI.searchOpen.set(false)
    clear()
    editor.measure()
  }
  function toggle(key:'sensitive'|'regex'|'expanded') {
    const before = options.get()
    options.set({...before,[key]:!before[key]})
    if (key!=='expanded') refresh()
    if (key==='expanded' && !before.expanded) {
      replacement().value = value
      replacement().focus()
    } else query.focus()
  }
  function open() {
    if (panel.hidden) {
      const selected = editor.selected()
      if (selected && !selected.includes('\n')) query.value = selected
      options.set({...options.get(),expanded:false})
      VleetUI.searchOpen.set(true)
      refresh(editor.cursor())
    }
    query.focus()
    query.select()
  }
  function key(event:KeyboardEvent) {
    if (event.key!=='Enter' || event.isComposing || event.keyCode===229) return
    event.preventDefault()
    if (event.target===query) move(event.shiftKey ? -1 : 1)
    else replace(event.metaKey || event.ctrlKey)
  }
  function finish() {
    const pos = source===editor.doc ? positions[index] : undefined
    close()
    editor.focus()
    if (pos!==undefined) editor.jump(pos)
  }
  return {close,open,refresh,replace,key,move,finish,toggle,
    editReplacement(text:string) {
      value = text
      if (worker) refresh()
    },
    changed() {
      if (panel.hidden) return
      cancel()
      positions = []
      VleetUI.search.set({count:0,result:'',problem:null})
      timer = window.setTimeout(()=>refresh(editor.cursor()),150)
    }
  }
}
