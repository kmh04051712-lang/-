/** 로컬 저장소에는 API 키만 둔다 (PRD 9장). */
const API_KEY = 'pyohyeon-note.api-key'

export const loadApiKey = (): string => localStorage.getItem(API_KEY) ?? ''
export const rememberApiKey = (apiKey: string) => localStorage.setItem(API_KEY, apiKey)

/** 폴더에 저장하던 때에 적어 둔 폴더 이름을 지운다 (D44). */
export const forgetOldFolder = () => localStorage.removeItem('pyohyeon-note.folder-name')
