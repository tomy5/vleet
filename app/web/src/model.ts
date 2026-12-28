import type {Range} from '@codemirror/state'
import type {Decoration} from '@codemirror/view'

export interface MarkdownBlock {
  from: number
  to: number
  type: string
  callout?: import('./callouts.ts').Callout
  stylable: boolean
  html?: string
  references?: Record<string,{href:string,title:string}>
  heading?: string | false
  fence?: boolean
  marks?: Range<Decoration>[]
}

export interface Heading {
  name: string
  from: number
  level: number
}
