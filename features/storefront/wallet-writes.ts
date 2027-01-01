import { createContext } from "react"

// One per browser tree. Keep only the barrier, never a draft or a response.
// A remounted checkout must also wait for an older write for this exact proof.
export type WalletWrites = Map<string, Promise<boolean>>
export const WalletWriteContext = createContext<WalletWrites | null>(null)
