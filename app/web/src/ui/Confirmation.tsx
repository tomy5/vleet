import {t,label} from '../i18n'
import {Confirmation as OfficeConfirmation} from '@office/core/controls'
import {channel} from './channel'

type Question = {
  title:string
  message:string
  diff?:string
  action:string
  cancel?:string
  danger?:boolean
}
type Request = Question & {notice?:boolean, resolve:(accepted:boolean)=>void}
const pending = channel<Request | null>(null)
const notices:Request[] = []

export function notify(message:string,title=t('お知らせ')):Promise<void> {
  return new Promise(done=>{
    const request={title,message,action:t('閉じる'),notice:true,resolve:()=>done()}
    if (pending.get()) notices.push(request)
    else pending.set(request)
  })
}

export function ask(question:Question):Promise<boolean> {
  // A second operation cannot inherit an answer meant for the first.
  if (pending.get()) return Promise.resolve(false)
  return new Promise(resolve => pending.set({...question,resolve}))
}

export function Confirmation() {
  const question = pending.useValue()
  if (!question) return null

  function finish(accepted:boolean) {
    if (!question || pending.get()!==question) return
    pending.set(notices.shift() ?? null)
    question.resolve(accepted)
  }
  return (
    <OfficeConfirmation title={label(question.title)} message={<>{label(question.message)}{question.diff &&
        <details><summary>{t('差分を見る（− 編集中、＋ 最新版）')}</summary><pre dir="auto">{question.diff}</pre></details>}</>} action={label(question.action)}
      cancel={question.notice ? undefined : label(question.cancel ?? t('キャンセル'))} danger={question.danger}
      onAnswer={finish} />
  )
}
