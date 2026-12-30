export const LOGIN_ID_RULE = '한글, 영문, 숫자, _, -로 2~20자'

/** 영문은 모두 대문자로 바꾼다. 소문자로 넣어도 같은 아이디다. 쓸 수 없는 아이디면 null */
export function cleanLoginId(text: string): string | null {
  const id = text.trim().normalize('NFC').toUpperCase()
  return /^[A-Z0-9가-힣_-]{2,20}$/.test(id) ? id : null
}
