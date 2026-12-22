export type AdminViewId = 'overview' | 'catalog' | 'inventory' | 'orders' | 'customers';

export type CatalogStatus = 'active' | 'draft';

export interface ProductVariant {
  id: string;
  size: string;
  color: string;
  sku: string;
  price: number;
  barcode: string;
  stock: number;
  threshold: number;
}

export interface ProductExtras {
  status: CatalogStatus;
  sku: string;
  reservedStock: number;
  incomingPo: number;
  reorderThreshold: number;
  leadTimeDays: number;
  supplierName: string;
  gallery: string[];
  seoTitle: string;
  seoSlug: string;
  seoDescription: string;
  sizes: string[];
  colors: string[];
  variants: ProductVariant[];
}

export type StockAdjustReason = 'Restock' | 'Damage' | 'Audit Correction';

export interface RmaReturnRequest {
  id: string;
  rmaCode: string;
  orderId: string;
  orderCode: string;
  customerName: string;
  customerEmail: string;
  productId: string;
  productTitle: string;
  sku: string;
  quantity: number;
  refundAmount: number;
  reason: string;
  condition: 'Unopened' | 'Lightly Used' | 'Damaged in Transit';
  status: 'Pending' | 'Approved & Restocked' | 'Declined';
  requestedAt: string;
  resolvedAt?: string;
}

export interface OrderOpsMeta {
  carrier: string;
  trackingNumber: string;
  splitShipment: boolean;
  shippedItemIndexes: number[];
  labelPrinted: boolean;
  slaHoursElapsed?: number;
  timeline: {
    id: string;
    label: string;
    actor: string;
    timestamp: string;
  }[];
}

export interface AuditLogEntry {
  id: string;
  action: string;
  category: 'pricing' | 'stock' | 'catalog' | 'order' | 'return' | 'privacy';
  target: string;
  details: string;
  actorId: string;
  timestamp: string;
}

export interface CrmCustomer {
  id: string;
  name: string;
  email: string;
  phone?: string;
  ltv: number;
  orderCount: number;
  lastOrderDate: string;
  tags: ('VIP' | 'Repeat Buyer' | 'COD Risk' | 'Bulk School' | 'Restock Opt-In')[];
  notes?: string;
  city?: string;
}
