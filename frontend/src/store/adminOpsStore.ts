import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AuditLogEntry,
  CatalogStatus,
  CrmCustomer,
  OrderOpsMeta,
  ProductExtras,
  ProductVariant,
  RmaReturnRequest,
} from '../types/adminOps';

const hoursAgoIso = (h: number) => new Date(Date.now() - h * 3600 * 1000).toISOString();
const daysAgoIso = (d: number) => new Date(Date.now() - d * 86400 * 1000).toISOString();

const makeSku = (id: string, title: string) => {
  const clean = title.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'ITEM';
  const suffix = id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-4) || '001';
  return `STM-${clean}-${suffix}`;
};

export const buildDefaultProductExtras = (productId: string, title: string, _price?: number): ProductExtras => ({
  status: 'active',
  sku: makeSku(productId, title),
  reservedStock: 2,
  incomingPo: 15,
  reorderThreshold: 10,
  leadTimeDays: 4,
  supplierName: 'NCERT Regional Office',
  gallery: [],
  seoTitle: `${title} | Sri Thirumala Store`,
  seoSlug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  seoDescription: `Buy ${title} online or reserve for same-day store pickup in Kamareddy.`,
  sizes: [],
  colors: [],
  variants: [],
});

const INITIAL_PRODUCT_EXTRAS: Record<string, Partial<ProductExtras>> = {
  'tb-1': {
    status: 'active',
    sku: 'STM-NCERT-PHY12',
    reservedStock: 4,
    incomingPo: 30,
    reorderThreshold: 12,
    leadTimeDays: 3,
    supplierName: 'NCERT Regional Office',
    sizes: ['Part 1 & 2 Set', 'Part 1 Only'],
    colors: ['2025 Edition'],
    variants: [
      {
        id: 'v-tb1-1',
        size: 'Part 1 & 2 Set',
        color: '2025 Edition',
        sku: 'STM-NCERT-PHY12-SET',
        price: 250,
        barcode: '9788174506313',
        stock: 32,
        threshold: 10,
      },
      {
        id: 'v-tb1-2',
        size: 'Part 1 Only',
        color: '2025 Edition',
        sku: 'STM-NCERT-PHY12-P1',
        price: 135,
        barcode: '9788174506314',
        stock: 13,
        threshold: 5,
      },
    ],
  },
  'nb-1': {
    status: 'active',
    sku: 'STM-CLSM-200P6',
    reservedStock: 6,
    incomingPo: 50,
    reorderThreshold: 15,
    leadTimeDays: 2,
    supplierName: 'ITC Classmate Depot',
    sizes: ['200 Pages (Pack of 6)', '172 Pages (Pack of 6)'],
    colors: ['Single Line', 'Unruled'],
    variants: [
      {
        id: 'v-nb1-1',
        size: '200 Pages (Pack of 6)',
        color: 'Single Line',
        sku: 'STM-CLSM-200SL',
        price: 360,
        barcode: '8901058852332',
        stock: 8,
        threshold: 15,
      },
      {
        id: 'v-nb1-2',
        size: '200 Pages (Pack of 6)',
        color: 'Unruled',
        sku: 'STM-CLSM-200UR',
        price: 360,
        barcode: '8901058852349',
        stock: 14,
        threshold: 10,
      },
    ],
  },
  'bag-1': {
    status: 'active',
    sku: 'STM-SKYB-32L',
    reservedStock: 2,
    incomingPo: 10,
    reorderThreshold: 5,
    leadTimeDays: 6,
    supplierName: 'VIP Industries Depot',
    sizes: ['32L'],
    colors: ['Navy Blue', 'Charcoal Black'],
    variants: [
      {
        id: 'v-bag1-1',
        size: '32L',
        color: 'Navy Blue',
        sku: 'STM-SKYB-32L-NVY',
        price: 1199,
        barcode: '8901188123401',
        stock: 4,
        threshold: 5,
      },
      {
        id: 'v-bag1-2',
        size: '32L',
        color: 'Charcoal Black',
        sku: 'STM-SKYB-32L-BLK',
        price: 1199,
        barcode: '8901188123402',
        stock: 3,
        threshold: 5,
      },
    ],
  },
};

const INITIAL_RMA_REQUESTS: RmaReturnRequest[] = [
  {
    id: 'rma-101',
    rmaCode: 'RMA-4821',
    orderId: 'demo-ord-102',
    orderCode: 'STM-884210',
    customerName: 'Ananya Reddy',
    customerEmail: 'ananya.reddy@example.com',
    productId: 'tb-2',
    productTitle: 'NCERT Mathematics Class 10',
    sku: 'STM-NCER-TB2',
    quantity: 2,
    refundAmount: 320,
    reason: 'Ordered State Board edition by mistake',
    condition: 'Unopened',
    status: 'Pending',
    requestedAt: hoursAgoIso(6),
  },
  {
    id: 'rma-102',
    rmaCode: 'RMA-4819',
    orderId: 'demo-ord-104',
    orderCode: 'STM-883904',
    customerName: 'Karthik Rao',
    customerEmail: 'karthik.rao@example.com',
    productId: 'ss-1',
    productTitle: 'Maped Premium Mathematical Geometry Box',
    sku: 'STM-MAPE-SS1',
    quantity: 1,
    refundAmount: 180,
    reason: 'Compass hinge loose on arrival',
    condition: 'Damaged in Transit',
    status: 'Pending',
    requestedAt: hoursAgoIso(19),
  },
  {
    id: 'rma-103',
    rmaCode: 'RMA-4805',
    orderId: 'demo-ord-099',
    orderCode: 'STM-882115',
    customerName: 'Sneha Kulkarni',
    customerEmail: 'sneha.k@example.com',
    productId: 'nb-2',
    productTitle: 'Sri Thirumala Hard Bound Practical Register - 120 Pages',
    sku: 'STM-SRIT-NB2',
    quantity: 3,
    refundAmount: 255,
    reason: 'Needed unruled pages instead of alternate ruled',
    condition: 'Unopened',
    status: 'Approved & Restocked',
    requestedAt: daysAgoIso(3),
    resolvedAt: daysAgoIso(2),
  },
];

const INITIAL_MOCK_CUSTOMERS: CrmCustomer[] = [
  {
    id: 'cust-crm-1',
    name: 'Raghavendra Sharma',
    email: 'raghav.sharma@example.com',
    phone: '9848011223',
    ltv: 14850,
    orderCount: 11,
    lastOrderDate: daysAgoIso(1),
    tags: ['VIP', 'Bulk School', 'Repeat Buyer'],
    city: 'Kamareddy',
    notes: 'Purchases annual textbook bundles for Vidya Bharathi coaching batch.',
  },
  {
    id: 'cust-crm-2',
    name: 'Ananya Reddy',
    email: 'ananya.reddy@example.com',
    phone: '9912345670',
    ltv: 4290,
    orderCount: 5,
    lastOrderDate: hoursAgoIso(6),
    tags: ['Repeat Buyer', 'Restock Opt-In'],
    city: 'Kamareddy',
    notes: 'Prefers counter pickup after 5 PM.',
  },
  {
    id: 'cust-crm-3',
    name: 'Mohammed Imran',
    email: 'imran.m@example.com',
    phone: '9701122334',
    ltv: 6720,
    orderCount: 6,
    lastOrderDate: daysAgoIso(2),
    tags: ['VIP', 'Repeat Buyer'],
    city: 'Banswada Rd, Kamareddy',
  },
  {
    id: 'cust-crm-4',
    name: 'Karthik Rao',
    email: 'karthik.rao@example.com',
    phone: '9000192837',
    ltv: 1190,
    orderCount: 3,
    lastOrderDate: hoursAgoIso(19),
    tags: ['COD Risk'],
    city: 'Kamareddy',
    notes: '2 prior COD cancellations before switching to UPI.',
  },
  {
    id: 'cust-crm-5',
    name: 'Divya Sri',
    email: 'divya.sri@example.com',
    phone: '9885544332',
    ltv: 8940,
    orderCount: 8,
    lastOrderDate: daysAgoIso(4),
    tags: ['VIP', 'Restock Opt-In'],
    city: 'Station Road, Kamareddy',
  },
];

const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'aud-1',
    action: 'Updated Selling Price',
    category: 'pricing',
    target: 'NCERT Physics Class 12 (Part 1 & 2)',
    details: '₹265 → ₹250 (Seasonal curriculum discount)',
    actorId: 'admin@srithirumala.com',
    timestamp: hoursAgoIso(2),
  },
  {
    id: 'aud-2',
    action: 'Manual Stock Adjustment',
    category: 'stock',
    target: 'Classmate Premium Single Line Notebook (STM-CLSM-200P6)',
    details: '-4 units · Reason: Damage (water dampness on outer carton)',
    actorId: 'admin@srithirumala.com',
    timestamp: hoursAgoIso(5),
  },
  {
    id: 'aud-3',
    action: 'Approved Return & Restocked',
    category: 'return',
    target: 'RMA-4805 · Sneha Kulkarni',
    details: 'Refunded ₹255 and returned 3 units to Available Stock',
    actorId: 'admin@srithirumala.com',
    timestamp: daysAgoIso(2),
  },
  {
    id: 'aud-4',
    action: 'Dispatched Order',
    category: 'order',
    target: 'Order #STM-884109',
    details: 'Marked shipped via Local Courier · Tracking KMR-2026-441',
    actorId: 'admin@srithirumala.com',
    timestamp: daysAgoIso(1),
  },
];

interface AdminOpsState {
  productExtras: Record<string, ProductExtras>;
  rmaRequests: RmaReturnRequest[];
  orderMeta: Record<string, OrderOpsMeta>;
  auditLogs: AuditLogEntry[];
  mockCustomers: CrmCustomer[];

  getProductExtras: (productId: string, title?: string, price?: number) => ProductExtras;
  setProductExtras: (productId: string, patch: Partial<ProductExtras>, base?: { title: string; price: number }) => void;
  setProductVariants: (productId: string, variants: ProductVariant[], sizes: string[], colors: string[]) => void;
  setProductStatus: (productId: string, status: CatalogStatus, title?: string, price?: number) => void;

  getOrderMeta: (orderId: string) => OrderOpsMeta;
  updateOrderMeta: (orderId: string, patch: Partial<OrderOpsMeta>, timelineEvent?: { label: string; actor: string }) => void;
  markOrdersLabelPrinted: (orderIds: string[], actor: string) => void;

  resolveRmaRequest: (rmaId: string, decision: 'Approved & Restocked' | 'Declined', actor: string) => RmaReturnRequest | null;
  addAuditLog: (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => void;
}

export const useAdminOpsStore = create<AdminOpsState>()(
  persist(
    (set, get) => ({
      productExtras: Object.fromEntries(
        Object.entries(INITIAL_PRODUCT_EXTRAS).map(([id, partial]) => [
          id,
          { ...buildDefaultProductExtras(id, partial.sku || id, 100), ...partial },
        ])
      ),
      rmaRequests: INITIAL_RMA_REQUESTS,
      orderMeta: {},
      auditLogs: INITIAL_AUDIT_LOGS,
      mockCustomers: INITIAL_MOCK_CUSTOMERS,

      getProductExtras: (productId, title = 'Product', price = 0) => {
        const existing = get().productExtras[productId];
        if (existing) return existing;
        return buildDefaultProductExtras(productId, title, price);
      },

      setProductExtras: (productId, patch, base) => {
        set((state) => {
          const current =
            state.productExtras[productId] ||
            buildDefaultProductExtras(productId, base?.title || 'Product', base?.price || 0);
          return {
            productExtras: {
              ...state.productExtras,
              [productId]: { ...current, ...patch },
            },
          };
        });
      },

      setProductVariants: (productId, variants, sizes, colors) => {
        set((state) => {
          const current = state.productExtras[productId] || buildDefaultProductExtras(productId, 'Product', 0);
          return {
            productExtras: {
              ...state.productExtras,
              [productId]: { ...current, variants, sizes, colors },
            },
          };
        });
      },

      setProductStatus: (productId, status, title = 'Product', price = 0) => {
        set((state) => {
          const current = state.productExtras[productId] || buildDefaultProductExtras(productId, title, price);
          return {
            productExtras: {
              ...state.productExtras,
              [productId]: { ...current, status },
            },
          };
        });
      },

      getOrderMeta: (orderId) => {
        const existing = get().orderMeta[orderId];
        if (existing) return existing;
        return {
          carrier: 'Kamareddy Local Dispatch',
          trackingNumber: '',
          splitShipment: false,
          shippedItemIndexes: [],
          labelPrinted: false,
          timeline: [],
        };
      },

      updateOrderMeta: (orderId, patch, timelineEvent) => {
        set((state) => {
          const current = state.orderMeta[orderId] || {
            carrier: 'Kamareddy Local Dispatch',
            trackingNumber: '',
            splitShipment: false,
            shippedItemIndexes: [],
            labelPrinted: false,
            timeline: [],
          };
          const nextTimeline = timelineEvent
            ? [
                {
                  id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  label: timelineEvent.label,
                  actor: timelineEvent.actor,
                  timestamp: new Date().toISOString(),
                },
                ...current.timeline,
              ]
            : current.timeline;
          return {
            orderMeta: {
              ...state.orderMeta,
              [orderId]: { ...current, ...patch, timeline: nextTimeline },
            },
          };
        });
      },

      markOrdersLabelPrinted: (orderIds, actor) => {
        set((state) => {
          const nextMeta = { ...state.orderMeta };
          const now = new Date().toISOString();
          for (const id of orderIds) {
            const cur = nextMeta[id] || {
              carrier: 'Kamareddy Local Dispatch',
              trackingNumber: '',
              splitShipment: false,
              shippedItemIndexes: [],
              labelPrinted: false,
              timeline: [],
            };
            nextMeta[id] = {
              ...cur,
              labelPrinted: true,
              timeline: [
                {
                  id: `evt-${Date.now()}-${id.slice(-4)}`,
                  label: 'Shipping / pickup label generated',
                  actor,
                  timestamp: now,
                },
                ...cur.timeline,
              ],
            };
          }
          return { orderMeta: nextMeta };
        });
      },

      resolveRmaRequest: (rmaId, decision, actor) => {
        const target = get().rmaRequests.find((r) => r.id === rmaId);
        if (!target) return null;
        set((state) => ({
          rmaRequests: state.rmaRequests.map((r) =>
            r.id === rmaId ? { ...r, status: decision, resolvedAt: new Date().toISOString() } : r
          ),
          auditLogs: [
            {
              id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              action: decision === 'Approved & Restocked' ? 'Approved Return & Restocked' : 'Declined Return Request',
              category: 'return',
              target: `${target.rmaCode} · ${target.customerName}`,
              details:
                decision === 'Approved & Restocked'
                  ? `Refunded ₹${target.refundAmount} & restocked ${target.quantity} × ${target.productTitle}`
                  : `Declined return for ${target.productTitle}`,
              actorId: actor,
              timestamp: new Date().toISOString(),
            },
            ...state.auditLogs,
          ],
        }));
        return target;
      },

      addAuditLog: (entry) => {
        set((state) => ({
          auditLogs: [
            {
              ...entry,
              id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              timestamp: new Date().toISOString(),
            },
            ...state.auditLogs,
          ].slice(0, 200),
        }));
      },
    }),
    {
      name: 'stm_admin_ops_store_v1',
    }
  )
);
