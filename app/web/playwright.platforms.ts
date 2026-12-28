import config from './playwright.config'
import {devices,defineConfig} from '@playwright/test'
export default defineConfig({...config,
  testMatch:'**/platform.spec.ts',
  webServer:{...config.webServer!,command:(process.platform==='win32'?'python':'python3')+' -m http.server 48794 --bind 127.0.0.1',url:'http://127.0.0.1:48794/dist/'},
  use:{...config.use,baseURL:'http://127.0.0.1:48794'},
  outputDir:'test-results/platforms',
  projects:[
    ...(process.env.BRANDED ? ["chrome","msedge"].map(channel=>({name:channel,use:{browserName:"chromium" as const,channel}})) : []),
    {name:'Firefox',use:{browserName:'firefox'}},
    {name:'WebKit',use:{browserName:'webkit'}},
    {name:'touch',use:{...devices['iPad (gen 7)'],browserName:'webkit'}},
  ],
})
