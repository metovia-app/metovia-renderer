import styles from './styles.css';
import { createElement } from 'react';
import { publicArticleDetailSchema } from '@metovia/renderer-contracts/content';
import { ArticleRenderer, type ArticleRendererProps } from './index';
import { mountBrowserContent } from '@metovia/renderer-contracts/browser-mount';
export async function init(
  config: Omit<ArticleRendererProps, 'article'> & {
    target: string | Element;
    article: unknown;
    onReady?: () => void;
    onError?: (code: string) => void;
  },
) {
  return mountBrowserContent(
    config,
    config.theme === 'unstyled',
    () =>
      createElement(ArticleRenderer, {
        ...config,
        article: publicArticleDetailSchema.parse(config.article),
      }),
    styles,
  );
}
