import {
  ArticleRenderer,
  articleMediaUrls,
  type ArticleData,
} from '@metovia/article-renderer';
import '@metovia/article-renderer/styles.css';

export function MagazineArticle({ article }: { article: ArticleData }) {
  return (
    <ArticleRenderer
      article={article}
      mediaUrls={articleMediaUrls(article, (id) => '/media/' + id)}
    />
  );
}
