import React, { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error inside CRM console:', error, errorInfo)
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'radial-gradient(135deg, #111a1e 0%, #050a0c 100%)',
          color: '#fff',
          padding: '24px',
          fontFamily: 'Inter, system-ui, sans-serif',
          textAlign: 'center'
        }}>
          <div style={{
            background: 'rgba(255, 255, 255, 0.02)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 77, 77, 0.15)',
            borderRadius: '16px',
            padding: '40px 24px',
            maxWidth: '520px',
            boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
            display: 'grid',
            gap: '16px'
          }}>
            <span style={{ fontSize: '56px', display: 'block' }}>🛡️</span>
            <h2 style={{ fontSize: '22px', fontWeight: '900', color: '#ff4d4d', letterSpacing: '-0.02em', margin: 0 }}>
              CRM Safe-Mode Activated
            </h2>
            <p style={{ fontSize: '14px', color: 'rgba(255, 255, 255, 0.7)', lineHeight: '1.5', margin: 0 }}>
              An unexpected layout rendering exception was intercepted. SellSpace's Error Boundary protected the presentation shell from crashing or displaying a blank screen.
            </p>
            {this.state.error && (
              <pre style={{
                background: 'rgba(0,0,0,0.3)',
                padding: '12px',
                borderRadius: '8px',
                fontSize: '11px',
                color: '#ff9999',
                textAlign: 'left',
                overflowX: 'auto',
                border: '1px solid rgba(255,255,255,0.05)',
                fontFamily: 'monospace',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all'
              }}>
                {this.state.error.toString()}
              </pre>
            )}
            <div style={{ marginTop: '8px', display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  background: '#00a651',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '10px 20px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  fontSize: '13px',
                  boxShadow: '0 4px 12px rgba(0, 166, 81, 0.3)'
                }}
              >
                🔄 Refresh Session
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.clear();
                  window.location.href = '/app';
                }}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '10px 20px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  fontSize: '13px'
                }}
              >
                🧹 Reset App Cache
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
