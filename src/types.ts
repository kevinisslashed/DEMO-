export type PaymentMethod = 'bKash' | 'Nagad' | 'COD';
export type PaymentStatus = 'unpaid' | 'pending_verification' | 'verified' | 'failed';
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'dispatched'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type ProductCategory = 'Audio' | 'Keyboards' | 'Power' | 'Accessories';

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: number;
  slug: string;
  sku: string;
  name: string;
  category: ProductCategory;
  shortDescription: string;
  description: string;
  specs: ProductSpec[];
  variants: string[];
  priceBdt: number;
  compareAtBdt: number | null;
  stock: number;
  imageUrl: string;
  leadTimeDays: number;
  supplierRegion: string;
  featured: boolean;
}

export interface AdminProduct extends Product {
  costBdt: number;
  supplierId: number | null;
  supplierName: string | null;
  active: boolean;
  createdAt: string;
}

export interface Supplier {
  id: number;
  name: string;
  code: string;
  region: string;
  contactName: string;
  contactChannel: string;
  leadTimeDays: number;
  fulfillmentRate: number;
  status: 'active' | 'paused';
  notes: string;
  productCount: number;
  createdAt: string;
}

export interface OrderItem {
  id?: number;
  productId: number;
  productName: string;
  sku: string;
  variant: string;
  quantity: number;
  unitPriceBdt: number;
  unitCostBdt?: number;
  supplierId?: number | null;
}

export interface Order {
  id: number;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  district: string;
  deliveryAddress: string;
  orderNotes: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentSender: string;
  paymentTrxId: string;
  subtotalBdt: number;
  deliveryFeeBdt: number;
  totalBdt: number;
  totalCostBdt?: number;
  orderStatus: OrderStatus;
  supplierDispatchRef: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export interface CartItem {
  product: Product;
  variant: string;
  quantity: number;
}

export interface StoreConfig {
  brandName: string;
  bkashMerchant: string;
  nagadMerchant: string;
  freeShippingThresholdBdt: number;
  dhakaDeliveryFeeBdt: number;
  outsideDhakaDeliveryFeeBdt: number;
}

export interface AdminOverview {
  grossRevenueBdt: number;
  netProfitBdt: number;
  totalOrders: number;
  pendingOrders: number;
  pendingVerifications: number;
  activeSuppliers: number;
  lowStockProducts: number;
  paymentBreakdown: {
    method: PaymentMethod;
    count: number;
    revenueBdt: number;
  }[];
  recentOrders: Order[];
}
