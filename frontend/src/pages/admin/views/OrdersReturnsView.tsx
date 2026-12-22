import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, PackageCheck, Printer, RotateCcw, Truck, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Order } from '../../../types';
import { useAdminOpsStore } from '../../../store/adminOpsStore';
import { useInventoryStore } from '../../../store/inventoryStore';
import { useUpdateOrderStatus, useUpdateProduct } from '../../../api/queries';
import { getAdminEmail } from '../../../config/adminAuth';
import { formatPrice } from '../../../components/landing/landingData';
import { MonoTag, table } from '../../../components/admin/AdminUI';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { SearchInput } from '../../../components/ui/SearchInput';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/Dialog';
import { cn } from '../../../lib/utils';

export type OrderSavedTab = 'all' | 'delayed' | 'pending' | 'delivered' | 'returns';

interface OrdersReturnsViewProps {
  orders: Order[];
  isLoading: boolean;
  initialTab?: OrderSavedTab;
  onInspectOrder: (order: Order) => void;
}

const isOrderDelayed = (o: Order) => {
  if (o.status === 'Delivered' || o.status === 'Cancelled' || !o.createdAt) return false;
  return Date.now() - new Date(o.createdAt).getTime() > 24 * 3600 * 1000;
};

const OrdersReturnsView: React.FC<OrdersReturnsViewProps> = ({
  orders,
  isLoading,
  initialTab = 'all',
  onInspectOrder,
}) => {
  const [tab, setTab] = useState<OrderSavedTab>(initialTab);
  const [search, setSearch] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [bulkLabelPreviewOpen, setBulkLabelPreviewOpen] = useState(false);

  const rmaRequests = useAdminOpsStore((s) => s.rmaRequests);
  const orderMeta = useAdminOpsStore((s) => s.orderMeta);
  const resolveRmaRequest = useAdminOpsStore((s) => s.resolveRmaRequest);
  const markOrdersLabelPrinted = useAdminOpsStore((s) => s.markOrdersLabelPrinted);
  const addAuditLog = useAdminOpsStore((s) => s.addAuditLog);
  const addIncomingStock = useInventoryStore((s) => s.addIncomingStock);
  const ensureProductStock = useInventoryStore((s) => s.ensureProductStock);
  const updateOrderStatusMutation = useUpdateOrderStatus();
  const updateProductMutation = useUpdateProduct();

  const actor = getAdminEmail();

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const counts = useMemo(() => {
    const delayed = orders.filter(isOrderDelayed).length;
    const pending = orders.filter((o) => o.status === 'Pending' || o.status === 'Confirmed').length;
    const delivered = orders.filter((o) => o.status === 'Delivered').length;
    const returns = rmaRequests.filter((r) => r.status === 'Pending').length;
    return { all: orders.length, delayed, pending, delivered, returns };
  }, [orders, rmaRequests]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (tab === 'delayed' && !isOrderDelayed(o)) return false;
      if (tab === 'pending' && o.status !== 'Pending' && o.status !== 'Confirmed') return false;
      if (tab === 'delivered' && o.status !== 'Delivered') return false;
      if (!q) return true;
      return (
        (o.name ?? '').toLowerCase().includes(q) ||
        (o.phone ?? '').includes(q) ||
        (o.orderId ?? '').toLowerCase().includes(q) ||
        (o._id ?? '').toLowerCase().includes(q)
      );
    });
  }, [orders, tab, search]);

  const filteredRmas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rmaRequests.filter((r) => {
      if (!q) return true;
      return (
        r.rmaCode.toLowerCase().includes(q) ||
        r.orderCode.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.productTitle.toLowerCase().includes(q)
      );
    });
  }, [rmaRequests, search]);

  const allOrdersSelected =
    filteredOrders.length > 0 && filteredOrders.every((o) => o._id && selectedOrderIds.has(o._id));

  const toggleAllOrders = () => {
    if (allOrdersSelected) setSelectedOrderIds(new Set());
    else setSelectedOrderIds(new Set(filteredOrders.map((o) => o._id!).filter(Boolean)));
  };

  const toggleOrderRow = (id: string) => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedOrders = useMemo(
    () => orders.filter((o) => o._id && selectedOrderIds.has(o._id)),
    [orders, selectedOrderIds]
  );

  const handleBulkLabels = () => {
    const ids = Array.from(selectedOrderIds);
    markOrdersLabelPrinted(ids, actor);
    addAuditLog({
      action: 'Bulk Generated Shipping Labels',
      category: 'order',
      target: `${ids.length} orders`,
      details: 'Prepared batch dispatch labels',
      actorId: actor,
    });
    setBulkLabelPreviewOpen(true);
  };

  const handleApproveRestock = async (rmaId: string) => {
    const resolved = resolveRmaRequest(rmaId, 'Approved & Restocked', actor);
    if (!resolved) return;

    const rec = ensureProductStock(resolved.productId, resolved.productTitle);
    addIncomingStock({
      productId: resolved.productId,
      quantity: resolved.quantity,
      supplier: `Customer Return (${resolved.rmaCode})`,
      purchaseCost: rec.averageCost || Math.round(resolved.refundAmount / Math.max(1, resolved.quantity)),
      date: new Date().toISOString().split('T')[0],
      remarks: `Automated RMA restock · ${resolved.reason}`,
      addedBy: actor,
    });

    try {
      await updateProductMutation.mutateAsync({
        id: resolved.productId,
        data: { inStock: true, stockQuantity: rec.currentStock + resolved.quantity },
      });
    } catch {
      // Fallback gracefully if item ID is mock-only
    }

    toast.success(`Refunded ${formatPrice(resolved.refundAmount)} & restocked ${resolved.quantity} × ${resolved.productTitle}`);
  };

  const handleDeclineRma = (rmaId: string) => {
    const resolved = resolveRmaRequest(rmaId, 'Declined', actor);
    if (resolved) toast(`Declined return request ${resolved.rmaCode}`);
  };

  const tabs: { id: OrderSavedTab; label: string; count: number }[] = [
    { id: 'all', label: 'All Orders', count: counts.all },
    { id: 'delayed', label: 'Unfulfilled > 24h', count: counts.delayed },
    { id: 'pending', label: 'Pending / Confirmed', count: counts.pending },
    { id: 'delivered', label: 'Shipped / Delivered', count: counts.delivered },
    { id: 'returns', label: 'Pending Returns (RMA)', count: counts.returns },
  ];

  return (
    <section className="overflow-hidden rounded-xl border border-admin-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-line px-4 py-3 sm:px-5">
        <div role="tablist" aria-label="Orders & RMA views" className="-mb-3 flex gap-5 overflow-x-auto hide-scrollbar">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'flex h-11 shrink-0 items-center gap-2 border-b-2 text-[13px] font-medium transition-colors',
                tab === t.id ? 'border-navy text-navy' : 'border-transparent text-slate-500 hover:text-slate-900'
              )}
            >
              {t.label}
              <span
                className={cn(
                  'rounded-full px-1.5 text-[11px] tabular',
                  tab === t.id ? 'bg-navy-soft' : t.id === 'delayed' && t.count > 0 ? 'bg-rose-100 text-rose-800' : 'bg-slate-100'
                )}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <SearchInput
          size="sm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch('')}
          placeholder={tab === 'returns' ? 'RMA, order, customer' : 'Order ID, customer, phone'}
          aria-label="Search orders or returns"
          wrapperClassName="w-full sm:w-56"
        />
      </div>

      {/* Bulk Order Label Toolbar */}
      {tab !== 'returns' && selectedOrderIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-line bg-navy-soft px-4 py-2.5 text-[13px] sm:px-5">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-navy">{selectedOrderIds.size} orders selected</span>
            <button
              type="button"
              onClick={() => setSelectedOrderIds(new Set())}
              className="text-[12px] text-slate-600 hover:underline"
            >
              Clear
            </button>
          </div>
          <Button size="sm" variant="admin-primary" onClick={handleBulkLabels}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" /> Generate Bulk Labels ({selectedOrderIds.size})
          </Button>
        </div>
      )}

      {tab === 'returns' ? (
        filteredRmas.length === 0 ? (
          <EmptyState compact icon={<RotateCcw />} title="No return requests found" />
        ) : (
          <div className={table.wrap}>
            <table className={`${table.table} min-w-[920px]`}>
              <thead className={table.thead}>
                <tr>
                  <th scope="col" className={table.th}>RMA / Order</th>
                  <th scope="col" className={table.th}>Customer</th>
                  <th scope="col" className={table.th}>Item &amp; Condition</th>
                  <th scope="col" className={table.th}>Reason</th>
                  <th scope="col" className={`${table.th} text-right`}>Refund</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={`${table.th} text-right`}>Workflow</th>
                </tr>
              </thead>
              <tbody className={table.tbody}>
                {filteredRmas.map((r) => (
                  <tr key={r.id} className={table.tr}>
                    <td className={table.td}>
                      <MonoTag>{r.rmaCode}</MonoTag>
                      <span className="mt-1 block text-[11px] text-slate-500">Order #{r.orderCode}</span>
                    </td>
                    <td className={table.td}>
                      <span className="block font-medium text-slate-900">{r.customerName}</span>
                      <span className="text-[12px] text-slate-500">{r.customerEmail}</span>
                    </td>
                    <td className={`${table.td} max-w-[16rem]`}>
                      <span className="block truncate font-medium text-slate-900">
                        {r.quantity} × {r.productTitle}
                      </span>
                      <span className="text-[11px] text-slate-500">{r.condition}</span>
                    </td>
                    <td className={`${table.td} max-w-[14rem]`}>
                      <span className="line-clamp-2 text-[12px] text-slate-600">{r.reason}</span>
                    </td>
                    <td className={`${table.num} font-semibold`}>{formatPrice(r.refundAmount)}</td>
                    <td className={table.td}>
                      <Badge
                        variant={
                          r.status === 'Approved & Restocked'
                            ? 'success'
                            : r.status === 'Declined'
                              ? 'danger'
                              : 'warning'
                        }
                        dot
                      >
                        {r.status}
                      </Badge>
                    </td>
                    <td className={`${table.td} text-right`}>
                      {r.status === 'Pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Button size="sm" variant="admin-primary" onClick={() => handleApproveRestock(r.id)}>
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Refund &amp; Restock
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => handleDeclineRma(r.id)} className="text-rose-700 hover:bg-rose-50">
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Decline
                          </Button>
                        </div>
                      ) : (
                        <span className="text-[12px] text-slate-400">
                          {r.resolvedAt ? new Date(r.resolvedAt).toLocaleDateString('en-IN') : 'Resolved'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : isLoading ? (
        <p className="p-6 text-[14px] text-slate-500" role="status">
          Loading orders…
        </p>
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          compact
          icon={<PackageCheck />}
          title="No orders match this view"
          description="Try another filter tab or search query."
        />
      ) : (
        <div className={table.wrap}>
          <table className={`${table.table} min-w-[940px]`}>
            <thead className={table.thead}>
              <tr>
                <th scope="col" className="w-10 px-4 py-2.5">
                  <input
                    type="checkbox"
                    checked={allOrdersSelected}
                    onChange={toggleAllOrders}
                    aria-label="Select all visible orders"
                    className="h-4 w-4 accent-navy"
                  />
                </th>
                <th scope="col" className={table.th}>Order</th>
                <th scope="col" className={table.th}>Customer</th>
                <th scope="col" className={table.th}>Carrier / Type</th>
                <th scope="col" className={table.th}>Payment</th>
                <th scope="col" className={table.th}>SLA / Status</th>
                <th scope="col" className={`${table.th} text-right`}>Total</th>
                <th scope="col" className={`${table.th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className={table.tbody}>
              {filteredOrders.map((o) => {
                const id = o._id || '';
                const code = o.orderId || id.slice(-6);
                const delayed = isOrderDelayed(o);
                const meta = orderMeta[id];
                return (
                  <tr
                    key={id}
                    onClick={() => onInspectOrder(o)}
                    className={cn(table.tr, 'cursor-pointer', delayed && 'bg-rose-50/40')}
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedOrderIds.has(id)}
                        onChange={() => toggleOrderRow(id)}
                        aria-label={`Select order ${code}`}
                        className="h-4 w-4 accent-navy"
                      />
                    </td>
                    <td className={table.td}>
                      <div className="flex items-center gap-1.5">
                        <MonoTag>#{code}</MonoTag>
                        {meta?.labelPrinted && <Badge variant="neutral">Labelled</Badge>}
                      </div>
                      {o.createdAt && (
                        <span className="mt-1 block text-[11px] text-slate-500">
                          {new Date(o.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      )}
                    </td>
                    <td className={table.td}>
                      <span className="block font-medium text-slate-900">{o.name}</span>
                      <span className="text-[12px] text-slate-500">{o.phone}</span>
                    </td>
                    <td className={table.td}>
                      <span className="block text-[13px] capitalize">{o.deliveryType || 'pickup'}</span>
                      {meta?.splitShipment && <span className="text-[11px] font-medium text-navy">Split shipment</span>}
                    </td>
                    <td className={table.td}>
                      <span className="block">{o.paymentMethod}</span>
                      <span className={cn('text-[11px] font-medium', o.isPaid ? 'text-emerald-700' : 'text-amber-700')}>
                        {o.isPaid ? 'Paid' : 'Pending'}
                      </span>
                    </td>
                    <td className={table.td}>
                      {delayed ? (
                        <Badge variant="danger" dot>
                          <Clock className="h-3 w-3" aria-hidden="true" /> Delayed &gt; 24h
                        </Badge>
                      ) : (
                        <Badge
                          variant={
                            o.status === 'Delivered'
                              ? 'success'
                              : o.status === 'Cancelled'
                                ? 'danger'
                                : o.status === 'Confirmed'
                                  ? 'info'
                                  : 'warning'
                          }
                          dot
                        >
                          {o.status}
                        </Badge>
                      )}
                    </td>
                    <td className={`${table.num} font-semibold`}>{formatPrice(o.totalAmount)}</td>
                    <td className={`${table.td} text-right`} onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <Button size="sm" variant="ghost" onClick={() => onInspectOrder(o)}>
                          Inspect
                        </Button>
                        {o.status !== 'Delivered' && o.status !== 'Cancelled' && (
                          <Button
                            size="sm"
                            variant="admin-secondary"
                            isLoading={updateOrderStatusMutation.isPending}
                            onClick={async () => {
                              await updateOrderStatusMutation.mutateAsync({ orderId: id, status: 'Delivered' });
                              toast.success(`Order #${code} marked shipped`);
                            }}
                          >
                            <Truck className="h-3.5 w-3.5" aria-hidden="true" /> Ship
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Bulk Label Preview Modal */}
      <Dialog open={bulkLabelPreviewOpen} onOpenChange={setBulkLabelPreviewOpen}>
        <DialogContent scope="admin" size="lg">
          <DialogHeader>
            <DialogTitle>Batch Packing &amp; Dispatch Labels ({selectedOrders.length})</DialogTitle>
            <DialogDescription>Ready to print or hand off at the packing station.</DialogDescription>
          </DialogHeader>
          <div className="mt-4 max-h-80 space-y-3 overflow-y-auto">
            {selectedOrders.map((o) => (
              <div key={o._id} className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3.5 text-[13px]">
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>Sri Thirumala Store · Order #{o.orderId || o._id?.slice(-6)}</span>
                  <span>{o.deliveryType === 'delivery' ? 'LOCAL DELIVERY' : 'COUNTER PICKUP'}</span>
                </div>
                <p className="mt-1 text-slate-700">
                  To: <strong>{o.name}</strong> ({o.phone}) · {o.address}
                </p>
                <p className="mt-1 text-[12px] text-slate-500">
                  Items: {o.items.map((it) => `${it.quantity}× ${it.title}`).join(', ')} · Total: {formatPrice(o.totalAmount)}
                </p>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setBulkLabelPreviewOpen(false)}>
              Close
            </Button>
            <Button
              variant="admin-primary"
              onClick={() => {
                window.print();
                setBulkLabelPreviewOpen(false);
              }}
            >
              <Printer className="h-4 w-4" aria-hidden="true" /> Print Batch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default OrdersReturnsView;
