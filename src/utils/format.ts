import type { TransportType } from '../types/x4';

export function formatNum(val: number, maxDecimals = 1): string {
  if (!Number.isFinite(val)) return '0';
  if (Math.abs(val) < 1e-6) return '0';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function formatVolume(m3: number): string {
  if (!Number.isFinite(m3) || m3 <= 0) return '0 m³';
  if (m3 >= 1_000_000) {
    return `${(m3 / 1_000_000).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}M m³`;
  }
  if (m3 >= 10_000) {
    return `${(m3 / 1_000).toLocaleString('en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}k m³`;
  }
  return `${Math.round(m3).toLocaleString('en-US')} m³`;
}

export function formatCredits(cr: number): string {
  const abs = Math.abs(cr);
  const sign = cr < -0.5 ? '-' : cr > 0.5 ? '+' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(2)}M Cr`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(1)}k Cr`;
  }
  return `${sign}${Math.round(abs)} Cr`;
}

export const TRANSPORT_META: Record<
  TransportType,
  {
    badgeClass: string;
    barClass: string;
    borderClass: string;
    textClass: string;
  }
> = {
  container: {
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    barClass: 'bg-cyan-400',
    borderClass: 'border-cyan-500/30',
    textClass: 'text-cyan-300',
  },
  solid: {
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    barClass: 'bg-amber-400',
    borderClass: 'border-amber-500/30',
    textClass: 'text-amber-300',
  },
  liquid: {
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    barClass: 'bg-sky-400',
    borderClass: 'border-sky-500/30',
    textClass: 'text-sky-300',
  },
};
