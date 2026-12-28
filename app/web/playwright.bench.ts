import config from './playwright.config'
export default {...config,testDir:'benchmarks',timeout:180000,workers:1,outputDir:'test-results/bench'}
