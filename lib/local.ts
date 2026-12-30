/** 로컬 저장소에는 API 키만 둔다 (PRD 9장). 한 브라우저를 여럿이 써도 섞이지 않게 계정마다 따로 둔다. */
const keyOf = (userId: string) => `pyohyeon-note.api-key.${userId}`

export const loadApiKey = (userId: string): string => localStorage.getItem(keyOf(userId)) ?? ''
export const rememberApiKey = (userId: string, apiKey: string) => localStorage.setItem(keyOf(userId), apiKey)

/** 전에 쓰던 폴더 이름(D44)과, 계정을 나누기 전의 API 키(누구 것인지 알 수 없다)를 지운다. */
export function forgetOldItems() {
  localStorage.removeItem('pyohyeon-note.folder-name')
  localStorage.removeItem('pyohyeon-note.api-key')
}
