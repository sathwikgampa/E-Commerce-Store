import React, { useMemo, useState } from 'react';
import { History, ShieldAlert, Users } from 'lucide-react';
import { toast } from 'sonner';
import { AdminUserRecord, DataDeletionRequestItem, Order } from '../../../types';
import { AuditLogEntry, CrmCustomer } from '../../../types/adminOps';
import { useAdminOpsStore } from '../../../store/adminOpsStore';
import { useProcessDeletionRequest } from '../../../api/queries';
import { getAdminEmail } from '../../../config/adminAuth';
import { formatPrice } from '../../../components/landing/landingData';
import { MonoTag, table } from '../../../components/admin/AdminUI';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { SearchInput } from '../../../components/ui/SearchInput';
import { EmptyState } from '../../../components/ui/EmptyState';
import { cn } from '../../../lib/utils';

interface CustomersAuditViewProps {
  adminUsers: AdminUserRecord[];
  orders: Order[];
  deletionRequests: DataDeletionRequestItem[];
  initialSearch?: string;
}

const AUDIT_BADGE: Record<AuditLogEntry['category'], 'info' | 'warning' | 'success' | 'danger' | 'neutral'> = {
  pricing: 'warning',
  stock: 'info',
  catalog: 'success',
  order: 'neutral',
  return: 'danger',
  privacy: 'danger',
};

const TAG_VARIANT: Record<CrmCustomer['tags'][number], 'info' | 'success' | 'warning' | 'danger' | 'neutral'> = {
  VIP: 'info',
  'Bulk School': 'success',
  'Repeat Buyer': 'neutral',
  'COD Risk': 'danger',
  'Restock Opt-In': 'warning',
};

const CustomersAuditView: React.FC<CustomersAuditViewProps> = ({
  adminUsers,
  orders,
  deletionRequests,
  initialSearch = '',
}) => {
  const [subTab, setSubTab] = useState<'crm' | 'audit'>('crm');
  const [search, setSearch] = useState(initialSearch);
  const [auditCat, setAuditCat] = useState<'ALL' | AuditLogEntry['category']>('ALL');

  const mockCustomers = useAdminOpsStore((s) => s.mockCustomers);
  const auditLogs = useAdminOpsStore((s) => s.auditLogs);
  const addAuditLog = useAdminOpsStore((s) => s.addAuditLog);
  const processDeletionMutation = useProcessDeletionRequest();

  const actor = getAdminEmail();

  React.useEffect(() => {
    if (initialSearch) setSearch(initialSearch);
  }, [initialSearch]);

  // Merge live registered users + live order metrics + realistic CRM directory
  const crmList = useMemo<CrmCustomer[]>(() => {
    const byEmail = new Map<string, CrmCustomer>();

    for (const c of mockCustomers) {
      byEmail.set(c.email.toLowerCase(), c);
    }

    for (const u of adminUsers) {
      const key = u.email.toLowerCase();
      const userOrders = orders.filter((o) => o.phone && u.phone && o.phone === u.phone);
      const ltv = userOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
      const tags: CrmCustomer['tags'] = [];
      if (ltv >= 5000) tags.push('VIP');
      if (userOrders.length >= 2) tags.push('Repeat Buyer');
      if (u.marketingOptIn && !u.emailOptOut) tags.push('Restock Opt-In');
      if (!tags.length) tags.push('Repeat Buyer');

      byEmail.set(key, {
        id: u._id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        ltv,
        orderCount: userOrders.length,
        lastOrderDate: userOrders[0]?.createdAt || u.createdAt || new Date().toISOString(),
        tags,
      });
    }

    return Array.from(byEmail.values()).sort((a, b) => b.ltv - a.ltv);
  }, [adminUsers, orders, mockCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return crmList;
    return crmList.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone ?? '').includes(search) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [crmList, search]);

  const filteredAudit = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditCat !== 'ALL' && entry.category !== auditCat) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        entry.actorId.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditCat, search]);

  return (
    <section className="overflow-hidden rounded-xl border border-admin-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-line px-4 py-3 sm:px-5">
        <div role="tablist" aria-label="Customers & Audit Log" className="-mb-3 flex gap-5">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'crm'}
            onClick={() => setSubTab('crm')}
            className={cn(
              'flex h-11 items-center gap-2 border-b-2 text-[13px] font-medium transition-colors',
              subTab === 'crm' ? 'border-navy text-navy' : 'border-transparent text-slate-500 hover:text-slate-900'
            )}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Customer Directory (CRM)
            <span className="rounded-full bg-slate-100 px-1.5 text-[11px] tabular">{crmList.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'audit'}
            onClick={() => setSubTab('audit')}
            className={cn(
              'flex h-11 items-center gap-2 border-b-2 text-[13px] font-medium transition-colors',
              subTab === 'audit' ? 'border-navy text-navy' : 'border-transparent text-slate-500 hover:text-slate-900'
            )}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            System Audit Log
            <span className="rounded-full bg-slate-100 px-1.5 text-[11px] tabular">{auditLogs.length}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'audit' && (
            <select
              aria-label="Filter audit category"
              value={auditCat}
              onChange={(e) => setAuditCat(e.target.value as 'ALL' | AuditLogEntry['category'])}
              className="h-8 rounded-md border border-admin-line bg-white px-2 text-[12px] text-slate-700 focus:border-navy focus:outline-none"
            >
              <option value="ALL">All actions</option>
              <option value="pricing">Pricing</option>
              <option value="stock">Stock edits</option>
              <option value="catalog">Catalog</option>
              <option value="order">Orders</option>
              <option value="return">Returns</option>
              <option value="privacy">Privacy</option>
            </select>
          )}
          <SearchInput
            size="sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder={subTab === 'crm' ? 'Name, email, VIP tag' : 'Action, target, staff ID'}
            aria-label="Search customers or audit log"
            wrapperClassName="w-full sm:w-56"
          />
        </div>
      </div>

      {subTab === 'crm' ? (
        <div className="space-y-5 p-4 sm:p-5">
          {deletionRequests.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-amber-950">
                <ShieldAlert className="h-4 w-4 text-amber-700" aria-hidden="true" />
                Privacy &amp; Data Deletion Queue ({deletionRequests.filter((r) => r.status === 'pending').length} pending)
              </div>
              <ul className="mt-2.5 divide-y divide-amber-200/70">
                {deletionRequests.map((reqItem) => (
                  <li key={reqItem._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
                    <div>
                      <MonoTag>{reqItem.reference}</MonoTag>{' '}
                      <span className="font-medium text-slate-900">{reqItem.email}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={reqItem.status === 'completed' ? 'success' : reqItem.status === 'dismissed' ? 'neutral' : 'warning'}>
                        {reqItem.status}
                      </Badge>
                      {reqItem.status === 'pending' && (
                        <>
                          <Button
                            size="sm"
                            variant="admin-secondary"
                            isLoading={processDeletionMutation.isPending}
                            onClick={async () => {
                              await processDeletionMutation.mutateAsync({ id: reqItem._id, status: 'completed' });
                              addAuditLog({
                                action: 'Processed PII Deletion',
                                category: 'privacy',
                                target: reqItem.email,
                                details: `Anonymized customer records (${reqItem.reference})`,
                                actorId: actor,
                              });
                              toast.success(`Anonymized & completed ${reqItem.reference}`);
                            }}
                          >
                            Complete &amp; Redact
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            isLoading={processDeletionMutation.isPending}
                            onClick={async () => {
                              await processDeletionMutation.mutateAsync({ id: reqItem._id, status: 'dismissed' });
                              toast(`Dismissed ${reqItem.reference}`);
                            }}
                          >
                            Dismiss
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {filteredCustomers.length === 0 ? (
            <EmptyState compact icon={<Users />} title="No matching customers" />
          ) : (
            <div className={table.wrap}>
              <table className={`${table.table} min-w-[820px]`}>
                <thead className={table.thead}>
                  <tr>
                    <th scope="col" className={table.th}>Customer</th>
                    <th scope="col" className={table.th}>Tags</th>
                    <th scope="col" className={`${table.th} text-right`}>Orders</th>
                    <th scope="col" className={`${table.th} text-right`}>Lifetime Value (LTV)</th>
                    <th scope="col" className={table.th}>Last Order</th>
                    <th scope="col" className={table.th}>Notes</th>
                  </tr>
                </thead>
                <tbody className={table.tbody}>
                  {filteredCustomers.map((c) => (
                    <tr key={c.id} className={table.tr}>
                      <td className={table.td}>
                        <span className="block font-medium text-slate-900">{c.name}</span>
                        <span className="text-[12px] text-slate-500">
                          {c.email}
                          {c.phone ? ` · ${c.phone}` : ''}
                        </span>
                      </td>
                      <td className={table.td}>
                        <div className="flex flex-wrap gap-1">
                          {c.tags.map((t) => (
                            <Badge key={t} variant={TAG_VARIANT[t]}>
                              {t}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className={`${table.num} font-medium`}>{c.orderCount}</td>
                      <td className={`${table.num} font-semibold text-slate-900`}>{formatPrice(c.ltv)}</td>
                      <td className={`${table.td} whitespace-nowrap text-[12px] text-slate-600`}>
                        {new Date(c.lastOrderDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className={`${table.td} max-w-[16rem]`}>
                        <span className="block truncate text-[12px] text-slate-500" title={c.notes}>
                          {c.notes || '—'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : filteredAudit.length === 0 ? (
        <EmptyState compact icon={<History />} title="No audit log entries match" />
      ) : (
        <div className={table.wrap}>
          <table className={`${table.table} min-w-[880px]`}>
            <thead className={table.thead}>
              <tr>
                <th scope="col" className={table.th}>Timestamp</th>
                <th scope="col" className={table.th}>Category</th>
                <th scope="col" className={table.th}>Action</th>
                <th scope="col" className={table.th}>Target</th>
                <th scope="col" className={table.th}>Change Details</th>
                <th scope="col" className={table.th}>Staff User</th>
              </tr>
            </thead>
            <tbody className={table.tbody}>
              {filteredAudit.map((entry) => (
                <tr key={entry.id} className={table.tr}>
                  <td className={`${table.td} whitespace-nowrap text-[12px] text-slate-500`}>
                    {new Date(entry.timestamp).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className={table.td}>
                    <Badge variant={AUDIT_BADGE[entry.category]}>{entry.category}</Badge>
                  </td>
                  <td className={`${table.td} font-medium text-slate-900`}>{entry.action}</td>
                  <td className={`${table.td} max-w-[14rem] truncate`}>{entry.target}</td>
                  <td className={`${table.td} max-w-[18rem] text-[12px] text-slate-600`}>{entry.details}</td>
                  <td className={table.td}>
                    <MonoTag>{entry.actorId}</MonoTag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

export default CustomersAuditView;
