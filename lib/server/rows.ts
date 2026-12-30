import 'server-only'
import { neon, NeonDbError } from '@neondatabase/serverless'
import { MAX_USER_BYTES, type NotebookRows, type StoredFile } from '@/lib/server/handlers'

/** 이미 있음, 0으로 나눔. 둘 다 그 사이 다른 곳에서 바뀌었다는 뜻이다. */
const CHANGED = ['23505', '22012']
/** 음수의 제곱근. 한도를 넘었다는 뜻으로 쓴다. */
const FULL = '2201F'

export function databaseRows(url: string, limit = MAX_USER_BYTES): NotebookRows {
  const sql = neon(url)
  /** 저장된 크기의 합. 압축을 풀지 않아 빠르다. 아주 작은 파일이 많은 때를 위해 한 줄마다 200바이트를 더한다. */
  const used = (userId: string) => sql`
    (select coalesce(sum(pg_column_size(body) + octet_length(path) + 200), 0) from notebook_files where user_id = ${userId})`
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
        // 같은 사람의 저장은 차례로 해서, 동시에 여러 번 보내도 한도를 넘지 못한다.
        await sql.transaction([
          sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
          sql`select set_config('notebook.before', ${used(userId)}::text, true)`,
          ...changes.map(({ path, revision, text }) => {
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
          // 이미 넘었어도 줄어드는 저장은 받는다. 그래야 지워서 자리를 만들 수 있다.
          sql`
            select sqrt(case when now_used > ${limit}::bigint and now_used > current_setting('notebook.before')::bigint then -1 else 1 end)
            from (select ${used(userId)}::bigint as now_used) t`,
        ])
        return 'saved'
      } catch (error) {
        if (error instanceof NeonDbError && CHANGED.includes(error.code ?? '')) return 'changed'
        if (error instanceof NeonDbError && error.code === FULL) return 'full'
        throw error
      }
    },
  }
}
