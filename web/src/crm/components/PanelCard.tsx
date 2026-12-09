import React from 'react'

interface PanelCardProps {
  title?: string;
  subtitle?: string;
  icon?: string;
  children: React.ReactNode;
  padding?: string;
  style?: React.CSSProperties;
}

export function PanelCard({ title, subtitle, icon, children, padding = '20px', style }: PanelCardProps) {
  return (
    <div className="glass-card" style={{ padding, ...style }}>
      {(title || icon) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--line)', paddingBottom: '12px', marginBottom: '16px' }}>
          <div>
            {subtitle && (
              <span style={{ fontSize: '11px', background: 'var(--green-soft)', color: 'var(--green-dark)', padding: '3px 8px', borderRadius: '12px', fontWeight: '800', textTransform: 'uppercase', marginBottom: '4px', display: 'inline-block' }}>
                {subtitle}
              </span>
            )}
            <h3 style={{ margin: '0', fontSize: '16px', fontWeight: '900', color: 'var(--charcoal)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {title}
            </h3>
          </div>
          {icon && <span style={{ fontSize: '20px' }}>{icon}</span>}
        </div>
      )}
      {children}
    </div>
  )
}
