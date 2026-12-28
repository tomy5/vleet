import {defineConfig} from '@playwright/test'

const baseURL='http://127.0.0.1:48793'
export default defineConfig({
  testDir:'e2e',workers:2,timeout:90000,forbidOnly:!!process.env.CI,
  outputDir:'test-results',use:{baseURL,locale:'ja-JP',trace:'retain-on-failure'},
  webServer:{stderr:'ignore',command:'python3 -m http.server 48793 --bind 127.0.0.1',url:baseURL+'/dist/',reuseExistingServer:false},
})
