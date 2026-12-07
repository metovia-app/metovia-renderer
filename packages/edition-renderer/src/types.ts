import type { EditionRendererProps } from './index';
export type EditionEvent =
  | { type: 'loading' | 'ready' | 'destroyed'; view: 'list' | 'detail' }
  | {
      type: 'error';
      code: 'invalid_configuration' | 'target_unavailable';
      view: 'list' | 'detail';
    };
export type EditionConfig = Omit<EditionRendererProps, 'data'> & {
  target: string | Element;
  data: unknown;
  onReady?: () => void;
  onError?: (code: 'invalid_configuration' | 'target_unavailable') => void;
  onEvent?: (event: EditionEvent) => void;
};
export type EditionInstance = {
  destroy: () => void;
  update: (data: unknown) => Promise<boolean>;
};
