export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'AUD' | 'CAD' | 'JPY' | 'SGD';
export type PlanKey = 'starter' | 'professional' | 'enterprise' | 'scale' | 'sovereign';
export type PropertyType = 'hotel' | 'hostel' | 'villa' | 'guesthouse' | 'resort' | 'apart_hotel';
export type RoomType = 'single' | 'double' | 'suite' | 'deluxe' | 'dorm' | 'villa';
export type UnitStatus = 'available' | 'occupied' | 'cleaning' | 'maintenance';
export type BedType = 'bunk_lower' | 'bunk_upper' | 'single' | 'queen' | 'king' | 'pod';
export type BookingSource = 'direct' | 'website' | 'walk_in' | 'booking_com' | 'airbnb' | 'hostelworld' | 'expedia';
export type BookingStatus = 'pending' | 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled' | 'no_show';
export type StaffRole = 'manager' | 'front_desk' | 'housekeeping' | 'maintenance' | 'concierge' | 'finance';
export type StaffShift = 'morning' | 'afternoon' | 'night' | 'flexible';
export type StaffStatus = 'active' | 'on_leave' | 'inactive';
export type ExpenseCategory =
  | 'Payroll'
  | 'Utilities'
  | 'Housekeeping'
  | 'Maintenance'
  | 'Marketing'
  | 'OTA Commission'
  | 'Supplies'
  | 'Operations';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'in_progress' | 'completed';
export type MaintPriority = 'low' | 'medium' | 'high' | 'critical';
export type MaintStatus = 'open' | 'in_progress' | 'resolved';

export type NavSection =
  | 'dashboard'
  | 'properties'
  | 'rooms'
  | 'bookings'
  | 'guests'
  | 'qr'
  | 'tasks'
  | 'staff'
  | 'finances'
  | 'analytics'
  | 'billing';

export interface WorkspaceProfile {
  ownerId: string;
  orgName: string;
  displayName: string;
  email: string;
  planKey: PlanKey;
  defaultCurrency: CurrencyCode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Property {
  id: string;
  ownerId: string;
  name: string;
  propertyType: PropertyType;
  city: string;
  country: string;
  currency: CurrencyCode;
  address: string;
  phone: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Room {
  id: string;
  ownerId: string;
  propertyId: string;
  roomNumber: string;
  name: string;
  roomType: RoomType;
  capacity: number;
  nightlyRate: number;
  floor: string;
  status: UnitStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Bed {
  id: string;
  ownerId: string;
  propertyId: string;
  roomId: string;
  label: string;
  bedType: BedType;
  nightlyRate: number;
  status: UnitStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Guest {
  id: string;
  ownerId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  nationality: string;
  idType: string;
  idNumber: string;
  preferences: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Booking {
  id: string;
  ownerId: string;
  reference: string;
  propertyId: string;
  roomId: string;
  bedId: string;
  guestId: string;
  guestName: string;
  propertyName: string;
  roomLabel: string;
  bedLabel: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  nightlyRate: number;
  totalPrice: number;
  paidAmount: number;
  source: BookingSource;
  status: BookingStatus;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffMember {
  id: string;
  ownerId: string;
  propertyId: string;
  fullName: string;
  role: StaffRole;
  email: string;
  phone: string;
  shift: StaffShift;
  status: StaffStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  ownerId: string;
  propertyId: string;
  title: string;
  categoryName: ExpenseCategory;
  amount: number;
  incurredAt: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  propertyId: string;
  title: string;
  roomLabel: string;
  assigneeName: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MaintenanceItem {
  id: string;
  ownerId: string;
  propertyId: string;
  title: string;
  roomLabel: string;
  assigneeName: string;
  priority: MaintPriority;
  status: MaintStatus;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceData {
  profile: WorkspaceProfile | null;
  properties: Property[];
  rooms: Room[];
  beds: Bed[];
  guests: Guest[];
  bookings: Booking[];
  staff: StaffMember[];
  expenses: Expense[];
  tasks: TaskItem[];
  maintenance: MaintenanceItem[];
}

export interface AiTool {
  id: string;
  name: string;
  category: string;
  creditCost: number;
  description: string;
  placeholder: string;
}
