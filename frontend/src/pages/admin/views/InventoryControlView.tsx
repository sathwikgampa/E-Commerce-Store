import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ExternalLink, Minus, Plus, Warehouse } from 'lucide-react';
import { toast } from 'sonner';
import { Product } from '../../../types';
import { StockAdjustReason } from '../../../types/adminOps';
import { useInventoryStore } from '../../../store/inventoryStore';
import { useAdminOpsStore } from '../../../store/adminOpsStore';
import { useUpdateProduct } from '../../../api/queries';
import { getAdminEmail } from '../../../config/adminAuth';
import { MonoTag, Panel, table } from '../../../components/admin/AdminUI';
import { Badge } from '../../../components/ui/Badge';
import { Button, buttonClasses } from '../../../components/ui/Button';
import { SearchInput } from '../../../components/ui/SearchInput';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/Dialog';
import { Field, Input, Select } from '../../../components/ui/Field';
import { cn } from '../../../lib/utils';

interface InventoryControlViewProps {
  products: Product[];
}

const ADJUST_REASONS: StockAdjustReason[] = ['Restock', 'Damage', 'Audit Correction'];

const InventoryControlView: React.FC<InventoryControlViewProps> = ({ products }) => {
  const [search, setSearch] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);

  // Pending inline stock adjustment modal (requires mandatory reason)
  const [adjusting, setAdjusting] = useState<{ product: Product; delta: number } | null>(null);
  const [reason, setReason] = useState<StockAdjustReason | ''>('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  const stockMap = useInventoryStore((s) => s.stockMap);
  const ensureProductStock = useInventoryStore((s) => s.ensureProductStock);
  const addIncomingStock = useInventoryStore((s) => s.addIncomingStock);
  const addOutgoingStock = useInventoryStore((s) => s.addOutgoingStock);
  const productExtras = useAdminOpsStore((s) => s.productExtras);
  const addAuditLog = useAdminOpsStore((s) => s.addAuditLog);
  const updateProductMutation = useUpdateProduct();

  const actor = getAdminEmail();

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .map((p) => {
        const extras = productExtras[p._id];
        const rec = stockMap[p._id];
        const available = rec?.currentStock ?? p.stockQuantity ?? p.stock ?? 50;
        const reserved = extras?.reservedStock ?? rec?.reservedStock ?? 0;
        const incomingPo = extras?.incomingPo ?? 0;
        const threshold = extras?.reorderThreshold ?? rec?.lowStockThreshold ?? 10;
        const leadTimeDays = extras?.leadTimeDays ?? 4;
        const sku = extras?.sku ?? p.isbn ?? `STM-${p._id.slice(-5).toUpperCase()}`;
        return { product: p, sku, available, reserved, incomingPo, threshold, leadTimeDays };
      })
      .filter((r) => {
        if (onlyLow && r.available > r.threshold && r.product.inStock) return false;
        if (!q) return true;
        return r.product.title.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q);
      });
  }, [products, stockMap, productExtras, search, onlyLow]);

  const openAdjust = (product: Product, initialDelta: number) => {
    setAdjusting({ product, delta: initialDelta });
    setReason('');
    setReasonError(null);
    setNotes('');
  };

  const applyAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjusting) return;
    if (!reason) {
      setReasonError('Select a mandatory adjustment reason before applying.');
      return;
    }
    if (adjusting.delta === 0) {
      setReasonError('Adjustment quantity cannot be 0.');
      return;
    }

    const { product, delta } = adjusting;
    const rec = ensureProductStock(product._id, product.title);
    const currentAvailable = rec.currentStock;
    const nextQty = Math.max(0, currentAvailable + delta);
    const today = new Date().toISOString().split('T')[0];

    if (delta > 0) {
      addIncomingStock({
        productId: product._id,
        quantity: delta,
        supplier: productExtras[product._id]?.supplierName || 'Manual Adjustment',
        purchaseCost: rec.averageCost || Math.round(product.price * 0.7),
        date: today,
        remarks: `${reason}${notes ? `: ${notes}` : ''}`,
        addedBy: actor,
      });
    } else {
      const qtyOut = Math.min(currentAvailable, Math.abs(delta));
      if (qtyOut > 0) {
        addOutgoingStock({
          productId: product._id,
          quantity: qtyOut,
          reason: reason === 'Damage' ? 'Damaged' : 'Internal Use',
          date: today,
          remarks: `${reason}${notes ? `: ${notes}` : ''}`,
          handledBy: actor,
        });
      }
    }

    try {
      await updateProductMutation.mutateAsync({
        id: product._id,
        data: { stockQuantity: nextQty, inStock: nextQty > 0 },
      });
    } catch {
      // Ledger updated locally even if offline
    }

    addAuditLog({
      action: 'Manual Stock Adjustment',
      category: 'stock',
      target: `${product.title} (${productExtras[product._id]?.sku || product._id})`,
      details: `${delta > 0 ? `+${delta}` : delta} units (${currentAvailable} → ${nextQty}) · Reason: ${reason}${notes ? ` (${notes})` : ''}`,
      actorId: actor,
    });

    toast.success(`Adjusted ${product.title}: ${currentAvailable} → ${nextQty} units (${reason})`);
    setAdjusting(null);
  };

  return (
    <div className="space-y-4">
      <Panel
        title={
          <span className="flex items-center gap-2">
            <Warehouse className="h-4 w-4 text-navy" aria-hidden="true" />
            Inventory &amp; Stock Control
          </span>
        }
        description="Real-time available vs reserved stock, incoming POs, lead times, and audited +/- adjustments."
        actions={
          <>
            <SearchInput
              size="sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              placeholder="SKU or product name"
              aria-label="Search inventory"
              wrapperClassName="w-48"
            />
            <button
              type="button"
              onClick={() => setOnlyLow((v) => !v)}
              className={cn(
                'h-8 rounded-md border px-3 text-[12px] font-medium transition-colors',
                onlyLow
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-admin-line bg-white text-slate-600 hover:text-slate-900'
              )}
            >
              {onlyLow ? 'Showing Low Stock Only' : 'Filter Low Stock'}
            </button>
            <Link to="/admin/inventory/incoming" className={buttonClasses('admin-secondary', 'sm')}>
              Full Inventory Ledger <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </>
        }
      >
        <div className={table.wrap}>
          <table className={`${table.table} min-w-[980px]`}>
            <thead className={table.thead}>
              <tr>
                <th scope="col" className={table.th}>SKU</th>
                <th scope="col" className={table.th}>Product Name</th>
                <th scope="col" className={`${table.th} text-right`}>Available</th>
                <th scope="col" className={`${table.th} text-right`}>Reserved</th>
                <th scope="col" className={`${table.th} text-right`}>Incoming (PO)</th>
                <th scope="col" className={`${table.th} text-right`}>Reorder At</th>
                <th scope="col" className={`${table.th} text-right`}>Lead Time</th>
                <th scope="col" className={`${table.th} text-right`}>Quick Adjust (Reason Required)</th>
              </tr>
            </thead>
            <tbody className={table.tbody}>
              {rows.map((r) => {
                const isOut = r.available <= 0 || !r.product.inStock;
                const isLow = !isOut && r.available <= r.threshold;
                return (
                  <tr key={r.product._id} className={cn(table.tr, isOut && 'bg-rose-50/35')}>
                    <td className={table.td}>
                      <MonoTag>{r.sku}</MonoTag>
                    </td>
                    <td className={`${table.td} max-w-[18rem]`}>
                      <span className="block truncate font-medium text-slate-900">{r.product.title}</span>
                      <span className="text-[11px] text-slate-500">{r.product.category}</span>
                    </td>
                    <td className={table.num}>
                      <Badge variant={isOut ? 'danger' : isLow ? 'warning' : 'success'} dot>
                        {r.available}
                      </Badge>
                    </td>
                    <td className={`${table.num} text-slate-600`}>{r.reserved}</td>
                    <td className={`${table.num} font-medium text-navy`}>+{r.incomingPo}</td>
                    <td className={table.num}>{r.threshold}</td>
                    <td className={`${table.num} text-slate-600`}>{r.leadTimeDays}d</td>
                    <td className={`${table.td} text-right`}>
                      <div className="inline-flex items-center gap-1 rounded-md border border-admin-line bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => openAdjust(r.product, -1)}
                          aria-label={`Decrease stock for ${r.product.title}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[2.2rem] text-center text-[12px] font-semibold tabular text-slate-900">
                          {r.available}
                        </span>
                        <button
                          type="button"
                          onClick={() => openAdjust(r.product, 1)}
                          aria-label={`Increase stock for ${r.product.title}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Mandatory Reason Logging Dialog */}
      <Dialog open={!!adjusting} onOpenChange={(open) => !open && setAdjusting(null)}>
        {adjusting && (
          <DialogContent scope="admin" size="sm">
            <form onSubmit={applyAdjustment} noValidate>
              <DialogHeader>
                <DialogTitle>Log Stock Adjustment</DialogTitle>
                <DialogDescription>
                  {adjusting.product.title} · Current stock:{' '}
                  <strong>{stockMap[adjusting.product._id]?.currentStock ?? adjusting.product.stockQuantity ?? 50}</strong>
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4 space-y-4">
                <Field label="Quantity Change (e.g. +10 or -2)" required>
                  {(a) => (
                    <Input
                      {...a}
                      type="number"
                      value={adjusting.delta}
                      onChange={(e) =>
                        setAdjusting({ ...adjusting, delta: parseInt(e.target.value, 10) || 0 })
                      }
                    />
                  )}
                </Field>
                <Field label="Mandatory Reason" required error={reasonError ?? undefined}>
                  {(a) => (
                    <Select
                      {...a}
                      value={reason}
                      onChange={(e) => {
                        setReason(e.target.value as StockAdjustReason);
                        setReasonError(null);
                      }}
                    >
                      <option value="">Select reason…</option>
                      {ADJUST_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Audit Note" optional>
                  {(a) => (
                    <Input
                      {...a}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Batch #2026-04 damaged spine"
                    />
                  )}
                </Field>
              </div>
              <DialogFooter>
                <Button variant="secondary" onClick={() => setAdjusting(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="admin-primary">
                  <Check className="h-4 w-4" aria-hidden="true" /> Apply &amp; Log
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

export default InventoryControlView;
