export interface Product {
  _id: string;
  slug?: string;
  title: string;
  author: string;
  price: number;
  originalPrice?: number;
  category: string;
  inStock: boolean;
  stockQuantity?: number;
  rating: number;
  ratingCount?: number;
  badge?: string;
  image?: string;
  description?: string;
  desc?: string; // fallback field for short description
  // Inventory fields (populated from inventory store)
  sku?: string;
  stock?: number;
  reservedStock?: number;
  lowStockThreshold?: number;
  // Accurate product specification fields
  publisher?: string;
  edition?: string;
  isbn?: string;
  language?: string;
  pages?: string;
  binding?: string;
  curriculum?: string;
  features?: string[];
  dimensions?: string;
  weight?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItem {
  _id?: string;
  product?: string;
  title: string;
  price: number;
  quantity: number;
}

export interface Order {
  _id?: string;
  orderId?: string;
  name: string;
  phone: string;
  pincode?: string;
  address: string;
  paymentMethod: 'COD' | 'UPI' | 'ONLINE';
  items: OrderItem[];
  totalAmount: number;
  status: 'Pending' | 'Confirmed' | 'Delivered' | 'Cancelled';
  pickupVerificationCode?: string;
  isPaid?: boolean;
  createdAt?: string;
  // Optional pricing breakdown (additive; older orders and the Mongo schema may omit these)
  deliveryType?: 'pickup' | 'delivery';
  deliveryFee?: number;
  couponCode?: string;
  discountAmount?: number;
}

export interface ProductReview {
  _id: string;
  product?: string;
  productIdString?: string;
  userName: string;
  rating: number;
  title?: string;
  comment: string;
  verifiedPurchase?: boolean;
  helpfulCount: number;
  createdAt: string;
}

export interface PaymentTransaction {
  _id: string;
  transactionRef: string;
  userId?: { _id: string; name?: string; email?: string; phone?: string; role?: string } | string | null;
  userSnapshot?: { name?: string; phone?: string; email?: string; role?: string };
  orderId?: { _id: string; orderId?: string; totalAmount?: number; status?: string } | string;
  orderCode?: string;
  amount: number;
  currency?: string;
  type: 'PAYMENT' | 'REFUND' | 'COD_COLLECTION';
  paymentMethod: 'COD' | 'UPI' | 'ONLINE';
  gateway: 'COD' | 'UPI_DIRECT' | 'RAZORPAY';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
  createdAt: string;
}

export interface AdminUserRecord {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  authProvider?: 'local' | 'google';
  ageConsentAcceptedAt?: string | null;
  termsAcceptedAt?: string | null;
  marketingOptIn?: boolean;
  emailOptOut?: boolean;
  isActive?: boolean;
  createdAt?: string;
}

export interface DataDeletionRequestItem {
  _id: string;
  reference: string;
  email: string;
  status: 'pending' | 'completed' | 'dismissed';
  completedAt?: string | null;
  processedBy?: string;
  createdAt?: string;
}

export interface Review {
  _id?: string;
  text: string;
  name: string;
  role: string;
  avatar: string;
  rating: number;
}
