import {
  RiCheckboxCircleFill,
  RiInformationFill,
  RiSpamFill,
} from '@remixicon/react';
import { createElement } from 'react';
import { IconValue } from '../Icon';
export type AlertState = 'info' | 'error' | 'success' | 'warning';

export const stateToIcon: Record<AlertState, IconValue> = {
  info: createElement(RiInformationFill),
  error: createElement(RiSpamFill),
  success: createElement(RiCheckboxCircleFill),
  warning: createElement(RiInformationFill),
};

export const alertClassnames: Record<
  AlertState,
  {
    text: string;
    background: string;
    border: string;
  }
> = {
  info: {
    text: 'text-info-1',
    background: 'bg-info-2',
    border: 'border-[0.5px] border-info-3',
  },
  error: {
    text: 'text-error-1',
    background: 'bg-error-2',
    border: 'border-[0.5px] border-error-3',
  },
  success: {
    text: 'text-success-1',
    background: 'bg-success-2',
    border: 'border-[0.5px] border-success-3',
  },
  warning: {
    text: 'text-warning-1',
    background: 'bg-warning-2',
    border: 'border-[0.5px] border-warning-3',
  },
};
