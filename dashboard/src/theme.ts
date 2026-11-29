import { defineTheme, type TokenValue } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';

const tokens: Record<string, TokenValue> = {
  '--color-background-body': ['#f7f1e8', '#1b1b1b'],
  '--color-background-surface': ['#ffffff', '#262626'],
  '--color-background-card': ['#ffffff', '#1b1b1b'],
  '--color-accent': ['#6b443d', '#ddaa61'],
  '--color-on-accent': ['#ffffff', '#1c1b1a'],
  '--color-text-primary': ['#1c1b1a', '#f7f1e8'],
  '--color-text-secondary': ['#4a4741', '#a8a5a0'],
  '--color-text-disabled': ['#838280', '#525252'],
  '--color-border': ['#e1dcd3', '#ffffff1A'],
  '--color-border-emphasized': ['#cccac7', '#525252'],
  '--color-success': ['#198100', '#64af4c'],
  '--color-warning': '#ffce2f',
  '--color-error': ['#c9303a', '#ff705d'],
  '--color-info': ['#0074e2', '#6d9cfe'],
  '--color-skeleton': ['#d4d4d4', '#525252'],
};

const localTokens: Record<string, TokenValue> = {
  '--breakpoint-xl': '80rem',
  '--cafe-control-min-height': '2.75rem',
  '--color-espresso': '#39221e',
  '--color-gold': '#af751b',
  '--color-ochre': '#bc924c',
  '--color-forest': '#224228',
  '--color-olive': '#5c6f5d',
  '--color-sage': '#849671',
  '--color-sage-pale': '#ced4b8',
};

export const cafeTheme = defineTheme({
  name: 'cafe',
  extends: neutralTheme,
  tokens,
  localTokens,
});
