import 'server-only'
import { neon, NeonDbError } from '@neondatabase/serverless'
import type { NotebookRows, StoredFile } from '@/lib/server/handlers'

/** 이미 있음, 0으로 나눔. 둘 다 그 사이 다른 곳에서 바뀌었다는 뜻이다. */
const CHANGED = ['23505', '22012']

export function databaseRows(url: string): NotebookRows {
  const sql = neon(url)
  return {
    index: async (userId) =>
      (await sql`
        select path, revision, octet_length(body::text) as size
        from notebook_files where user_id = ${userId} order by path`) as { path: string; revision: number; size: number }[],

    read: async (userId, paths) =>
      (await sql`
        select path, revision, body::text as text
        from notebook_files where user_id = ${userId} and path = any(${paths})`) as StoredFile[],

    save: async (userId, changes) => {
      try {
        // 한 트랜잭션이다. 바뀐 줄이 없으면 1/0으로 오류를 내 모두 되돌린다.
        await sql.transaction(
          changes.map(({ path, revision, text }) => {
            if (text === null)
              return sql`
                with done as (
                  delete from notebook_files
                  where user_id = ${userId} and path = ${path} and revision = ${revision} returning 1
                ) select 1 / (select count(*) from done)`
            if (revision === 0)
              return sql`insert into notebook_files (user_id, path, body) values (${userId}, ${path}, ${text}::json)`
            return sql`
              with done as (
                update notebook_files set body = ${text}::json, revision = revision + 1, updated_at = now()
                where user_id = ${userId} and path = ${path} and revision = ${revision} returning 1
              ) select 1 / (select count(*) from done)`
          }),
        )
        return true
      } catch (error) {
        if (error instanceof NeonDbError && CHANGED.includes(error.code ?? '')) return false
        throw error
      }
    },
  }
}
