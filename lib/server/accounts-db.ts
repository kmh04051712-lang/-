import 'server-only'
import { neon } from '@neondatabase/serverless'
import type { Accounts, Take } from '@/lib/server/account'

export function databaseAccounts(url: string): Accounts & { take: Take; loginIdOf: (userId: string) => Promise<string | null> } {
  const sql = neon(url)
  return {
    find: async (loginId) => (await sql`select id from app_users where login_id = ${loginId}`)[0]?.id ?? null,
    create: async (loginId) =>
      (await sql`insert into app_users (login_id) values (${loginId}) on conflict (login_id) do nothing returning id`)[0]?.id ?? null,
    loginIdOf: async (userId) => (await sql`select login_id from app_users where id = ${userId}`)[0]?.login_id ?? null,
    // 한 문장이라 동시에 여러 번 와도 한도를 넘지 못한다. Gemini의 하루와 같게 센다.
    take: async (name, limit) =>
      (
        await sql`
          insert into daily_counts (day, name, count)
          values ((now() at time zone 'America/Los_Angeles')::date, ${name}, 1)
          on conflict (day, name) do update set count = daily_counts.count + 1 where daily_counts.count < ${limit}
          returning count`
      ).length > 0,
  }
}
