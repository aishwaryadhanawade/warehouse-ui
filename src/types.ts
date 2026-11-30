export type Role = 'admin' | 'auditor' | 'technician';

export interface User {
  id: number;
  username: string;
  role: Role;
  is_active: boolean;
  date_joined: string;
}

export interface Pallet {
  id: number;
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  location: string;
  status: 'in_stock' | 'removed';
  loaded_by: string | null;
  loaded_at: string;
  unloaded_by: string | null;
  unloaded_at: string | null;
}

export interface Cell {
  code: string;
  column: string;
  row: number;
  is_transfer_point: boolean;
  state: 'free' | 'occupied' | 'transfer';
  pallet: Pallet | null;
}

export interface Shuttle {
  identifier: string;
  status: string;
  battery_percent: number;
}

export interface StockEvent {
  id: number;
  event_type: 'load' | 'unload';
  pallet_number: string;
  location: string;
  user: string | null;
  created_at: string;
}

export interface Summary {
  capacity: number;
  occupied: number;
  free: number;
  occupancy_percent: number;
  total_quantity: number;
  distinct_items: number;
  recent_events: StockEvent[];
}

export interface HistoryPoint {
  date: string;
  occupied: number | null;
  free: number | null;
  source: 'live' | 'snapshot' | 'missing';
}
