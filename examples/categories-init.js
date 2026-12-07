// Data are already authorized and validated by the host backend. No API fetch.
void (async () => {
  const data = JSON.parse(document.querySelector('#category-data').textContent);
  const failed = (target) => () => {
    target.textContent = 'Inhalte derzeit nicht verfügbar.';
  };
  const navigation = document.querySelector('#categories');
  const category = document.querySelector('#category');
  window.categoryNavigation = await window.MetoviaCategoryNavigation.init({
    target: navigation,
    publicationId: data.publicationId,
    categories: data.categories,
    theme: { mode: 'auto' },
    link: (slug) => '/categories/' + encodeURIComponent(slug),
    onError: failed(navigation),
  });
  window.categoryWidget = await window.MetoviaCategory.init({
    target: category,
    publicationId: data.publicationId,
    category: data.category,
    articles: data.articles,
    mediaUrls: data.mediaUrls,
    layout: 'grid',
    theme: { mode: 'auto' },
    onError: failed(category),
  });
  // SPA teardown: both destroy() methods are independent and idempotent.
})();
