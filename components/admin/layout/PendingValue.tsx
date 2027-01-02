/** Decorative only. The owning region announces loading once, in its language. */
export function PendingValue({ width = "w-24" }: { width?: string }) {
  return <span aria-hidden="true" className={`inline-block h-[0.72em] max-w-full rounded bg-admin-skeleton align-middle ${width}`} />
}
