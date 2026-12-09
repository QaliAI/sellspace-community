import type { CSSProperties } from 'react'

type BrandLogoVariant = 'full' | 'mark'
type BrandLogoTone = 'dark' | 'light'
type BrandLogoSize = 'sm' | 'md' | 'lg'

type BrandLogoProps = {
  variant?: BrandLogoVariant
  tone?: BrandLogoTone
  size?: BrandLogoSize
  className?: string
}

const logoSources: Record<BrandLogoVariant, Record<BrandLogoTone, string>> = {
  full: {
    dark: '/brand/sellspace-logo.svg',
    light: '/brand/sellspace-logo-light.svg',
  },
  mark: {
    dark: '/brand/sellspace-mark.svg',
    light: '/brand/sellspace-mark-light.svg',
  },
}

const logoSizes: Record<BrandLogoVariant, Record<BrandLogoSize, CSSProperties>> = {
  full: {
    sm: { width: 132 },
    md: { width: 176 },
    lg: { width: 230 },
  },
  mark: {
    sm: { width: 24 },
    md: { width: 32 },
    lg: { width: 48 },
  },
}

export default function BrandLogo({
  variant = 'full',
  tone = 'dark',
  size = 'md',
  className,
}: BrandLogoProps) {
  return (
    <img
      src={logoSources[variant][tone]}
      alt="sellspace.ai"
      className={className}
      style={{ display: 'block', height: 'auto', ...logoSizes[variant][size] }}
    />
  )
}
