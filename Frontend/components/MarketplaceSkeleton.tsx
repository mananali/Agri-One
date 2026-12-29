export function MarketplaceHomeSkeleton() {
  return (
    <main className="phase6-skeleton-page" aria-busy="true" aria-label="Loading marketplace">
      <div className="phase6-skeleton-hero" />
      <section className="agri-container phase6-skeleton-section">
        <div className="phase6-skeleton-heading" />
        <div className="phase6-skeleton-grid">
          {Array.from({ length: 4 }, (_, index) => <div className="phase6-skeleton-card" key={index} />)}
        </div>
      </section>
    </main>
  );
}

export function ProductGridSkeleton() {
  return (
    <div className="phase6-skeleton-grid" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: 8 }, (_, index) => <div className="phase6-skeleton-card" key={index} />)}
    </div>
  );
}

export function ProductDetailsSkeleton() {
  return (
    <section className="agri-detail-card phase6-detail-skeleton" aria-busy="true" aria-label="Loading product details">
      <div className="phase6-skeleton-visual" />
      <div className="phase6-skeleton-copy"><div /><div /><div /><div /></div>
    </section>
  );
}
