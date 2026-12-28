import {buildServiceWorker} from '@office/core/pwa-worker'
import {copyFileSync,cpSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {join,relative} from 'node:path'
import {Resvg} from '@resvg/resvg-js'
import {build} from 'esbuild'
import {copyFonts,embedStartFonts} from './copy-fonts.ts'
import {buildExports} from './build-exports.ts'

function icons(dir:string) {
  mkdirSync(dir,{recursive:true})
  const source = readFileSync('../../site/images/icon.svg','utf8')
  function render(svg:string,size:number) {
    return new Resvg(svg,{fitTo:{mode:'width',value:size}}).render().asPng()
  }
  for (const size of [32,128,180,192,512]) writeFileSync(join(dir,size+'.png'),render(source,size))
  const maskable = source.replace('rx="29"','rx="0"').replace('<path','<g transform="translate(16 16) scale(.75)"><path').replace('</svg>','</g></svg>')
  writeFileSync(join(dir,'maskable.png'),render(maskable,512))
}

// Generate the cache list from the completed site, including lazy converters and fonts.
function serviceWorker(dir:string) {
  const files = readdirSync(dir,{recursive:true,withFileTypes:true})
    .filter(file => file.isFile())
    .map(file => relative(dir,join(file.parentPath,file.name)).replaceAll('\\','/')).sort()
  const {source,version} = buildServiceWorker('pwa/sw.js',files,file => readFileSync(join(dir,file)))
  writeFileSync(join(dir,'sw.js'),source)
  console.log('Vleet Web / PWA',version,files.length,'files')
}

async function buildSite(dir:string) {
  cpSync('public',dir,{recursive:true,filter:file => !file.endsWith('.DS_Store')})
  copyFileSync('pwa/manifest.webmanifest',join(dir,'manifest.webmanifest'))
  icons(join(dir,'assets/icons'))
  cpSync('../../site/handbook',join(dir,'docs'),{recursive:true,filter:file => !file.endsWith('.DS_Store')})
  copyFileSync('../../site/images/editor.jpg',join(dir,'docs/editor.jpg'))
  const vendor = join(dir,'vendor')
  copyFileSync('node_modules/markdown-it/dist/browser/markdown-it.umd.min.js',join(vendor,'markdown-it.umd.min.js'))
  copyFileSync('node_modules/markdown-it/LICENSE',join(vendor,'LICENSE'))
  copyFonts(vendor)
  copyFileSync('./packages/search/search.css',join(dir,'src/search.css'))
  copyFileSync('./packages/office/controls.css',join(dir,'src/controls.css'))
  await embedStartFonts(dir)
  await Promise.all([
    build({entryPoints:['src/searchWorker.ts'],bundle:true,outfile:join(dir,'src/searchWorker.js'),charset:'utf8'}),
    build({entryPoints:['src/ui/view.tsx'],bundle:true,alias:{react:join(process.cwd(),'node_modules/react')},globalName:'VleetUI',minify:true,
      outfile:join(dir,'src/view.js'),charset:'utf8'}),
    build({entryPoints:['src/ui/*.ts'],outdir:join(dir,'src'),charset:'utf8'}),
    build({entryPoints:['pwa/client.ts'],bundle:true,outfile:join(dir,'src/pwa.js'),charset:'utf8'}),
    build({entryPoints:['src/samples.ts'],bundle:true,loader:{'.md':'text'},globalName:'VleetSamples',outfile:join(vendor,'samples.js')}),
    build({entryPoints:['src/editor.ts'],bundle:true,minify:true,outfile:join(vendor,'editor.min.js')}),
    buildExports(vendor)
  ])
  const notices = readdirSync(vendor).filter(file =>
    file === 'LICENSE' || file === 'THIRD-PARTY.txt' || /-LICENSES?\.txt$/.test(file)
  ).sort().map(file => {
    const label = file === 'LICENSE' ? 'markdown-it' : file
    return label+'\n\n'+readFileSync(join(vendor,file),'utf8').trim()
  })
  writeFileSync(join(dir,'licenses.txt'),[
    readFileSync('../../NOTICE','utf8').trim(),
    readFileSync('../../LICENSE','utf8').trim(),
    ...notices
  ].join('\n\n\n')+'\n')
  serviceWorker(dir)
}

const staging = mkdtempSync('dist-stage-')
try {
  await buildSite(staging)
  rmSync('dist',{recursive:true,force:true})
  renameSync(staging,'dist')
} finally {
  rmSync(staging,{recursive:true,force:true})
}
