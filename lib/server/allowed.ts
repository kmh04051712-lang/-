export interface Account {
  email: string
  verified: boolean
  /** 이 계정으로 로그인하는 방법들. "google", 비밀번호면 "credential" */
  providers: string[]
}

/** 모든 Google 계정을 받는다는 표시 */
const EVERYONE = '*'

/**
 * 들어와도 되는 계정인지. allowed는 쉼표로 나눈 이메일이나 "*"이고, 비어 있으면 아무도 받지 않는다.
 * 남이 이 이메일과 비밀번호로 먼저 가입해 두었을 수 있어, 비밀번호가 붙은 계정은 늘 받지 않는다.
 */
export function isAllowed({ email, verified, providers }: Account, allowed: string | undefined): boolean {
  if (!verified || !providers.includes('google') || providers.includes('credential')) return false
  const wanted = (allowed ?? '').split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
  return wanted.includes(EVERYONE) || wanted.includes(email.trim().toLowerCase())
}
