import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  ArrowRight,
  BookOpen,
  BookPlus,
  ClipboardList,
  LayoutDashboard,
  Package,
  Search,
  ShoppingCart,
  Users,
  Warehouse,
} from 'lucide-react';
import { useProducts, useOrders, useAdminUsers } from '../../api/queries';
import { useAdminOpsStore } from '../../store/adminOpsStore';
import { formatPrice } from '../landing/landingData';
import { cn } from '../../lib/utils';

interface CommandItem {
  id: string;
  group: 'Actions' | 'Orders' | 'Catalog & SKUs' | 'Customers';
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onOpenChange }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: products = [] } = useProducts();
  const { data: orders = [] } = useOrders('admin');
  const { data: adminUsers = [] } = useAdminUsers();
  const productExtras = useAdminOpsStore((s) => s.productExtras);
  const mockCustomers = useAdminOpsStore((s) => s.mockCustomers);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const go = (to: string) => {
      onOpenChange(false);
      navigate(to);
    };

    const actions: CommandItem[] = [
      {
        id: 'nav-overview',
        group: 'Actions',
        title: 'Executive & Operations Overview',
        subtitle: 'KPIs, SLA alerts, revenue trends, and priority queue',
        keywords: 'home dashboard overview kpi sla',
        icon: <LayoutDashboard className="h-4 w-4 text-navy" />,
        onSelect: () => go('/admin?view=overview'),
      },
      {
        id: 'nav-add-product',
        group: 'Actions',
        title: 'Add New Product',
        subtitle: 'Open product drawer to upload & publish an item',
        keywords: 'add new product create publish catalog',
        icon: <BookPlus className="h-4 w-4 text-navy" />,
        onSelect: () => go('/admin?view=catalog&action=add-product'),
      },
      {
        id: 'nav-catalog',
        group: 'Actions',
        title: 'Catalog & Product Manager',
        subtitle: 'Saved views, inline prices, variants & bulk actions',
        keywords: 'catalog products variants sku',
        icon: <BookOpen className="h-4 w-4 text-navy" />,
        onSelect: () => go('/admin?view=catalog'),
      },
      {
        id: 'nav-inventory',
        group: 'Actions',
        title: 'Inventory & Stock Control',
        subtitle: 'Quick +/- stock adjustments with reason logging',
        keywords: 'inventory stock po lead time reorder',
        icon: <Warehouse className="h-4 w-4 text-navy" />,
        onSelect: () => go('/admin?view=inventory'),
      },
      {
        id: 'nav-orders',
        group: 'Actions',
        title: 'Orders & Returns (RMA) Queue',
        subtitle: 'Fulfillment, shipping labels, split shipments & returns',
        keywords: 'orders returns rma fulfillment shipping',
        icon: <ShoppingCart className="h-4 w-4 text-navy" />,
        onSelect: () => go('/admin?view=orders'),
      },
      {
        id: 'nav-customers',
        group: 'Actions',
        title: 'Customers (CRM) & Audit Log',
        subtitle: 'LTV directory, VIP/risk tags, and staff audit trail',
        keywords: 'customers crm ltv audit log privacy',
        icon: <Users className="h-4 w-4 text-navy" />,
        onSelect: () => go('/admin?view=customers'),
      },
    ];

    const orderItems: CommandItem[] = orders.slice(0, 40).map((o) => {
      const code = o.orderId || o._id?.slice(-6) || 'ORD';
      return {
        id: `ord-${o._id}`,
        group: 'Orders',
        title: `Order #${code} · ${o.name}`,
        subtitle: `${o.status} · ${formatPrice(o.totalAmount)} · ${o.phone}`,
        keywords: `${code} ${o._id || ''} ${o.name} ${o.phone} ${o.status}`,
        icon: <ClipboardList className="h-4 w-4 text-amber-700" />,
        onSelect: () => go(`/admin?view=orders&openOrder=${encodeURIComponent(o._id || '')}`),
      };
    });

    const productItems: CommandItem[] = products.slice(0, 50).map((p) => {
      const sku = productExtras[p._id]?.sku || p.isbn || p._id;
      return {
        id: `prod-${p._id}`,
        group: 'Catalog & SKUs',
        title: p.title,
        subtitle: `SKU ${sku} · ${formatPrice(p.price)} · ${p.inStock ? 'In Stock' : 'Out of Stock'}`,
        keywords: `${p.title} ${sku} ${p.category} ${p.author} ${p.isbn || ''}`,
        icon: <Package className="h-4 w-4 text-emerald-700" />,
        onSelect: () => go(`/admin?view=catalog&openProduct=${encodeURIComponent(p._id)}`),
      };
    });

    const seenEmails = new Set<string>();
    const customerList = [
      ...adminUsers.map((u) => ({ id: u._id, name: u.name, email: u.email, phone: u.phone })),
      ...mockCustomers.map((c) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone })),
    ].filter((c) => {
      const key = c.email.toLowerCase();
      if (seenEmails.has(key)) return false;
      seenEmails.add(key);
      return true;
    });

    const customerItems: CommandItem[] = customerList.slice(0, 30).map((c) => ({
      id: `cust-${c.id}`,
      group: 'Customers',
      title: c.name,
      subtitle: `${c.email}${c.phone ? ` · ${c.phone}` : ''}`,
      keywords: `${c.name} ${c.email} ${c.phone || ''}`,
      icon: <Users className="h-4 w-4 text-slate-600" />,
      onSelect: () => go(`/admin?view=customers&q=${encodeURIComponent(c.email)}`),
    }));

    return [...actions, ...orderItems, ...productItems, ...customerItems];
  }, [orders, products, adminUsers, mockCustomers, productExtras, navigate, onOpenChange]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items
      .filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q) ||
          it.keywords.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!filtered.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      filtered[activeIndex]?.onSelect();
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<CommandItem['group'], CommandItem[]>();
    for (const item of filtered) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  let flatCursor = -1;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-slate-950/50 backdrop-blur-[2px] animate-fade-in" />
        <DialogPrimitive.Content
          onKeyDown={onKeyDown}
          aria-label="Global admin command palette"
          className="app-admin fixed left-1/2 top-[12%] z-[71] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-admin-line bg-white shadow-modal outline-none animate-fade-up"
        >
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Search orders, SKUs, products, customers, or admin views.
          </DialogPrimitive.Description>

          <div className="flex items-center gap-3 border-b border-admin-line px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to Order ID, SKU, product, customer email, or action…"
              className="h-7 w-full bg-transparent text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <kbd className="hidden rounded border border-admin-line bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-500 sm:inline-block">
              ESC
            </kbd>
          </div>

          <div className="styled-scrollbar max-h-[60vh] overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <p className="px-4 py-8 text-center text-[13px] text-slate-500">
                No matching orders, SKUs, customers, or actions.
              </p>
            ) : (
              grouped.map(([groupName, groupItems]) => (
                <div key={groupName} className="mb-2 last:mb-0">
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    {groupName}
                  </p>
                  <ul>
                    {groupItems.map((item) => {
                      flatCursor += 1;
                      const idx = flatCursor;
                      const selected = idx === activeIndex;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={item.onSelect}
                            className={cn(
                              'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors',
                              selected ? 'bg-navy-soft text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                            )}
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white ring-1 ring-admin-line">
                              {item.icon}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-medium text-slate-900">
                                {item.title}
                              </span>
                              <span className="block truncate text-[12px] text-slate-500">
                                {item.subtitle}
                              </span>
                            </span>
                            {selected && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-navy" aria-hidden="true" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between border-t border-admin-line bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
            <span>Use ↑ ↓ to navigate · Enter to open</span>
            <span>Cmd/Ctrl + K</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export default CommandPalette;
