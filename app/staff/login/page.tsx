import { Account } from '@/components/visits'

export default async function Page({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  return <Account staff firstOwner={(await searchParams).setup === 'owner'} />
}
