import type { FormEvent } from "react"
import type { ClubData, Cursor } from "@/features/admin/club/read"
import type { Word } from "@/features/admin/i18n/administration"
export type Query = {
  section: Word
  cursor?: Cursor
  previous?: (Cursor | undefined)[]
  member?: string
  visit?: string
  redemption?: string
  page?: string
  q?: string
  state?: string
  [key: string]: unknown
}
export type View = {
  data: ClubData
  query: Query
  go: (q: Query) => void
  save: (body: Record<string, unknown>, summary?: string) => void
  refreshRequired?:boolean
  creating:boolean
  changed:boolean
  setCreating:(open:boolean)=>void
  setChanged:(dirty:boolean)=>void
  expire:()=>void
  switchEditor: (leave: () => void) => void
}
export function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
}
