"use client"

import NextError from "next/error"
import { useEffect } from "react"
import { report } from "../lib/monitoring/report"

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    // Server failures are already reported by onRequestError.
    if (!error.digest) report(error, "render", location.pathname)
  }, [error])
  return <html><body><NextError statusCode={0} /></body></html>
}
