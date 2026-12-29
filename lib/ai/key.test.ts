import { expect, it, vi } from 'vitest'
import { checkApiKey } from '@/lib/ai/key'

it('키는 헤더로만 보낸다', async () => {
  const fetchImpl = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response('{}'))
  await checkApiKey('test-key', fetchImpl as typeof fetch)
  expect(String(fetchImpl.mock.calls[0][0])).not.toContain('test-key')
  expect(fetchImpl.mock.calls[0][1]?.headers).toEqual({ 'x-goog-api-key': 'test-key' })
})

it('틀린 키, 쓸 수 없는 글자, 끊긴 인터넷을 구분한다', async () => {
  const denied = async () => new Response('{"error":{"code":"authentication"}}', { status: 401 })
  const offline = () => Promise.reject(new TypeError('Failed to fetch'))
  await expect(checkApiKey('k', denied)).rejects.toMatchObject({ kind: 'key' })
  await expect(checkApiKey('한글', offline)).rejects.toMatchObject({ kind: 'key' })
  await expect(checkApiKey('k', offline)).rejects.toMatchObject({ kind: 'offline' })
})
