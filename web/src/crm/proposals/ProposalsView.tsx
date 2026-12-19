import type { Lead, InventoryUnit } from '../types'

export interface ProposalsViewProps {
  activeProposalLeadId: string | null;
  setActiveProposalLeadId: (id: string | null) => void;
  inventory: InventoryUnit[];
  leads: Lead[];
  customProposalLogo: string;
  setCustomProposalLogo: (url: string) => void;
  customProposalHero: string;
  setCustomProposalHero: (url: string) => void;
  handleSaveProposal: (form: FormData, status: 'Draft' | 'Sent') => void;
}

export function ProposalsView({
  activeProposalLeadId,
  setActiveProposalLeadId,
  inventory,
  leads,
  customProposalLogo,
  setCustomProposalLogo,
  customProposalHero,
  setCustomProposalHero,
  handleSaveProposal
}: ProposalsViewProps) {
  if (!activeProposalLeadId) return null

  return (
    <div className="wizard-overlay">
      <form onSubmit={event => {
        event.preventDefault()
        const button = (event.nativeEvent as SubmitEvent).submitter
        handleSaveProposal(new FormData(event.currentTarget), button?.getAttribute('value') === 'Sent' ? 'Sent' : 'Draft')
      }} className="wizard-modal proposal-quote-modal"  role="dialog" aria-modal="true" aria-labelledby="proposal-quote-title" style={{ maxWidth: '600px', background: '#fff', borderRadius: '14px', border: '1px solid var(--line)' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--line)', paddingBottom: '14px', marginBottom: '16px' }}>
          <h2 id="proposal-quote-title" style={{ margin: 0, fontSize: '20px', fontWeight: '950' }}>Create Multi-Tier Pricing Quote</h2>
          <button type="button" aria-label="Close the quote" className="close-btn" onClick={() => setActiveProposalLeadId(null)} style={{ border: 'none', background: 'transparent', fontSize: '24px', cursor: 'pointer', color: 'var(--muted)' }}>×</button>
        </header>
        <div className="wizard-body" style={{ display: 'grid', gap: '14px' }}>
          <p>Quote for {leads.find(lead => lead.id === activeProposalLeadId)?.name}. Enter at least one monthly rate. Send the quote separately.</p>
          {(['good', 'better', 'best'] as const).map(tier => (
            <div key={tier} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 1fr)', gap: 12 }}>
              <label className="crm-field">
                {tier[0].toUpperCase() + tier.slice(1)} option
                <select className="crm-select" id={tier + 'OptionSelect'} name={tier + 'Option'}>
                  <option value="">No space assigned</option>
                  {inventory.filter(unit => unit.status === 'Available' && !['Meeting Room', 'Event Space'].includes(unit.type)).map(unit => (
                    <option key={unit.id} value={unit.id}>{unit.name} · $ {unit.monthlyPrice}/mo</option>
                  ))}
                </select>
              </label>
              <label className="crm-field">
                Monthly rate ($)
                <input className="crm-input" type="number" min="0" step="0.01" id={tier + 'PriceInput'} name={tier + 'Price'} />
              </label>
            </div>
          ))}

          {/* Additional details */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
              Special Introductory Price ($)
              <input
                type="number"
                id="introPriceInput" name="introPrice" min="0" step="0.01"
                placeholder="e.g. 750 (optional)"
                style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
              />
            </label>
            <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
              Offer Valid Until
              <input
                type="date"
                id="validUntilInput" name="validUntil"
                style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
              />
            </label>
          </div>

          <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
            Waived Concessions / Perks
            <input
              type="text"
              id="concessionsInput" name="concessions"
              placeholder="e.g. 1 Month Free rent, Waived Setup Fees ($500 value)"
              style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
            Internal Notes / Details
            <textarea
              id="detailsInput" name="details"
              rows={2}
              placeholder="Enter customized introductory message..."
              style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
            />
          </label>

          {/* Proposal Branding & Hero Media Uploader */}
          <div style={{ border: '1px solid var(--line)', borderRadius: '10px', padding: '14px', background: '#fafafa', display: 'grid', gap: '10px' }}>
            <strong style={{ fontSize: '13px', color: 'var(--charcoal)', display: 'block' }}>Proposal branding and images</strong>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <label style={{ fontSize: '11px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                Company Logo URL or Upload
                <input
                  type="text"
                  value={customProposalLogo}
                  onChange={e => setCustomProposalLogo(e.target.value)}
                  placeholder="e.g. https://logo.clearbit.com/acme.com"
                  style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none', background: '#fff' }}
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => {
                    const file = e.target.files?.[0]
                    if (file) {
                      const reader = new FileReader()
                      reader.onloadend = () => setCustomProposalLogo(reader.result as string)
                      reader.readAsDataURL(file)
                    }
                  }}
                  style={{ fontSize: '10px', marginTop: '4px' }}
                />
              </label>

              <label style={{ fontSize: '11px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                Workspace Hero Photo URL or Upload
                <input
                  type="text"
                  value={customProposalHero}
                  onChange={e => setCustomProposalHero(e.target.value)}
                  placeholder="e.g. https://images.unsplash.com/photo-1497366216548-37526070297c"
                  style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none', background: '#fff' }}
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => {
                    const file = e.target.files?.[0]
                    if (file) {
                      const reader = new FileReader()
                      reader.onloadend = () => setCustomProposalHero(reader.result as string)
                      reader.readAsDataURL(file)
                    }
                  }}
                  style={{ fontSize: '10px', marginTop: '4px' }}
                />
              </label>
            </div>

          </div>
        </div>
        <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px', borderTop: '1px solid var(--line)', paddingTop: '14px' }}>
          <button className="button" type="button" onClick={() => setActiveProposalLeadId(null)}>Cancel</button>
          <button className="button" type="submit" value="Draft">Save draft</button>
          <button className="button primary" type="submit" value="Sent">Save and mark as sent</button>
        </footer>
      </form>
    </div>
  )
}
