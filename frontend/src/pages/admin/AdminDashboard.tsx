import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle,
  BookPlus,
  CheckCircle2,
  ExternalLink,
  Eye,
  IndianRupee,
  LayoutGrid,
  Library,
  List,
  PackageCheck,
  PackagePlus,
  Pencil,
  Receipt,
  ShieldAlert,
  Store,
  Trash2,
  Truck,
  Upload,
  Users,
} from 'lucide-react';
import {
  useProducts,
  useOrders,
  useCreateProduct,
  useUpdateProduct,
  useDeleteProduct,
  useUploadProductImage,
  useUpdateOrderStatus,
  useTransactions,
  useUpdateTransactionStatus,
  useAdminUsers,
  useDataDeletionRequests,
  useProcessDeletionRequest,
} from '../../api/queries';
import { Product, Order, PaymentTransaction } from '../../types';
import { useInventoryStore } from '../../store/inventoryStore';
import { PageHeader, Panel, StatTile, MonoTag, table } from '../../components/admin/AdminUI';
import { Badge } from '../../components/ui/Badge';
import { Button, buttonClasses } from '../../components/ui/Button';
import { SearchInput } from '../../components/ui/SearchInput';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/Dialog';
import { ProductCover } from '../../components/ProductCard';
import { formatPrice } from '../../components/landing/landingData';
import { cn } from '../../lib/utils';

type TabType = 'pickups' | 'orders' | 'products' | 'transactions' | 'users';
type Status = Order['status'];
type OrderFilter = 'ALL' | Status;
type TxnFilter = 'ALL' | PaymentTransaction['status'];

const CATEGORY_OPTIONS = [
  'Textbooks',
  'Notebooks',
  'School Supplies',
  'Engineering Materials',
  'Question Banks',
  'Competitive Exam Books',
  'School Bags',
  'College Bags',
];

const STATUS_BADGE: Record<Status, { label: string; variant: 'warning' | 'info' | 'success' | 'danger' }> = {
  Pending: { label: 'Pending', variant: 'warning' },
  Confirmed: { label: 'Confirmed', variant: 'info' },
  Delivered: { label: 'Delivered / collected', variant: 'success' },
  Cancelled: { label: 'Cancelled', variant: 'danger' },
};

const TXN_BADGE: Record<PaymentTransaction['status'], { label: string; variant: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  PENDING: { label: 'Pending', variant: 'warning' },
  SUCCESS: { label: 'Paid', variant: 'success' },
  FAILED: { label: 'Failed', variant: 'danger' },
  REFUNDED: { label: 'Refunded', variant: 'neutral' },
};

interface ProductFormState {
  title: string;
  author: string;
  publisher: string;
  category: string;
  price: string;
  originalPrice: string;
  stock: string;
  isbn: string;
  badge: string;
  image: string;
  description: string;
  inStock: boolean;
}

const EMPTY_PRODUCT: ProductFormState = {
  title: '',
  author: '',
  publisher: '',
  category: 'Textbooks',
  price: '',
  originalPrice: '',
  stock: '',
  isbn: '',
  badge: '',
  image: '',
  description: '',
  inStock: true,
};

const productToForm = (p: Product): ProductFormState => ({
  title: p.title,
  author: p.author || '',
  publisher: p.publisher || '',
  category: p.category || 'Textbooks',
  price: String(p.price),
  originalPrice: p.originalPrice ? String(p.originalPrice) : '',
  stock: p.stockQuantity !== undefined ? String(p.stockQuantity) : p.stock !== undefined ? String(p.stock) : '',
  isbn: p.isbn || '',
  badge: p.badge || '',
  image: p.image || '',
  description: p.description || p.desc || '',
  inStock: p.inStock,
});

const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('pickups');
  const [productViewMode, setProductViewMode] = useState<'list' | 'grid'>('list');
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderFilter>('ALL');
  const [txnFilter, setTxnFilter] = useState<TxnFilter>('ALL');
  const [userSearch, setUserSearch] = useState('');

  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [pickupOrder, setPickupOrder] = useState<Order | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT);
  const [productErrors, setProductErrors] = useState<{ title?: string; price?: string }>({});
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const { data: initialProducts = [], isLoading: productsLoading } = useProducts();
  const { data: orders = [], isLoading: ordersLoading } = useOrders('admin');
  const { data: transactions = [], isLoading: txnsLoading } = useTransactions();
  const { data: adminUsers = [], isLoading: usersLoading } = useAdminUsers();
  const { data: deletionRequests = [] } = useDataDeletionRequests();
  const createProductMutation = useCreateProduct();
  const updateProductMutation = useUpdateProduct();
  const deleteProductMutation = useDeleteProduct();
  const uploadImageMutation = useUploadProductImage();
  const updateOrderStatusMutation = useUpdateOrderStatus();
  const updateTxnStatusMutation = useUpdateTransactionStatus();
  const processDeletionMutation = useProcessDeletionRequest();
  const stockMap = useInventoryStore((s) => s.stockMap);

  const [customProducts, setCustomProducts] = useState<Product[]>([]);
  const allProducts = useMemo(() => [...customProducts, ...initialProducts], [customProducts, initialProducts]);

  const pendingPickups = orders.filter((o) => o.status === 'Pending' || o.status === 'Confirmed');
  const deliveredCount = orders.filter((o) => o.status === 'Delivered').length;
  const paidRevenue = orders
    .filter((o) => o.isPaid || o.status === 'Delivered')
    .reduce((acc, o) => acc + (o.totalAmount || 0), 0);
  const totalOrderValue = orders.reduce((acc, o) => acc + (o.totalAmount || 0), 0);
  const stockAlerts = Object.values(stockMap).filter((r) => r.status !== 'In Stock');
  const pendingTxnsCount = transactions.filter((t) => t.status === 'PENDING').length;

  const filteredProducts = useMemo(() => {
    const q = productSearch.toLowerCase();
    return allProducts.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        (p.publisher ?? '').toLowerCase().includes(q) ||
        (p.isbn ?? '').toLowerCase().includes(q)
      );
    });
  }, [allProducts, productSearch, categoryFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        (o.name ?? '').toLowerCase().includes(q) ||
        (o.phone ?? '').includes(orderSearch) ||
        (o._id ?? '').toLowerCase().includes(q) ||
        (o.orderId ?? '').toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredTransactions = useMemo(
    () => transactions.filter((t) => txnFilter === 'ALL' || t.status === txnFilter),
    [transactions, txnFilter]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return adminUsers;
    return adminUsers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? '').includes(userSearch)
    );
  }, [adminUsers, userSearch]);

  const updateOrderStatus = async (orderId: string, newStatus: Status) => {
    try {
      await updateOrderStatusMutation.mutateAsync({ orderId, status: newStatus });
      toast.success(`Order #${orderId.slice(-6)} marked as ${STATUS_BADGE[newStatus].label.toLowerCase()}`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Could not update order status');
    }
  };

  const openPickup = (order: Order) => {
    setPickupOrder(order);
    setVerificationCode('');
    setVerificationError(null);
    setCheckedItems(Object.fromEntries(order.items.map((_, i) => [i, true])));
  };

  const handleConfirmPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupOrder) return;
    if (!verificationCode.trim()) {
      setVerificationError('Enter the customer’s pickup token or the last 4 digits of their phone.');
      return;
    }
    const orderId = pickupOrder._id!;
    try {
      await updateOrderStatusMutation.mutateAsync({
        orderId,
        status: 'Delivered',
        pickupVerificationCode: verificationCode.trim(),
      });
      toast.success(`Order #${pickupOrder.orderId || orderId.slice(-6)} handed over to ${pickupOrder.name}`);
      setPickupOrder(null);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setVerificationError(msg || 'Could not verify pickup. Please check the code and try again.');
    }
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setProductForm(EMPTY_PRODUCT);
    setProductErrors({});
    setIsProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setProductForm(productToForm(product));
    setProductErrors({});
    setIsProductModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageMutation.mutateAsync(file);
      setProductForm((prev) => ({ ...prev, image: url }));
      toast.success('Product image uploaded');
    } catch {
      toast.error('Image upload failed (check JPG/PNG/WEBP under 5 MB)');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: typeof productErrors = {};
    if (!productForm.title.trim()) errs.title = 'Enter a title.';
    const price = parseFloat(productForm.price);
    if (!productForm.price || Number.isNaN(price) || price <= 0) errs.price = 'Enter a price greater than 0.';
    setProductErrors(errs);
    if (Object.keys(errs).length) return;

    const stock = productForm.stock.trim() === '' ? undefined : parseInt(productForm.stock, 10);
    const origPrice = productForm.originalPrice.trim() ? parseFloat(productForm.originalPrice) : 0;
    const payload = {
      title: productForm.title.trim(),
      author: productForm.author.trim() || 'Sri Thirumala',
      publisher: productForm.publisher.trim() || undefined,
      category: productForm.category,
      price,
      originalPrice: Number.isFinite(origPrice) && origPrice > price ? origPrice : 0,
      inStock: stock !== undefined ? stock > 0 && productForm.inStock : productForm.inStock,
      stockQuantity: stock ?? (editingProduct?.stockQuantity ?? 50),
      isbn: productForm.isbn.trim() || undefined,
      badge: productForm.badge.trim() || undefined,
      image: productForm.image.trim() || '/images/products/default-book.jpg',
      description: productForm.description.trim() || undefined,
    };

    try {
      if (editingProduct) {
        const updated = await updateProductMutation.mutateAsync({ id: editingProduct._id, data: payload });
        toast.success(`Updated “${updated.title}”`);
      } else {
        const saved = await createProductMutation.mutateAsync({ ...payload, rating: 4.5 });
        toast.success(`Added “${saved.title}” to catalog`);
      }
      setIsProductModalOpen(false);
      setEditingProduct(null);
      setProductForm(EMPTY_PRODUCT);
    } catch {
      if (!editingProduct) {
        const created: Product = {
          _id: `book-${Date.now().toString().slice(-5)}`,
          ...payload,
          stock,
          rating: 0,
        };
        setCustomProducts((prev) => [created, ...prev]);
        setIsProductModalOpen(false);
        setProductForm(EMPTY_PRODUCT);
        toast.success(`Added “${created.title}” for this session`);
      } else {
        toast.error('Could not update product on server');
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteProductMutation.mutateAsync(deleteTarget._id);
      toast.success(`Removed “${deleteTarget.title}”`);
    } catch {
      setCustomProducts((prev) => prev.filter((p) => p._id !== deleteTarget._id));
      toast.error('Could not delete product from database');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleMarkTxnPaid = async (txn: PaymentTransaction) => {
    try {
      await updateTxnStatusMutation.mutateAsync({ id: txn._id, status: 'SUCCESS' });
      toast.success(`Transaction ${txn.transactionRef} marked paid`);
    } catch {
      toast.error('Failed to update transaction');
    }
  };

  const tabs: { id: TabType; label: string; count: number }[] = [
    { id: 'pickups', label: 'Pickup queue', count: pendingPickups.length },
    { id: 'orders', label: 'All orders', count: orders.length },
    { id: 'products', label: 'Products', count: allProducts.length },
    { id: 'transactions', label: 'Transactions', count: transactions.length },
    { id: 'users', label: 'Users & privacy', count: adminUsers.length },
  ];

  const isSavingProduct = createProductMutation.isPending || updateProductMutation.isPending;

  return (
    <div className="mx-auto max-w-admin space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Store operations"
        description="Manage orders, counter pickups, catalog products, and payment transactions."
        actions={
          <>
            <Button variant="admin-secondary" onClick={openAddProduct}>
              <BookPlus className="h-4 w-4" aria-hidden="true" /> Add product
            </Button>
            <Button
              variant="admin-primary"
              disabled={pendingPickups.length === 0}
              onClick={() => pendingPickups[0] && openPickup(pendingPickups[0])}
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" /> Verify next pickup
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile
          label="Open orders"
          value={pendingPickups.length}
          icon={<Store />}
          tone={pendingPickups.length ? 'warning' : 'success'}
          note={pendingPickups.length ? `${deliveredCount} completed` : 'Queue is clear'}
          onClick={() => setActiveTab('pickups')}
        />
        <StatTile
          label="Collected revenue"
          value={formatPrice(paidRevenue)}
          icon={<IndianRupee />}
          tone="info"
          note={`${formatPrice(totalOrderValue)} total order value`}
          onClick={() => setActiveTab('transactions')}
        />
        <StatTile
          label="Catalog SKUs"
          value={allProducts.length}
          icon={<Library />}
          tone="neutral"
          note={`${allProducts.filter((p) => !p.inStock).length} out of stock`}
          onClick={() => setActiveTab('products')}
        />
        <StatTile
          label="Stock alerts"
          value={stockAlerts.length}
          icon={<AlertTriangle />}
          tone={stockAlerts.length ? 'danger' : 'success'}
          note={stockAlerts.length ? 'Needs reorder review' : 'All stock healthy'}
          to="/admin/inventory/alerts"
        />
      </div>

      <div className="grid gap-6 2xl:grid-cols-[1fr_20rem]">
        <section className="overflow-hidden rounded-xl border border-admin-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-line px-4 sm:px-5">
            <div role="tablist" aria-label="Dashboard sections" className="-mb-px flex gap-5 overflow-x-auto hide-scrollbar">
              {tabs.map((t, idx) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === t.id}
                  onClick={() => setActiveTab(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      setActiveTab(tabs[(idx + 1) % tabs.length].id);
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      setActiveTab(tabs[(idx - 1 + tabs.length) % tabs.length].id);
                    }
                  }}
                  className={cn(
                    'flex h-12 shrink-0 items-center gap-2 border-b-2 text-[14px] font-medium transition-colors',
                    activeTab === t.id ? 'border-navy text-navy' : 'border-transparent text-slate-500 hover:text-slate-900'
                  )}
                >
                  {t.label}
                  <span className={cn('rounded-full px-1.5 text-[12px] tabular', activeTab === t.id ? 'bg-navy-soft' : 'bg-slate-100')}>{t.count}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 py-2">
              {activeTab === 'orders' && (
                <>
                  <div role="group" aria-label="Filter order status" className="flex max-w-full overflow-x-auto rounded-md border border-admin-line p-0.5 text-[12px]">
                    {(['ALL', 'Pending', 'Confirmed', 'Delivered', 'Cancelled'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setOrderStatusFilter(s)}
                        className={cn(
                          'shrink-0 rounded px-2.5 py-1 font-medium transition-colors',
                          orderStatusFilter === s ? 'bg-navy text-white' : 'text-slate-600 hover:text-slate-900'
                        )}
                      >
                        {s === 'ALL' ? 'All' : s}
                      </button>
                    ))}
                  </div>
                  <SearchInput size="sm" value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} onClear={() => setOrderSearch('')} placeholder="Name, phone or order ID" aria-label="Search orders" wrapperClassName="w-full sm:w-52" />
                </>
              )}

              {activeTab === 'products' && (
                <>
                  <select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="h-8 rounded-md border border-admin-line bg-white px-2 text-[12px] text-slate-700 focus:border-navy focus:outline-none"
                  >
                    <option value="ALL">All categories</option>
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <SearchInput size="sm" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} onClear={() => setProductSearch('')} placeholder="Title, author, ISBN" aria-label="Search products" wrapperClassName="w-full sm:w-48" />
                  <div role="group" aria-label="Layout" className="flex rounded-md border border-admin-line p-0.5">
                    {(['list', 'grid'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setProductViewMode(m)}
                        aria-pressed={productViewMode === m}
                        aria-label={m === 'list' ? 'List view' : 'Grid view'}
                        className={cn('inline-flex h-7 w-8 items-center justify-center rounded', productViewMode === m ? 'bg-navy text-white' : 'text-slate-500 hover:text-slate-900')}
                      >
                        {m === 'list' ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {activeTab === 'transactions' && (
                <div role="group" aria-label="Filter transaction status" className="flex max-w-full overflow-x-auto rounded-md border border-admin-line p-0.5 text-[12px]">
                  {(['ALL', 'PENDING', 'SUCCESS', 'FAILED'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setTxnFilter(s)}
                      className={cn(
                        'shrink-0 rounded px-2.5 py-1 font-medium transition-colors',
                        txnFilter === s ? 'bg-navy text-white' : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      {s === 'ALL' ? 'All' : TXN_BADGE[s].label}
                    </button>
                  ))}
                </div>
              )}

              {activeTab === 'users' && (
                <SearchInput size="sm" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} onClear={() => setUserSearch('')} placeholder="Name, email or phone" aria-label="Search registered users" wrapperClassName="w-full sm:w-56" />
              )}
            </div>
          </div>

          {/* Pickups */}
          {activeTab === 'pickups' && (
            ordersLoading ? (
              <p className="p-6 text-[14px] text-slate-500" role="status">Loading orders…</p>
            ) : pendingPickups.length === 0 ? (
              <EmptyState compact icon={<CheckCircle2 />} title="No pickups waiting" description="Pending and confirmed orders will appear here for handover." />
            ) : (
              <ul className="divide-y divide-admin-line">
                {pendingPickups.map((order) => (
                  <li key={order._id} className="grid gap-3 px-4 py-4 sm:px-5 md:grid-cols-[1fr_auto] md:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-slate-900">{order.name}</span>
                        <MonoTag>#{order.orderId || order._id?.slice(-6)}</MonoTag>
                        <Badge variant={STATUS_BADGE[order.status].variant} dot>{STATUS_BADGE[order.status].label}</Badge>
                        <Badge variant={order.deliveryType === 'delivery' ? 'info' : 'neutral'}>
                          {order.deliveryType === 'delivery' ? <><Truck className="h-3 w-3" aria-hidden="true" /> Delivery</> : 'Pickup'}
                        </Badge>
                        {order.isPaid && <Badge variant="success">Paid</Badge>}
                      </div>
                      <p className="mt-1 text-[13px] text-slate-500">
                        {order.phone} · {order.items.length} {order.items.length === 1 ? 'item' : 'items'} · <span className="font-semibold tabular text-slate-900">{formatPrice(order.totalAmount)}</span> · {order.paymentMethod}
                      </p>
                      <p className="mt-1 truncate text-[13px] text-slate-600">
                        {order.items.map((it) => `${it.quantity}× ${it.title}`).join(', ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setDetailOrder(order)}>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Details
                      </Button>
                      {order.status === 'Pending' && (
                        <Button size="sm" variant="admin-secondary" onClick={() => updateOrderStatus(order._id!, 'Confirmed')}>
                          Confirm
                        </Button>
                      )}
                      <Button size="sm" variant="admin-primary" onClick={() => openPickup(order)}>
                        Verify & hand over
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )
          )}

          {/* Orders */}
          {activeTab === 'orders' && (
            filteredOrders.length === 0 ? (
              <EmptyState compact icon={<PackagePlus />} title={orders.length ? 'No matching orders' : 'No orders yet'} description={orders.length ? 'Try a different filter or search query.' : 'Orders placed at checkout will appear here.'} />
            ) : (
              <div className={table.wrap}>
                <table className={`${table.table} min-w-[820px]`}>
                  <thead className={table.thead}>
                    <tr>
                      <th scope="col" className={table.th}>Order</th>
                      <th scope="col" className={table.th}>Customer</th>
                      <th scope="col" className={table.th}>Fulfilment</th>
                      <th scope="col" className={`${table.th} text-right`}>Amount</th>
                      <th scope="col" className={table.th}>Payment</th>
                      <th scope="col" className={table.th}>Status</th>
                      <th scope="col" className={`${table.th} text-right`}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className={table.tbody}>
                    {filteredOrders.map((o) => (
                      <tr key={o._id} className={table.tr}>
                        <td className={table.td}>
                          <MonoTag>#{o.orderId || o._id?.slice(-6)}</MonoTag>
                          {o.createdAt && <span className="mt-1 block text-[12px] text-slate-500">{new Date(o.createdAt).toLocaleDateString('en-IN')}</span>}
                        </td>
                        <td className={table.td}>
                          <span className="block font-medium text-slate-900">{o.name}</span>
                          <span className="text-[12px] text-slate-500">{o.phone}</span>
                        </td>
                        <td className={table.td}>
                          <span className="text-[13px] capitalize">{o.deliveryType || 'pickup'}</span>
                        </td>
                        <td className={`${table.num} font-semibold`}>
                          {formatPrice(o.totalAmount)}
                          {o.couponCode && <span className="block text-[11px] font-normal text-slate-500">{o.couponCode}</span>}
                        </td>
                        <td className={table.td}>
                          <span className="block">{o.paymentMethod}</span>
                          <span className={cn('text-[11px] font-medium', o.isPaid ? 'text-emerald-700' : 'text-amber-700')}>
                            {o.isPaid ? 'Paid' : 'Unpaid'}
                          </span>
                        </td>
                        <td className={table.td}>
                          <label className="sr-only" htmlFor={`status-${o._id}`}>Status for order {o._id}</label>
                          <select
                            id={`status-${o._id}`}
                            value={o.status}
                            onChange={(e) => updateOrderStatus(o._id!, e.target.value as Status)}
                            className="h-8 rounded-md border border-admin-line bg-white px-2 text-[13px] text-slate-900 focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/15"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Confirmed">Confirmed</option>
                            <option value="Delivered">Delivered / collected</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className={`${table.td} text-right`}>
                          <div className="inline-flex items-center gap-1">
                            <Button size="sm" variant="ghost" onClick={() => setDetailOrder(o)}>Details</Button>
                            {o.status !== 'Delivered' && o.status !== 'Cancelled' && (
                              <Button size="sm" variant="admin-secondary" onClick={() => openPickup(o)}>Verify</Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {/* Products */}
          {activeTab === 'products' && (
            productsLoading ? (
              <p className="p-6 text-[14px] text-slate-500" role="status">Loading products…</p>
            ) : filteredProducts.length === 0 ? (
              <EmptyState compact icon={<Library />} title="No matching products" />
            ) : productViewMode === 'list' ? (
              <div className={table.wrap}>
                <table className={`${table.table} min-w-[820px]`}>
                  <thead className={table.thead}>
                    <tr>
                      <th scope="col" className={table.th}>Product</th>
                      <th scope="col" className={table.th}>Category</th>
                      <th scope="col" className={`${table.th} text-right`}>Price</th>
                      <th scope="col" className={table.th}>Availability</th>
                      <th scope="col" className={`${table.th} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className={table.tbody}>
                    {filteredProducts.map((p) => {
                      const units = stockMap[p._id]?.currentStock ?? p.stockQuantity ?? p.stock;
                      return (
                        <tr key={p._id} className={table.tr}>
                          <td className={`${table.td} max-w-xs`}>
                            <div className="flex items-center gap-3">
                              <span className="h-11 w-9 shrink-0 overflow-hidden rounded bg-slate-100">
                                <ProductCover product={p} />
                              </span>
                              <div className="min-w-0">
                                <span className="block truncate font-medium text-slate-900">{p.title}</span>
                                <span className="block truncate text-[12px] text-slate-500">{p.author}{p.publisher ? ` · ${p.publisher}` : ''}</span>
                              </div>
                            </div>
                          </td>
                          <td className={table.td}>{p.category}</td>
                          <td className={`${table.num} font-semibold`}>
                            {formatPrice(p.price)}
                            {p.originalPrice && p.originalPrice > p.price && (
                              <span className="block text-[11px] font-normal text-slate-400 line-through">{formatPrice(p.originalPrice)}</span>
                            )}
                          </td>
                          <td className={table.td}>
                            {p.inStock ? (
                              <Badge variant="success" dot>In stock{units !== undefined ? ` · ${units}` : ''}</Badge>
                            ) : (
                              <Badge variant="danger" dot>Out of stock</Badge>
                            )}
                          </td>
                          <td className={`${table.td} text-right`}>
                            <div className="inline-flex items-center gap-1">
                              <Link to={`/book/${p.slug || p._id}`} target="_blank" className={buttonClasses('ghost', 'sm')} aria-label={`Open ${p.title} in storefront`}>
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                              <Button size="sm" variant="ghost" onClick={() => openEditProduct(p)} aria-label={`Edit ${p.title}`}>
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(p)} aria-label={`Delete ${p.title}`} className="text-rose-600 hover:bg-rose-50 hover:text-rose-700">
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <ul className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
                {filteredProducts.map((p) => (
                  <li key={p._id} className="flex flex-col gap-3 rounded-lg border border-admin-line p-3">
                    <div className="flex gap-3">
                      <span className="h-20 w-16 shrink-0 overflow-hidden rounded bg-slate-100"><ProductCover product={p} /></span>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="text-[12px] text-slate-500">{p.category}</span>
                        <span className="truncate text-[14px] font-medium text-slate-900">{p.title}</span>
                        <span className="truncate text-[12px] text-slate-500">{p.author}</span>
                        <span className="mt-auto flex items-center justify-between pt-1">
                          <span className="text-[14px] font-semibold tabular">{formatPrice(p.price)}</span>
                          <Badge variant={p.inStock ? 'success' : 'danger'}>{p.inStock ? 'In stock' : 'Out'}</Badge>
                        </span>
                      </div>
                    </div>
                    <div className="flex justify-end gap-1 border-t border-admin-line pt-2">
                      <Button size="sm" variant="ghost" onClick={() => openEditProduct(p)}>Edit</Button>
                      <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(p)} className="text-rose-600 hover:bg-rose-50">Delete</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )
          )}

          {/* Transactions */}
          {activeTab === 'transactions' && (
            txnsLoading ? (
              <p className="p-6 text-[14px] text-slate-500" role="status">Loading transactions…</p>
            ) : filteredTransactions.length === 0 ? (
              <EmptyState compact icon={<Receipt />} title="No transactions found" description="Customer payments and COD collections will appear here linked to user IDs." />
            ) : (
              <div className={table.wrap}>
                <table className={`${table.table} min-w-[820px]`}>
                  <thead className={table.thead}>
                    <tr>
                      <th scope="col" className={table.th}>Reference</th>
                      <th scope="col" className={table.th}>Customer</th>
                      <th scope="col" className={table.th}>Order</th>
                      <th scope="col" className={table.th}>Method</th>
                      <th scope="col" className={`${table.th} text-right`}>Amount</th>
                      <th scope="col" className={table.th}>Status</th>
                      <th scope="col" className={`${table.th} text-right`}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className={table.tbody}>
                    {filteredTransactions.map((t) => {
                      const customerName =
                        (typeof t.userId === 'object' && t.userId?.name) || t.userSnapshot?.name || 'Guest';
                      const customerContact =
                        (typeof t.userId === 'object' && (t.userId?.phone || t.userId?.email)) ||
                        t.userSnapshot?.phone ||
                        t.userSnapshot?.email ||
                        '';
                      const badge = TXN_BADGE[t.status] || TXN_BADGE.PENDING;
                      return (
                        <tr key={t._id} className={table.tr}>
                          <td className={table.td}>
                            <MonoTag>{t.transactionRef}</MonoTag>
                            <span className="mt-1 block text-[11px] text-slate-500">
                              {new Date(t.createdAt).toLocaleDateString('en-IN')}
                            </span>
                          </td>
                          <td className={table.td}>
                            <span className="block font-medium text-slate-900">{customerName}</span>
                            {customerContact && <span className="text-[12px] text-slate-500">{customerContact}</span>}
                          </td>
                          <td className={table.td}>
                            <MonoTag>#{t.orderCode || (typeof t.orderId === 'object' ? t.orderId?.orderId : '') || '—'}</MonoTag>
                          </td>
                          <td className={table.td}>
                            <span className="block font-medium">{t.paymentMethod}</span>
                            <span className="text-[11px] text-slate-500">{t.gateway}</span>
                          </td>
                          <td className={`${table.num} font-semibold`}>{formatPrice(t.amount)}</td>
                          <td className={table.td}>
                            <Badge variant={badge.variant} dot>{badge.label}</Badge>
                          </td>
                          <td className={`${table.td} text-right`}>
                            {t.status === 'PENDING' && (
                              <Button
                                size="sm"
                                variant="admin-secondary"
                                isLoading={updateTxnStatusMutation.isPending}
                                onClick={() => handleMarkTxnPaid(t)}
                              >
                                Mark paid
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          )}

          {/* Users & Privacy / Data Deletion Requests */}
          {activeTab === 'users' && (
            <div className="space-y-6 p-4 sm:p-5">
              {deletionRequests.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-amber-950">
                    <ShieldAlert className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    Privacy &amp; Data Deletion Requests ({deletionRequests.filter((r) => r.status === 'pending').length} pending)
                  </div>
                  <ul className="mt-3 divide-y divide-amber-200/70">
                    {deletionRequests.map((reqItem) => (
                      <li key={reqItem._id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                        <div>
                          <MonoTag>{reqItem.reference}</MonoTag>{' '}
                          <span className="font-medium text-slate-900">{reqItem.email}</span>
                          {reqItem.createdAt && (
                            <span className="ml-2 text-slate-500">
                              {new Date(reqItem.createdAt).toLocaleDateString('en-IN')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              reqItem.status === 'completed'
                                ? 'success'
                                : reqItem.status === 'dismissed'
                                  ? 'neutral'
                                  : 'warning'
                            }
                          >
                            {reqItem.status}
                          </Badge>
                          {reqItem.status === 'pending' && (
                            <>
                              <Button
                                size="sm"
                                variant="admin-secondary"
                                isLoading={processDeletionMutation.isPending}
                                onClick={async () => {
                                  await processDeletionMutation.mutateAsync({ id: reqItem._id, status: 'completed' });
                                  toast.success(`Anonymized & completed ${reqItem.reference}`);
                                }}
                              >
                                Complete &amp; redact PII
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                isLoading={processDeletionMutation.isPending}
                                onClick={async () => {
                                  await processDeletionMutation.mutateAsync({ id: reqItem._id, status: 'dismissed' });
                                  toast(`Dismissed ${reqItem.reference}`);
                                }}
                              >
                                Dismiss
                              </Button>
                            </>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {usersLoading ? (
                <p className="py-4 text-[14px] text-slate-500" role="status">Loading registered customers…</p>
              ) : filteredUsers.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Users />}
                  title={adminUsers.length ? 'No matching users' : 'No registered users yet'}
                  description="Customer accounts registered with email or Google Sign-In appear here when MongoDB Atlas is connected."
                />
              ) : (
                <div className={table.wrap}>
                  <table className={`${table.table} min-w-[760px]`}>
                    <thead className={table.thead}>
                      <tr>
                        <th scope="col" className={table.th}>Customer</th>
                        <th scope="col" className={table.th}>Sign-in method</th>
                        <th scope="col" className={table.th}>Consents</th>
                        <th scope="col" className={table.th}>Email preference</th>
                        <th scope="col" className={table.th}>Joined</th>
                      </tr>
                    </thead>
                    <tbody className={table.tbody}>
                      {filteredUsers.map((u) => (
                        <tr key={u._id} className={table.tr}>
                          <td className={table.td}>
                            <span className="block font-medium text-slate-900">{u.name}</span>
                            <span className="text-[12px] text-slate-500">{u.email}{u.phone ? ` · ${u.phone}` : ''}</span>
                          </td>
                          <td className={table.td}>
                            <Badge variant={u.authProvider === 'google' ? 'info' : 'neutral'}>
                              {u.authProvider === 'google' ? 'Google' : 'Email'}
                            </Badge>
                          </td>
                          <td className={table.td}>
                            <span className="text-[12px] text-slate-700">
                              {u.ageConsentAcceptedAt && u.termsAcceptedAt ? 'Age & Terms verified' : 'Recorded'}
                            </span>
                          </td>
                          <td className={table.td}>
                            {u.emailOptOut ? (
                              <Badge variant="warning">Unsubscribed</Badge>
                            ) : u.marketingOptIn ? (
                              <Badge variant="success">Restock opt-in</Badge>
                            ) : (
                              <Badge variant="neutral">Transactional only</Badge>
                            )}
                          </td>
                          <td className={table.td}>
                            <span className="text-[12px] text-slate-500">
                              {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '—'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>

        <div className="space-y-4">
          <Panel title="Inventory alerts" actions={<Link to="/admin/inventory" className="text-[13px] font-medium text-navy hover:underline">Open</Link>}>
            {stockAlerts.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-slate-500">
                {Object.keys(stockMap).length ? 'All products are above their reorder threshold.' : 'Loading inventory status…'}
              </p>
            ) : (
              <ul className="divide-y divide-admin-line">
                {stockAlerts.slice(0, 5).map((r) => (
                  <li key={r.productId} className="flex items-center justify-between gap-3 px-5 py-2.5 text-[13px]">
                    <span className="min-w-0 truncate text-slate-700">{r.productTitle}</span>
                    <Badge variant={r.status === 'Out of Stock' ? 'danger' : 'warning'}>
                      {r.currentStock} left
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title="Pending payments"
            actions={
              <button type="button" onClick={() => setActiveTab('transactions')} className="text-[13px] font-medium text-navy hover:underline">
                View all
              </button>
            }
          >
            <p className="px-5 py-3 text-[13px] text-slate-600">
              {pendingTxnsCount > 0
                ? `${pendingTxnsCount} awaiting payment confirmation (COD / UPI).`
                : 'No pending payment settlements.'}
            </p>
          </Panel>

          <Panel title="Quick actions" bodyClassName="p-2">
            {[
              { to: '/admin/inventory/incoming', label: 'Receive stock', icon: PackagePlus },
              { to: '/admin/inventory/outgoing', label: 'Record dispatch or write-off', icon: PackageCheck },
              { to: '/admin/inventory/alerts', label: 'Review reorder list', icon: AlertTriangle },
            ].map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="flex h-10 items-center gap-3 rounded-md px-3 text-[14px] text-slate-700 hover:bg-slate-50 hover:text-slate-900">
                <Icon className="h-4 w-4 text-navy" aria-hidden="true" /> {label}
              </Link>
            ))}
          </Panel>
        </div>
      </div>

      {/* Order Details Dialog */}
      <Dialog open={!!detailOrder} onOpenChange={(open) => !open && setDetailOrder(null)}>
        {detailOrder && (
          <DialogContent scope="admin" size="md">
            <DialogHeader>
              <DialogTitle>Order #{detailOrder.orderId || detailOrder._id?.slice(-6)}</DialogTitle>
              <DialogDescription>
                Placed {detailOrder.createdAt ? new Date(detailOrder.createdAt).toLocaleString('en-IN') : 'recently'}
              </DialogDescription>
            </DialogHeader>
            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-[13px]">
              <div><dt className="text-slate-500">Customer</dt><dd className="font-medium text-slate-900">{detailOrder.name}</dd></div>
              <div><dt className="text-slate-500">Phone</dt><dd className="font-medium tabular text-slate-900">{detailOrder.phone}</dd></div>
              <div className="col-span-2"><dt className="text-slate-500">Address / Note</dt><dd className="font-medium text-slate-900">{detailOrder.address} {detailOrder.pincode ? `(${detailOrder.pincode})` : ''}</dd></div>
              <div><dt className="text-slate-500">Payment</dt><dd className="font-medium text-slate-900">{detailOrder.paymentMethod} · {detailOrder.isPaid ? 'Paid' : 'Pending'}</dd></div>
              {detailOrder.pickupVerificationCode && (
                <div><dt className="text-slate-500">Pickup code</dt><dd className="font-mono font-semibold text-navy">{detailOrder.pickupVerificationCode}</dd></div>
              )}
            </dl>
            <ul className="mt-4 divide-y divide-admin-line border-y border-admin-line text-[13px]">
              {detailOrder.items.map((it, idx) => (
                <li key={idx} className="flex justify-between gap-3 py-2.5">
                  <span className="truncate text-slate-800">{it.quantity}× {it.title}</span>
                  <span className="shrink-0 font-medium tabular">{formatPrice(it.price * it.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between text-[15px] font-semibold text-slate-900">
              <span>Total</span>
              <span className="tabular">{formatPrice(detailOrder.totalAmount)}</span>
            </div>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setDetailOrder(null)}>Close</Button>
              {detailOrder.status !== 'Delivered' && (
                <Button
                  variant="admin-primary"
                  onClick={() => {
                    const target = detailOrder;
                    setDetailOrder(null);
                    openPickup(target);
                  }}
                >
                  Verify & hand over
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Pickup verification */}
      <Dialog open={!!pickupOrder} onOpenChange={(open) => !open && setPickupOrder(null)}>
        {pickupOrder && (
          <DialogContent scope="admin" size="md">
            <form onSubmit={handleConfirmPickup} noValidate>
              <DialogHeader>
                <DialogTitle>Verify pickup · #{pickupOrder.orderId || pickupOrder._id?.slice(-6)}</DialogTitle>
                <DialogDescription>Confirm the customer’s identity and the physical items before handing over.</DialogDescription>
              </DialogHeader>
              <dl className="mt-5 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-[13px]">
                <div><dt className="text-slate-500">Customer</dt><dd className="font-medium text-slate-900">{pickupOrder.name}</dd></div>
                <div><dt className="text-slate-500">Phone</dt><dd className="font-medium tabular text-slate-900">{pickupOrder.phone}</dd></div>
                <div><dt className="text-slate-500">Payment</dt><dd className="font-medium text-slate-900">{pickupOrder.paymentMethod}</dd></div>
                <div><dt className="text-slate-500">Bill total</dt><dd className="font-semibold tabular text-slate-900">{formatPrice(pickupOrder.totalAmount)}</dd></div>
              </dl>
              <fieldset className="mt-5">
                <legend className="text-[13px] font-medium text-slate-900">Item checklist</legend>
                <ul className="styled-scrollbar mt-2 max-h-40 space-y-1.5 overflow-y-auto">
                  {pickupOrder.items.map((it, idx) => (
                    <li key={idx}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-md border border-admin-line px-3 py-2 text-[13px]">
                        <input
                          type="checkbox"
                          checked={checkedItems[idx] ?? true}
                          onChange={(e) => setCheckedItems({ ...checkedItems, [idx]: e.target.checked })}
                          className="h-4 w-4 accent-navy"
                        />
                        <span className="min-w-0 flex-1 truncate">{it.quantity} × {it.title}</span>
                        <span className="tabular text-slate-500">{formatPrice(it.price * it.quantity)}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
              <Field label="Pickup token or last 4 digits of phone" required error={verificationError ?? undefined} className="mt-5">
                {(a) => (
                  <Input {...a} value={verificationCode} onChange={(e) => { setVerificationCode(e.target.value); setVerificationError(null); }} placeholder="e.g. 6640" />
                )}
              </Field>
              <DialogFooter>
                <Button variant="secondary" onClick={() => setPickupOrder(null)}>Cancel</Button>
                <Button type="submit" variant="admin-primary" isLoading={updateOrderStatusMutation.isPending}>Confirm handover</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Add / Edit product */}
      <Dialog open={isProductModalOpen} onOpenChange={setIsProductModalOpen}>
        <DialogContent scope="admin" size="lg">
          <form onSubmit={handleSaveProduct} noValidate>
            <DialogHeader>
              <DialogTitle>{editingProduct ? 'Edit product' : 'Add product'}</DialogTitle>
              <DialogDescription>
                {editingProduct ? 'Update pricing, stock availability, details, or cover image.' : 'Create a new book or stationery item in the store catalog.'}
              </DialogDescription>
            </DialogHeader>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Title" required error={productErrors.title} className="sm:col-span-2">
                {(a) => <Input {...a} value={productForm.title} onChange={(e) => setProductForm({ ...productForm, title: e.target.value })} placeholder="e.g. NCERT Chemistry Class 12 Part 1" />}
              </Field>
              <Field label="Author / brand" optional>
                {(a) => <Input {...a} value={productForm.author} onChange={(e) => setProductForm({ ...productForm, author: e.target.value })} />}
              </Field>
              <Field label="Publisher" optional>
                {(a) => <Input {...a} value={productForm.publisher} onChange={(e) => setProductForm({ ...productForm, publisher: e.target.value })} />}
              </Field>
              <Field label="Category">
                {(a) => (
                  <Select {...a} value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}>
                    {CATEGORY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Selling price (₹)" required error={productErrors.price}>
                {(a) => <Input {...a} type="number" min={1} inputMode="decimal" value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} />}
              </Field>
              <Field label="Original MRP (₹)" optional>
                {(a) => <Input {...a} type="number" min={0} inputMode="decimal" value={productForm.originalPrice} onChange={(e) => setProductForm({ ...productForm, originalPrice: e.target.value })} />}
              </Field>
              <Field label="Stock units" optional>
                {(a) => <Input {...a} type="number" min={0} inputMode="numeric" value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })} />}
              </Field>
              <Field label="ISBN / SKU" optional>
                {(a) => <Input {...a} value={productForm.isbn} onChange={(e) => setProductForm({ ...productForm, isbn: e.target.value })} />}
              </Field>
              <Field label="Badge" optional>
                {(a) => <Input {...a} value={productForm.badge} onChange={(e) => setProductForm({ ...productForm, badge: e.target.value })} placeholder="e.g. Bestseller, Latest Edition" />}
              </Field>
              <Field label="Image URL or upload" optional className="sm:col-span-2">
                {(a) => (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input {...a} value={productForm.image} onChange={(e) => setProductForm({ ...productForm, image: e.target.value })} placeholder="/images/products/..." className="flex-1" />
                    <label className={cn(buttonClasses('admin-secondary', 'md'), 'cursor-pointer')}>
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      {uploadImageMutation.isPending ? 'Uploading…' : 'Upload'}
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleImageUpload} />
                    </label>
                  </div>
                )}
              </Field>
              <Field label="Description" optional className="sm:col-span-2">
                {(a) => <Textarea {...a} value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} placeholder="Syllabus, edition notes, or key highlights…" />}
              </Field>
              <label className="flex items-center gap-2 text-[13px] font-medium text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={productForm.inStock}
                  onChange={(e) => setProductForm({ ...productForm, inStock: e.target.checked })}
                  className="h-4 w-4 accent-navy"
                />
                Available for purchase (in stock)
              </label>
            </div>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setIsProductModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="admin-primary" isLoading={isSavingProduct}>
                {editingProduct ? 'Save changes' : 'Add product'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Product Confirmation */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        {deleteTarget && (
          <DialogContent scope="admin" size="sm">
            <DialogHeader>
              <DialogTitle>Remove product?</DialogTitle>
              <DialogDescription>
                “{deleteTarget.title}” will be removed from the storefront catalog.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</Button>
              <Button
                variant="danger"
                isLoading={deleteProductMutation.isPending}
                onClick={handleConfirmDelete}
              >
                Delete product
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

export default AdminDashboard;
