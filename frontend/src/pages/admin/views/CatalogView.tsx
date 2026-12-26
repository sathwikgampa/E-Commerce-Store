import React, { useMemo, useState } from 'react';
import {
  Archive,
  BookPlus,
  Check,
  Download,
  ExternalLink,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Product } from '../../../types';
import { useDeleteProduct, useUpdateProduct } from '../../../api/queries';
import { useInventoryStore } from '../../../store/inventoryStore';
import { useAdminOpsStore } from '../../../store/adminOpsStore';
import { getAdminEmail } from '../../../config/adminAuth';
import { formatPrice } from '../../../components/landing/landingData';
import { ProductCover } from '../../../components/ProductCard';
import { CATEGORY_OPTIONS } from '../../../components/admin/ProductDrawer';
import { MonoTag, StockToggleSwitch, table } from '../../../components/admin/AdminUI';
import { Badge } from '../../../components/ui/Badge';
import { Button, buttonClasses } from '../../../components/ui/Button';
import { SearchInput } from '../../../components/ui/SearchInput';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/Dialog';
import { Field, Input, Select } from '../../../components/ui/Field';
import { GlideTabs, HoldToConfirmButton } from '../../../components/ui/MotionPrimitives';
import { cn } from '../../../lib/utils';

export type CatalogSavedTab = 'all' | 'active' | 'drafts' | 'low-stock' | 'out-of-stock';

interface CatalogViewProps {
  products: Product[];
  isLoading: boolean;
  initialTab?: CatalogSavedTab;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
}

const CatalogView: React.FC<CatalogViewProps> = ({
  products,
  isLoading,
  initialTab = 'all',
  onAddProduct,
  onEditProduct,
}) => {
  const [savedTab, setSavedTab] = useState<CatalogSavedTab>(initialTab);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Inline price editing state
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState('');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Bulk dialogs
  const [bulkMode, setBulkMode] = useState<'price' | 'stock' | 'category' | null>(null);
  const [bulkInput, setBulkInput] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const updateProductMutation = useUpdateProduct();
  const deleteProductMutation = useDeleteProduct();
  const stockMap = useInventoryStore((s) => s.stockMap);
  const productExtras = useAdminOpsStore((s) => s.productExtras);
  const setProductStatus = useAdminOpsStore((s) => s.setProductStatus);
  const addAuditLog = useAdminOpsStore((s) => s.addAuditLog);

  const actor = getAdminEmail();

  React.useEffect(() => {
    setSavedTab(initialTab);
  }, [initialTab]);

  const getProductStatus = (p: Product) => productExtras[p._id]?.status ?? 'active';
  const getAvailableQty = (p: Product) => stockMap[p._id]?.currentStock ?? p.stockQuantity ?? p.stock ?? 50;
  const getReservedQty = (p: Product) => productExtras[p._id]?.reservedStock ?? stockMap[p._id]?.reservedStock ?? 0;
  const getThreshold = (p: Product) =>
    productExtras[p._id]?.reorderThreshold ?? stockMap[p._id]?.lowStockThreshold ?? 10;
  const getSku = (p: Product) =>
    productExtras[p._id]?.sku ?? p.isbn ?? `STM-${p._id.slice(-5).toUpperCase()}`;

  const counts = useMemo(() => {
    let active = 0;
    let drafts = 0;
    let lowStock = 0;
    let outOfStock = 0;
    for (const p of products) {
      const st = getProductStatus(p);
      if (st === 'draft') drafts += 1;
      else active += 1;
      const qty = getAvailableQty(p);
      const thr = getThreshold(p);
      if (!p.inStock || qty <= 0) outOfStock += 1;
      else if (qty <= thr) lowStock += 1;
    }
    return { all: products.length, active, drafts, lowStock, outOfStock };
  }, [products, productExtras, stockMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const st = getProductStatus(p);
      const qty = getAvailableQty(p);
      const thr = getThreshold(p);
      if (savedTab === 'active' && st !== 'active') return false;
      if (savedTab === 'drafts' && st !== 'draft') return false;
      if (savedTab === 'out-of-stock' && p.inStock && qty > 0) return false;
      if (savedTab === 'low-stock' && (!p.inStock || qty <= 0 || qty > thr)) return false;
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        getSku(p).toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, savedTab, categoryFilter, search, productExtras, stockMap]);

  const allSelected = filtered.length > 0 && filtered.every((p) => selectedIds.has(p._id));

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((p) => p._id)));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleStock = async (p: Product) => {
    const nextInStock = !p.inStock;
    setTogglingId(p._id);
    try {
      const currentStock = getAvailableQty(p);
      await updateProductMutation.mutateAsync({
        id: p._id,
        data: {
          inStock: nextInStock,
          ...(nextInStock && currentStock <= 0 ? { stockQuantity: 25 } : {}),
        },
      });
      addAuditLog({
        action: 'Toggled Stock Status',
        category: 'stock',
        target: p.title,
        details: `${p.inStock ? 'In Stock' : 'Out of Stock'} → ${nextInStock ? 'In Stock' : 'Out of Stock'}`,
        actorId: actor,
      });
      toast.success(`“${p.title}” marked as ${nextInStock ? 'In Stock' : 'Out of Stock'}`);
    } catch {
      toast.error('Could not update stock status on server');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveInlinePrice = async (p: Product) => {
    const nextPrice = parseFloat(editingPriceVal);
    if (Number.isNaN(nextPrice) || nextPrice <= 0) {
      toast.error('Enter a valid price greater than 0');
      return;
    }
    if (nextPrice === p.price) {
      setEditingPriceId(null);
      return;
    }
    try {
      await updateProductMutation.mutateAsync({ id: p._id, data: { price: nextPrice } });
      addAuditLog({
        action: 'Inline Price Edit',
        category: 'pricing',
        target: p.title,
        details: `₹${p.price} → ₹${nextPrice}`,
        actorId: actor,
      });
      toast.success(`Updated price for “${p.title}” to ${formatPrice(nextPrice)}`);
      setEditingPriceId(null);
    } catch {
      toast.error('Could not update price on server');
    }
  };

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIds.has(p._id)),
    [products, selectedIds]
  );

  const handleBulkExportCsv = () => {
    const rows = [
      ['SKU', 'Title', 'Category', 'Status', 'Price (INR)', 'In Stock', 'Available Stock', 'Variants'].join(','),
      ...selectedProducts.map((p) =>
        [
          `"${getSku(p)}"`,
          `"${p.title.replace(/"/g, '""')}"`,
          `"${p.category}"`,
          `"${getProductStatus(p)}"`,
          p.price,
          p.inStock ? 'Yes' : 'No',
          getAvailableQty(p),
          productExtras[p._id]?.variants?.length || 1,
        ].join(',')
      ),
    ].join('\n');

    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catalog-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${selectedProducts.length} product(s) to CSV`);
  };

  const handleBulkArchive = async () => {
    for (const p of selectedProducts) {
      setProductStatus(p._id, 'draft', p.title, p.price);
    }
    addAuditLog({
      action: 'Bulk Archived Products',
      category: 'catalog',
      target: `${selectedProducts.length} products`,
      details: 'Moved selected products to Drafts',
      actorId: actor,
    });
    toast.success(`Moved ${selectedProducts.length} product(s) to Drafts`);
    setSelectedIds(new Set());
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkMode || selectedProducts.length === 0) return;

    try {
      if (bulkMode === 'price') {
        const val = parseFloat(bulkInput);
        if (Number.isNaN(val) || val <= 0) {
          toast.error('Enter a valid price greater than 0');
          return;
        }
        await Promise.all(
          selectedProducts.map((p) => updateProductMutation.mutateAsync({ id: p._id, data: { price: val } }))
        );
        addAuditLog({
          action: 'Bulk Price Update',
          category: 'pricing',
          target: `${selectedProducts.length} products`,
          details: `Set unit price to ₹${val}`,
          actorId: actor,
        });
        toast.success(`Updated price to ${formatPrice(val)} for ${selectedProducts.length} items`);
      } else if (bulkMode === 'stock') {
        const val = parseInt(bulkInput, 10);
        if (Number.isNaN(val) || val < 0) {
          toast.error('Enter a whole stock quantity of 0 or more');
          return;
        }
        await Promise.all(
          selectedProducts.map((p) =>
            updateProductMutation.mutateAsync({
              id: p._id,
              data: { stockQuantity: val, inStock: val > 0 },
            })
          )
        );
        addAuditLog({
          action: 'Bulk Stock Update',
          category: 'stock',
          target: `${selectedProducts.length} products`,
          details: `Set stock quantity to ${val} units`,
          actorId: actor,
        });
        toast.success(`Updated stock to ${val} units for ${selectedProducts.length} items`);
      } else if (bulkMode === 'category') {
        if (!bulkInput) return;
        await Promise.all(
          selectedProducts.map((p) => updateProductMutation.mutateAsync({ id: p._id, data: { category: bulkInput } }))
        );
        addAuditLog({
          action: 'Bulk Category Assignment',
          category: 'catalog',
          target: `${selectedProducts.length} products`,
          details: `Assigned to ${bulkInput}`,
          actorId: actor,
        });
        toast.success(`Assigned ${selectedProducts.length} items to ${bulkInput}`);
      }
      setBulkMode(null);
      setBulkInput('');
      setSelectedIds(new Set());
    } catch {
      toast.error('Some bulk updates failed on the server');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteProductMutation.mutateAsync(deleteTarget._id);
      addAuditLog({
        action: 'Deleted Product',
        category: 'catalog',
        target: deleteTarget.title,
        details: `Removed SKU ${getSku(deleteTarget)} from storefront`,
        actorId: actor,
      });
      toast.success(`Removed “${deleteTarget.title}” from the store`);
    } catch {
      toast.error('Could not delete product from database');
    } finally {
      setDeleteTarget(null);
    }
  };

  const savedTabs: { id: CatalogSavedTab; label: string; count: number }[] = [
    { id: 'all', label: 'All Products', count: counts.all },
    { id: 'active', label: 'Active', count: counts.active },
    { id: 'drafts', label: 'Drafts', count: counts.drafts },
    { id: 'low-stock', label: 'Low Stock', count: counts.lowStock },
    { id: 'out-of-stock', label: 'Out of Stock', count: counts.outOfStock },
  ];

  return (
    <section className="overflow-hidden rounded-xl border border-admin-line bg-white">
      {/* Top Toolbar with Add Product + Saved Views */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-line px-4 py-3 sm:px-5">
        <GlideTabs
          items={savedTabs.map((t) => ({
            id: t.id,
            label: t.label,
            badge: (
              <span className={cn('rounded-full px-1.5 text-[11px] tabular', savedTab === t.id ? 'bg-navy-soft text-navy' : 'bg-white/80 text-slate-600')}>
                {t.count}
              </span>
            ),
          }))}
          value={savedTab}
          onChange={setSavedTab}
          ariaLabel="Catalog saved views"
          size="sm"
          pillClassName="bg-white shadow-sm"
          activeTextClass="text-navy"
          inactiveTextClass="text-slate-600 hover:text-slate-900"
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 rounded-md border border-admin-line bg-white px-2 text-[12px] text-slate-700 focus:border-navy focus:outline-none"
          >
            <option value="ALL">All categories</option>
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <SearchInput
            size="sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder="Title, SKU or author"
            aria-label="Search catalog"
            wrapperClassName="w-full sm:w-52"
          />
          <Button size="sm" variant="admin-primary" onClick={onAddProduct}>
            <BookPlus className="h-3.5 w-3.5" aria-hidden="true" /> Add Product
          </Button>
        </div>
      </div>

      {/* Contextual Bulk Action Toolbar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-line bg-navy-soft px-4 py-2.5 text-[13px] sm:px-5">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-navy">{selectedIds.size} selected</span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-[12px] text-slate-600 underline-offset-2 hover:underline"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="admin-secondary" onClick={() => { setBulkMode('price'); setBulkInput(''); }}>
              Bulk Edit Price
            </Button>
            <Button size="sm" variant="admin-secondary" onClick={() => { setBulkMode('stock'); setBulkInput(''); }}>
              Bulk Update Stock
            </Button>
            <Button size="sm" variant="admin-secondary" onClick={() => { setBulkMode('category'); setBulkInput(CATEGORY_OPTIONS[0]); }}>
              Assign Category
            </Button>
            <Button size="sm" variant="admin-secondary" onClick={handleBulkArchive}>
              <Archive className="h-3.5 w-3.5" aria-hidden="true" /> Archive
            </Button>
            <Button size="sm" variant="admin-primary" onClick={handleBulkExportCsv}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
            </Button>
          </div>
        </div>
      )}

      {/* High-Density Data Grid */}
      {isLoading ? (
        <p className="p-6 text-[14px] text-slate-500" role="status">
          Loading catalog…
        </p>
      ) : filtered.length === 0 ? (
        <EmptyState
          compact
          icon={<BookPlus />}
          title="No products match this view"
          description="Try another saved tab or add a new product to the catalog."
          action={
            <Button size="sm" variant="admin-primary" onClick={onAddProduct}>
              Add Product
            </Button>
          }
        />
      ) : (
        <div className={table.wrap}>
          <table className={`${table.table} min-w-[980px]`}>
            <thead className={table.thead}>
              <tr>
                <th scope="col" className="w-10 px-4 py-2.5">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label="Select all visible products"
                    className="h-4 w-4 accent-navy"
                  />
                </th>
                <th scope="col" className={table.th}>Product &amp; SKU</th>
                <th scope="col" className={table.th}>Category</th>
                <th scope="col" className={table.th}>Availability</th>
                <th scope="col" className={`${table.th} text-right`}>Price (Click to Edit)</th>
                <th scope="col" className={`${table.th} text-right`}>Available / Reserved</th>
                <th scope="col" className={table.th}>Variants</th>
                <th scope="col" className={`${table.th} text-right`}>Quick Actions</th>
              </tr>
            </thead>
            <tbody className={table.tbody}>
              {filtered.map((p) => {
                const status = getProductStatus(p);
                const avail = getAvailableQty(p);
                const reserved = getReservedQty(p);
                const sku = getSku(p);
                const variantCount = productExtras[p._id]?.variants?.length || 0;
                const isEditingPrice = editingPriceId === p._id;

                return (
                  <tr key={p._id} className={cn(table.tr, selectedIds.has(p._id) && 'bg-navy-soft/40')}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(p._id)}
                        onChange={() => toggleRow(p._id)}
                        aria-label={`Select ${p.title}`}
                        className="h-4 w-4 accent-navy"
                      />
                    </td>
                    <td className={`${table.td} max-w-[18rem]`}>
                      <div className="flex items-center gap-3">
                        <span className="h-11 w-9 shrink-0 overflow-hidden rounded border border-admin-line bg-slate-100">
                          <ProductCover product={p} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-medium text-slate-900">{p.title}</span>
                            {status === 'draft' && <Badge variant="neutral">Draft</Badge>}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <MonoTag>{sku}</MonoTag>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className={table.td}>{p.category}</td>
                    <td className={table.td}>
                      <StockToggleSwitch
                        compact
                        checked={p.inStock}
                        disabled={togglingId === p._id}
                        label={`Toggle stock status for ${p.title}`}
                        onChange={() => handleToggleStock(p)}
                      />
                    </td>
                    <td className={`${table.num} font-semibold`}>
                      {isEditingPrice ? (
                        <form
                          className="inline-flex items-center justify-end gap-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveInlinePrice(p);
                          }}
                        >
                          <input
                            type="number"
                            min={1}
                            step="0.01"
                            value={editingPriceVal}
                            onChange={(e) => setEditingPriceVal(e.target.value)}
                            onKeyDown={(e) => e.key === 'Escape' && setEditingPriceId(null)}
                            autoFocus
                            aria-label={`Inline price for ${p.title}`}
                            className="h-8 w-20 rounded border border-navy px-2 text-right text-[13px] tabular focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-emerald-700 hover:bg-emerald-50"
                            aria-label="Save price"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPriceId(null)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-100"
                            aria-label="Cancel price edit"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPriceId(p._id);
                            setEditingPriceVal(String(p.price));
                          }}
                          title="Click to edit price inline"
                          className="rounded px-1.5 py-0.5 hover:bg-slate-100 hover:text-navy"
                        >
                          {formatPrice(p.price)}
                        </button>
                      )}
                    </td>
                    <td className={table.num}>
                      <span className={cn('font-semibold', avail <= getThreshold(p) ? 'text-amber-700' : 'text-slate-900')}>
                        {avail}
                      </span>
                      <span className="text-slate-400"> / </span>
                      <span className="text-slate-500">{reserved} res</span>
                    </td>
                    <td className={table.td}>
                      <Badge variant={variantCount > 0 ? 'info' : 'neutral'}>
                        {variantCount > 0 ? `${variantCount} variants` : 'Single SKU'}
                      </Badge>
                    </td>
                    <td className={`${table.td} text-right`}>
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/book/${p.slug || p._id}`}
                          target="_blank"
                          className={buttonClasses('ghost', 'sm')}
                          aria-label={`View ${p.title} on storefront`}
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <Button size="sm" variant="admin-secondary" onClick={() => onEditProduct(p)}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Quick Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(p)}
                          aria-label={`Delete ${p.title}`}
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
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
      )}

      {/* Bulk Action Modal */}
      <Dialog open={!!bulkMode} onOpenChange={(open) => !open && setBulkMode(null)}>
        {bulkMode && (
          <DialogContent scope="admin" size="sm">
            <form onSubmit={handleBulkSubmit}>
              <DialogHeader>
                <DialogTitle>
                  {bulkMode === 'price'
                    ? 'Bulk Edit Price'
                    : bulkMode === 'stock'
                      ? 'Bulk Update Stock'
                      : 'Assign Category'}
                </DialogTitle>
                <DialogDescription>
                  Applies to {selectedProducts.length} selected product(s).
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4">
                {bulkMode === 'category' ? (
                  <Field label="Target Category">
                    {(a) => (
                      <Select {...a} value={bulkInput} onChange={(e) => setBulkInput(e.target.value)}>
                        {CATEGORY_OPTIONS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                ) : (
                  <Field label={bulkMode === 'price' ? 'New Unit Price (₹)' : 'New Stock Quantity'}>
                    {(a) => (
                      <Input
                        {...a}
                        type="number"
                        min={bulkMode === 'price' ? 1 : 0}
                        step={bulkMode === 'price' ? '0.01' : '1'}
                        value={bulkInput}
                        onChange={(e) => setBulkInput(e.target.value)}
                        autoFocus
                      />
                    )}
                  </Field>
                )}
              </div>
              <DialogFooter>
                <Button variant="secondary" onClick={() => setBulkMode(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="admin-primary" isLoading={updateProductMutation.isPending}>
                  Apply to {selectedProducts.length} items
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Delete Confirmation (Hold to confirm for safer deletes) */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        {deleteTarget && (
          <DialogContent scope="admin" size="sm">
            <DialogHeader>
              <DialogTitle>Delete product?</DialogTitle>
              <DialogDescription>
                “{deleteTarget.title}” will be removed permanently from the catalog and storefront. Press and hold to confirm — releasing early cancels safely.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <HoldToConfirmButton
                label="Hold to delete"
                holdingLabel="Keep holding…"
                isLoading={deleteProductMutation.isPending}
                onConfirm={handleConfirmDelete}
              />
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
};

export default CatalogView;
