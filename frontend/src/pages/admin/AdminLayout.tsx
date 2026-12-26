import React, { useEffect, useMemo, useState } from 'react';
import { Outlet, Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { toast } from 'sonner';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageMinus,
  PackagePlus,
  PackageX,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShoppingCart,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { VenkateshwaraNamamIcon } from '../../components/icons/VenkateshwaraIcons';
import { useSyncInventoryFromBackend } from '../../api/inventoryQueries';
import { useInventoryStore } from '../../store/inventoryStore';
import { getAdminEmail, clearAdminSession } from '../../config/adminAuth';
import CommandPalette from '../../components/admin/CommandPalette';
import { VelocityBubble } from '../../components/ui/MotionPrimitives';
import { cn } from '../../lib/utils';

const OPERATIONS_NAV = [
  { view: 'overview', to: '/admin?view=overview', label: 'Overview', icon: LayoutDashboard },
  { view: 'catalog', to: '/admin?view=catalog', label: 'Catalog & Products', icon: BookOpen },
  { view: 'inventory', to: '/admin?view=inventory', label: 'Stock Control', icon: Warehouse },
  { view: 'orders', to: '/admin?view=orders', label: 'Orders & Returns', icon: ShoppingCart },
  { view: 'customers', to: '/admin?view=customers', label: 'Customers & Audit', icon: Users },
];

const INVENTORY_NAV = [
  { to: '/admin/inventory', label: 'Stock overview', icon: Warehouse, end: true },
  { to: '/admin/inventory/incoming', label: 'Incoming stock', icon: PackagePlus },
  { to: '/admin/inventory/outgoing', label: 'Outgoing stock', icon: PackageMinus },
  { to: '/admin/inventory/history', label: 'Stock history', icon: ClipboardList },
  { to: '/admin/inventory/alerts', label: 'Low stock alerts', icon: AlertTriangle, alerts: true },
  { to: '/admin/inventory/damaged', label: 'Damaged & returned', icon: PackageX },
];

const CRUMBS: Record<string, string> = {
  incoming: 'Incoming stock',
  outgoing: 'Outgoing stock',
  history: 'Stock history',
  alerts: 'Low stock alerts',
  damaged: 'Damaged & returned',
};

const VIEW_LABELS: Record<string, string> = {
  overview: 'Overview',
  catalog: 'Catalog & Products',
  inventory: 'Stock Control',
  orders: 'Orders & Returns',
  customers: 'Customers & Audit',
};

const AdminLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useSyncInventoryFromBackend();
  const stockMap = useInventoryStore((s) => s.stockMap);
  const alertCount = useMemo(
    () => Object.values(stockMap).filter((r) => r.status !== 'In Stock').length,
    [stockMap]
  );

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => setMobileOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false);
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  const handleLogout = () => {
    clearAdminSession();
    toast.success('Signed out');
    navigate('/admin/login');
  };

  const searchParams = new URLSearchParams(location.search);
  const currentView = location.pathname === '/admin' ? searchParams.get('view') || 'overview' : '';

  const parts = location.pathname.split('/').filter(Boolean);
  const crumbs: { label: string; to?: string }[] = [{ label: 'Admin', to: '/admin' }];
  if (location.pathname === '/admin' && VIEW_LABELS[currentView]) {
    crumbs.push({ label: VIEW_LABELS[currentView] });
  } else if (parts[1] === 'inventory') {
    crumbs.push({ label: 'Inventory Ledger', to: '/admin/inventory' });
    if (parts[2] && CRUMBS[parts[2]]) crumbs.push({ label: CRUMBS[parts[2]] });
  }
  crumbs[crumbs.length - 1].to = undefined;

  const linkCls = (active: boolean) =>
    cn(
      'relative flex h-9 items-center gap-3 rounded-md px-3 text-[13.5px] font-medium transition-colors',
      active ? 'bg-white/12 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white',
      collapsed && 'justify-center px-0'
    );
  const indicator = (active: boolean) =>
    active && <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-saffron" />;

  const renderSidebar = (isMobile = false) => {
    const isMini = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col">
        <div className={cn('flex h-14 items-center border-b border-white/10 px-3.5', isMini ? 'justify-center' : 'justify-between')}>
          <div className="flex items-center gap-2.5 overflow-hidden">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-navy">
              <VenkateshwaraNamamIcon className="h-5 w-5" />
            </span>
            {!isMini && (
              <span className="leading-tight">
                <span className="block truncate text-[14px] font-semibold text-white">Sri Thirumala</span>
                <span className="block text-[11px] text-slate-400">Operations</span>
              </span>
            )}
          </div>
          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-white/10 hover:text-white lg:inline-flex"
              aria-label={isMini ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isMini ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isMini ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>

        <nav aria-label="Admin" className="flex-1 overflow-y-auto px-2.5 py-4">
          {!isMini && (
            <p className="px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Operations
            </p>
          )}
          <ul className="space-y-0.5">
            {OPERATIONS_NAV.map(({ view, to, label, icon: Icon }) => {
              const active = location.pathname === '/admin' && currentView === view;
              return (
                <li key={view}>
                  <Link to={to} title={isMini ? label : undefined} className={linkCls(active)}>
                    {indicator(active)}
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!isMini && <span className="truncate">{label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>

          {!isMini && (
            <p className="mt-6 px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Inventory Ledger
            </p>
          )}
          <ul className={cn('space-y-0.5', isMini && 'mt-5 border-t border-white/10 pt-3')}>
            {INVENTORY_NAV.map(({ to, label, icon: Icon, end, alerts }) => (
              <li key={to}>
                <NavLink to={to} end={end} title={isMini ? label : undefined} className={({ isActive }) => linkCls(isActive)}>
                  {({ isActive }) => (
                    <>
                      {indicator(isActive)}
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {!isMini && <span className="truncate">{label}</span>}
                      {!isMini && alerts && alertCount > 0 && (
                        <span className="ml-auto rounded-full bg-saffron px-1.5 text-[11px] font-semibold tabular text-[#1F1300]">
                          {alertCount}
                          <span className="sr-only"> products need attention</span>
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>

          {!isMini && (
            <p className="mt-6 px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Storefront
            </p>
          )}
          <ul className={cn(isMini && 'mt-5 border-t border-white/10 pt-3')}>
            <li>
              <Link to="/home" target="_blank" title={isMini ? 'View storefront' : undefined} className={linkCls(false)}>
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!isMini && <span>View storefront</span>}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    );
  };

  return (
    <div className="app-admin flex min-h-screen bg-admin-canvas text-slate-900">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-navy focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 bg-navy-deep transition-[width] duration-200 lg:block',
          collapsed ? 'w-[68px]' : 'w-60'
        )}
      >
        {renderSidebar(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation">
          <div className="absolute inset-0 bg-slate-950/50 animate-fade-in" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 bg-navy-deep shadow-modal animate-slide-in-left">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-2 top-2 inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-300 hover:bg-white/10"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebar(true)}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-admin-line bg-white px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>

          <nav aria-label="Breadcrumb" className="min-w-0 text-[14px]">
            <ol className="flex items-center gap-1.5 text-slate-500">
              {crumbs.map((c, i) => (
                <li key={c.label} className={cn('flex min-w-0 items-center gap-1.5', i < crumbs.length - 1 && 'max-sm:hidden')}>
                  {i > 0 && <span aria-hidden="true" className="max-sm:hidden">/</span>}
                  {c.to ? (
                    <Link to={c.to} className="hover:text-navy">{c.label}</Link>
                  ) : (
                    <span aria-current="page" className="truncate font-semibold text-slate-900">{c.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>

          {/* Cmd+K Command Palette Trigger */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="ml-auto flex h-9 items-center gap-2 rounded-lg border border-admin-line bg-slate-50 px-3 text-[13px] text-slate-500 transition-colors hover:border-navy/40 hover:bg-white hover:text-slate-800 sm:w-64 lg:w-80"
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Jump to Order, SKU, Email…</span>
            <kbd className="ml-auto hidden rounded border border-admin-line bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500 sm:inline-block">
              Ctrl K
            </kbd>
          </button>

          <DropdownMenu.Root>
            <DropdownMenu.Trigger className="flex h-10 items-center gap-2 rounded-md px-2 text-[14px] text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-navy">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy text-[12px] font-semibold text-white" aria-hidden="true">
                A
              </span>
              <span className="hidden font-medium sm:inline">Admin</span>
              <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={6} className="app-admin origin-menu z-50 w-60 rounded-lg border border-admin-line bg-white p-1 shadow-pop">
                <div className="px-3 py-2 text-[13px]">
                  <p className="font-medium text-slate-900">Signed in as</p>
                  <p className="truncate text-slate-500">{getAdminEmail()}</p>
                </div>
                <DropdownMenu.Separator className="my-1 h-px bg-admin-line" />
                <DropdownMenu.Item asChild>
                  <Link to="/home" className="flex h-9 items-center gap-2 rounded-md px-3 text-[14px] text-slate-700 outline-none data-[highlighted]:bg-slate-100">
                    <ExternalLink className="h-4 w-4" aria-hidden="true" /> View storefront
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  onSelect={handleLogout}
                  className="flex h-9 cursor-pointer items-center gap-2 rounded-md px-3 text-[14px] text-rose-700 outline-none data-[highlighted]:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </header>

        <main id="admin-main" className="flex-1">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

      {/* Draggable Velocity-Tilt Command Bubble */}
      <VelocityBubble
        onTap={() => setPaletteOpen(true)}
        ariaLabel="Quick Command Palette (drag to move, click to open)"
        className="fixed bottom-5 right-5 z-40 hidden sm:block"
      >
        <div className="flex items-center gap-2 rounded-full bg-navy-deep px-4 py-2.5 text-[12px] font-semibold text-white shadow-modal ring-1 ring-white/15">
          <Search className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
          <span>Quick Jump</span>
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px]">Ctrl K</kbd>
        </div>
      </VelocityBubble>
    </div>
  );
};

export default AdminLayout;
