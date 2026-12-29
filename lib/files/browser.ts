import { NotebookFolder } from '@/lib/files/folder'

declare global {
  interface Window {
    showDirectoryPicker?: (options?: {
      id?: string
      mode?: 'read' | 'readwrite'
      startIn?: string
    }) => Promise<FileSystemDirectoryHandle>
  }
}

export const canUseFolders = () => typeof window.showDirectoryPicker === 'function'

/** 폴더를 고른다. 취소하면 null. id가 같으면 브라우저가 지난번 위치에서 창을 연다. */
export async function pickFolder(): Promise<NotebookFolder | null> {
  try {
    const handle = await window.showDirectoryPicker!({ id: 'pyohyeon-note', mode: 'readwrite', startIn: 'documents' })
    return new NotebookFolder(handle)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw error
  }
}

/** 로컬 저장소에는 이 두 가지만 둔다 (PRD 9장). */
const API_KEY = 'pyohyeon-note.api-key'
const FOLDER_NAME = 'pyohyeon-note.folder-name'

export const loadLocal = () => ({
  apiKey: localStorage.getItem(API_KEY) ?? '',
  folderName: localStorage.getItem(FOLDER_NAME) ?? '',
})

export const rememberApiKey = (apiKey: string) => localStorage.setItem(API_KEY, apiKey)
export const rememberFolderName = (name: string) => localStorage.setItem(FOLDER_NAME, name)
