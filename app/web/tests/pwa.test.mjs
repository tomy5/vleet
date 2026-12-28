import {brandSvg} from '@office/branding/generate'
import {buildServiceWorker} from '@office/core/pwa-worker'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {registerHooks} from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

// 本番ビルドの alias と同様、共通部品と描画側で React の実体を揃える。
const react = import.meta.resolve('react')
const hook = registerHooks({
  resolve(specifier,context,next) {
    return specifier === 'react' ? {url:react,shortCircuit:true} : next(specifier,context)
  }
})
const {App} = await import('../src/ui/view.tsx')
hook.deregister()

const source = path => readFileSync(new URL('../pwa/'+path,import.meta.url),'utf8')
const scope = 'https://example.test/vleet/'
const manifest = JSON.parse(source('manifest.webmanifest'))

test('PWAは公開先を基準に単独起動し、Markdownを開く',() => {
  for (const url of [manifest.id,manifest.scope,manifest.start_url,manifest.file_handlers[0].action]) {
    assert.equal(new URL(url,scope).href,scope)
  }
  assert.equal(manifest.display,'standalone')
  assert.ok(manifest.file_handlers[0].accept['text/markdown'].includes('.md'))
  for (const size of ['192x192','512x512']) assert.ok(manifest.icons.some(icon => icon.sizes === size))
})

test('オフライン用の保存と更新をVleetの配布ファイルに限定する',async () => {
  const listeners = {}
  const deleted = []
  const cached = new Set()
  const prefix = 'vleet:'+scope+':'
  const files = ['index.html','src/app.js','vendor/pdf.min.js','vendor/word.min.js']
  const {source:worker,version} = buildServiceWorker('pwa/sw.js',files)
  let claimed = false
  const caches = {
    open:async name => {
      assert.equal(name,prefix+version)
      return {addAll:async requests => requests.forEach(req => cached.add(req.url))}
    },
    keys:async () => [prefix+version,prefix+'old','vleet:https://example.test/other/:old','bluut'],
    delete:async name => deleted.push(name),
    match:async (key,opt) => opt.cacheName === prefix+version && cached.has(key) ? key : undefined
  }
  const self = {
    registration:{scope},clients:{claim:async () => {claimed = true}},
    addEventListener:(type,fn) => {listeners[type] = fn}
  }
  runInNewContext(worker,{self,caches,URL,Request})
  function send(type,request) {
    let result
    const accept = promise => { result = promise }
    listeners[type]({request,waitUntil:accept,respondWith:accept})
    return result
  }
  await send('install')
  assert.deepEqual([...cached],files.map(file => scope+file))
  await send('activate')
  assert.ok(claimed)
  assert.deepEqual(deleted,[prefix+'old'])
  assert.equal(await send('fetch',new Request(scope+'?from=app')),scope+'index.html')
  for (const file of files) assert.equal(await send('fetch',new Request(scope+file)),scope+file)
  for (const url of [scope+'note.md','https://example.test/other/index.html','https://other.test/vleet/index.html']) {
    assert.equal(send('fetch',new Request(url)),undefined)
  }
  assert.equal(send('fetch',new Request(scope,{method:'POST'})),undefined)
})

test('Web版とPWAが同じページと配布ファイルを使う',() => {
  const read = path => readFileSync(new URL('../dist/'+path,import.meta.url),'utf8')
  const html = read('index.html')
  assert.match(html,/<link rel="manifest" href="manifest.webmanifest">/)
  assert.deepEqual(JSON.parse(read('manifest.webmanifest')),manifest)
  const resources = [...html.matchAll(/(?:href|src)="([^"#]+)"/g)].map(match => match[1])
  const worker = read('sw.js')
  const listeners = {}
  const self = {registration:{scope},addEventListener:(type,fn) => {listeners[type] = fn}}
  let pending
  const cached = new Set()
  const caches = {open:async () => ({addAll:async requests => requests.forEach(req => cached.add(req.url))})}
  runInNewContext(worker,{self,URL,Request,caches})
  listeners.install({waitUntil:promise => {pending = promise}})
  return pending.then(() => {
    for (const file of ['index.html','licenses.txt','src/pwa.js','src/git.js','src/searchWorker.js','src/search.css','vendor/pdf.min.js','vendor/word.min.js',...resources,...manifest.icons.map(icon => icon.src)]) {
      assert.ok(cached.has(scope+file),file)
    }
    for (const url of cached) assert.ok(readFileSync(new URL('../dist/'+url.slice(scope.length),import.meta.url)).length)
    assert.ok(!cached.has(scope+'manifest.json') && !cached.has(scope+'src/background.js'))
  })
})

test('ハンドブックの目次・画像・書体はオフラインでも参照できる',()=>{
  const read = path => readFileSync(new URL('../dist/'+path,import.meta.url),'utf8')
  const page = 'docs/index.html'
  const html = read(page)
  const markup = renderToStaticMarkup(createElement(App))
  assert.equal(markup.match(/href="docs\/index.html" target="_blank"/g)?.length,2)
  assert.match(read('index.html'),/src="src\/view.js"/)
  assert.ok(read('sw.js').includes('src/view.js'))
  const worker = read('sw.js')
  assert.ok(worker.includes(page))
  for (const [,href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (href.startsWith('#')) assert.ok(html.includes('id="'+href.slice(1)+'"'),href)
    else if (href!=='../') assert.ok(worker.includes(new URL(href,scope+page).href.slice(scope.length)),href)
  }
  for (const [,url] of read('docs/handbook.css').matchAll(/url\(([^)]+)\)/g)) {
    assert.ok(worker.includes(new URL(url,scope+page).href.slice(scope.length)),url)
  }
})

test('設定から本体、ライブラリ、同梱書体のライセンス全文を開ける',()=>{
  assert.match(renderToStaticMarkup(createElement(App)),/href="licenses\.txt"/)
  const text = readFileSync('dist/licenses.txt','utf8')
  const files = ['../../LICENSE','../../NOTICE','node_modules/markdown-it/LICENSE']
  for (const file of ['GIT-LICENSES','EDITOR-LICENSES','PDF-LICENSES','REACT-LICENSES','WORD-LICENSES','THIRD-PARTY']) {
    files.push('public/vendor/'+file+'.txt')
  }
  for (const font of ['outfit','inter','jetbrains-mono','noto-sans-jp','zen-old-mincho','zen-kaku-gothic-new']) {
    files.push('dist/vendor/'+font+'-LICENSE.txt')
  }
  for (const file of files) assert.ok(text.includes(readFileSync(file,'utf8').trim()),file)
})

test('同じファイル名でも配布内容が変わればキャッシュを更新する',()=>{
  const version = data => buildServiceWorker('pwa/sw.js',Object.keys(data),name => data[name]).version
  const first = {'index.html':'a','src/app.js':'bc'}
  assert.equal(version(first),version({...first}))
  assert.notEqual(version(first),version({'index.html':'ab','src/app.js':'c'}))
})

test('Vleet の紹介用 SVG と配信用 PNG はブランド原本と各用途に対応する', () => {
  assert.equal(readFileSync('../../site/images/icon.svg','utf8'),brandSvg('vleet'))
  for (const name of [32,128,180,192,512,'maskable']) {
    const png = readFileSync('dist/assets/icons/'+name+'.png')
    const size = name === 'maskable' ? 512 : name
    assert.equal(png.readUInt32BE(16),size)
    assert.equal(png.readUInt32BE(20),size)
  }
  assert.notDeepEqual(readFileSync('dist/assets/icons/maskable.png'),readFileSync('dist/assets/icons/512.png'))
})

test('新版の取得が途中で失敗しても旧キャッシュを削除しない',async()=>{
  const listeners={}
  let deleted=false
  const self={registration:{scope},addEventListener:(type,fn)=>listeners[type]=fn}
  const caches={open:async()=>({addAll:async()=>{throw Error('offline')}}),delete:()=>{deleted=true}}
  const {source}=buildServiceWorker('pwa/sw.js',['index.html'])
  runInNewContext(source,{self,caches,URL,Request})
  let install
  listeners.install({waitUntil:promise=>install=promise})
  await assert.rejects(install,/offline/)
  assert.equal(deleted,false)
})
