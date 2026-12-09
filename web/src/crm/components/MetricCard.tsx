import React from 'react'

interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  color?: string;
  icon?: string;
  subtitle?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export function MetricCard({
  label,
  value,
  color,
  icon,
  subtitle,
  className = 'glass-card',
  style
}: MetricCardProps) {
  if (icon) {
    return (
      <article
        style={{
          background: '#fff',
          border: '1px solid var(--line)',
          borderRadius: '12px',
          padding: '18px',
          display: 'grid',
          gap: '4px',
          position: 'relative',
          ...style
        }}
      >
        <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
          {label}
        </span>
        <strong style={{ fontSize: '32px', fontWeight: '950', letterSpacing: '-0.03em', color }}>
          {value}
        </strong>
        {subtitle && (
          <span style={{ fontSize: '12.5px', color: 'var(--muted)', display: 'block' }}>
            {subtitle}
          </span>
        )}
        <span style={{ position: 'absolute', right: '14px', top: '14px', fontSize: '18px' }}>
          {icon}
        </span>
      </article>
    )
  }

  // Simple card style supporting optional border-bottom, custom padding, and shadows
  return (
    <div
      className={className}
      style={{
        background: '#fff',
        border: '1px solid var(--line)',
        padding: '16px',
        borderRadius: '12px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
        ...style
      }}
    >
      <span style={{ display: 'block', fontSize: '11.5px', color: 'var(--muted)', textTransform: 'uppercase', fontWeight: '800', letterSpacing: '0.04em' }}>
        {label}
      </span>
      <strong style={{ display: 'block', fontSize: '24px', fontWeight: '950', margin: '8px 0 2px', color, letterSpacing: '-0.02em' }}>
        {value}
      </strong>
      {subtitle && (
        <span style={{ fontSize: '12.5px', color: 'var(--muted)', display: 'block' }}>
          {subtitle}
        </span>
      )}
    </div>
  )
}
