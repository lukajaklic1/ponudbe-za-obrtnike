import { supabase } from './supabase'

/**
 * Removes every file a company keeps (quote attachments, logos, profile pictures), folder by folder,
 * through the storage API: the database cannot delete files, only their records. Run just before the
 * company itself is deleted. Returns how many files went.
 */
export async function purgeCompanyFiles(companyId: string): Promise<number> {
  let removed = 0
  for (const bucket of ['quotations', 'logos']) {
    const paths: string[] = []
    const walk = async (prefix: string, depth: number) => {
      if (depth > 6) return
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000, offset })
        if (error || !data?.length) break
        for (const item of data as { name: string; id: string | null }[]) {
          const path = `${prefix}/${item.name}`
          // a folder has no id
          if (item.id) paths.push(path); else await walk(path, depth + 1)
        }
        if (data.length < 1000) break
      }
    }
    await walk(companyId, 0)
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 100))
      if (!error) removed += Math.min(100, paths.length - i)
    }
  }
  return removed
}
