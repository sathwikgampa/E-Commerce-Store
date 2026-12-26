import React, { useMemo, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Check, MessageCircle, SearchX, Share2, ShoppingBag, Star, Store, ThumbsUp, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { useProducts, useProductReviews, useCreateReview, useMarkReviewHelpful } from '../api/queries';
import { getUserProfile } from '../config/userAuth';
import { Product } from '../types';
import useCartStore, { getProductMaxStock } from '../store/cartStore';
import useWishlistStore from '../store/wishlistStore';
import ProductCard, { ProductCover } from '../components/ProductCard';
import QuickViewModal from '../components/QuickViewModal';
import { Breadcrumb } from '../components/ui/Breadcrumb';
import { QuantityStepper } from '../components/ui/QuantityStepper';
import { RatingStars } from '../components/ui/RatingStars';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { buttonClasses } from '../components/ui/Button';
import { ButtonToProgress, GlideTabs, LiquidHeartButton, MagneticWrapper, SkeletonHandoff } from '../components/ui/MotionPrimitives';
import { STORE, catalogPath, discountPercent, formatPrice } from '../components/landing/landingData';
import { FREE_DELIVERY_THRESHOLD, HOME_DELIVERY_FEE } from '../lib/pricing';
import { cn } from '../lib/utils';

type Tab = 'overview' | 'specs' | 'reviews';

const ProductDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: products = [], isLoading } = useProducts();
  const addToCart = useCartStore((s) => s.addToCart);
  const cartItems = useCartStore((s) => s.items);
  const toggleWishlist = useWishlistStore((s) => s.toggleWishlist);

  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [quickView, setQuickView] = useState<Product | null>(null);

  const product = products.find((p) => p._id === id || p.slug === id) ?? null;
  const saved = useWishlistStore((s) => (product ? s.items.some((i) => i._id === product._id) : false));
  const reviewTargetId = product?._id ?? id ?? '';
  const { data: reviews = [], isLoading: reviewsLoading } = useProductReviews(reviewTargetId);
  const createReviewMutation = useCreateReview(reviewTargetId);
  const markHelpfulMutation = useMarkReviewHelpful(reviewTargetId);

  const [reviewName, setReviewName] = useState(() => getUserProfile()?.name ?? '');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [helpfulVoted, setHelpfulVoted] = useState<Record<string, boolean>>({});
  const related = useMemo(() => {
    if (!product) return [];
    const same = products.filter((p) => p.category === product.category && p._id !== product._id);
    const others = products.filter((p) => p.category !== product.category && p._id !== product._id);
    return [...same, ...others].slice(0, 4);
  }, [products, product]);

  const detailSkeleton = (
    <div className="mx-auto grid max-w-store gap-10 px-5 py-10 sm:px-8 lg:grid-cols-2 lg:px-12" aria-busy="true">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-store-muted shimmer-sweep" />
      <div className="space-y-4 pt-4">
        <div className="relative h-3 w-24 overflow-hidden rounded bg-store-muted shimmer-sweep" />
        <div className="relative h-9 w-4/5 overflow-hidden rounded bg-store-muted shimmer-sweep" />
        <div className="relative h-4 w-1/3 overflow-hidden rounded bg-store-muted shimmer-sweep" />
        <div className="relative h-8 w-32 overflow-hidden rounded bg-store-muted shimmer-sweep" />
      </div>
      <span className="sr-only" role="status">Loading product…</span>
    </div>
  );

  if (!isLoading && !product) {
    return (
      <div className="mx-auto max-w-store px-5 py-16 sm:px-8 lg:px-12">
        <EmptyState
          icon={<SearchX />}
          title="We couldn't find that product"
          description="It may have been removed from the catalog, or the link is incorrect."
          action={<Link to="/books" className={buttonClasses('primary')}>Browse the catalog</Link>}
        />
      </div>
    );
  }

  const safeProduct = product ?? ({
    _id: '',
    title: '',
    author: '',
    price: 0,
    category: '',
    inStock: false,
    rating: 0,
  } as Product);

  const discount = discountPercent(safeProduct);
  const summary = safeProduct.description || safeProduct.desc;

  const maxStock = getProductMaxStock(safeProduct);
  const inCartQty = cartItems.find((i) => i.product._id === safeProduct._id)?.quantity ?? 0;
  const remainingStock = Math.max(0, maxStock - inCartQty);

  const handleAddToCart = () => {
    if (!product) return;
    const added = addToCart(product, quantity);
    if (!added) {
      toast.error(maxStock <= 0 ? 'Out of stock' : `Only ${maxStock} units available in stock`);
      return;
    }
    toast.success(`Added ${quantity} to cart`, {
      description: product.title,
      action: { label: 'View cart', onClick: () => navigate('/cart') },
    });
  };

  const handleToggleWishlist = () => {
    if (!product) return;
    toggleWishlist(product);
    toast(saved ? 'Removed from wishlist' : 'Saved to wishlist', { description: product.title });
  };

  const handleShare = async () => {
    if (!product) return;
    if (navigator.share) {
      navigator.share({ title: product.title, url: window.location.href }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  };

  // Only show specification rows the product actually has
  const specs = (
    [
      ['Author / brand', safeProduct.author],
      ['Publisher', safeProduct.publisher],
      ['Edition', safeProduct.edition],
      ['ISBN / SKU', safeProduct.isbn],
      ['Language / format', safeProduct.language],
      ['Pages / capacity', safeProduct.pages],
      ['Binding / material', safeProduct.binding],
      ['Curriculum', safeProduct.curriculum],
      ['Dimensions', safeProduct.dimensions],
      ['Weight', safeProduct.weight],
    ] as [string, string | undefined][]
  ).filter(([, value]) => Boolean(value)) as [string, string][];

  const whatsappHref = `https://wa.me/919949886640?text=${encodeURIComponent(
    `Hi Sri Thirumala Store, I would like to order: ${safeProduct.title} (Price: INR ${safeProduct.price})`
  )}`;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    ...(specs.length ? [{ id: 'specs' as Tab, label: 'Specifications' }] : []),
    { id: 'reviews', label: 'Ratings' },
  ];

  return (
    <SkeletonHandoff isLoading={isLoading || !product} skeleton={detailSkeleton}>
    <div className="mx-auto max-w-store px-5 pb-16 pt-6 sm:px-8 lg:px-12">
      <Breadcrumb
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Shop', href: '/books' },
          { label: safeProduct.category, href: catalogPath({ category: safeProduct.category }) },
          { label: safeProduct.title },
        ]}
      />

      <div className="mt-6 grid gap-8 lg:mt-8 lg:grid-cols-12 lg:gap-14">
        {/* Imagery */}
        <div className="lg:col-span-6">
          <div className="relative aspect-square overflow-hidden rounded-2xl bg-store-muted lg:sticky lg:top-28">
            <ProductCover product={safeProduct} priority alt={safeProduct.title} className={cn(!safeProduct.inStock && 'opacity-60')} />
            {safeProduct.badge && !/%|discount|off\b/i.test(safeProduct.badge) && (
              <span className="absolute left-4 top-4 rounded-md bg-white/95 px-2.5 py-1 text-xs font-medium text-store-charcoal">
                {safeProduct.badge}
              </span>
            )}
          </div>
        </div>

        {/* Purchase panel */}
        <div className="lg:col-span-6 lg:pt-2">
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-store-charcoal-light">{safeProduct.category}</p>
          <h1 className="mt-3 text-balance font-serif text-[30px] font-semibold leading-[1.1] tracking-tight text-store-charcoal sm:text-[38px]">
            {safeProduct.title}
          </h1>
          <p className="mt-2 text-[15px] text-store-charcoal-light">
            by <span className="font-medium text-store-charcoal">{safeProduct.author}</span>
            {safeProduct.publisher && <> · {safeProduct.publisher}</>}
          </p>

          {safeProduct.rating > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('reviews');
                document.getElementById('product-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="mt-3 rounded-sm"
            >
              <RatingStars rating={safeProduct.rating} size="md" />
            </button>
          )}

          <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[32px] font-semibold tabular leading-none text-store-charcoal">{formatPrice(safeProduct.price)}</span>
            {discount > 0 && (
              <>
                <span className="text-lg tabular text-store-charcoal-light line-through">
                  <span className="sr-only">Was </span>
                  {formatPrice(safeProduct.originalPrice!)}
                </span>
                <Badge variant="success">Save {discount}%</Badge>
              </>
            )}
          </div>
          <p className="mt-2 text-[13px] text-store-charcoal-light">Inclusive of all taxes</p>

          <div className="mt-5">
            {safeProduct.inStock ? (
              <Badge variant="success" dot>In stock — ready for pickup or local delivery</Badge>
            ) : (
              <Badge variant="danger" dot>Currently out of stock</Badge>
            )}
          </div>

          {summary && <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-store-charcoal-light">{summary}</p>}

          {/* Actions */}
          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-store-line pt-6">
            <QuantityStepper value={quantity} max={Math.max(1, remainingStock)} onChange={setQuantity} />
            <MagneticWrapper className="min-w-[10.5rem] flex-1">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={!safeProduct.inStock || maxStock <= 0}
                className={buttonClasses('primary', 'lg', true)}
              >
                <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
                {safeProduct.inStock && maxStock > 0 ? `Add to cart · ${formatPrice(safeProduct.price * quantity)}` : 'Out of stock'}
              </button>
            </MagneticWrapper>
            <LiquidHeartButton
              size="md"
              saved={saved}
              onClick={handleToggleWishlist}
              ariaLabel={saved ? 'Remove from wishlist' : 'Save to wishlist'}
              className="border-store-line"
            />
            <button type="button" onClick={handleShare} aria-label="Share this product" className={buttonClasses('secondary', 'icon', false, 'h-12 w-12')}>
              <Share2 className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-store-line bg-white text-[14px] font-medium text-store-charcoal transition-colors hover:bg-store-accent"
          >
            <MessageCircle className="h-4 w-4 text-[#128C7E]" aria-hidden="true" /> Order on WhatsApp ({STORE.phoneDisplay})
          </a>

          <ul className="mt-6 space-y-3 rounded-xl bg-white p-5 text-[14px] text-store-charcoal-light ring-1 ring-store-line">
            <li className="flex gap-3">
              <Store className="mt-0.5 h-4 w-4 shrink-0 text-store-primary" aria-hidden="true" />
              <span><strong className="font-medium text-store-charcoal">Free store pickup</strong> — Station Road, Kamareddy, {STORE.hours}</span>
            </li>
            <li className="flex gap-3">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-store-primary" aria-hidden="true" />
              <span>
                <strong className="font-medium text-store-charcoal">Home delivery in Kamareddy</strong> — free over {formatPrice(FREE_DELIVERY_THRESHOLD)}, otherwise {formatPrice(HOME_DELIVERY_FEE)}
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* Details tabs */}
      <section id="product-tabs" className="mt-16 scroll-mt-28">
        <div className="border-b border-store-line pb-3">
          <GlideTabs
            items={tabs.map((t) => ({ id: t.id, label: t.label }))}
            value={activeTab}
            onChange={setActiveTab}
            ariaLabel="Product information"
            className="bg-store-accent-dark p-1"
            pillClassName="bg-white shadow-card"
            activeTextClass="text-store-charcoal"
            inactiveTextClass="text-store-charcoal-light hover:text-store-charcoal"
          />
        </div>

        <div role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`} className="py-8">
          {activeTab === 'overview' && (
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">About this item</h2>
                <p className="mt-4 max-w-reading text-[16px] leading-[1.75] text-store-charcoal-light">
                  {summary || 'No description is available for this item yet.'}
                </p>
              </div>
              {safeProduct.features && safeProduct.features.length > 0 && (
                <div className="lg:col-span-5">
                  <h3 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-store-charcoal">Highlights</h3>
                  <ul className="mt-4 space-y-3">
                    {safeProduct.features.map((f) => (
                      <li key={f} className="flex gap-3 text-[15px] leading-relaxed text-store-charcoal-light">
                        <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {activeTab === 'specs' && (
            <dl className="max-w-2xl divide-y divide-store-line border-y border-store-line">
              {specs.map(([label, value]) => (
                <div key={label} className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-[14px] text-store-charcoal-light">{label}</dt>
                  <dd className="text-[14px] font-medium text-store-charcoal sm:col-span-2">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          {activeTab === 'reviews' && (
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-store-line pb-5">
                  {safeProduct.rating > 0 ? (
                    <div className="flex items-center gap-4">
                      <span className="text-5xl font-semibold tabular text-store-charcoal">{safeProduct.rating.toFixed(1)}</span>
                      <div>
                        <RatingStars rating={safeProduct.rating} size="md" showValue={false} />
                        <p className="mt-1 text-[13px] text-store-charcoal-light">
                          {reviews.length > 0 ? `${reviews.length} customer ${reviews.length === 1 ? 'review' : 'reviews'}` : 'Average customer rating'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[15px] text-store-charcoal-light">This item hasn't been rated yet.</p>
                  )}
                </div>

                {reviewsLoading ? (
                  <p className="text-[14px] text-store-charcoal-light">Loading reviews…</p>
                ) : reviews.length === 0 ? (
                  <p className="text-[14px] text-store-charcoal-light">
                    No written reviews yet. Be the first student or parent to share feedback!
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {reviews.map((rev) => (
                      <li key={rev._id} className="rounded-xl bg-white p-5 ring-1 ring-store-line">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-semibold text-store-charcoal">{rev.userName}</span>
                            {rev.verifiedPurchase && <Badge variant="success">Verified purchase</Badge>}
                          </div>
                          <span className="text-[12px] text-store-charcoal-light">
                            {new Date(rev.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <RatingStars rating={rev.rating} size="sm" showValue={false} />
                          {rev.title && <span className="text-[14px] font-medium text-store-charcoal">{rev.title}</span>}
                        </div>
                        <p className="mt-2 text-[14px] leading-relaxed text-store-charcoal-light">{rev.comment}</p>
                        <button
                          type="button"
                          disabled={helpfulVoted[rev._id] || markHelpfulMutation.isPending}
                          onClick={() => {
                            if (helpfulVoted[rev._id]) return;
                            setHelpfulVoted((prev) => ({ ...prev, [rev._id]: true }));
                            markHelpfulMutation.mutate(rev._id);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-store-line px-2.5 py-1 text-[12px] font-medium text-store-charcoal-light transition-colors hover:bg-store-muted disabled:opacity-60"
                        >
                          <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                          Helpful ({rev.helpfulCount})
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!reviewName.trim() || !reviewComment.trim()) {
                    toast.error('Please enter your name and review comment.');
                    return;
                  }
                  try {
                    await createReviewMutation.mutateAsync({
                      userName: reviewName.trim(),
                      rating: reviewRating,
                      title: reviewTitle.trim(),
                      comment: reviewComment.trim(),
                    });
                    setReviewTitle('');
                    setReviewComment('');
                    toast.success('Thank you! Your review has been posted.');
                  } catch {
                    toast.error('Could not submit review right now.');
                  }
                }}
                className="h-fit space-y-4 rounded-2xl bg-white p-6 ring-1 ring-store-line lg:col-span-5"
              >
                <h3 className="font-sans text-[16px] font-semibold text-store-charcoal">Write a review</h3>
                <div>
                  <label className="block text-[13px] font-medium text-store-charcoal">Your rating</label>
                  <div className="mt-1.5 flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setReviewRating(n)}
                        aria-label={`Rate ${n} out of 5 stars`}
                        className="rounded p-1 hover:bg-store-muted"
                      >
                        <Star
                          className={cn('h-5 w-5', n <= reviewRating ? 'fill-amber-500 text-amber-500' : 'text-store-line')}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="rev-name" className="block text-[13px] font-medium text-store-charcoal">Your name</label>
                  <input
                    id="rev-name"
                    type="text"
                    value={reviewName}
                    onChange={(e) => setReviewName(e.target.value)}
                    placeholder="Student or parent name"
                    className="mt-1 h-10 w-full rounded-lg border border-store-line px-3 text-[14px] text-store-charcoal focus:border-store-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rev-title" className="block text-[13px] font-medium text-store-charcoal">Title (optional)</label>
                  <input
                    id="rev-title"
                    type="text"
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="e.g. Clear diagrams and latest syllabus"
                    className="mt-1 h-10 w-full rounded-lg border border-store-line px-3 text-[14px] text-store-charcoal focus:border-store-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rev-comment" className="block text-[13px] font-medium text-store-charcoal">Review</label>
                  <textarea
                    id="rev-comment"
                    rows={3}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share how this book or stationery helped you…"
                    className="mt-1 w-full rounded-lg border border-store-line p-3 text-[14px] text-store-charcoal focus:border-store-primary focus:outline-none"
                  />
                </div>
                <ButtonToProgress
                  type="submit"
                  size="md"
                  fullWidth
                  isLoading={createReviewMutation.isPending}
                  progressLabel="Submitting review…"
                >
                  Submit review
                </ButtonToProgress>
              </form>
            </div>
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-8 border-t border-store-line pt-12">
          <div className="flex items-end justify-between gap-4">
            <h2 id="related-heading" className="font-serif text-[26px] font-semibold tracking-tight text-store-charcoal">
              You may also need
            </h2>
            <Link to={catalogPath({ category: safeProduct.category })} className="shrink-0 text-[14px] font-medium text-store-primary underline-offset-4 hover:underline">
              More in {safeProduct.category}
            </Link>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
            {related.map((p) => <ProductCard key={p._id} product={p} onQuickView={setQuickView} />)}
          </div>
        </section>
      )}

      <QuickViewModal product={quickView} isOpen={!!quickView} onClose={() => setQuickView(null)} />
    </div>
    </SkeletonHandoff>
  );
};

export default ProductDetail;
