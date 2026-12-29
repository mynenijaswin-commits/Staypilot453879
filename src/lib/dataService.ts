import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  Bed,
  Booking,
  BookingStatus,
  CurrencyCode,
  Expense,
  Guest,
  MaintenanceItem,
  MaintStatus,
  PlanKey,
  Property,
  Room,
  StaffMember,
  TaskItem,
  TaskStatus,
  UnitStatus,
  WorkspaceData,
  WorkspaceProfile,
} from '../types';
import { addDaysIso, generateBookingRef, todayIso } from './format';

const clip = (v: string, max: number) => v.trim().slice(0, max);
const num = (v: number, max: number) => Math.max(0, Math.min(max, Number.isFinite(v) ? v : 0));

function userPath(uid: string, sub?: string) {
  return sub ? `users/${uid}/${sub}` : `users/${uid}`;
}

export async function ensureWorkspaceProfile(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}): Promise<WorkspaceProfile> {
  const path = userPath(user.uid);
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as WorkspaceProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const profile: WorkspaceProfile = {
    ownerId: user.uid,
    orgName: clip(`${user.displayName || 'StayPilot'} Hospitality`, 120),
    displayName: clip(user.displayName || 'Operator', 120),
    email: clip(user.email || '', 160),
    planKey: 'professional',
    defaultCurrency: 'USD',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkspaceProfile(
  uid: string,
  patch: { orgName: string; displayName: string; defaultCurrency: CurrencyCode }
) {
  const path = userPath(uid);
  try {
    await updateDoc(doc(db, 'users', uid), {
      orgName: clip(patch.orgName || 'StayPilot', 120),
      displayName: clip(patch.displayName || '', 120),
      defaultCurrency: patch.defaultCurrency,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWorkspacePlan(uid: string, planKey: PlanKey) {
  const path = userPath(uid);
  try {
    await updateDoc(doc(db, 'users', uid), {
      planKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function listSub<T extends { id: string }>(uid: string, sub: string, maxRows = 200): Promise<T[]> {
  const path = userPath(uid, sub);
  try {
    const q = query(
      collection(db, 'users', uid, sub),
      where('ownerId', '==', uid),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadWorkspaceData(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}): Promise<WorkspaceData> {
  const profile = await ensureWorkspaceProfile(user);
  const [properties, rooms, beds, guests, bookings, staff, expenses, tasks, maintenance] = await Promise.all([
    listSub<Property>(user.uid, 'properties', 100),
    listSub<Room>(user.uid, 'rooms', 300),
    listSub<Bed>(user.uid, 'beds', 400),
    listSub<Guest>(user.uid, 'guests', 300),
    listSub<Booking>(user.uid, 'bookings', 300),
    listSub<StaffMember>(user.uid, 'staff', 150),
    listSub<Expense>(user.uid, 'expenses', 300),
    listSub<TaskItem>(user.uid, 'tasks', 250),
    listSub<MaintenanceItem>(user.uid, 'maintenance', 200),
  ]);
  return { profile, properties, rooms, beds, guests, bookings, staff, expenses, tasks, maintenance };
}

// Properties
export async function createProperty(
  uid: string,
  input: Omit<Property, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = userPath(uid, 'properties');
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'properties'), {
      ownerId: uid,
      name: clip(input.name, 120),
      propertyType: input.propertyType,
      city: clip(input.city, 80),
      country: clip(input.country, 80),
      currency: input.currency,
      address: clip(input.address, 200),
      phone: clip(input.phone, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProperty(
  uid: string,
  id: string,
  input: Omit<Property, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
) {
  const path = userPath(uid, `properties/${id}`);
  try {
    await updateDoc(doc(db, 'users', uid, 'properties', id), {
      name: clip(input.name, 120),
      propertyType: input.propertyType,
      city: clip(input.city, 80),
      country: clip(input.country, 80),
      currency: input.currency,
      address: clip(input.address, 200),
      phone: clip(input.phone, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEntity(uid: string, sub: string, id: string) {
  const path = userPath(uid, `${sub}/${id}`);
  try {
    await deleteDoc(doc(db, 'users', uid, sub, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Rooms
export async function createRoom(
  uid: string,
  input: Omit<Room, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = userPath(uid, 'rooms');
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'rooms'), {
      ownerId: uid,
      propertyId: input.propertyId,
      roomNumber: clip(input.roomNumber, 32),
      name: clip(input.name, 100),
      roomType: input.roomType,
      capacity: num(input.capacity, 50),
      nightlyRate: num(input.nightlyRate, 1_000_000),
      floor: clip(input.floor, 20),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRoomStatus(uid: string, id: string, status: UnitStatus) {
  const path = userPath(uid, `rooms/${id}`);
  try {
    await updateDoc(doc(db, 'users', uid, 'rooms', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Beds
export async function createBed(
  uid: string,
  input: Omit<Bed, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = userPath(uid, 'beds');
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'beds'), {
      ownerId: uid,
      propertyId: input.propertyId,
      roomId: input.roomId,
      label: clip(input.label, 40),
      bedType: input.bedType,
      nightlyRate: num(input.nightlyRate, 1_000_000),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBedStatus(uid: string, id: string, status: UnitStatus) {
  const path = userPath(uid, `beds/${id}`);
  try {
    await updateDoc(doc(db, 'users', uid, 'beds', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Guests
export async function createGuest(
  uid: string,
  input: Omit<Guest, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = userPath(uid, 'guests');
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'guests'), {
      ownerId: uid,
      firstName: clip(input.firstName, 80),
      lastName: clip(input.lastName, 80),
      email: clip(input.email, 160),
      phone: clip(input.phone, 40),
      nationality: clip(input.nationality, 80),
      idType: clip(input.idType, 60),
      idNumber: clip(input.idNumber, 80),
      preferences: clip(input.preferences, 300),
      notes: clip(input.notes, 600),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGuestIdInfo(uid: string, id: string, idType: string, idNumber: string) {
  const path = userPath(uid, `guests/${id}`);
  try {
    await updateDoc(doc(db, 'users', uid, 'guests', id), {
      idType: clip(idType, 60),
      idNumber: clip(idNumber, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateGuest(
  uid: string,
  id: string,
  input: Omit<Guest, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
) {
  const path = userPath(uid, `guests/${id}`);
  try {
    await updateDoc(doc(db, 'users', uid, 'guests', id), {
      firstName: clip(input.firstName, 80),
      lastName: clip(input.lastName, 80),
      email: clip(input.email, 160),
      phone: clip(input.phone, 40),
      nationality: clip(input.nationality, 80),
      idType: clip(input.idType, 60),
      idNumber: clip(input.idNumber, 80),
      preferences: clip(input.preferences, 300),
      notes: clip(input.notes, 600),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Local device-only guest ID photo attachments (never uploaded as blobs to Firestore)
export function getGuestIdPhoto(guestId: string): { name: string; dataUrl: string } | null {
  try {
    const raw = localStorage.getItem(`staypilot:idphoto:${guestId}`);
    if (!raw) return null;
    return JSON.parse(raw) as { name: string; dataUrl: string };
  } catch {
    return null;
  }
}

export function saveGuestIdPhoto(guestId: string, photo: { name: string; dataUrl: string } | null) {
  try {
    if (!photo) localStorage.removeItem(`staypilot:idphoto:${guestId}`);
    else localStorage.setItem(`staypilot:idphoto:${guestId}`, JSON.stringify(photo));
  } catch {
    throw new Error('Browser storage is full. Please use a smaller image (under 1.5 MB).');
  }
}

// Bookings
export async function createBooking(
  uid: string,
  input: Omit<Booking, 'id' | 'ownerId' | 'reference' | 'createdAt' | 'updatedAt'> & { reference?: string }
): Promise<string> {
  const path = userPath(uid, 'bookings');
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'bookings'), {
      ownerId: uid,
      reference: input.reference || generateBookingRef(),
      propertyId: input.propertyId,
      roomId: input.roomId,
      bedId: input.bedId || '',
      guestId: input.guestId,
      guestName: clip(input.guestName, 160),
      propertyName: clip(input.propertyName, 120),
      roomLabel: clip(input.roomLabel, 80),
      bedLabel: clip(input.bedLabel, 40),
      checkInDate: clip(input.checkInDate, 20),
      checkOutDate: clip(input.checkOutDate, 20),
      nights: num(input.nights, 365),
      nightlyRate: num(input.nightlyRate, 1_000_000),
      totalPrice: num(input.totalPrice, 10_000_000),
      paidAmount: num(input.paidAmount, 10_000_000),
      source: input.source,
      status: input.status,
      notes: clip(input.notes, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBookingStatus(uid: string, booking: Booking, nextStatus: BookingStatus) {
  const path = userPath(uid, `bookings/${booking.id}`);
  try {
    await updateDoc(doc(db, 'users', uid, 'bookings', booking.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    if (nextStatus === 'checked_in') {
      if (booking.roomId) await updateRoomStatus(uid, booking.roomId, 'occupied');
      if (booking.bedId) await updateBedStatus(uid, booking.bedId, 'occupied');
    } else if (nextStatus === 'checked_out') {
      if (booking.roomId) await updateRoomStatus(uid, booking.roomId, 'cleaning');
      if (booking.bedId) await updateBedStatus(uid, booking.bedId, 'cleaning');
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBookingPayment(uid: string, id: string, paidAmount: number) {
  const path = userPath(uid, `bookings/${id}`);
  try {
    await updateDoc(doc(db, 'users', uid, 'bookings', id), {
      paidAmount: num(paidAmount, 10_000_000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Staff
export async function createStaff(
  uid: string,
  input: Omit<StaffMember, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
) {
  const path = userPath(uid, 'staff');
  try {
    await addDoc(collection(db, 'users', uid, 'staff'), {
      ownerId: uid,
      propertyId: input.propertyId,
      fullName: clip(input.fullName, 120),
      role: input.role,
      email: clip(input.email, 160),
      phone: clip(input.phone, 40),
      shift: input.shift,
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Expenses
export async function createExpense(
  uid: string,
  input: Omit<Expense, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
) {
  const path = userPath(uid, 'expenses');
  try {
    await addDoc(collection(db, 'users', uid, 'expenses'), {
      ownerId: uid,
      propertyId: input.propertyId,
      title: clip(input.title, 140),
      categoryName: input.categoryName,
      amount: num(input.amount, 10_000_000),
      incurredAt: clip(input.incurredAt, 20),
      notes: clip(input.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Tasks
export async function createTask(
  uid: string,
  input: Omit<TaskItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
) {
  const path = userPath(uid, 'tasks');
  try {
    await addDoc(collection(db, 'users', uid, 'tasks'), {
      ownerId: uid,
      propertyId: input.propertyId,
      title: clip(input.title, 160),
      roomLabel: clip(input.roomLabel, 60),
      assigneeName: clip(input.assigneeName, 100),
      priority: input.priority,
      status: input.status,
      dueDate: clip(input.dueDate, 20),
      notes: clip(input.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskStatus(uid: string, id: string, status: TaskStatus) {
  const path = userPath(uid, `tasks/${id}`);
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Maintenance
export async function createMaintenance(
  uid: string,
  input: Omit<MaintenanceItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
) {
  const path = userPath(uid, 'maintenance');
  try {
    await addDoc(collection(db, 'users', uid, 'maintenance'), {
      ownerId: uid,
      propertyId: input.propertyId,
      title: clip(input.title, 160),
      roomLabel: clip(input.roomLabel, 60),
      assigneeName: clip(input.assigneeName, 100),
      priority: input.priority,
      status: input.status,
      notes: clip(input.notes, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMaintenanceStatus(uid: string, id: string, status: MaintStatus) {
  const path = userPath(uid, `maintenance/${id}`);
  try {
    await updateDoc(doc(db, 'users', uid, 'maintenance', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// One-time explicit user action to seed realistic starter property data (<= 10 docs)
export async function seedStarterWorkspace(uid: string) {
  const propId = await createProperty(uid, {
    name: 'Harborview Suites',
    propertyType: 'hotel',
    city: 'Seattle',
    country: 'United States',
    currency: 'USD',
    address: '410 Alaskan Way',
    phone: '+1 206 555 0148',
  });
  const room1 = await createRoom(uid, {
    propertyId: propId,
    roomNumber: '201',
    name: 'King Waterfront Suite',
    roomType: 'suite',
    capacity: 2,
    nightlyRate: 185,
    floor: '2',
    status: 'available',
  });
  const room2 = await createRoom(uid, {
    propertyId: propId,
    roomNumber: '304',
    name: 'Dorm A (4-Bed)',
    roomType: 'dorm',
    capacity: 4,
    nightlyRate: 48,
    floor: '3',
    status: 'available',
  });
  await createBed(uid, {
    propertyId: propId,
    roomId: room2,
    label: 'Bunk A1 Lower',
    bedType: 'bunk_lower',
    nightlyRate: 48,
    status: 'available',
  });
  const guestId = await createGuest(uid, {
    firstName: 'Elena',
    lastName: 'Morales',
    email: 'elena.morales@example.com',
    phone: '+1 415 555 0192',
    nationality: 'United States',
    idType: 'Passport',
    idNumber: 'US-8472910',
    preferences: 'Quiet upper floor, late checkout when available',
    notes: 'Returning corporate traveler',
  });
  await createBooking(uid, {
    propertyId: propId,
    roomId: room1,
    bedId: '',
    guestId,
    guestName: 'Elena Morales',
    propertyName: 'Harborview Suites',
    roomLabel: 'Room 201',
    bedLabel: '',
    checkInDate: todayIso(),
    checkOutDate: addDaysIso(3),
    nights: 3,
    nightlyRate: 185,
    totalPrice: 555,
    paidAmount: 250,
    source: 'direct',
    status: 'confirmed',
    notes: 'Early arrival requested around 1:00 PM',
  });
  await createExpense(uid, {
    propertyId: propId,
    title: 'Weekly Linen & Laundry Service',
    categoryName: 'Housekeeping',
    amount: 320,
    incurredAt: todayIso(),
    notes: 'Fresh sets for floors 2 and 3',
  });
  await createTask(uid, {
    propertyId: propId,
    title: 'Inspect Suite 201 minibar & welcome pack',
    roomLabel: 'Room 201',
    assigneeName: 'Front Desk',
    priority: 'high',
    status: 'pending',
    dueDate: todayIso(),
    notes: 'Arrival scheduled today',
  });
}
