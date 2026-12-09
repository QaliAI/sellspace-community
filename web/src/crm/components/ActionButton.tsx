import React from 'react'

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string | React.ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | string;
}

export function ActionButton({
  label,
  onClick,
  type = 'button',
  variant = 'primary',
  disabled = false,
  className,
  style,
  ...props
}: ActionButtonProps) {
  const finalClassName = className || `button ${variant}`
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={finalClassName}
      style={style}
      {...props}
    >
      {label}
    </button>
  )
}
