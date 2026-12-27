import { cache } from 'react'
import { db, hasDatabase } from './db'
import { profile } from './business'

export const readBusiness = cache(async () => {
  if (!hasDatabase) return profile()
  const [row] = await db`select profile from uc.shop where id=1`
  return profile(row?.profile)
})
