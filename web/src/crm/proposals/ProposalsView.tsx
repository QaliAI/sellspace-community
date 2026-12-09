import React from 'react'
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
  handleSaveProposal: () => void;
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
      <div className="wizard-modal proposal-quote-modal" role="dialog" aria-modal="true" aria-labelledby="proposal-quote-title" style={{ maxWidth: '600px', background: '#fff', borderRadius: '14px', border: '1px solid var(--line)' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--line)', paddingBottom: '14px', marginBottom: '16px' }}>
          <h2 id="proposal-quote-title" style={{ margin: 0, fontSize: '20px', fontWeight: '950' }}>Create Multi-Tier Pricing Quote</h2>
          <button type="button" aria-label="Close the quote" className="close-btn" onClick={() => setActiveProposalLeadId(null)} style={{ border: 'none', background: 'transparent', fontSize: '24px', cursor: 'pointer', color: 'var(--muted)' }}>×</button>
        </header>
        <div className="wizard-body" style={{ display: 'grid', gap: '14px' }}>
          <p style={{ margin: '0 0 10px', color: 'var(--muted)', fontSize: '13.5px' }}>Set the pricing tiers. Use this form to record a quote you have shared with the lead separately.</p>
          
          {/* Option Selectors */}
          <div style={{ display: 'grid', gap: '12px' }}>
            {/* Good Option */}
            <div style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '12px', background: '#f8fafc' }}>
              <strong style={{ fontSize: '13px', display: 'block', marginBottom: '8px', color: 'var(--charcoal)' }}>🏷️ TIER 1: GOOD OPTION</strong>
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '10px' }}>
                <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                  Inventory Unit
                  <select 
                    id="goodOptionSelect"
                    style={{ width: '100%', padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                  >
                    {inventory.map(i => (
                      <option key={i.id} value={i.id}>{i.name} ({i.type}) - ${i.monthlyPrice}/mo</option>
                    ))}
                  </select>
                </label>
                <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                  Monthly Rate ($)
                  <input 
                    type="number" 
                    id="goodPriceInput" 
                    defaultValue="399" 
                    style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }} 
                  />
                </label>
              </div>
            </div>

            {/* Better Option */}
            <div style={{ border: '1.5px solid var(--aqua)', borderRadius: '8px', padding: '12px', background: '#effcfb' }}>
              <strong style={{ fontSize: '13px', display: 'block', marginBottom: '8px', color: 'var(--aqua-dark)' }}>⭐ TIER 2: BETTER OPTION (RECOMMENDED)</strong>
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '10px' }}>
                <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                  Inventory Unit
                  <select 
                    id="betterOptionSelect"
                    style={{ width: '100%', padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                  >
                    {inventory.map(i => (
                      <option key={i.id} value={i.id}>{i.name} ({i.type}) - ${i.monthlyPrice}/mo</option>
                    ))}
                  </select>
                </label>
                <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                  Monthly Rate ($)
                  <input 
                    type="number" 
                    id="betterPriceInput" 
                    defaultValue="1100" 
                    style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }} 
                  />
                </label>
              </div>
            </div>

            {/* Best Option */}
            <div style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '12px', background: '#f8fafc' }}>
              <strong style={{ fontSize: '13px', display: 'block', marginBottom: '8px', color: 'var(--charcoal)' }}>💎 TIER 3: BEST OPTION</strong>
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '10px' }}>
                <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                  Inventory Unit
                  <select 
                    id="bestOptionSelect"
                    style={{ width: '100%', padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                  >
                    {inventory.map(i => (
                      <option key={i.id} value={i.id}>{i.name} ({i.type}) - ${i.monthlyPrice}/mo</option>
                    ))}
                  </select>
                </label>
                <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                  Monthly Rate ($)
                  <input 
                    type="number" 
                    id="bestPriceInput" 
                    defaultValue="1800" 
                    style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }} 
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Additional details */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
              Special Introductory Price ($)
              <input 
                type="number" 
                id="introPriceInput" 
                placeholder="e.g. 750 (optional)" 
                style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }} 
              />
            </label>
            <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
              Offer Valid Until
              <input 
                type="date" 
                id="validUntilInput" 
                style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }} 
              />
            </label>
          </div>

          <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
            Waived Concessions / Perks
            <input 
              type="text" 
              id="concessionsInput" 
              placeholder="e.g. 1 Month Free rent, Waived Setup Fees ($500 value)" 
              style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }} 
            />
          </label>

          <label style={{ fontSize: '12px', fontWeight: '800', display: 'grid', gap: '4px' }}>
            Internal Notes / Details
            <textarea 
              id="detailsInput" 
              rows={2} 
              placeholder="Enter customized introductory message..." 
              style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }} 
            />
          </label>

          {/* Proposal Branding & Hero Media Uploader */}
          <div style={{ border: '1px solid var(--line)', borderRadius: '10px', padding: '14px', background: '#fafafa', display: 'grid', gap: '10px' }}>
            <strong style={{ fontSize: '13px', color: 'var(--charcoal)', display: 'block' }}>🖼️ CUSTOM PROPOSAL MEDIA & WHITE-LABELING</strong>
            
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
            
            {/* Live Proposal Preview Card */}
            <div style={{ 
              marginTop: '10px', 
              border: '1px solid var(--line)', 
              borderRadius: '8px', 
              overflow: 'hidden', 
              background: '#fff',
              boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
            }}>
              {/* Hero Photo Header */}
              <div style={{ 
                height: '100px', 
                background: customProposalHero ? `linear-gradient(to bottom, rgba(0,0,0,0.2), rgba(0,0,0,0.6)), url(${customProposalHero}) center/cover no-repeat` : 'linear-gradient(135deg, var(--green), var(--green-dark))',
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                padding: '0 16px',
                color: '#fff'
              }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '900', textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}>Tailored Workspace Proposal</h4>
                  <span style={{ fontSize: '11px', opacity: 0.8, textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}>Prepared for {leads.find(l => l.id === activeProposalLeadId)?.name || 'Prospect'}</span>
                </div>
                {customProposalLogo && (
                  <img 
                    src={customProposalLogo} 
                    alt="Company Logo" 
                    style={{ height: '36px', width: 'auto', borderRadius: '4px', background: '#fff', padding: '2px', boxShadow: '0 2px 6px rgba(0,0,0,0.1)' }} 
                  />
                )}
              </div>
              
              {/* Good/Better/Best Mini columns preview */}
              <div style={{ padding: '12px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', textAlign: 'center', background: '#fafafa' }}>
                <div style={{ border: '1px solid var(--line)', borderRadius: '6px', padding: '6px', background: '#fff', fontSize: '10px' }}>
                  <span style={{ color: 'var(--muted)', fontWeight: '800' }}>GOOD</span>
                  <strong style={{ display: 'block', margin: '2px 0' }}>Desk</strong>
                  <span style={{ color: 'var(--green-dark)', fontWeight: '950' }}>$399/mo</span>
                </div>
                <div style={{ border: '1.5px solid var(--aqua)', borderRadius: '6px', padding: '6px', background: '#effcfb', fontSize: '10px' }}>
                  <span style={{ color: 'var(--aqua-dark)', fontWeight: '800' }}>BETTER</span>
                  <strong style={{ display: 'block', margin: '2px 0' }}>Office 103</strong>
                  <span style={{ color: 'var(--aqua-dark)', fontWeight: '950' }}>$1100/mo</span>
                </div>
                <div style={{ border: '1px solid var(--line)', borderRadius: '6px', padding: '6px', background: '#fff', fontSize: '10px' }}>
                  <span style={{ color: 'var(--muted)', fontWeight: '800' }}>BEST</span>
                  <strong style={{ display: 'block', margin: '2px 0' }}>Office 101</strong>
                  <span style={{ color: 'var(--green-dark)', fontWeight: '950' }}>$1800/mo</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px', borderTop: '1px solid var(--line)', paddingTop: '14px' }}>
          <button className="button" type="button" onClick={() => setActiveProposalLeadId(null)}>Cancel</button>
          <button className="button primary" type="button" onClick={handleSaveProposal}>Save and mark as sent</button>
        </footer>
      </div>
    </div>
  )
}
