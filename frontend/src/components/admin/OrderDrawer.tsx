import React, { useState } from 'react';
import { CheckCircle2, Clock, PackageCheck, Printer, Split, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { Order } from '../../types';
import { useUpdateOrderStatus } from '../../api/queries';
import { useAdminOpsStore } from '../../store/adminOpsStore';
import { getAdminEmail } from '../../config/adminAuth';
import { formatPrice } from '../landing/landingData';
import { SlideDrawer, MonoTag } from './AdminUI';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Field';

interface OrderDrawerProps {
  order: Order | null;
  onClose: () => void;
}

const CARRIERS = [
  'Kamareddy Local Dispatch',
  'Store Counter Pickup',
  'DTDC Express',
  'India Post SpeedPost',
  'Delhivery Surface',
];

const STATUS_BADGE: Record<Order['status'], { label: string; variant: 'warning' | 'info' | 'success' | 'danger' }> = {
  Pending: { label: 'Pending', variant: 'warning' },
  Confirmed: { label: 'Confirmed', variant: 'info' },
  Delivered: { label: 'Delivered / Shipped', variant: 'success' },
  Cancelled: { label: 'Cancelled', variant: 'danger' },
};

const OrderDrawer: React.FC<OrderDrawerProps> = ({ order, onClose }) => {
  const updateOrderStatusMutation = useUpdateOrderStatus();
  const getOrderMeta = useAdminOpsStore((s) => s.getOrderMeta);
  const updateOrderMeta = useAdminOpsStore((s) => s.updateOrderMeta);
  const markOrdersLabelPrinted = useAdminOpsStore((s) => s.markOrdersLabelPrinted);
  const addAuditLog = useAdminOpsStore((s) => s.addAuditLog);

  const [verificationCode, setVerificationCode] = useState('');
  const [verificationError, setVerificationError] = useState<string | null>(null);

  if (!order) return null;

  const orderId = order._id || order.orderId || '';
  const code = order.orderId || order._id?.slice(-6) || 'ORD';
  const meta = getOrderMeta(orderId);
  const actor = getAdminEmail();

  const handlePrintLabel = () => {
    markOrdersLabelPrinted([orderId], actor);
    addAuditLog({
      action: 'Generated Packing Label',
      category: 'order',
      target: `Order #${code}`,
      details: `${meta.carrier} · ${order.name}`,
      actorId: actor,
    });
    toast.success(`Packing label ready for Order #${code}`);
  };

  const handleStatusChange = async (nextStatus: Order['status']) => {
    try {
      await updateOrderStatusMutation.mutateAsync({ orderId: order._id!, status: nextStatus });
      updateOrderMeta(orderId, {}, { label: `Status updated to ${nextStatus}`, actor });
      addAuditLog({
        action: 'Updated Order Status',
        category: 'order',
        target: `Order #${code}`,
        details: `${order.status} → ${nextStatus}`,
        actorId: actor,
      });
      toast.success(`Order #${code} marked as ${STATUS_BADGE[nextStatus].label}`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Could not update order status');
    }
  };

  const handleVerifyHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationCode.trim()) {
      setVerificationError('Enter pickup code or last 4 digits of customer phone.');
      return;
    }
    try {
      await updateOrderStatusMutation.mutateAsync({
        orderId: order._id!,
        status: 'Delivered',
        pickupVerificationCode: verificationCode.trim(),
      });
      updateOrderMeta(orderId, {}, { label: 'Verified handover / delivery completed', actor });
      addAuditLog({
        action: 'Verified Order Handover',
        category: 'order',
        target: `Order #${code}`,
        details: `Handed over to ${order.name}`,
        actorId: actor,
      });
      toast.success(`Order #${code} handed over to ${order.name}`);
      setVerificationCode('');
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setVerificationError(msg || 'Verification code did not match.');
    }
  };

  const toggleSplitItem = (idx: number) => {
    const exists = meta.shippedItemIndexes.includes(idx);
    const next = exists
      ? meta.shippedItemIndexes.filter((i) => i !== idx)
      : [...meta.shippedItemIndexes, idx];
    updateOrderMeta(
      orderId,
      { shippedItemIndexes: next },
      { label: `${exists ? 'Unpacked' : 'Dispatched'} item #${idx + 1} (Split shipment)`, actor }
    );
  };

  return (
    <SlideDrawer
      open={!!order}
      onOpenChange={(open) => !open && onClose()}
      widthClass="max-w-2xl"
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span>Order #{code}</span>
          <Badge variant={STATUS_BADGE[order.status].variant} dot>
            {STATUS_BADGE[order.status].label}
          </Badge>
        </span>
      }
      description={`Placed ${order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : 'recently'}`}
      headerActions={
        <Button size="sm" variant="admin-secondary" onClick={handlePrintLabel}>
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          {meta.labelPrinted ? 'Reprint Label' : 'Print Label'}
        </Button>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {order.status === 'Pending' && (
            <Button
              variant="admin-secondary"
              isLoading={updateOrderStatusMutation.isPending}
              onClick={() => handleStatusChange('Confirmed')}
            >
              Confirm Order
            </Button>
          )}
          {order.status !== 'Delivered' && order.status !== 'Cancelled' && (
            <Button
              variant="admin-primary"
              isLoading={updateOrderStatusMutation.isPending}
              onClick={() => handleStatusChange('Delivered')}
            >
              <Truck className="h-4 w-4" aria-hidden="true" /> Mark Shipped
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-6">
        {/* Customer & Payment */}
        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-admin-line bg-slate-50/70 p-4 text-[13px]">
          <div>
            <dt className="text-slate-500">Customer</dt>
            <dd className="font-semibold text-slate-900">{order.name}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Phone</dt>
            <dd className="font-medium tabular text-slate-900">{order.phone}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-slate-500">Fulfillment &amp; Address</dt>
            <dd className="font-medium text-slate-900">
              <span className="capitalize">{order.deliveryType || 'pickup'}</span> · {order.address}
              {order.pincode ? ` (${order.pincode})` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Payment</dt>
            <dd className="flex items-center gap-2 font-medium text-slate-900">
              {order.paymentMethod}
              <Badge variant={order.isPaid ? 'success' : 'warning'}>{order.isPaid ? 'Paid' : 'Pending'}</Badge>
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Pickup Code</dt>
            <dd>
              <MonoTag>{order.pickupVerificationCode || order.phone.slice(-4)}</MonoTag>
            </dd>
          </div>
        </dl>

        {/* Shipping Carrier & Split Shipment */}
        <div className="rounded-xl border border-admin-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-slate-900">Carrier &amp; Dispatch</h3>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-medium text-slate-700">
              <input
                type="checkbox"
                checked={meta.splitShipment}
                onChange={(e) =>
                  updateOrderMeta(
                    orderId,
                    { splitShipment: e.target.checked },
                    { label: e.target.checked ? 'Enabled split shipment' : 'Disabled split shipment', actor }
                  )
                }
                className="h-4 w-4 accent-navy"
              />
              <Split className="h-3.5 w-3.5 text-navy" aria-hidden="true" />
              Split shipment
            </label>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Shipping Carrier">
              {(a) => (
                <Select
                  {...a}
                  value={meta.carrier}
                  onChange={(e) =>
                    updateOrderMeta(orderId, { carrier: e.target.value }, { label: `Carrier set to ${e.target.value}`, actor })
                  }
                >
                  {CARRIERS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Tracking / Slip #">
              {(a) => (
                <Input
                  {...a}
                  value={meta.trackingNumber}
                  onChange={(e) => updateOrderMeta(orderId, { trackingNumber: e.target.value })}
                  placeholder="e.g. KMR-2026-881"
                />
              )}
            </Field>
          </div>
        </div>

        {/* Line Items */}
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-slate-900">
              Items ({order.items.length})
            </h3>
            {meta.splitShipment && (
              <span className="text-[12px] text-slate-500">Check items dispatched in parcel #1</span>
            )}
          </div>
          <ul className="mt-2 divide-y divide-admin-line rounded-xl border border-admin-line">
            {order.items.map((it, idx) => {
              const dispatched = meta.shippedItemIndexes.includes(idx);
              return (
                <li key={idx} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                  <div className="flex min-w-0 items-center gap-3">
                    {meta.splitShipment && (
                      <input
                        type="checkbox"
                        checked={dispatched}
                        onChange={() => toggleSplitItem(idx)}
                        aria-label={`Mark ${it.title} dispatched`}
                        className="h-4 w-4 accent-navy"
                      />
                    )}
                    <div className="min-w-0">
                      <span className="block truncate font-medium text-slate-900">
                        {it.quantity} × {it.title}
                      </span>
                      <span className="text-[12px] text-slate-500">
                        {formatPrice(it.price)} each
                        {meta.splitShipment && (
                          <span className={dispatched ? 'ml-2 text-emerald-700' : 'ml-2 text-amber-700'}>
                            · {dispatched ? 'Dispatched' : 'Backordered / Parcel 2'}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold tabular text-slate-900">
                    {formatPrice(it.price * it.quantity)}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex justify-between px-1 text-[15px] font-semibold text-slate-900">
            <span>Order Total</span>
            <span className="tabular">{formatPrice(order.totalAmount)}</span>
          </div>
        </div>

        {/* Counter Pickup Verification */}
        {order.status !== 'Delivered' && order.status !== 'Cancelled' && (
          <form onSubmit={handleVerifyHandover} className="rounded-xl border border-admin-line bg-slate-50/70 p-4">
            <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-slate-900">
              <PackageCheck className="h-4 w-4 text-navy" aria-hidden="true" /> Counter Pickup Verification
            </h3>
            <p className="mt-0.5 text-[12px] text-slate-500">
              Verify with the customer&apos;s 4-digit pickup code or last 4 digits of their phone ({order.phone.slice(-4)}).
            </p>
            <div className="mt-3 flex flex-wrap items-start gap-2">
              <div className="min-w-[12rem] flex-1">
                <Input
                  value={verificationCode}
                  onChange={(e) => {
                    setVerificationCode(e.target.value);
                    setVerificationError(null);
                  }}
                  placeholder={`e.g. ${order.pickupVerificationCode || order.phone.slice(-4)}`}
                  aria-label="Pickup verification code"
                />
                {verificationError && <p className="mt-1 text-[12px] text-rose-700">{verificationError}</p>}
              </div>
              <Button type="submit" variant="admin-primary" isLoading={updateOrderStatusMutation.isPending}>
                Verify &amp; Hand Over
              </Button>
            </div>
          </form>
        )}

        {/* Timeline Audit Log */}
        <div>
          <h3 className="text-[14px] font-semibold text-slate-900">Order Timeline</h3>
          <ul className="mt-2 space-y-2">
            {meta.timeline.map((evt) => (
              <li key={evt.id} className="flex items-start gap-2.5 text-[12px] text-slate-600">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <span className="font-medium text-slate-900">{evt.label}</span>
                  <span className="block text-slate-500">
                    {evt.actor} · {new Date(evt.timestamp).toLocaleString('en-IN')}
                  </span>
                </div>
              </li>
            ))}
            <li className="flex items-start gap-2.5 text-[12px] text-slate-600">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <span className="font-medium text-slate-900">Order placed ({order.paymentMethod})</span>
                <span className="block text-slate-500">
                  {order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : 'Recently'}
                </span>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </SlideDrawer>
  );
};

export default OrderDrawer;
