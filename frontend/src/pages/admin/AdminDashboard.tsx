import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, BookPlus, LayoutDashboard, ShoppingCart, Users, Warehouse } from 'lucide-react';
import {
  useAdminUsers,
  useDataDeletionRequests,
  useOrders,
  useProducts,
} from '../../api/queries';
import { Order, Product } from '../../types';
import { AdminViewId } from '../../types/adminOps';
import { PageHeader } from '../../components/admin/AdminUI';
import { Button } from '../../components/ui/Button';
import { GlideTabs, MagneticWrapper } from '../../components/ui/MotionPrimitives';
import ProductDrawer from '../../components/admin/ProductDrawer';
import OrderDrawer from '../../components/admin/OrderDrawer';
import OverviewView from './views/OverviewView';
import CatalogView, { CatalogSavedTab } from './views/CatalogView';
import InventoryControlView from './views/InventoryControlView';
import OrdersReturnsView, { OrderSavedTab } from './views/OrdersReturnsView';
import CustomersAuditView from './views/CustomersAuditView';

const VIEW_TABS: { id: AdminViewId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'catalog', label: 'Catalog & Products', icon: BookOpen },
  { id: 'inventory', label: 'Stock Control', icon: Warehouse },
  { id: 'orders', label: 'Orders & Returns', icon: ShoppingCart },
  { id: 'customers', label: 'Customers & Audit', icon: Users },
];

const AdminDashboard: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawView = searchParams.get('view') as AdminViewId | null;
  const activeView: AdminViewId =
    rawView && VIEW_TABS.some((v) => v.id === rawView) ? rawView : 'overview';

  const [catalogPresetTab, setCatalogPresetTab] = useState<CatalogSavedTab>('all');
  const [orderPresetTab, setOrderPresetTab] = useState<OrderSavedTab>('all');
  const [customerSearchPreset, setCustomerSearchPreset] = useState('');

  // Slide-over drawers
  const [productDrawerOpen, setProductDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [inspectedOrder, setInspectedOrder] = useState<Order | null>(null);

  const { data: products = [], isLoading: productsLoading } = useProducts();
  const { data: orders = [], isLoading: ordersLoading } = useOrders('admin');
  const { data: adminUsers = [] } = useAdminUsers();
  const { data: deletionRequests = [] } = useDataDeletionRequests();

  // Deep-link support for Cmd+K command palette actions
  useEffect(() => {
    const action = searchParams.get('action');
    const openProductId = searchParams.get('openProduct');
    const openOrderId = searchParams.get('openOrder');
    const q = searchParams.get('q');

    if (action === 'add-product') {
      setEditingProduct(null);
      setProductDrawerOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }

    if (openProductId && products.length > 0) {
      const found = products.find((p) => p._id === openProductId || p.slug === openProductId);
      if (found) {
        setEditingProduct(found);
        setProductDrawerOpen(true);
      }
      const next = new URLSearchParams(searchParams);
      next.delete('openProduct');
      setSearchParams(next, { replace: true });
    }

    if (openOrderId && orders.length > 0) {
      const found = orders.find((o) => o._id === openOrderId || o.orderId === openOrderId);
      if (found) setInspectedOrder(found);
      const next = new URLSearchParams(searchParams);
      next.delete('openOrder');
      setSearchParams(next, { replace: true });
    }

    if (q) {
      setCustomerSearchPreset(q);
      const next = new URLSearchParams(searchParams);
      next.delete('q');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, products, orders]);

  const switchView = (view: AdminViewId, presetFilter?: string) => {
    if (view === 'catalog') {
      setCatalogPresetTab((presetFilter as CatalogSavedTab) || 'all');
    } else if (view === 'orders') {
      setOrderPresetTab((presetFilter as OrderSavedTab) || 'all');
    }
    setSearchParams({ view });
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setProductDrawerOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setProductDrawerOpen(true);
  };

  return (
    <div className="mx-auto max-w-admin space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <PageHeader
        title="Store Operations"
        description="Action-first workspace for catalog publishing, inventory control, fulfillment SLAs, and customer care."
        actions={
          <MagneticWrapper>
            <Button variant="admin-primary" onClick={openAddProduct}>
              <BookPlus className="h-4 w-4" aria-hidden="true" /> Add Product
            </Button>
          </MagneticWrapper>
        }
      />

      {/* Quick Module Switcher with Tap Pill Glide */}
      <div className="rounded-xl border border-admin-line bg-white p-1">
        <GlideTabs
          items={VIEW_TABS.map(({ id, label, icon: Icon }) => ({
            id,
            label: (
              <span className="inline-flex items-center gap-2">
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </span>
            ),
          }))}
          value={activeView}
          onChange={(id) => switchView(id)}
          ariaLabel="Workspace modules"
          className="w-full bg-transparent p-0"
          pillClassName="bg-navy shadow-sm"
          activeTextClass="text-white"
          inactiveTextClass="text-slate-600 hover:text-slate-900"
        />
      </div>

      {activeView === 'overview' && (
        <OverviewView
          products={products}
          orders={orders}
          onNavigateView={switchView}
          onInspectOrder={setInspectedOrder}
          onAddProduct={openAddProduct}
        />
      )}

      {activeView === 'catalog' && (
        <CatalogView
          products={products}
          isLoading={productsLoading}
          initialTab={catalogPresetTab}
          onAddProduct={openAddProduct}
          onEditProduct={openEditProduct}
        />
      )}

      {activeView === 'inventory' && <InventoryControlView products={products} />}

      {activeView === 'orders' && (
        <OrdersReturnsView
          orders={orders}
          isLoading={ordersLoading}
          initialTab={orderPresetTab}
          onInspectOrder={setInspectedOrder}
        />
      )}

      {activeView === 'customers' && (
        <CustomersAuditView
          adminUsers={adminUsers}
          orders={orders}
          deletionRequests={deletionRequests}
          initialSearch={customerSearchPreset}
        />
      )}

      {/* Slide-Over Drawers (Non-disruptive editing) */}
      <ProductDrawer
        open={productDrawerOpen}
        onOpenChange={setProductDrawerOpen}
        editingProduct={editingProduct}
      />

      <OrderDrawer order={inspectedOrder} onClose={() => setInspectedOrder(null)} />
    </div>
  );
};

export default AdminDashboard;
