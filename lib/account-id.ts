export const LOGIN_ID_RULE = '한글, 영문, 숫자, _, -로 2~20자'

/** 대소문자를 구분하지 않는다. 쓸 수 없는 아이디면 null */
export function cleanLoginId(text: string): string | null {
  const id = text.trim().normalize('NFC').toLowerCase()
  return /^[a-z0-9가-힣_-]{2,20}$/.test(id) ? id : null
}
