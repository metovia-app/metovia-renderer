import styles from './styles.css';
import { createElement } from 'react';
import {
  publicIdSchema,
  publicCategorySchema,
  publicArticlePageSchema,
} from '@metovia/renderer-contracts/content';
import { CategoryArticleList, type CategoryArticleListProps } from './index';
import {
  mountBrowserContent,
  type BrowserLifecycle,
} from '@metovia/renderer-contracts/browser-mount';

export async function init(
  config: Omit<CategoryArticleListProps, 'articles' | 'category'> &
    BrowserLifecycle & {
      articles: unknown;
      category: unknown;
    },
) {
  return mountBrowserContent(
    config,
    config.theme === 'unstyled',
    () => {
      const publicationId = publicIdSchema.parse(config.publicationId);
      const category =
        config.category === null
          ? null
          : publicCategorySchema.parse(config.category);
      const articles = publicArticlePageSchema.parse({
        data: config.articles,
        page: { nextCursor: null },
      }).data;
      if (
        !articles.every(
          (a) =>
            a.publicationId === publicationId &&
            category !== null &&
            a.category?.id === category.id,
        )
      )
        throw new Error('Invalid category/publication context');
      const data = { publicationId, category, articles };
      return createElement(CategoryArticleList, { ...config, ...data });
    },
    styles,
  );
}
