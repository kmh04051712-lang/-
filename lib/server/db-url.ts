export const DEV_DATABASE = 'expression_note_dev'

/** 진짜 기록은 배포한 앱만 쓴다. 내 컴퓨터와 미리보기 배포는 늘 개발용 DB를 쓴다. */
export function notebookUrl(url: string, vercelEnv: string | undefined): string {
  if (vercelEnv === 'production') return url
  const dev = new URL(url)
  dev.pathname = `/${DEV_DATABASE}`
  return dev.href
}
