'use client'
import { Rehearsal } from '@/components/launch/rehearsal'
import type { Service } from '@/lib/model'
const sample: Service = {
  id: 'regular',
  name: 'Regular haircut',
  price: 12000,
  duration: 30,
  cleanup: 5,
  chair: 'adult',
  deposit: 0,
  visible: true,
  eligibility: '',
}
export function Practice() {
  return (
    <Rehearsal
      services={[sample, { ...sample, id: 'student', name: 'Student haircut', price: 10000 }]}
    />
  )
}
