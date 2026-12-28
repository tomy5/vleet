function setupThemes() {
  // 改名前の表示設定を引き継ぐ。
  const preference = 'leet.appearance'
  function read() {
    try { return JSON.parse(VleetUI.getPreference(preference) ?? 'null')?.dark === true }
    catch { return false }
  }
  function apply(dark:boolean) {
    document.body.classList.toggle('dark',dark)
    VleetUI.darkMode.set(dark)
  }
  function toggle() {
    const dark = !document.body.classList.contains('dark')
    apply(dark)
    VleetUI.setPreference(preference,JSON.stringify({dark}))
  }
  window.addEventListener('storage',event => {
    if (event.key === preference || event.key === null) apply(read())
  })
  apply(read())
  return toggle
}

function setupFonts() {
  const choices = new Map([
    ['ゴシック体',{pkg:'zen-kaku-gothic-new',css:'var(--ui)'}],
    ['明朝体',{pkg:'zen-old-mincho',css:'"Zen Old Mincho Latin","Zen Old Mincho","Noto Sans JP",serif'}]
  ])
  const dialog = $<HTMLDialogElement>('#settings')
  function bind(id:string, property:string, initial:'明朝体'|'ゴシック体') {
    const radios = [...dialog.querySelectorAll<HTMLInputElement>('#'+id+' input')]
    const value = () => radios.find(r=>r.checked)!.value
    function select(name:string) {
      for(const radio of radios) radio.checked = radio.value===name
    }
    const key = 'vleet.'+id
    const stored = VleetUI.getPreference(key)
    // 旧設定の書体名も明朝体とゴシック体の区分で引き継ぐ。
    let saved:string = !stored ? initial : stored.endsWith('明朝') || stored === '明朝体' ? '明朝体' : 'ゴシック体'
    select(saved)
    function render() {
      $('#reader').style.setProperty(property,choices.get(saved)!.css)
    }
    render()
    return {
      pkg:() => choices.get(saved)!.pkg,
      changed:() => saved !== value(),
      reset() { select(saved) },
      commit() {
        saved = value()
        render()
        VleetUI.setPreference(key,saved)
      }
    }
  }
  const heading = bind('headingFont','--heading-font','明朝体')
  const body = bind('bodyFont','--body','ゴシック体')
  function open() {
    heading.reset()
    body.reset()
    VleetUI.settingsChanged.set(false)
    dialog.showModal()
  }
  function changed() { VleetUI.settingsChanged.set(heading.changed() || body.changed()) }
  function commit() {
    heading.commit()
    body.commit()
    dialog.close()
    editor.measure()
  }
  document.fonts.addEventListener('loadingdone',() => editor.measure())

  window.VleetFontData = {}
  const loading = new Map<string,Promise<ExportFamily>>()
  function load(pkg:string) {
    const cached = loading.get(pkg)
    if (cached) return cached
    const pending = loadScript('font-'+pkg).then(() => {
      const data = window.VleetFontData[pkg]
      if (!data) throw new Error('Missing font: '+pkg)
      return data
    }).catch(error => {
      loading.delete(pkg)
      throw error
    })
    loading.set(pkg,pending)
    return pending
  }
  async function exportFonts():Promise<ExportFonts> {
    const [h,b] = await Promise.all([load(heading.pkg()),load(body.pkg())])
    return {heading:h,body:b}
  }
  return {open,changed,commit,cancel:()=>dialog.close(),exportFonts}
}
