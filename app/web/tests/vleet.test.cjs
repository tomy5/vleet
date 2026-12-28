const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const readSite = path => fs.readFileSync(require('node:path').resolve(__dirname,'../dist',path),'utf8')
const files = {TextDecoder,VleetUI:require('@office/core/storage/browser')}
vm.runInNewContext(readSite('src/files.js'), files)

test('UTF-8 BOM と CRLF を維持して保存する', async () => {
  const raw = '\uFEFF# 本文\r\n'
  const source = new File([raw], 'test.md')
  const output = []
  const handle = {
    getFile:async () => source,
    createWritable:async () => ({
      write:async text => output.push(text),
      close:async () => output.push('closed')
    })
  }
  const original = await files.readMarkdown(source)
  await files.writeMarkdown(handle, files.serializeMarkdown('# 変更\n', original), original)
  assert.deepEqual(output,['\uFEFF# 変更\r\n','closed'])
})

test('外部で変更された文書に書き込まない', async () => {
  let touched = false
  const handle = {
    getFile:async () => new File(['変更済み'], 'test.md'),
    createWritable:async () => {touched = true}
  }
  await assert.rejects(files.writeMarkdown(handle,'編集','元の内容'), /File changed/)
  assert.equal(touched,false)
})

test('書き込み中の外部更新は確定せず一時ファイルを破棄する', async () => {
  let raw = '元の内容'
  const actions = []
  const handle = {
    getFile:async () => new File([raw], 'test.md'),
    createWritable:async () => ({
      write:async () => {raw = '外部で更新'},
      close:async () => actions.push('closed'),
      abort:async () => actions.push('aborted')
    })
  }
  await assert.rejects(files.writeMarkdown(handle,'編集','元の内容'), /File changed/)
  assert.deepEqual(actions,['aborted'])
})

test('書き込みの確定失敗を呼び出し元に伝える', async () => {
  const handle = {createWritable:async () => ({
    write:async () => {},
    close:async () => {throw Error('disk full')}
  })}
  await assert.rejects(files.writeMarkdown(handle,'新規'), /disk full/)
})

test('別フォルダの同名ファイルを区別して開ける', async () => {
  const context = {VleetUI:require('@office/core/files')}
  vm.runInNewContext(readSite('src/tree.js'), context)
  const files = ['資料/下書き/README.md','資料/README.md'].map(webkitRelativePath =>
    ({name:'README.md',webkitRelativePath}))
  const root = context.directoryFromFiles(files)
  assert.equal(root.name,'資料')
  assert.equal(root.items.get('下書き').items.get('README.md').getFile(),files[0])
  assert.equal(root.items.get('README.md').getFile(),files[1])
})

test('配布用サンプルは原文と一致し、開き直すたびに独立したファイルを返す', async () => {
  const context = {File}
  vm.runInNewContext(readSite('vendor/samples.js'),context)
  const {first,folder} = context.VleetSamples
  const items = [...folder.values()]
  assert.equal(first.name,'Markdown入門.md')
  assert.ok(items.includes(first))
  assert.deepEqual(items.map(item => item.name).sort(),fs.readdirSync('../../site/samples').filter(name => name.endsWith('.md')).sort())
  for (const item of items) {
    const file = await item.getFile()
    assert.notEqual(file,await item.getFile())
    assert.equal(file.name,item.name)
    assert.equal(await file.text(),fs.readFileSync('../../site/samples/'+item.name,'utf8'))
    assert.equal(item.createWritable,undefined)
  }
})

function appFunctions(context,...names) {
  const app = readSite('src/app.js')
  for (const name of names) {
    const start = app.search(new RegExp('^(async )?function '+name+'[(]','m'))
    assert.notEqual(start,-1,name)
    vm.runInNewContext(app.slice(start,app.indexOf('\n}',start)+2),context)
  }
}

for (const mode of ['同じファイル','別タブ','復元失敗','既存','新規','キャンセル','外部変更']) {
  test('保存先の切り詰めと外部変更の保護 '+mode, async () => {
    function handle(name,data) {
      return {
        name,data,isSameEntry:async function(other) { return other===this },
        getFile:async function() { return new File([this.data],name) },
        createWritable:async function() {
          if (mode==='復元失敗') throw Error('disk full')
          // 実際のファイルと同じく、close まで元の内容が読み取れる。
          let pending
          return {write:text=>{pending=text},close:async()=>{this.data=pending}}
        }
      }
    }
    const a = handle('a.md','元'), b = handle('b.md','別')
    const target = mode==='同じファイル' ? a : ['別タブ','復元失敗'].includes(mode) ? b : handle('c.md',mode==='新規'?'':'既存')
    const current = {filename:a.name,handle:a,raw:a.data,dirty:true}
    const ctx = {...files,DOMException,current,tabs:[current,{handle:b,raw:b.data}],saving:false,
      message:{set(){}},browserDialog:{},updateDraft(){},editor:{doc:'編集'},types:[],stats(){},tree:{clear(){}},recent(){},
      VleetUI:{...files.VleetUI,notify:text=>ctx.warning=text},window:{showSaveFilePicker:async()=>{
        if (mode==='キャンセル') throw new DOMException('','AbortError')
        target.data=''
        return target
      }}}
    appFunctions(ctx,'findOpenFile','save')
    if (mode==='外部変更') a.data='外部'
    await ctx.save(mode!=='外部変更')
    if (mode==='外部変更') assert.equal(a.data,'外部')
    else if (mode==='復元失敗') assert.match(ctx.warning,/復元できません/)
    else if (mode==='キャンセル') assert.equal(target.data,'既存')
    else if (mode==='別タブ') {
      assert.equal(b.data,'別')
      assert.equal(current.handle,a)
      assert.match(ctx.warning,/外部/)
    } else assert.equal(target.data,'編集')
  })
}

test('見出しリンクは句読点を除き、重複と旧リンクを解決し、不明なら通知する',()=>{
  const reader = {}, app = readSite('src/app.js')
  const headings = ['1. 概要','1. 概要','API_v2 - 仕様！'].map((name,from)=>({name,from}))
  const ctx = {$:()=>reader,editor:{headings,jump:from=>from},narrow:{},compact:{},Element:class {},VleetUI:{notify:text=>ctx.notice=text}}
  vm.runInNewContext(app.slice(app.indexOf('$("#reader").onclick'),app.indexOf('function togglePreview')),ctx)
  const click = href => reader.onclick({target:Object.assign(new ctx.Element(),{closest:()=>({getAttribute:()=>href})}),preventDefault(){}})
  assert.equal(click('#1-概要'),0)
  assert.equal(click(encodeURI('#1-概要-1')),1)
  assert.equal(click('#1.-概要'),0)
  assert.equal(click('#api_v2---仕様'),2)
  click('#存在しない')
  assert.match(ctx.notice,/見出し/)
})

test('混在する改行とBOMを維持する',()=>{
  const raw = '\uFEFFa\r\nb\nc\rd\n'
  assert.equal(files.serializeMarkdown('a\n変更\nc\nd\n',raw),'\uFEFFa\r\n変更\nc\rd\n')
})

test('混在改行の挿入と削除、Undo・Redo、同じ内容の行',async()=>{
  const {EditorState} = await import('@codemirror/state')
  const {history,undo,redo,isolateHistory} = await import('@codemirror/commands')
  const {trackEndings,endings} = await import('../src/endings.ts')
  const raw = 'a\r\na\nb\rc'
  let state = EditorState.create({doc:raw,extensions:[history(),trackEndings(raw)]})
  const save = () => files.serializeMarkdown(state.doc.toString(),raw,state.field(endings))
  const dispatch = tr=>state=tr.state
  dispatch(state.update({changes:{from:0,insert:'追加\n'}}))
  assert.equal(save(),'追加\r\n'+raw)
  dispatch(state.update({changes:{from:3,to:5},annotations:isolateHistory.of('full')}))
  assert.equal(save(),'追加\r\na\nb\rc')
  undo({state,dispatch})
  assert.equal(save(),'追加\r\n'+raw)
  redo({state,dispatch})
  assert.equal(save(),'追加\r\na\nb\rc')
})

test('原文を文字どおりに検索し、大小文字・絵文字・重複を区別する',async()=>{
  const {findOffsets:find} = await import('../src/documentSearch.ts')
  assert.deepEqual(find('a.b A.B aab','a.b',false),[0,4])
  assert.deepEqual(find('a.b A.B aab','a.b',true),[0])
  assert.deepEqual(find('😀***','**',true),[2])
  assert.deepEqual(find('文書','',false),[])
})
