import { useState } from 'react'
import type { ProposalQuote, InventoryUnit } from '../types'
export type QuoteProps = { brandName: string, quote: ProposalQuote, inventory: InventoryUnit[], name: string }

export function ProposalDownload(props: QuoteProps) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  return <>
    <button className="button small" disabled={busy} onClick={async () => {
      setBusy(true)
      setFailed(false)
      try {
        const { downloadQuote } = await import('./downloadQuote')
        await downloadQuote(props)
      } catch { setFailed(true) } finally { setBusy(false) }
    }}>{busy ? 'Preparing PDF…' : 'Download PDF'}</button>
    {failed && <p role="alert">Could not create the PDF. Try again.</p>}
  </>
}
