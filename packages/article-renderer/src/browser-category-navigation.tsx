import styles from './styles.css';
import { createElement } from 'react';
import {
  publicCategoriesResponseSchema,
  publicIdSchema,
} from '@metovia/renderer-contracts/content';
import { CategoryNavigationWidget, type CategoryWidgetStyle } from './index';
import {
  mountBrowserContent,
  type BrowserLifecycle,
} from '@metovia/renderer-contracts/browser-mount';

export async function init(
  config: BrowserLifecycle &
    CategoryWidgetStyle & {
      publicationId: string;
      categories: unknown;
      link: (slug: string) => string;
    },
) {
  return mountBrowserContent(
    config,
    config.theme === 'unstyled',
    () => {
      publicIdSchema.parse(config.publicationId);
      if (typeof config.link !== 'function')
        throw new Error('Missing category link resolver');
      const categories = publicCategoriesResponseSchema.parse({
        data: config.categories,
      }).data;
      return createElement(CategoryNavigationWidget, { ...config, categories });
    },
    styles,
  );
}
