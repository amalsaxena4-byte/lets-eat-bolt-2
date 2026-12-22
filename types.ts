export type Role = 'USER' | 'OWNER' | 'ADMIN';

export interface Profile {
  id: string;
  username: string;
  phone: string | null;
  role: Role;
  panda_balance: number;
}

export interface Address {
  id: string;
  label: string;
  full_name: string;
  house: string;
  street: string;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
}

export interface Restaurant {
  id: string;
  owner_id: string | null;
  name: string;
  source: 'OWNER' | 'DEMO';
  verification_status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  cuisines: string[];
  address_line: string | null;
  area: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  website: string | null;
  price_for_two: number | null;
  pure_veg: boolean;
  fine_dining: boolean;
  booking_enabled: boolean;
  image_url: string | null;
  opening_hours: string | null;
  rating_avg: number;
  review_count: number;
  created_at: string;
}

export interface MenuCategory {
  id: string;
  restaurant_id: string;
  name: string;
  position: number;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  description: string | null;
  price: number;
  is_veg: boolean;
  available: boolean;
  image_url: string | null;
}

export type BookingStatus =
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED';

export interface Booking {
  id: string;
  booking_code: string;
  user_id: string;
  restaurant_id: string;
  status: BookingStatus;
  booking_date: string;
  booking_time: string;
  guests: number;
  table_preference: string;
  special_requests: string | null;
  payment_mode: string;
  created_at: string;
}

export interface BillRequest {
  id: string;
  booking_id: string;
  restaurant_id: string;
  gross_amount: number;
  coupon_code: string | null;
  coupon_discount: number;
  panda_redeemed: number;
  panda_discount: number;
  net_amount: number | null;
  status: 'PENDING' | 'SETTLED';
  created_at: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string | null;
  discount_type: 'FLAT' | 'PERCENT';
  discount_value: number;
  max_discount: number | null;
  min_bill: number;
  active: boolean;
  expires_at: string | null;
}

export interface PandaTransaction {
  id: string;
  amount: number;
  type: 'EARNED' | 'REDEEMED' | 'PENALTY';
  booking_id: string | null;
  description: string;
  created_at: string;
}

export interface Review {
  id: string;
  user_id: string;
  restaurant_id: string;
  rating: number;
  comment: string | null;
  photo_url: string | null;
  created_at: string;
  profiles?: { username: string };
}

export interface AppNotification {
  id: string;
  title: string;
  body: string | null;
  type: string;
  read: boolean;
  created_at: string;
}

export interface ReviewReport {
  id: string;
  review_id: string;
  reason: string;
  status: 'OPEN' | 'RESOLVED';
  created_at: string;
  reviews?: { comment: string | null; rating: number };
}
