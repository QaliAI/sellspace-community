import React from 'react'

interface StatusBadgeProps {
  status: string;
  variant?: 'lead' | 'tour' | 'interest' | 'simple';
  style?: React.CSSProperties;
}

export function StatusBadge({ status, variant = 'simple', style }: StatusBadgeProps) {
  if (variant === 'interest') {
    return (
      <span
        style={{
          padding: '3px 8px',
          fontSize: '11px',
          borderRadius: '12px',
          background: 'var(--soft)',
          fontWeight: '800',
          color: 'var(--muted)',
          ...style
        }}
      >
        {status}
      </span>
    )
  }

  if (variant === 'lead') {
    const isNew = status === 'New Inquiry';
    const isLost = status === 'Lost';
    const isWon = status.startsWith('Won');
    
    let color = 'var(--muted)';
    let bg = 'var(--soft)';
    
    if (isNew) {
      color = '#D97706';
      bg = '#FEF3C7';
    } else if (isWon) {
      color = 'var(--green-dark)';
      bg = 'var(--green-soft)';
    } else if (isLost) {
      color = '#e74c3c';
      bg = '#fde8e8';
    }

    return (
      <span
        style={{
          padding: '3px 8px',
          fontSize: '11px',
          borderRadius: '12px',
          background: bg,
          fontWeight: '800',
          color,
          ...style
        }}
      >
        {status}
      </span>
    )
  }

  // Fallback / simple style
  return (
    <span
      style={{
        fontWeight: '800',
        ...style
      }}
    >
      {status}
    </span>
  )
}
