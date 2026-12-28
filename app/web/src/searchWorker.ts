import {runRegex,type Request} from './documentSearch'

self.onmessage = (event:MessageEvent<Request>) => {
  const result = runRegex(event.data)
  self.postMessage(result,{transfer:'positions' in result ? [result.positions.buffer,result.lengths.buffer] : []})
}
