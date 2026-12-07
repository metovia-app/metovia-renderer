import type { FormsEvent } from './index';
export type FormsConfig = {
  target: string | HTMLElement;
  formId: string;
  apiBase?: string;
  theme?: 'default' | 'custom' | 'unstyled';
  branding?: boolean;
  onEvent?: (event: FormsEvent) => void;
};
export type FormsInstance = { destroy(): void; ready: Promise<void> };
