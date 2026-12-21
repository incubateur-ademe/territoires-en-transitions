import { toLocaleFixed } from '@/app/utils/to-locale-fixed';

const NBSP = ' ';

export const formatPourcentage = (ratio: number) =>
  `${toLocaleFixed(Math.round(ratio * 100), 0)}${NBSP}%`;

export const formatEvolution = (ratio: number) => {
  const signe = ratio > 0 ? '+' : ratio < 0 ? '−' : '';
  return `${signe}${toLocaleFixed(Math.abs(ratio * 100), 1)}${NBSP}%`;
};
