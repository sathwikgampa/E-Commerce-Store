import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { API_URL } from '../config/api';
import { getAdminAuthHeaders } from '../config/userAuth';
import { useInventoryStore } from '../store/inventoryStore';
import type { IncomingStockFormData, OutgoingStockFormData } from '../types/inventory';

// ─── Dashboard Stats ─────────────────────────────────────────────────────────

export const useInventoryDashboardStats = () => {
  const getDashboardStats = useInventoryStore((s) => s.getDashboardStats);
  return useQuery({
    queryKey: ['inventory', 'dashboard'],
    queryFn: () => getDashboardStats(),
    staleTime: 30_000,
  });
};

// ─── All Transactions ─────────────────────────────────────────────────────────

export const useInventoryTransactions = () => {
  const transactions = useInventoryStore((s) => s.transactions);
  return useQuery({
    queryKey: ['inventory', 'transactions'],
    queryFn: () => transactions,
    staleTime: 0,
  });
};

// ─── Stock Map (all products) ─────────────────────────────────────────────────

export const useStockMap = () => {
  const stockMap = useInventoryStore((s) => s.stockMap);
  return useQuery({
    queryKey: ['inventory', 'stockMap'],
    queryFn: () => Object.values(stockMap),
    staleTime: 0,
  });
};

// ─── Single Product Stock ─────────────────────────────────────────────────────

export const useProductStock = (productId: string) => {
  const getStockForProduct = useInventoryStore((s) => s.getStockForProduct);
  return useQuery({
    queryKey: ['inventory', 'stock', productId],
    queryFn: () => getStockForProduct(productId) ?? null,
    enabled: !!productId,
  });
};

// ─── Low Stock Products ───────────────────────────────────────────────────────

export const useLowStockProducts = () => {
  const getLowStockProducts = useInventoryStore((s) => s.getLowStockProducts);
  return useQuery({
    queryKey: ['inventory', 'lowStock'],
    queryFn: () => getLowStockProducts(),
    staleTime: 60_000,
  });
};

// ─── Suppliers ────────────────────────────────────────────────────────────────

export const useSuppliers = () => {
  const suppliers = useInventoryStore((s) => s.suppliers);
  return useQuery({
    queryKey: ['inventory', 'suppliers'],
    queryFn: () => suppliers,
  });
};

// ─── Add Incoming Stock Mutation ──────────────────────────────────────────────

export const useAddIncomingStock = () => {
  const queryClient = useQueryClient();
  const addIncomingStock = useInventoryStore((s) => s.addIncomingStock);

  return useMutation({
    mutationFn: async (data: IncomingStockFormData) => {
      const txn = addIncomingStock(data);
      const headers = getAdminAuthHeaders();
      if (headers.Authorization) {
        try {
          await axios.post(
            `${API_URL}/inventory/incoming`,
            {
              productId: data.productId,
              productTitle: txn.productTitle,
              quantity: data.quantity,
              supplierName: data.supplier,
              invoiceNumber: data.invoiceNumber,
              unitCost: data.purchaseCost,
              notes: data.remarks,
            },
            { headers }
          );
        } catch {
          // Keep local Zustand ledger responsive if server is offline
        }
      }
      return txn;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
};

// ─── Add Outgoing Stock Mutation ──────────────────────────────────────────────

export const useAddOutgoingStock = () => {
  const queryClient = useQueryClient();
  const addOutgoingStock = useInventoryStore((s) => s.addOutgoingStock);

  return useMutation({
    mutationFn: async (data: OutgoingStockFormData) => {
      const result = addOutgoingStock(data);
      if (!result.success) throw new Error(result.error);
      const headers = getAdminAuthHeaders();
      if (headers.Authorization) {
        try {
          await axios.post(
            `${API_URL}/inventory/outgoing`,
            {
              productId: data.productId,
              productTitle: result.transaction.productTitle,
              quantity: data.quantity,
              type: data.reason === 'Damaged' ? 'DAMAGED' : data.reason === 'Returned to Supplier' ? 'RETURNED' : 'OUTGOING',
              reason: data.remarks || data.reason,
            },
            { headers }
          );
        } catch {
          // Keep local Zustand ledger responsive if server is offline
        }
      }
      return result.transaction;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
};

// ─── Set Low Stock Threshold Mutation ─────────────────────────────────────────

export const useSetLowStockThreshold = () => {
  const queryClient = useQueryClient();
  const setLowStockThreshold = useInventoryStore((s) => s.setLowStockThreshold);

  return useMutation({
    mutationFn: async ({ productId, threshold }: { productId: string; threshold: number }) => {
      setLowStockThreshold(productId, threshold);
      const headers = getAdminAuthHeaders();
      if (headers.Authorization) {
        try {
          await axios.put(
            `${API_URL}/products/${productId}`,
            { lowStockThreshold: threshold },
            { headers }
          );
        } catch {
          // Local threshold stays updated if offline
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
};

// ─── Sync Inventory Store from Backend ────────────────────────────────────────

export const useSyncInventoryFromBackend = () => {
  const syncFromBackend = useInventoryStore((s) => s.syncFromBackend);
  const seedInitialData = useInventoryStore((s) => s.seedInitialData);

  return useQuery({
    queryKey: ['inventory', 'backend-sync'],
    queryFn: async () => {
      const headers = getAdminAuthHeaders();
      if (!headers.Authorization) {
        seedInitialData();
        return { synced: false };
      }
      try {
        const [prodRes, txnRes, supRes] = await Promise.all([
          axios.get(`${API_URL}/products`),
          axios.get(`${API_URL}/inventory/transactions`, { headers }),
          axios.get(`${API_URL}/inventory/suppliers`, { headers }),
        ]);
        syncFromBackend({
          products: Array.isArray(prodRes.data) ? prodRes.data : [],
          transactions: Array.isArray(txnRes.data) ? txnRes.data : [],
          suppliers: Array.isArray(supRes.data) ? supRes.data : [],
        });
        return { synced: true };
      } catch {
        seedInitialData();
        return { synced: false };
      }
    },
    staleTime: 30_000,
  });
};
