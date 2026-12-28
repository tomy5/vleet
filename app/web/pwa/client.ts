import {onLaunchFiles,registerWebApp} from '@office/core/pwa'

declare global {
  interface InstallPrompt extends Event {
    prompt():Promise<unknown>
  }
}

function setupWebApp() {
  window.addEventListener('beforeinstallprompt',event => {
    if (matchMedia('(display-mode: standalone)').matches) return
    event.preventDefault()
    VleetUI.installPrompt.set(event as InstallPrompt)
  })
  window.addEventListener('appinstalled',() => VleetUI.installPrompt.set(null))

  const messages = {
    unsupported:'この環境ではオフラインで使用できません。',
    preparing:'オフライン利用の準備中…',
    ready:'オフラインで使用できます。',
    waiting:'すべてのVleet画面を閉じて開き直すと更新されます。',
    failed:'オフラインの準備ができませんでした。'
  }
  void registerWebApp('./',status => VleetUI.offline.set(VleetUI.label(messages[status])))

  onLaunchFiles(async files => {
    for (const handle of files) {
      try { await loadFile(await handle.getFile(),handle) }
      catch { await VleetUI.notify('「'+handle.name+'」を開けませんでした。','ファイルを開けません') }
    }
  })
}
setupWebApp()
