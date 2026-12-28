'use strict'

type LocalFile = import('@office/core/files').InputFile
type LocalFolder = import('@office/core/files').InputDirectory
type TreeFile = FileSystemFileHandle | LocalFile
type TreeFolder = FileSystemDirectoryHandle | LocalFolder | typeof VleetSamples.folder

function createTree(openFile:(file:File,item:TreeFile)=>Promise<boolean|undefined>) {
  function select(item?:TreeFile) {
    VleetUI.selectedFile.set(item)
  }
  return {
    select,
    clear() { select() },
    open(handle:TreeFolder,current?:TreeFile) {
      select(current)
      VleetUI.folder.set({handle,openFile,version:(VleetUI.folder.get()?.version ?? 0)+1})
    }
  }
}

// Build the same hierarchy for browsers offering only a directory input.
function directoryFromFiles(files:FileList) {
  return VleetUI.inputDirectory(files)
}
