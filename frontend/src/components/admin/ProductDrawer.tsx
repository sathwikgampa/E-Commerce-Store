import React, { useEffect, useState } from 'react';
import { ImagePlus, Layers, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Product } from '../../types';
import { CatalogStatus, ProductVariant } from '../../types/adminOps';
import { useCreateProduct, useUpdateProduct, useUploadProductImage } from '../../api/queries';
import { useAdminOpsStore } from '../../store/adminOpsStore';
import { getAdminEmail } from '../../config/adminAuth';
import { formatBytes } from '../../lib/imageCompression';
import { SlideDrawer, StockToggleSwitch, MonoTag, table } from './AdminUI';
import { Button, buttonClasses } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Field';
import { cn } from '../../lib/utils';

export const CATEGORY_OPTIONS = [
  'Textbooks',
  'Notebooks',
  'School Supplies',
  'Engineering Materials',
  'Question Banks',
  'Competitive Exam Books',
  'School Bags',
  'College Bags',
];

type DrawerTab = 'core' | 'variants' | 'seo';

interface ProductDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingProduct: Product | null;
}

interface FormState {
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
  status: CatalogStatus;
  sku: string;
  reorderThreshold: string;
  leadTimeDays: string;
  supplierName: string;
  gallery: string[];
  seoTitle: string;
  seoSlug: string;
  seoDescription: string;
  sizesText: string;
  colorsText: string;
  variants: ProductVariant[];
}

const emptyForm = (): FormState => ({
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
  status: 'active',
  sku: '',
  reorderThreshold: '10',
  leadTimeDays: '4',
  supplierName: 'NCERT Regional Office',
  gallery: [],
  seoTitle: '',
  seoSlug: '',
  seoDescription: '',
  sizesText: '',
  colorsText: '',
  variants: [],
});

const ProductDrawer: React.FC<ProductDrawerProps> = ({ open, onOpenChange, editingProduct }) => {
  const createProductMutation = useCreateProduct();
  const updateProductMutation = useUpdateProduct();
  const uploadImageMutation = useUploadProductImage();
  const getProductExtras = useAdminOpsStore((s) => s.getProductExtras);
  const setProductExtras = useAdminOpsStore((s) => s.setProductExtras);
  const addAuditLog = useAdminOpsStore((s) => s.addAuditLog);

  const [tab, setTab] = useState<DrawerTab>('core');
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<{ image?: string; title?: string; price?: string }>({});
  const [compressionNote, setCompressionNote] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab('core');
    setErrors({});
    setCompressionNote(null);

    if (editingProduct) {
      const extras = getProductExtras(editingProduct._id, editingProduct.title, editingProduct.price);
      setForm({
        title: editingProduct.title,
        author: editingProduct.author || '',
        publisher: editingProduct.publisher || '',
        category: editingProduct.category || 'Textbooks',
        price: String(editingProduct.price),
        originalPrice: editingProduct.originalPrice ? String(editingProduct.originalPrice) : '',
        stock:
          editingProduct.stockQuantity !== undefined
            ? String(editingProduct.stockQuantity)
            : editingProduct.stock !== undefined
              ? String(editingProduct.stock)
              : '',
        isbn: editingProduct.isbn || '',
        badge: editingProduct.badge || '',
        image: editingProduct.image || '',
        description: editingProduct.description || editingProduct.desc || '',
        inStock: editingProduct.inStock,
        status: extras.status,
        sku: extras.sku,
        reorderThreshold: String(extras.reorderThreshold),
        leadTimeDays: String(extras.leadTimeDays),
        supplierName: extras.supplierName,
        gallery: extras.gallery,
        seoTitle: extras.seoTitle,
        seoSlug: extras.seoSlug,
        seoDescription: extras.seoDescription,
        sizesText: extras.sizes.join(', '),
        colorsText: extras.colors.join(', '),
        variants: extras.variants,
      });
    } else {
      setForm(emptyForm());
    }
  }, [open, editingProduct, getProductExtras]);

  const processImageFile = async (file: File, target: 'primary' | 'gallery') => {
    setErrors((prev) => ({ ...prev, image: undefined }));
    try {
      const uploaded = await uploadImageMutation.mutateAsync(file);
      if (target === 'primary') {
        setForm((prev) => ({ ...prev, image: uploaded.imageUrl }));
        setCompressionNote(
          `Optimized ${formatBytes(uploaded.originalBytes)} → ${formatBytes(uploaded.compressedBytes)} (${uploaded.width}×${uploaded.height})`
        );
      } else {
        setForm((prev) => ({ ...prev, gallery: [...prev.gallery, uploaded.imageUrl] }));
      }
      toast.success('Photo compressed & uploaded');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : null);
      toast.error(msg || 'Image upload failed (check JPG/PNG/WEBP)');
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    if (!form.image.trim()) {
      await processImageFile(files[0], 'primary');
      for (const extra of files.slice(1, 4)) {
        await processImageFile(extra, 'gallery');
      }
    } else {
      for (const extra of files.slice(0, 4)) {
        await processImageFile(extra, 'gallery');
      }
    }
  };

  const handleGenerateMatrix = () => {
    const sizes = form.sizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const colors = form.colorsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    const effectiveSizes = sizes.length ? sizes : ['Standard'];
    const effectiveColors = colors.length ? colors : ['Default'];
    const basePrice = Number(form.price) || 199;
    const baseSku = (form.sku || form.title.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'SKU').trim();

    const nextVariants: ProductVariant[] = [];
    for (const s of effectiveSizes) {
      for (const c of effectiveColors) {
        const existing = form.variants.find((v) => v.size === s && v.color === c);
        if (existing) {
          nextVariants.push(existing);
        } else {
          const code = `${s.slice(0, 3).toUpperCase()}-${c.slice(0, 3).toUpperCase()}`.replace(/[^A-Z0-9-]/g, '');
          nextVariants.push({
            id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            size: s,
            color: c,
            sku: `${baseSku}-${code}`,
            price: basePrice,
            barcode: `890${Math.floor(1000000000 + Math.random() * 8999999999)}`,
            stock: Number(form.stock) || 15,
            threshold: Number(form.reorderThreshold) || 5,
          });
        }
      }
    }
    setForm((prev) => ({ ...prev, variants: nextVariants }));
    toast.success(`Generated ${nextVariants.length} variant${nextVariants.length === 1 ? '' : 's'}`);
  };

  const updateVariant = (id: string, patch: Partial<ProductVariant>) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v) => (v.id === id ? { ...v, ...patch } : v)),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadImageMutation.isPending) {
      toast.error('Please wait for the image upload to finish.');
      return;
    }

    const nextErrors: typeof errors = {};
    if (!form.image.trim()) nextErrors.image = 'Please upload a product image.';
    if (!form.title.trim()) nextErrors.title = 'Enter a product name.';
    const parsedPrice = parseFloat(form.price);
    if (!form.price || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      nextErrors.price = 'Enter a unit price greater than 0.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setTab('core');
      return;
    }

    const stockNum = form.stock.trim() === '' ? undefined : parseInt(form.stock, 10);
    const origPrice = form.originalPrice.trim() ? parseFloat(form.originalPrice) : 0;
    const isAvailable = stockNum !== undefined ? stockNum > 0 && form.inStock : form.inStock;
    const resolvedStock =
      stockNum !== undefined
        ? stockNum
        : isAvailable
          ? editingProduct?.stockQuantity && editingProduct.stockQuantity > 0
            ? editingProduct.stockQuantity
            : 50
          : 0;

    const payload = {
      title: form.title.trim(),
      author: form.author.trim() || 'Sri Thirumala',
      publisher: form.publisher.trim() || undefined,
      category: form.category,
      price: parsedPrice,
      originalPrice: Number.isFinite(origPrice) && origPrice > parsedPrice ? origPrice : 0,
      inStock: isAvailable,
      stockQuantity: resolvedStock,
      isbn: form.isbn.trim() || undefined,
      badge: form.badge.trim() || undefined,
      image: form.image.trim(),
      description: form.description.trim() || undefined,
    };

    const sizes = form.sizesText.split(',').map((s) => s.trim()).filter(Boolean);
    const colors = form.colorsText.split(',').map((c) => c.trim()).filter(Boolean);
    const actor = getAdminEmail();

    try {
      let saved: Product;
      if (editingProduct) {
        saved = await updateProductMutation.mutateAsync({ id: editingProduct._id, data: payload });
        if (editingProduct.price !== parsedPrice) {
          addAuditLog({
            action: 'Updated Selling Price',
            category: 'pricing',
            target: saved.title,
            details: `₹${editingProduct.price} → ₹${parsedPrice}`,
            actorId: actor,
          });
        } else {
          addAuditLog({
            action: 'Updated Product Details',
            category: 'catalog',
            target: saved.title,
            details: `${form.status === 'draft' ? 'Saved as Draft' : 'Active'} · ${isAvailable ? 'In Stock' : 'Out of Stock'}`,
            actorId: actor,
          });
        }
        toast.success(`Saved changes to “${saved.title}”`);
      } else {
        saved = await createProductMutation.mutateAsync({ ...payload, rating: 4.5 });
        addAuditLog({
          action: 'Published New Product',
          category: 'catalog',
          target: saved.title,
          details: `₹${parsedPrice} · ${isAvailable ? 'In Stock' : 'Out of Stock'}`,
          actorId: actor,
        });
        toast.success(`Published “${saved.title}” to the store`);
      }

      setProductExtras(
        saved._id,
        {
          status: form.status,
          sku: form.sku.trim() || `STM-${saved._id.slice(-6).toUpperCase()}`,
          reorderThreshold: Math.max(0, Number(form.reorderThreshold) || 10),
          leadTimeDays: Math.max(1, Number(form.leadTimeDays) || 4),
          supplierName: form.supplierName.trim() || 'Sri Thirumala Supplier',
          gallery: form.gallery,
          seoTitle: form.seoTitle.trim() || `${saved.title} | Sri Thirumala Store`,
          seoSlug:
            form.seoSlug.trim() ||
            saved.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
          seoDescription: form.seoDescription.trim(),
          sizes,
          colors,
          variants: form.variants,
        },
        { title: saved.title, price: saved.price }
      );

      onOpenChange(false);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Could not save product to the server. Make sure the backend is running.');
    }
  };

  const isSaving = createProductMutation.isPending || updateProductMutation.isPending;

  return (
    <SlideDrawer
      open={open}
      onOpenChange={onOpenChange}
      widthClass="max-w-3xl"
      title={editingProduct ? `Edit · ${editingProduct.title}` : 'Add Product'}
      description={
        editingProduct
          ? 'Update product photo, pricing, availability, variant matrix, or SEO settings.'
          : 'Upload an optimized photo, set price & stock, and publish directly to the live store.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="product-drawer-form" variant="admin-primary" isLoading={isSaving}>
            {editingProduct ? 'Save Changes' : 'Publish to Store'}
          </Button>
        </>
      }
    >
      {/* Sub-navigation inside drawer */}
      <div role="tablist" aria-label="Product editor sections" className="mb-5 flex gap-1 rounded-lg bg-slate-100 p-1">
        {[
          { id: 'core' as DrawerTab, label: 'Details & Media' },
          { id: 'variants' as DrawerTab, label: `Variants (${form.variants.length})` },
          { id: 'seo' as DrawerTab, label: 'SEO & Store Metadata' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex-1 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors',
              tab === t.id ? 'bg-white text-navy shadow-sm' : 'text-slate-600 hover:text-slate-900'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <form id="product-drawer-form" onSubmit={handleSubmit} noValidate className="space-y-5">
        {tab === 'core' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Drag & Drop Media Upload + Preview */}
            <Field
              label="Product Image"
              required
              error={errors.image}
              hint={compressionNote || 'Drag & drop or choose a photo — auto-compressed to max 1200px WebP.'}
              className="sm:col-span-2"
            >
              {(a) => (
                <div className="space-y-3">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={cn(
                      'flex flex-wrap items-center gap-4 rounded-xl border border-dashed p-3.5 transition-colors',
                      isDragging ? 'border-navy bg-navy-soft/50' : 'border-admin-line bg-slate-50/70'
                    )}
                  >
                    <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-lg border border-admin-line bg-white">
                      {form.image.trim() ? (
                        <>
                          <img src={form.image} alt="Product preview" className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              setForm((prev) => ({ ...prev, image: '' }));
                              setCompressionNote(null);
                            }}
                            aria-label="Remove product image"
                            className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-slate-900"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] text-slate-400">
                          <ImagePlus className="h-5 w-5" aria-hidden="true" />
                          Preview
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className={cn(buttonClasses('admin-secondary', 'sm'), 'cursor-pointer')}>
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          {uploadImageMutation.isPending ? 'Compressing & uploading…' : form.image ? 'Replace photo' : 'Upload photo'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) processImageFile(file, 'primary');
                            }}
                          />
                        </label>
                        <label className={cn(buttonClasses('ghost', 'sm'), 'cursor-pointer')}>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add gallery photo
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) processImageFile(file, 'gallery');
                            }}
                          />
                        </label>
                      </div>
                      <Input
                        {...a}
                        value={form.image}
                        onChange={(e) => {
                          setForm({ ...form, image: e.target.value });
                          setErrors((prev) => ({ ...prev, image: undefined }));
                          setCompressionNote(null);
                        }}
                        placeholder="Or paste an image URL (/images/products/...)"
                        className="h-9 text-[12px]"
                      />
                    </div>
                  </div>

                  {form.gallery.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {form.gallery.map((gUrl, idx) => (
                        <div key={`${gUrl}-${idx}`} className="relative h-14 w-14 overflow-hidden rounded-lg border border-admin-line bg-white">
                          <img src={gUrl} alt={`Gallery ${idx + 1}`} className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({ ...prev, gallery: prev.gallery.filter((_, i) => i !== idx) }))
                            }
                            aria-label="Remove gallery photo"
                            className="absolute right-0.5 top-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-slate-900/75 text-white"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Field>

            <Field label="Product Name" required error={errors.title} className="sm:col-span-2">
              {(a) => (
                <Input
                  {...a}
                  value={form.title}
                  onChange={(e) => {
                    setForm({ ...form, title: e.target.value });
                    setErrors((prev) => ({ ...prev, title: undefined }));
                  }}
                  placeholder="e.g. NCERT Chemistry Class 12 Part 1"
                />
              )}
            </Field>

            <Field label="Price per Unit (₹)" required error={errors.price}>
              {(a) => (
                <Input
                  {...a}
                  type="number"
                  min={1}
                  step="0.01"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => {
                    setForm({ ...form, price: e.target.value });
                    setErrors((prev) => ({ ...prev, price: undefined }));
                  }}
                  placeholder="e.g. 250"
                />
              )}
            </Field>

            <Field label="Availability Status" required>
              {() => (
                <div className="flex h-11 items-center justify-between rounded-lg border border-admin-line bg-white px-3.5">
                  <StockToggleSwitch
                    checked={form.inStock}
                    label="Availability status"
                    onChange={(next) => setForm({ ...form, inStock: next })}
                  />
                </div>
              )}
            </Field>

            <Field label="Category" optional>
              {(a) => (
                <Select {...a} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <Field label="Catalog Status" optional>
              {(a) => (
                <Select
                  {...a}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as CatalogStatus })}
                >
                  <option value="active">Active (Visible in Store)</option>
                  <option value="draft">Draft / Archived</option>
                </Select>
              )}
            </Field>

            <Field label="SKU" optional>
              {(a) => <Input {...a} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="Auto-generated if blank" />}
            </Field>
            <Field label="Stock Units" optional>
              {(a) => <Input {...a} type="number" min={0} inputMode="numeric" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="50" />}
            </Field>
            <Field label="Author / Brand" optional>
              {(a) => <Input {...a} value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} />}
            </Field>
            <Field label="Original MRP (₹)" optional>
              {(a) => <Input {...a} type="number" min={0} inputMode="decimal" value={form.originalPrice} onChange={(e) => setForm({ ...form, originalPrice: e.target.value })} />}
            </Field>
            <Field label="Reorder Threshold" optional>
              {(a) => <Input {...a} type="number" min={0} inputMode="numeric" value={form.reorderThreshold} onChange={(e) => setForm({ ...form, reorderThreshold: e.target.value })} />}
            </Field>
            <Field label="Supplier Lead Time (Days)" optional>
              {(a) => <Input {...a} type="number" min={1} inputMode="numeric" value={form.leadTimeDays} onChange={(e) => setForm({ ...form, leadTimeDays: e.target.value })} />}
            </Field>
            <Field label="ISBN / Barcode" optional>
              {(a) => <Input {...a} value={form.isbn} onChange={(e) => setForm({ ...form, isbn: e.target.value })} />}
            </Field>
            <Field label="Badge" optional>
              {(a) => <Input {...a} value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} placeholder="e.g. Latest Edition" />}
            </Field>
            <Field label="Description" optional className="sm:col-span-2">
              {(a) => <Textarea {...a} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Syllabus, edition notes, or key highlights…" />}
            </Field>
          </div>
        )}

        {tab === 'variants' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-admin-line bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-slate-900">
                    <Layers className="h-4 w-4 text-navy" aria-hidden="true" />
                    Variant Matrix (Size / Edition × Color / Binding)
                  </h3>
                  <p className="text-[12px] text-slate-500">
                    Enter comma-separated options to auto-build variant SKUs, prices, barcodes, and stock thresholds.
                  </p>
                </div>
                <Button type="button" size="sm" variant="admin-secondary" onClick={handleGenerateMatrix}>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Generate Matrix
                </Button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Sizes / Editions" hint="Comma-separated, e.g. 200 Pages, 172 Pages">
                  {(a) => (
                    <Input
                      {...a}
                      value={form.sizesText}
                      onChange={(e) => setForm({ ...form, sizesText: e.target.value })}
                      placeholder="S, M, L or Part 1, Full Set"
                    />
                  )}
                </Field>
                <Field label="Colors / Bindings" hint="Comma-separated, e.g. Navy Blue, Charcoal Black">
                  {(a) => (
                    <Input
                      {...a}
                      value={form.colorsText}
                      onChange={(e) => setForm({ ...form, colorsText: e.target.value })}
                      placeholder="Paperback, Hardbound"
                    />
                  )}
                </Field>
              </div>
            </div>

            {form.variants.length === 0 ? (
              <div className="rounded-xl border border-dashed border-admin-line py-8 text-center text-[13px] text-slate-500">
                No variants configured yet. Add sizes/colors above and click <strong>Generate Matrix</strong>.
              </div>
            ) : (
              <div className={table.wrap}>
                <table className={`${table.table} min-w-[640px]`}>
                  <thead className={table.thead}>
                    <tr>
                      <th scope="col" className={table.th}>Variant</th>
                      <th scope="col" className={table.th}>SKU</th>
                      <th scope="col" className={table.th}>Price (₹)</th>
                      <th scope="col" className={table.th}>Barcode</th>
                      <th scope="col" className={table.th}>Stock</th>
                      <th scope="col" className={table.th}>Threshold</th>
                      <th scope="col" className={table.th}><span className="sr-only">Remove</span></th>
                    </tr>
                  </thead>
                  <tbody className={table.tbody}>
                    {form.variants.map((v) => (
                      <tr key={v.id} className={table.tr}>
                        <td className={table.td}>
                          <span className="font-medium text-slate-900">{v.size}</span>
                          <span className="block text-[11px] text-slate-500">{v.color}</span>
                        </td>
                        <td className={table.td}>
                          <input
                            type="text"
                            value={v.sku}
                            onChange={(e) => updateVariant(v.id, { sku: e.target.value })}
                            aria-label={`SKU for ${v.size} ${v.color}`}
                            className="h-8 w-32 rounded border border-admin-line px-2 font-mono text-[12px] focus:border-navy focus:outline-none"
                          />
                        </td>
                        <td className={table.td}>
                          <input
                            type="number"
                            min={1}
                            value={v.price}
                            onChange={(e) => updateVariant(v.id, { price: Number(e.target.value) || 0 })}
                            aria-label={`Price for ${v.size} ${v.color}`}
                            className="h-8 w-20 rounded border border-admin-line px-2 text-right text-[12px] tabular focus:border-navy focus:outline-none"
                          />
                        </td>
                        <td className={table.td}>
                          <input
                            type="text"
                            value={v.barcode}
                            onChange={(e) => updateVariant(v.id, { barcode: e.target.value })}
                            aria-label={`Barcode for ${v.size} ${v.color}`}
                            className="h-8 w-28 rounded border border-admin-line px-2 font-mono text-[12px] focus:border-navy focus:outline-none"
                          />
                        </td>
                        <td className={table.td}>
                          <input
                            type="number"
                            min={0}
                            value={v.stock}
                            onChange={(e) => updateVariant(v.id, { stock: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                            aria-label={`Stock for ${v.size} ${v.color}`}
                            className="h-8 w-16 rounded border border-admin-line px-2 text-right text-[12px] tabular focus:border-navy focus:outline-none"
                          />
                        </td>
                        <td className={table.td}>
                          <input
                            type="number"
                            min={0}
                            value={v.threshold}
                            onChange={(e) => updateVariant(v.id, { threshold: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                            aria-label={`Threshold for ${v.size} ${v.color}`}
                            className="h-8 w-16 rounded border border-admin-line px-2 text-right text-[12px] tabular focus:border-navy focus:outline-none"
                          />
                        </td>
                        <td className={table.td}>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                variants: prev.variants.filter((item) => item.id !== v.id),
                              }))
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-rose-600 hover:bg-rose-50"
                            aria-label={`Remove ${v.size} ${v.color}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'seo' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-admin-line bg-slate-50 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                Search Engine Preview
              </p>
              <p className="mt-2 truncate text-[16px] font-medium text-navy">
                {form.seoTitle || form.title || 'Product Title | Sri Thirumala Store'}
              </p>
              <p className="truncate text-[12px] text-emerald-700">
                srithirumala.com/book/{form.seoSlug || 'product-slug'}
              </p>
              <p className="mt-1 line-clamp-2 text-[13px] text-slate-600">
                {form.seoDescription || form.description || 'Buy textbooks, notebooks, and student essentials with free counter pickup in Kamareddy.'}
              </p>
            </div>
            <Field label="SEO Page Title" optional>
              {(a) => (
                <Input
                  {...a}
                  value={form.seoTitle}
                  onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                  placeholder={form.title ? `${form.title} | Sri Thirumala Store` : 'SEO title'}
                />
              )}
            </Field>
            <Field label="URL Slug" optional hint="Used in clean links and search snippets.">
              {(a) => (
                <div className="flex items-center gap-2">
                  <MonoTag>/book/</MonoTag>
                  <Input
                    {...a}
                    value={form.seoSlug}
                    onChange={(e) => setForm({ ...form, seoSlug: e.target.value })}
                    placeholder="ncert-physics-class-12"
                    className="flex-1"
                  />
                </div>
              )}
            </Field>
            <Field label="Meta Description" optional>
              {(a) => (
                <Textarea
                  {...a}
                  value={form.seoDescription}
                  onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                  placeholder="Concise summary for search engines (up to 160 characters)…"
                />
              )}
            </Field>
          </div>
        )}
      </form>
    </SlideDrawer>
  );
};

export default ProductDrawer;
