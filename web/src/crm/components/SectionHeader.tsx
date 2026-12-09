import React from 'react'

interface SectionHeaderProps {
  title: string | React.ReactNode;
  subtitle?: string | React.ReactNode;
  badge?: string | React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  border?: boolean;
  style?: React.CSSProperties;
}

export function SectionHeader({
  title,
  subtitle,
  badge,
  size = 'md',
  border = true,
  style
}: SectionHeaderProps) {
  const fontSize = size === 'sm' ? '14px' : size === 'lg' ? '20px' : '18px';
  const fontWeight = size === 'sm' ? '700' : '900';

  return (
    <h2
      style={{
        fontSize,
        fontWeight,
        marginTop: 0,
        marginBottom: border ? '16px' : '12px',
        borderBottom: border ? '1px solid var(--line)' : 'none',
        paddingBottom: border ? '10px' : '0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        color: 'var(--ink)',
        ...style
      }}
    >
      <span>{title}</span>
      {subtitle && <span style={{ fontSize: '11px', fontWeight: '500', color: 'var(--muted)' }}>{subtitle}</span>}
      {badge && <span style={{ fontSize: '11px', fontWeight: '500', background: 'var(--accent-soft)', color: 'var(--accent)', padding: '2px 8px', borderRadius: '4px' }}>{badge}</span>}
    </h2>
  )
}
