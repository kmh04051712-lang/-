/** 로그인할 때만 쓰는 코드라 필요할 때 불러온다. */
const load = async () => (await import('@neon/auth/next')).createAuthClient()

const VERIFIER = 'neon_auth_session_verifier'
const FAILED = 'login'

/** Google에서 막 돌아왔으면 로그인을 마무리한다. 로그인하지 못했으면 false */
export async function finishSignIn(): Promise<boolean> {
  const url = new URL(window.location.href)
  const failed = url.searchParams.has(FAILED) || url.searchParams.has('error')
  if (url.searchParams.has(VERIFIER)) await (await load()).getSession()
  if (failed) window.history.replaceState(null, '', url.pathname)
  return !failed
}

/** Google 화면으로 넘어간다. */
export async function signIn(): Promise<void> {
  const { origin } = window.location
  const { error } = await (await load()).signIn.social({
    provider: 'google',
    callbackURL: `${origin}/`,
    errorCallbackURL: `${origin}/?${FAILED}=failed`,
  })
  if (error) throw new Error(error.message)
}

export async function signOut(): Promise<void> {
  const { error } = await (await load()).signOut()
  if (error) throw new Error(error.message)
}
