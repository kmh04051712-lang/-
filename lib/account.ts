export type AccountProblem = 'bad-id' | 'unknown-id' | 'taken' | 'too-many' | 'region' | 'offline' | 'server'

export class AccountError extends Error {
  constructor(readonly kind: AccountProblem) {
    super(kind)
    this.name = 'AccountError'
  }
}

const KNOWN: AccountProblem[] = ['bad-id', 'unknown-id', 'taken', 'too-many', 'region']

async function send(body: object): Promise<void> {
  let response: Response
  try {
    response = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new AccountError('offline')
  }
  if (response.ok) return
  const answer = (await response.json().catch(() => null)) as { error?: string } | null
  throw new AccountError(KNOWN.find((kind) => kind === answer?.error) ?? 'server')
}

export const logIn = (loginId: string) => send({ action: 'login', loginId })
/** adult: 만 18세 이상이라고 확인했는지 */
export const signUp = (loginId: string, adult: boolean) => send({ action: 'signup', loginId, adult })
export const logOut = () => send({ action: 'logout' })
