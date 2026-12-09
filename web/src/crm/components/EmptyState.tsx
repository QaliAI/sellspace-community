import React from 'react'

interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  style?: React.CSSProperties;
}

export function EmptyState({ icon, title, description, style }: EmptyStateProps) {
  return (
    <div
      style={{
        display: 'grid',
        placeItems: 'center',
        textAlign: 'center',
        padding: '24px 16px',
        background: '#fafafa',
        border: '1.5px dashed var(--line)',
        borderRadius: '8px',
        width: '100%',
        boxSizing: 'border-box',
        ...style
      }}
    >
      <div>
        {icon && <span style={{ fontSize: '24px', display: 'block', marginBottom: '4px' }}>{icon}</span>}
        <strong style={{ display: 'block', fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>{title}</strong>
        {description && <span style={{ display: 'block', fontSize: '10.5px', color: 'var(--muted)', marginTop: '2px' }}>{description}</span>}
      </div>
    </div>
  )
}
