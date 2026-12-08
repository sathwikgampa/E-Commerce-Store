import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Product, CartItem } from '../types';
import { findCoupon, normalizeCoupon } from '../lib/pricing';
import { isCustomerAuthenticated } from '../config/userAuth';

export const getProductMaxStock = (product: Product): number => {
  if (!product.inStock) return 0;
  if (typeof product.stockQuantity === 'number') return Math.max(0, product.stockQuantity);
  if (typeof product.stock === 'number') return Math.max(0, product.stock);
  return 99;
};

interface CartState {
  items: CartItem[];
  couponCode: string | null;
  addToCart: (product: Product, quantity?: number) => boolean;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  getTotalPrice: () => number;
  applyCoupon: (code: string) => boolean;
  removeCoupon: () => void;
}

const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      couponCode: null,

      addToCart: (product, quantity = 1) => {
        if (!isCustomerAuthenticated()) return false;
        const maxStock = getProductMaxStock(product);
        if (maxStock <= 0) return false;

        const { items } = get();
        const existingItem = items.find((item) => item.product._id === product._id);

        if (existingItem) {
          const nextQty = Math.min(maxStock, existingItem.quantity + Math.max(1, quantity));
          if (nextQty <= existingItem.quantity) return false;
          set({
            items: items.map((item) =>
              item.product._id === product._id
                ? { ...item, product, quantity: nextQty }
                : item
            ),
          });
          return true;
        }

        const initialQty = Math.min(maxStock, Math.max(1, quantity));
        set({ items: [...items, { product, quantity: initialQty }] });
        return true;
      },

      removeFromCart: (productId) => {
        set({ items: get().items.filter((item) => item.product._id !== productId) });
      },

      updateQuantity: (productId, quantity) => {
        if (quantity < 1) return;
        const { items } = get();
        const target = items.find((item) => item.product._id === productId);
        if (!target) return;

        const maxStock = getProductMaxStock(target.product);
        if (maxStock <= 0) {
          set({ items: items.filter((item) => item.product._id !== productId) });
          return;
        }

        const clamped = Math.min(maxStock, Math.floor(quantity));
        set({
          items: items.map((item) =>
            item.product._id === productId ? { ...item, quantity: clamped } : item
          ),
        });
      },

      clearCart: () => set({ items: [], couponCode: null }),

      getTotalPrice: () => {
        return get().items.reduce(
          (total, item) => total + item.product.price * item.quantity,
          0
        );
      },

      // Returns false when the code is not a recognised store coupon
      applyCoupon: (code) => {
        if (!findCoupon(code)) return false;
        set({ couponCode: normalizeCoupon(code) });
        return true;
      },

      removeCoupon: () => set({ couponCode: null }),
    }),
    {
      name: 'bookstore-cart', // local storage key
    }
  )
);

export default useCartStore;
