import {useSyncExternalStore} from 'react'
import {flushSync} from 'react-dom'

// Editor and native shortcut handlers can read the new controls immediately
// after a command (for example to focus or scroll the newly selected tab).
export function channel<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  const subscribe = (notify: () => void) => {
    listeners.add(notify)
    return () => {
      listeners.delete(notify)
    }
  }
  const get = () => value
  return {
    get,
    useValue: () => useSyncExternalStore(subscribe, get, get),
    set(next: T) {
      if (Object.is(value, next)) return
      value = next
      flushSync(() => listeners.forEach((notify) => notify()))
    }
  }
}
