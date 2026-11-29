// Shared layout rules use Astryx tokens (plus the two local tokens in theme.ts)
// so pages stay fluid without embedding raw colours or spacing in components.

export const pageStyle = {
  width: '100%',
  maxWidth: 'var(--breakpoint-xl)',
  minWidth: 0,
  marginInline: 'auto',
} as const;

export const wrapStyle = { minWidth: 0, overflowWrap: 'anywhere' } as const;

export const labelStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--spacing-1)',
  width: '100%',
  minWidth: 0,
} as const;

export const formStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--spacing-2)',
  minWidth: 0,
} as const;

export const controlStyle = {
  width: '100%',
  minWidth: 0,
  minHeight: 'var(--cafe-control-min-height)',
  padding: 'var(--spacing-2)',
  borderWidth: 'var(--border-width)',
  borderStyle: 'solid',
  borderColor: 'var(--color-border-emphasized)',
  borderRadius: 'var(--radius-element)',
  backgroundColor: 'var(--color-background-surface)',
  color: 'var(--color-text-primary)',
  fontFamily: 'var(--font-family-body)',
  fontSize: 'var(--text-body-size)',
} as const;
