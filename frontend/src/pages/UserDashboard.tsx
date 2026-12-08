import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MailX, MapPin, MessageCircle, Package, ShoppingBag, Trash2, User } from 'lucide-react';
import { toast } from 'sonner';
import useWishlistStore from '../store/wishlistStore';
import useCartStore from '../store/cartStore';
import { useCancelOrder, useOrders } from '../api/queries';
import { deleteCustomerAccount, getUserProfile, logoutCustomer, unsubscribeCustomerEmail } from '../config/userAuth';
import { clearSavedOrders, getSavedOrders, updateSavedOrderStatus } from '../lib/orderHistory';
import { Order } from '../types';
import { ProductCover } from '../components/ProductCard';
import { Breadcrumb } from '../components/ui/Breadcrumb';
import { EmptyState } from '../components/ui/EmptyState';
import { Badge } from '../components/ui/Badge';
import { Button, buttonClasses } from '../components/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/Dialog';
import { STORE, formatPrice } from '../components/landing/landingData';
import { cn } from '../lib/utils';

type Tab = 'orders' | 'wishlist' | 'account';

const STATUS: Record<string, { label: string; variant: 'warning' | 'info' | 'success' | 'danger' }> = {
  Pending: { label: 'Awaiting confirmation', variant: 'warning' },
  Confirmed: { label: 'Confirmed', variant: 'info' },
  Delivered: { label: 'Completed', variant: 'success' },
  Cancelled: { label: 'Cancelled', variant: 'danger' },
};

const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

const UserDashboard: React.FC = () => {
  const [tab, setTab] = useState<Tab>('orders');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const wishlist = useWishlistStore((s) => s.items);
  const toggleWishlist = useWishlistStore((s) => s.toggleWishlist);
  const addToCart = useCartStore((s) => s.addToCart);
  const clearCart = useCartStore((s) => s.clearCart);
  const cartCount = useCartStore((s) => s.items.reduce((n, i) => n + i.quantity, 0));
  const { data: allOrders = [], isLoading: ordersLoading } = useOrders('customer');
  const cancelOrderMutation = useCancelOrder();
  const [profile, setProfile] = useState(() => getUserProfile());
  const [orderReloadKey, setOrderReloadKey] = useState(0);

  // Combine server orders for signed-in user with locally saved guest orders
  const myOrders = useMemo(() => {
    void orderReloadKey;
    const byId = new Map<string, (typeof allOrders)[number]>();
    for (const o of allOrders) {
      if (o._id) byId.set(o._id, o);
    }
    for (const localOrder of getSavedOrders()) {
      const serverMatch = byId.get(localOrder._id);
      if (serverMatch) {
        byId.set(localOrder._id, { ...localOrder, ...serverMatch });
      } else {
        byId.set(localOrder._id, localOrder);
      }
    }
    return Array.from(byId.values());
  }, [allOrders, orderReloadKey]);

  const tabs: { id: Tab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'orders', label: 'Orders', icon: <Package className="h-4 w-4" />, count: myOrders.length },
    { id: 'wishlist', label: 'Wishlist', icon: <Heart className="h-4 w-4" />, count: wishlist.length },
    { id: 'account', label: 'Account', icon: <User className="h-4 w-4" /> },
  ];

  return (
    <div className="mx-auto max-w-store px-5 pb-16 pt-6 sm:px-8 lg:px-12">
      <Breadcrumb items={[{ label: 'Home', href: '/home' }, { label: 'My account' }]} />

      <header className="mt-6 flex flex-wrap items-end justify-between gap-4 border-b border-store-line pb-8">
        <div>
          <h1 className="font-serif text-[34px] font-semibold tracking-tight text-store-charcoal sm:text-[40px]">My account</h1>
          <p className="mt-2 max-w-xl text-[15px] text-store-charcoal-light">
            Orders, saved items and your cart are kept on this device.
          </p>
        </div>
        <dl className="flex gap-8 text-[14px]">
          <div>
            <dt className="text-store-charcoal-light">Orders</dt>
            <dd className="text-xl font-semibold tabular">{myOrders.length}</dd>
          </div>
          <div>
            <dt className="text-store-charcoal-light">Saved</dt>
            <dd className="text-xl font-semibold tabular">{wishlist.length}</dd>
          </div>
          <div>
            <dt className="text-store-charcoal-light">In cart</dt>
            <dd className="text-xl font-semibold tabular">{cartCount}</dd>
          </div>
        </dl>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[13rem_1fr] lg:gap-12">
        <nav aria-label="Account sections">
          <ul role="tablist" className="flex gap-1 overflow-x-auto hide-scrollbar lg:flex-col">
            {tabs.map((t, idx) => (
              <li key={t.id} className="shrink-0">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                      e.preventDefault();
                      setTab(tabs[(idx + 1) % tabs.length].id);
                    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                      e.preventDefault();
                      setTab(tabs[(idx - 1 + tabs.length) % tabs.length].id);
                    }
                  }}
                  className={cn(
                    'flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-[14px] font-medium transition-colors',
                    tab === t.id ? 'bg-store-charcoal text-white' : 'text-store-charcoal-light hover:bg-store-accent-dark hover:text-store-charcoal'
                  )}
                >
                  {t.icon}
                  {t.label}
                  {t.count !== undefined && t.count > 0 && <span className="ml-auto text-xs tabular opacity-75">{t.count}</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <section role="tabpanel" aria-label={tabs.find((t) => t.id === tab)?.label} className="min-w-0">
          {tab === 'orders' &&
            (myOrders.length === 0 ? (
              <EmptyState
                icon={<Package />}
                title="No orders yet"
                description="Orders you place from this device will show here, along with their status."
                action={<Link to="/books" className={buttonClasses('primary')}>Start shopping</Link>}
                className="rounded-xl border border-dashed border-store-line"
              />
            ) : (
              <ul className="space-y-4">
                {myOrders.map((order) => {
                  const status = STATUS[order.status] ?? STATUS.Pending;
                  return (
                    <li key={order._id} className="rounded-xl bg-white ring-1 ring-store-line">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-store-line px-5 py-3.5">
                        <div className="text-[14px]">
                          <span className="font-mono font-semibold text-store-charcoal">#{order._id}</span>
                          <span className="text-store-charcoal-light"> · {formatDate(order.createdAt)}</span>
                        </div>
                        <Badge variant={status.variant} dot>{status.label}</Badge>
                      </div>
                      <div className="grid gap-4 px-5 py-4 sm:grid-cols-[1fr_auto]">
                        <ul className="space-y-1.5 text-[14px]">
                          {order.items.map((it, i) => (
                            <li key={i} className="flex gap-2 text-store-charcoal">
                              <span className="tabular text-store-charcoal-light">{it.quantity}×</span>
                              <span className="min-w-0 truncate">{it.title}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="text-[14px] sm:text-right">
                          <p className="text-lg font-semibold tabular">{formatPrice(order.totalAmount)}</p>
                          <p className="text-store-charcoal-light">
                            {order.deliveryType === 'delivery' ? 'Home delivery' : 'Store pickup'} ·{' '}
                            {order.paymentMethod === 'UPI' ? 'UPI' : order.paymentMethod === 'ONLINE' ? 'Online' : 'Cash'}
                          </p>
                          {order.pickupVerificationCode && order.status !== 'Delivered' && order.status !== 'Cancelled' && (
                            <p className="mt-1 font-mono text-[12px] text-store-primary">
                              Pickup code: {order.pickupVerificationCode}
                            </p>
                          )}
                          {order.status === 'Pending' && order._id && profile && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(order)}
                              className="mt-2 inline-flex text-[12px] font-medium text-rose-700 hover:underline"
                            >
                              Cancel order
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
                {ordersLoading && <li className="text-[13px] text-store-charcoal-light">Checking for status updates…</li>}
              </ul>
            ))}

          {tab === 'wishlist' &&
            (wishlist.length === 0 ? (
              <EmptyState
                icon={<Heart />}
                title="Nothing saved yet"
                description="Tap the heart on any product to keep it here for later."
                action={<Link to="/books" className={buttonClasses('primary')}>Browse the catalog</Link>}
                className="rounded-xl border border-dashed border-store-line"
              />
            ) : (
              <ul className="divide-y divide-store-line border-y border-store-line">
                {wishlist.map((item) => (
                  <li key={item._id} className="flex gap-4 py-4">
                    <Link to={`/book/${item._id}`} tabIndex={-1} aria-label={item.title} className="h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-store-muted">
                      <ProductCover product={item} />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <Link to={`/book/${item._id}`} className="line-clamp-2 text-[15px] font-semibold text-store-charcoal hover:text-store-primary">
                        {item.title}
                      </Link>
                      <p className="truncate text-[13px] text-store-charcoal-light">{item.author}</p>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                        <span className="text-[15px] font-semibold tabular">{formatPrice(item.price)}</span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              toggleWishlist(item);
                              toast('Removed from wishlist', { description: item.title });
                            }}
                            className={buttonClasses('ghost', 'sm')}
                            aria-label={`Remove ${item.title} from wishlist`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={!item.inStock}
                            onClick={() => {
                              const added = addToCart(item);
                              if (!added) {
                                toast.error('Maximum available stock reached');
                                return;
                              }
                              toast.success('Added to cart', { description: item.title });
                            }}
                            className={buttonClasses('dark', 'sm')}
                          >
                            <ShoppingBag className="h-4 w-4" aria-hidden="true" /> {item.inStock ? 'Add to cart' : 'Out of stock'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ))}

          {tab === 'account' && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-white p-6 ring-1 ring-store-line">
                <h2 className="font-sans text-[16px] font-semibold">Profile</h2>
                {profile ? (
                  <>
                    <dl className="mt-3 space-y-1.5 text-[14px]">
                      <div>
                        <dt className="text-store-charcoal-light">Name</dt>
                        <dd className="font-medium text-store-charcoal">{profile.name}</dd>
                      </div>
                      <div>
                        <dt className="text-store-charcoal-light">Email</dt>
                        <dd className="font-medium text-store-charcoal">{profile.email}</dd>
                      </div>
                    </dl>
                    <div className="mt-5 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          logoutCustomer();
                          setProfile(null);
                          toast.success('Signed out');
                        }}
                        className={buttonClasses('secondary', 'md')}
                      >
                        Sign out
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await unsubscribeCustomerEmail(profile.email);
                            toast.success('Unsubscribed from optional store emails');
                          } catch {
                            toast.error('Could not update email preferences right now');
                          }
                        }}
                        className={buttonClasses('ghost', 'md')}
                      >
                        <MailX className="h-4 w-4" aria-hidden="true" /> Unsubscribe emails
                      </button>
                    </div>
                    <div className="mt-5 border-t border-store-line pt-4">
                      <button
                        type="button"
                        onClick={() => setDeleteDialogOpen(true)}
                        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-rose-700 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete my account &amp; personal data
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-[14px] leading-relaxed text-store-charcoal-light">
                      Sign in to sync your orders and reviews across sessions, or request deletion of previously stored data under{' '}
                      <Link to="/privacy#data-deletion" className="font-medium text-store-primary underline underline-offset-2">
                        Privacy &amp; Data Deletion
                      </Link>.
                    </p>
                    <Link to="/login" className={buttonClasses('secondary', 'md', false, 'mt-5')}>Sign in</Link>
                  </>
                )}
              </div>
              <div className="rounded-xl bg-white p-6 ring-1 ring-store-line">
                <h2 className="font-sans text-[16px] font-semibold">Need help with an order?</h2>
                <ul className="mt-3 space-y-2.5 text-[14px] text-store-charcoal-light">
                  <li className="flex gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {STORE.address}</li>
                  <li className="flex gap-2.5"><MessageCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {STORE.phoneDisplay} · {STORE.hours}</li>
                </ul>
                <a href={STORE.whatsappHref} target="_blank" rel="noreferrer" className={buttonClasses('secondary', 'md', false, 'mt-5')}>
                  Message on WhatsApp
                </a>
              </div>
            </div>
          )}
        </section>
      </div>
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              This permanently removes your account from our database and anonymizes personal contact details on past orders. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isDeleting}
              onClick={async () => {
                setIsDeleting(true);
                try {
                  await deleteCustomerAccount();
                  clearCart();
                  clearSavedOrders();
                  localStorage.removeItem('bookstore-wishlist');
                  setProfile(null);
                  setDeleteDialogOpen(false);
                  toast.success('Your account and personal data have been deleted.');
                } catch {
                  toast.error('Could not delete account right now. Please try again.');
                } finally {
                  setIsDeleting(false);
                }
              }}
            >
              Confirm deletion
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Cancel this order?</DialogTitle>
            <DialogDescription>
              Order #{cancelTarget?.orderId || cancelTarget?._id} will be cancelled and its items returned to store stock.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setCancelTarget(null)}>
              Keep order
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={cancelOrderMutation.isPending}
              onClick={async () => {
                if (!cancelTarget?._id) return;
                try {
                  await cancelOrderMutation.mutateAsync(cancelTarget._id);
                  updateSavedOrderStatus(cancelTarget._id, 'Cancelled');
                  setOrderReloadKey((k) => k + 1);
                  setCancelTarget(null);
                  toast.success('Order cancelled and stock restored');
                } catch (err: unknown) {
                  const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
                  toast.error(msg || 'Could not cancel this order');
                }
              }}
            >
              Confirm cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UserDashboard;
