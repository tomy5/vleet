import * as React from 'react'
import {glyphs} from '@office/icons/common'

export function Icons(): React.ReactElement {
  return (
    <svg style={{display: 'none'}} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <g id="clock">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l4 2" />
        </g>
        <path id="panel" d="M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 4v16" />
        <g id="file">{glyphs.file}</g>
        <g id="eye">
          <path d="M2 12Q12-4 22 12Q12 28 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </g>
        <path id="code" d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16" />
        <g id="moon">{glyphs.moon}</g>
        <g id="sun">{glyphs.sun}</g>
        <g id="folder">{glyphs.folder}</g>
        <path id="list" d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5" />
        <path id="upload" d="M12 16V3M7 8l5-5 5 5M3 14v6h18v-6" />
        <g id="lock">{glyphs.lock}</g>
        <g id="saveIcon">{glyphs.saveIcon}</g>
        <path id="book" d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" />
        <g id="plus">{glyphs.plus}</g>
        <g id="down">{glyphs.down}</g>
      </defs>
    </svg>
  )
}
