import {
  ArticleContentView,
  type ContentNode,
} from '@metovia/article-renderer';
import type { EditionRendererProps } from '@metovia/edition-renderer';
import type { FormRendererProps } from '@metovia/forms-renderer';
import type { AsatConfig } from '@metovia/asat-renderer/headless';
import type { PublicForm } from '@metovia/forms-renderer/headless';

export type PublicTypes = [
  EditionRendererProps,
  FormRendererProps,
  AsatConfig,
  PublicForm,
];
const content: ContentNode = { type: 'doc' };
export const article = (
  <ArticleContentView content={content} headingOffset={1} />
);
