'use client'
import filipino from '@/lib/filipino.json'
import { useBusiness } from './business-context'
export function translate(text: string) {
  return Object.hasOwn(filipino, text) ? filipino[text as keyof typeof filipino] : text
}
const english = (s: string) => s
// Pass only interface copy. Names, business policies and record values stay as written.
export function useWords() {
  return useBusiness().language === 'fil' ? translate : english
}
