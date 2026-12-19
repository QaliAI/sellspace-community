import { PDFDocument } from 'pdf-lib'
import type { QuoteProps } from './ProposalDownload'

// Use the browser's installed fonts for international names. No records or
// untrusted image URLs are sent to a PDF service.
export async function downloadQuote({ quote, inventory, brandName, name }: QuoteProps) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(brandName + ' | Proposal for ' + name)
  const canvas = document.createElement('canvas')
  canvas.width = 1224
  canvas.height = 1584
  const ctx = canvas.getContext('2d')!
  let y = 0
  function page() {
    ctx.fillStyle = 'white'
    ctx.fillRect(0,0,1224,1584)
    ctx.fillStyle = '#12483c'
    ctx.fillRect(0,0,1224,144)
    ctx.fillStyle = 'white'
    ctx.font = 'bold 40px sans-serif'
    ctx.fillText(brandName,80,86,1064)
    y = 192
  }
  async function commit() {
    const image = await pdf.embedPng(canvas.toDataURL())
    pdf.addPage([612,792]).drawImage(image,{x:0,y:0,width:612,height:792})
  }
  async function line(text: string, size=28, bold=false) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px sans-serif'
    let row = ''
    for (const token of (text+'\n').split(/(\n|[ \t]+)/)) {
      if (token === '\n' || ctx.measureText(row + token).width > 1064) {
        if (y+size > 1488) { const font = ctx.font; await commit(); page(); ctx.font = font }
        ctx.fillStyle = bold ? '#12483c' : '#182521'
        ctx.fillText(row,80,y+size,1064)
        y += size+16
        row = ''
      }
      if (token !== '\n') row += token
    }
    y += 12
  }
  page()
  await line('Proposal for ' + name,46,true)
  await line(quote.status + (quote.validUntil ? '   /   Valid until ' + quote.validUntil : ''))
  const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
  for (const tier of quote.tiers ?? ['good','better','best'] as const) {
    const unit = inventory.find(item => item.id === quote[tier+'OptionId' as 'goodOptionId' | 'betterOptionId' | 'bestOptionId'])
    const amount = quote[tier+'Price' as 'goodPrice' | 'betterPrice' | 'bestPrice']
    if (Number.isFinite(amount)) await line((unit?.name || tier.toUpperCase()) + '   /   ' + usd.format(amount) + ' per month',34,true)
  }
  if (quote.introductoryPrice != null) await line('Introductory price ' + usd.format(quote.introductoryPrice))
  if (quote.concessions) await line(quote.concessions)
  if (quote.details) await line(quote.details)
  await commit()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([new Uint8Array(await pdf.save())], {type:'application/pdf'}))
  link.download = 'proposal-' + name.replace(/[^a-z0-9]+/gi,'-') + '.pdf'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),60000)
}
