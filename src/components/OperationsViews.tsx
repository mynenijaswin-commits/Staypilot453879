import { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  QrCode,
  Upload,
  Camera,
  X,
  Search,
  Check,
  AlertCircle,
} from 'lucide-react';
import { Modal } from './Modal';
import { getIdToken } from '../firebase';
import {
  createBed,
  createBooking,
  createGuest,
  createProperty,
  createRoom,
  deleteEntity,
  getGuestIdPhoto,
  saveGuestIdPhoto,
  updateBedStatus,
  updateBookingPayment,
  updateBookingStatus,
  updateGuest,
  updateRoomStatus,
} from '../lib/dataService';
import { addDaysIso, computeNights, formatMoney, labelize, todayIso } from '../lib/format';
import type {
  Bed,
  BedType,
  Booking,
  BookingSource,
  BookingStatus,
  CurrencyCode,
  Guest,
  Property,
  PropertyType,
  Room,
  RoomType,
  UnitStatus,
} from '../types';

const inputCls =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40';
const labelCls = 'block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1';
const btnPrimary =
  'inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0b192c] dark:bg-teal-600 text-white text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer whitespace-nowrap shrink-0';
const btnSecondary =
  'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0';

function parseErr(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const p = JSON.parse(raw) as { error?: string };
    if (p.error) return p.error;
  } catch {
    // ignore
  }
  return raw;
}

// ---------------- PROPERTIES VIEW ----------------
export function PropertiesView({
  uid,
  properties,
  rooms,
  bookings,
  onSelectProperty,
  onRefresh,
}: {
  uid: string;
  properties: Property[];
  rooms: Room[];
  bookings: Booking[];
  onSelectProperty: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    propertyType: 'hotel' as PropertyType,
    city: '',
    country: '',
    currency: 'USD' as CurrencyCode,
    address: '',
    phone: '',
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    setError('');
    try {
      await createProperty(uid, form);
      await onRefresh();
      setOpen(false);
      setForm({ name: '', propertyType: 'hotel', city: '', country: '', currency: 'USD', address: '', phone: '' });
    } catch (err) {
      setError(parseErr(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Properties</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage hotels, hostels, villas, and guesthouses inside your portfolio.
          </p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className={btnPrimary}>
          <Plus className="w-4 h-4" /> Add Property
        </button>
      </div>

      {properties.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-white">No properties yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
            Add your first hotel, hostel, or villa to start managing rooms, beds, and bookings.
          </p>
          <button type="button" onClick={() => setOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Add First Property
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {properties.map((p) => {
            const pRooms = rooms.filter((r) => r.propertyId === p.id).length;
            const pActive = bookings.filter(
              (b) => b.propertyId === p.id && !['cancelled', 'no_show'].includes(b.status)
            );
            const rev = pActive.reduce((s, b) => s + b.totalPrice, 0);
            return (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {labelize(p.propertyType)} · {p.currency}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white mt-1">{p.name}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {[p.city, p.country].filter(Boolean).join(', ') || 'Location not set'}
                  </p>
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Rooms</div>
                      <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                        {pRooms}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Booked Revenue</div>
                      <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(rev, p.currency)}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button type="button" onClick={() => onSelectProperty(p.id)} className={btnSecondary}>
                    Focus Property
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${p.name}`}
                    onClick={async () => {
                      await deleteEntity(uid, 'properties', p.id);
                      await onRefresh();
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Property">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div>
            <label className={labelCls}>Property Name</label>
            <input required className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Harborview Suites" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Type</label>
              <select className={inputCls} value={form.propertyType} onChange={(e) => setForm({ ...form, propertyType: e.target.value as PropertyType })}>
                <option value="hotel">Hotel</option>
                <option value="hostel">Hostel</option>
                <option value="villa">Villa</option>
                <option value="guesthouse">Guesthouse</option>
                <option value="resort">Resort</option>
                <option value="apart_hotel">Apart-Hotel</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Currency</label>
              <select className={inputCls} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as CurrencyCode })}>
                {['USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD', 'JPY', 'SGD'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>City</label>
              <input className={inputCls} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Seattle" />
            </div>
            <div>
              <label className={labelCls}>Country</label>
              <input className={inputCls} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} placeholder="United States" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Address</label>
              <input className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="410 Alaskan Way" />
            </div>
            <div>
              <label className={labelCls}>Phone</label>
              <input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+1 206 555 0148" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>{saving ? 'Saving…' : 'Create Property'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------- ROOMS & BEDS VIEW ----------------
export function RoomsView({
  uid,
  properties,
  activePropertyId,
  rooms,
  beds,
  onRefresh,
}: {
  uid: string;
  properties: Property[];
  activePropertyId: string;
  rooms: Room[];
  beds: Bed[];
  onRefresh: () => Promise<void>;
}) {
  const [roomOpen, setRoomOpen] = useState(false);
  const [bedOpen, setBedOpen] = useState<Room | null>(null);
  const [error, setError] = useState('');
  const [roomForm, setRoomForm] = useState({
    propertyId: activePropertyId || properties[0]?.id || '',
    roomNumber: '',
    name: '',
    roomType: 'double' as RoomType,
    capacity: 2,
    nightlyRate: 120,
    floor: '1',
    status: 'available' as UnitStatus,
  });
  const [bedForm, setBedForm] = useState({
    label: '',
    bedType: 'bunk_lower' as BedType,
    nightlyRate: 45,
    status: 'available' as UnitStatus,
  });

  useEffect(() => {
    setRoomForm((f) => ({ ...f, propertyId: activePropertyId || properties[0]?.id || f.propertyId }));
  }, [activePropertyId, properties]);

  const scopedRooms = activePropertyId ? rooms.filter((r) => r.propertyId === activePropertyId) : rooms;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Rooms & Beds</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track room inventory, dorm beds, nightly rates, and live housekeeping status.
          </p>
        </div>
        <button
          type="button"
          disabled={!properties.length}
          onClick={() => setRoomOpen(true)}
          className={btnPrimary}
        >
          <Plus className="w-4 h-4" /> Add Room
        </button>
      </div>

      {!properties.length ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          Add a property first before creating rooms or dorm beds.
        </div>
      ) : scopedRooms.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-white">No rooms added yet</p>
          <p className="text-xs text-slate-500 mt-1 mb-5">Create private rooms, suites, or shared hostel dorms.</p>
          <button type="button" onClick={() => setRoomOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Add First Room
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {scopedRooms.map((r) => {
            const prop = properties.find((p) => p.id === r.propertyId);
            const roomBeds = beds.filter((b) => b.roomId === r.id);
            return (
              <div
                key={r.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {prop?.name || 'Property'} · Floor {r.floor || '1'} · {labelize(r.roomType)}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                      Room {r.roomNumber} {r.name ? `— ${r.name}` : ''}
                    </h3>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete Room ${r.roomNumber}`}
                    onClick={async () => {
                      await deleteEntity(uid, 'rooms', r.id);
                      await onRefresh();
                    }}
                    className="p-1 rounded text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs border-y border-slate-100 dark:border-slate-800 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    Capacity {r.capacity} · <span className="font-mono font-semibold text-slate-900 dark:text-white">{formatMoney(r.nightlyRate, prop?.currency || 'USD')}</span>/night
                  </span>
                  <select
                    aria-label={`Status for Room ${r.roomNumber}`}
                    value={r.status}
                    onChange={async (e) => {
                      await updateRoomStatus(uid, r.id, e.target.value as UnitStatus);
                      await onRefresh();
                    }}
                    className="text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-slate-800 dark:text-slate-200"
                  >
                    <option value="available">Available</option>
                    <option value="occupied">Occupied</option>
                    <option value="cleaning">Cleaning</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Beds ({roomBeds.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setBedForm({ label: '', bedType: 'bunk_lower', nightlyRate: Math.round(r.nightlyRate / Math.max(1, r.capacity)) || 45, status: 'available' });
                        setBedOpen(r);
                      }}
                      className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      + Add Bed
                    </button>
                  </div>
                  {roomBeds.length > 0 && (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {roomBeds.map((b) => (
                        <div key={b.id} className="py-1.5 flex items-center justify-between text-xs gap-2">
                          <span className="text-slate-800 dark:text-slate-200 truncate">
                            {b.label} · <span className="font-mono tabular-nums">{formatMoney(b.nightlyRate, prop?.currency || 'USD')}</span>
                          </span>
                          <select
                            aria-label={`Status for bed ${b.label}`}
                            value={b.status}
                            onChange={async (e) => {
                              await updateBedStatus(uid, b.id, e.target.value as UnitStatus);
                              await onRefresh();
                            }}
                            className="text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-0.5"
                          >
                            <option value="available">Available</option>
                            <option value="occupied">Occupied</option>
                            <option value="cleaning">Cleaning</option>
                            <option value="maintenance">Maintenance</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={roomOpen} onClose={() => setRoomOpen(false)} title="Add Room">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            try {
              await createRoom(uid, {
                ...roomForm,
                capacity: Number(roomForm.capacity) || 1,
                nightlyRate: Number(roomForm.nightlyRate) || 0,
              });
              await onRefresh();
              setRoomOpen(false);
              setRoomForm((f) => ({ ...f, roomNumber: '', name: '' }));
            } catch (err) {
              setError(parseErr(err));
            }
          }}
          className="space-y-4"
        >
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div>
            <label className={labelCls}>Property</label>
            <select required className={inputCls} value={roomForm.propertyId} onChange={(e) => setRoomForm({ ...roomForm, propertyId: e.target.value })}>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Room Number</label>
              <input required className={inputCls} value={roomForm.roomNumber} onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })} placeholder="201" />
            </div>
            <div>
              <label className={labelCls}>Floor</label>
              <input className={inputCls} value={roomForm.floor} onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })} placeholder="2" />
            </div>
          </div>
          <div>
            <label className={labelCls}>Room Name</label>
            <input className={inputCls} value={roomForm.name} onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })} placeholder="King Waterfront Suite" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Type</label>
              <select className={inputCls} value={roomForm.roomType} onChange={(e) => setRoomForm({ ...roomForm, roomType: e.target.value as RoomType })}>
                {['single', 'double', 'suite', 'deluxe', 'dorm', 'villa'].map((t) => (
                  <option key={t} value={t}>{labelize(t)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Capacity</label>
              <input type="number" min={1} max={50} className={inputCls} value={roomForm.capacity} onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })} />
            </div>
            <div>
              <label className={labelCls}>Rate / night</label>
              <input type="number" min={0} step="0.01" className={inputCls} value={roomForm.nightlyRate} onChange={(e) => setRoomForm({ ...roomForm, nightlyRate: Number(e.target.value) })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRoomOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Room</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(bedOpen)} onClose={() => setBedOpen(null)} title={`Add Bed to Room ${bedOpen?.roomNumber || ''}`}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!bedOpen) return;
            await createBed(uid, {
              propertyId: bedOpen.propertyId,
              roomId: bedOpen.id,
              label: bedForm.label,
              bedType: bedForm.bedType,
              nightlyRate: Number(bedForm.nightlyRate) || 0,
              status: bedForm.status,
            });
            await onRefresh();
            setBedOpen(null);
          }}
          className="space-y-4"
        >
          <div>
            <label className={labelCls}>Bed Label</label>
            <input required className={inputCls} value={bedForm.label} onChange={(e) => setBedForm({ ...bedForm, label: e.target.value })} placeholder="Bunk A1 Lower" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Type</label>
              <select className={inputCls} value={bedForm.bedType} onChange={(e) => setBedForm({ ...bedForm, bedType: e.target.value as BedType })}>
                {['bunk_lower', 'bunk_upper', 'single', 'queen', 'king', 'pod'].map((t) => (
                  <option key={t} value={t}>{labelize(t)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Nightly Rate</label>
              <input type="number" min={0} step="0.01" className={inputCls} value={bedForm.nightlyRate} onChange={(e) => setBedForm({ ...bedForm, nightlyRate: Number(e.target.value) })} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBedOpen(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Add Bed</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------- GUESTS VIEW (w/ ID Photo Capture + Signed QR Pass) ----------------
export function GuestsView({
  uid,
  guests,
  bookings,
  searchQuery,
  onRefresh,
}: {
  uid: string;
  guests: Guest[];
  bookings: Booking[];
  searchQuery: string;
  onRefresh: () => Promise<void>;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [detailGuest, setDetailGuest] = useState<Guest | null>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [idPhoto, setIdPhoto] = useState<{ name: string; dataUrl: string } | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [zoomPhoto, setZoomPhoto] = useState(false);
  const [qrState, setQrState] = useState<{ loading: boolean; dataUrl: string; shortCode: string; passCode: string; error: string }>({
    loading: false,
    dataUrl: '',
    shortCode: '',
    passCode: '',
    error: '',
  });
  const [camActive, setCamActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    nationality: '',
    idType: '',
    idNumber: '',
    preferences: '',
    notes: '',
  });

  useEffect(() => {
    if (detailGuest) {
      setIdPhoto(getGuestIdPhoto(detailGuest.id));
      setPhotoError('');
      setQrState({ loading: false, dataUrl: '', shortCode: '', passCode: '', error: '' });
      setZoomPhoto(false);
    }
    return () => {
      stopIdCam();
    };
  }, [detailGuest]);

  function stopIdCam() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamActive(false);
  }

  async function startIdCam() {
    setPhotoError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setPhotoError('Camera access denied or unavailable. Use Upload Document instead.');
    }
  }

  function captureIdPhoto() {
    if (!detailGuest || !videoRef.current) return;
    const v = videoRef.current;
    const c = document.createElement('canvas');
    c.width = v.videoWidth || 640;
    c.height = v.videoHeight || 480;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.82);
    const name = `id-photo-${todayIso()}.jpg`;
    try {
      saveGuestIdPhoto(detailGuest.id, { name, dataUrl });
      setIdPhoto({ name, dataUrl });
      stopIdCam();
    } catch (err) {
      setPhotoError(parseErr(err));
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!detailGuest) return;
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setPhotoError('File exceeds 1.5 MB limit.');
      return;
    }
    setPhotoError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const photo = { name: file.name, dataUrl: String(reader.result) };
        saveGuestIdPhoto(detailGuest.id, photo);
        setIdPhoto(photo);
      } catch (err) {
        setPhotoError(parseErr(err));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleGenerateQr(guest: Guest) {
    setQrState({ loading: true, dataUrl: '', shortCode: '', passCode: '', error: '' });
    try {
      const token = await getIdToken();
      const res = await fetch('/api/qr/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ guestId: guest.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate QR pass.');
      setQrState({
        loading: false,
        dataUrl: data.qrDataUrl,
        shortCode: data.shortCode,
        passCode: data.passCode,
        error: '',
      });
    } catch (err) {
      setQrState({
        loading: false,
        dataUrl: '',
        shortCode: '',
        passCode: '',
        error: parseErr(err),
      });
    }
  }

  const term = (localSearch || searchQuery).trim().toLowerCase();
  const filtered = term
    ? guests.filter((g) =>
        `${g.firstName} ${g.lastName} ${g.email} ${g.phone}`.toLowerCase().includes(term)
      )
    : guests;

  const detailBookings = detailGuest ? bookings.filter((b) => b.guestId === detailGuest.id) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Guest Directory</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Centralized guest profiles, stay history, optional ID documents, and signed QR check-in passes.
          </p>
        </div>
        <button type="button" onClick={() => setCreateOpen(true)} className={btnPrimary}>
          <Plus className="w-4 h-4" /> Add Guest
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={localSearch}
          onChange={(e) => setLocalSearch(e.target.value)}
          placeholder="Search guests by name or email…"
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          {guests.length === 0 ? 'No guests recorded yet. Add your first guest profile.' : 'No guests match your search.'}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-left">
                  <th className="px-5 py-3 font-medium">Guest</th>
                  <th className="px-5 py-3 font-medium">Contact</th>
                  <th className="px-5 py-3 font-medium">Nationality</th>
                  <th className="px-5 py-3 font-medium text-right">Stays</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((g) => {
                  const stayCount = bookings.filter((b) => b.guestId === g.id).length;
                  return (
                    <tr
                      key={g.id}
                      onClick={() => setDetailGuest(g)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                        {g.firstName} {g.lastName}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
                        <div>{g.email || '—'}</div>
                        <div className="tabular-nums">{g.phone || ''}</div>
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {g.nationality || '—'}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {stayCount}
                      </td>
                      <td className="px-5 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setDetailGuest(g)}
                          className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline mr-3 cursor-pointer"
                        >
                          Open Profile
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${g.firstName}`}
                          onClick={async () => {
                            await deleteEntity(uid, 'guests', g.id);
                            await onRefresh();
                          }}
                          className="text-slate-400 hover:text-red-600 cursor-pointer align-middle"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Guest Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Guest Profile">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await createGuest(uid, form);
            await onRefresh();
            setCreateOpen(false);
            setForm({ firstName: '', lastName: '', email: '', phone: '', nationality: '', idType: '', idNumber: '', preferences: '', notes: '' });
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>First Name</label>
              <input required className={inputCls} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Last Name</label>
              <input className={inputCls} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Email</label>
              <input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Phone</label>
              <input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Nationality</label>
              <input className={inputCls} value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>ID Type (optional)</label>
              <select className={inputCls} value={form.idType} onChange={(e) => setForm({ ...form, idType: e.target.value })}>
                <option value="">Select</option>
                <option value="Passport">Passport</option>
                <option value="Driver License">Driver License</option>
                <option value="National ID">National ID</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Document #</label>
              <input className={inputCls} value={form.idNumber} onChange={(e) => setForm({ ...form, idNumber: e.target.value })} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Preferences</label>
            <input className={inputCls} value={form.preferences} onChange={(e) => setForm({ ...form, preferences: e.target.value })} placeholder="Quiet room, extra pillows…" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Guest</button>
          </div>
        </form>
      </Modal>

      {/* Guest Detail + ID Document + QR Pass Modal */}
      <Modal
        open={Boolean(detailGuest)}
        onClose={() => {
          stopIdCam();
          setDetailGuest(null);
        }}
        title={detailGuest ? `${detailGuest.firstName} ${detailGuest.lastName}` : 'Guest Profile'}
        maxWidth="max-w-2xl"
      >
        {detailGuest && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-2 gap-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-4 text-xs">
              <div><span className="text-slate-500">Email:</span> <span className="font-medium text-slate-900 dark:text-white">{detailGuest.email || '—'}</span></div>
              <div><span className="text-slate-500">Phone:</span> <span className="font-medium text-slate-900 dark:text-white tabular-nums">{detailGuest.phone || '—'}</span></div>
              <div><span className="text-slate-500">Nationality:</span> <span className="font-medium text-slate-900 dark:text-white">{detailGuest.nationality || '—'}</span></div>
              <div><span className="text-slate-500">Preferences:</span> <span className="font-medium text-slate-900 dark:text-white">{detailGuest.preferences || 'None'}</span></div>
            </div>

            {/* Identification Document Section */}
            <div className="rounded-lg border border-dashed border-teal-300 dark:border-teal-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">Identification Document</span>
                <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">Optional</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  className={inputCls}
                  value={detailGuest.idType}
                  onChange={async (e) => {
                    const next = { ...detailGuest, idType: e.target.value };
                    setDetailGuest(next);
                    await updateGuest(uid, next.id, next);
                    await onRefresh();
                  }}
                >
                  <option value="">ID Type (optional)</option>
                  <option value="Passport">Passport</option>
                  <option value="Driver License">Driver License</option>
                  <option value="National ID">National ID</option>
                </select>
                <input
                  className={inputCls}
                  value={detailGuest.idNumber}
                  placeholder="Document # (optional)"
                  onChange={(e) => setDetailGuest({ ...detailGuest, idNumber: e.target.value })}
                  onBlur={async () => {
                    await updateGuest(uid, detailGuest.id, detailGuest);
                    await onRefresh();
                  }}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-400 text-xs font-semibold cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-950/30">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Document
                  <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={handleFileUpload} />
                </label>
                {!camActive ? (
                  <button type="button" onClick={() => void startIdCam()} className={btnPrimary}>
                    <Camera className="w-3.5 h-3.5" /> Take Photo
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={captureIdPhoto} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer">
                      <Check className="w-3.5 h-3.5" /> Capture
                    </button>
                    <button type="button" onClick={stopIdCam} className={btnSecondary}>
                      <X className="w-3.5 h-3.5" /> Cancel
                    </button>
                  </>
                )}
              </div>

              {camActive && (
                <video ref={videoRef} muted playsInline className="w-full rounded-lg border border-slate-200 dark:border-slate-700 max-h-56 object-cover bg-slate-950" />
              )}

              {photoError && (
                <div className="flex items-center gap-2 text-xs text-red-600">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {photoError}
                </div>
              )}

              {idPhoto && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-900">
                  <div className="flex items-center gap-3 min-w-0">
                    {idPhoto.dataUrl.startsWith('data:image/') ? (
                      <img
                        src={idPhoto.dataUrl}
                        alt="Guest ID attachment"
                        onClick={() => setZoomPhoto(true)}
                        className="w-16 h-11 object-cover rounded border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-11 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] font-mono shrink-0">PDF</div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-white truncate">{idPhoto.name}</div>
                      <div className="text-[11px] text-slate-500">Photo attached on this device</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" onClick={() => setZoomPhoto(!zoomPhoto)} className={btnSecondary}>
                      {zoomPhoto ? 'Hide' : 'View'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        saveGuestIdPhoto(detailGuest.id, null);
                        setIdPhoto(null);
                        setZoomPhoto(false);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              )}

              {zoomPhoto && idPhoto?.dataUrl.startsWith('data:image/') && (
                <img src={idPhoto.dataUrl} alt="Full ID preview" className="w-full rounded-lg border border-slate-200 dark:border-slate-700" />
              )}

              <p className="text-[11px] text-slate-500">
                Stored securely on this browser/device for quick desk check-in. Supports JPG, PNG, WebP, or PDF (max 1.5 MB).
              </p>
            </div>

            {/* Signed QR Pass */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">
                Issue a signed check-in QR pass for express front-desk scanning.
              </div>
              <button type="button" onClick={() => void handleGenerateQr(detailGuest)} disabled={qrState.loading} className={btnPrimary}>
                <QrCode className="w-4 h-4" />
                {qrState.loading ? 'Generating…' : 'Generate QR Pass'}
              </button>
            </div>

            {qrState.error && <p className="text-xs text-red-600">{qrState.error}</p>}
            {qrState.dataUrl && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-center gap-4">
                <img src={qrState.dataUrl} alt="Guest QR Check-In Pass" className="w-36 h-36 rounded border border-slate-200 bg-white p-1" />
                <div className="space-y-2 text-center sm:text-left min-w-0">
                  <div className="text-sm font-semibold font-mono text-slate-900 dark:text-white">{qrState.shortCode}</div>
                  <p className="text-xs text-slate-500">Scan on the QR Check-In screen to locate and check in this guest instantly.</p>
                  <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                    <a href={qrState.dataUrl} download={`staypilot-pass-${qrState.shortCode}.png`} className={btnSecondary}>
                      Download PNG
                    </a>
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard.writeText(qrState.passCode)}
                      className={btnSecondary}
                    >
                      Copy Token
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500 mb-2">Bookings ({detailBookings.length})</div>
              {detailBookings.length === 0 ? (
                <p className="text-xs text-slate-500">No reservations linked to this guest yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {detailBookings.map((b) => (
                    <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">{b.reference}</span>
                        <span className="text-slate-500 ml-2">{b.propertyName} · {b.roomLabel}</span>
                      </div>
                      <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                        {b.checkInDate} → {b.checkOutDate} · {labelize(b.status)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------- BOOKINGS VIEW ----------------
export function BookingsView({
  uid,
  properties,
  activePropertyId,
  rooms,
  beds,
  guests,
  bookings,
  searchQuery,
  onRefresh,
}: {
  uid: string;
  properties: Property[];
  activePropertyId: string;
  rooms: Room[];
  beds: Bed[];
  guests: Guest[];
  bookings: Booking[];
  searchQuery: string;
  onRefresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    propertyId: activePropertyId || properties[0]?.id || '',
    roomId: '',
    bedId: '',
    guestId: guests[0]?.id || '',
    checkInDate: todayIso(),
    checkOutDate: addDaysIso(2),
    nightlyRate: 120,
    paidAmount: 0,
    source: 'direct' as BookingSource,
    status: 'confirmed' as BookingStatus,
    notes: '',
  });

  useEffect(() => {
    const pid = activePropertyId || properties[0]?.id || '';
    const firstRoom = rooms.find((r) => r.propertyId === pid);
    setForm((f) => ({
      ...f,
      propertyId: pid,
      roomId: firstRoom?.id || '',
      nightlyRate: firstRoom?.nightlyRate ?? f.nightlyRate,
      guestId: f.guestId || guests[0]?.id || '',
    }));
  }, [activePropertyId, properties, rooms, guests]);

  const propRooms = rooms.filter((r) => r.propertyId === form.propertyId);
  const roomBeds = beds.filter((b) => b.roomId === form.roomId);
  const nights = computeNights(form.checkInDate, form.checkOutDate);
  const totalPrice = Math.round(nights * (Number(form.nightlyRate) || 0) * 100) / 100;

  const scoped = activePropertyId ? bookings.filter((b) => b.propertyId === activePropertyId) : bookings;
  const term = searchQuery.trim().toLowerCase();
  const filtered = scoped.filter((b) => {
    if (statusFilter !== 'all' && b.status !== statusFilter) return false;
    if (term && !`${b.reference} ${b.guestName} ${b.roomLabel} ${b.propertyName}`.toLowerCase().includes(term)) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Bookings</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Create reservations, manage check-ins and check-outs, and track collected payments.
          </p>
        </div>
        <button
          type="button"
          disabled={!properties.length || !rooms.length || !guests.length}
          onClick={() => setOpen(true)}
          className={btnPrimary}
        >
          <Plus className="w-4 h-4" /> New Booking
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        {['all', 'pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              statusFilter === s
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {s === 'all' ? 'All' : labelize(s)}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          {!properties.length || !rooms.length || !guests.length
            ? 'Add at least one property, room, and guest to create a booking.'
            : 'No bookings match the current filter.'}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-left">
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Guest & Unit</th>
                  <th className="px-4 py-3 font-medium">Dates</th>
                  <th className="px-4 py-3 font-medium">Channel</th>
                  <th className="px-4 py-3 font-medium text-right">Total</th>
                  <th className="px-4 py-3 font-medium text-right">Paid</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((b) => {
                  const prop = properties.find((p) => p.id === b.propertyId);
                  const cur = prop?.currency || 'USD';
                  const terminal = ['checked_out', 'cancelled', 'no_show'].includes(b.status);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-xs text-slate-900 dark:text-white whitespace-nowrap">
                        {b.reference}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">{b.guestName}</div>
                        <div className="text-xs text-slate-500">
                          {b.propertyName} · {b.roomLabel}{b.bedLabel ? ` · ${b.bedLabel}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {b.checkInDate} → {b.checkOutDate} ({b.nights}n)
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {labelize(b.source)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-white">
                        {formatMoney(b.totalPrice, cur)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {formatMoney(b.paidAmount, cur)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {labelize(b.status)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        {!terminal && b.paidAmount < b.totalPrice && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateBookingPayment(uid, b.id, b.totalPrice);
                              await onRefresh();
                            }}
                            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        )}
                        {!terminal && (b.status === 'pending' || b.status === 'confirmed') && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateBookingStatus(uid, b, 'checked_in');
                              await onRefresh();
                            }}
                            className="text-xs font-medium text-slate-900 dark:text-white hover:underline cursor-pointer"
                          >
                            Check In
                          </button>
                        )}
                        {!terminal && b.status === 'checked_in' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateBookingStatus(uid, b, 'checked_out');
                              await onRefresh();
                            }}
                            className="text-xs font-medium text-slate-900 dark:text-white hover:underline cursor-pointer"
                          >
                            Check Out
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Delete ${b.reference}`}
                          onClick={async () => {
                            await deleteEntity(uid, 'bookings', b.id);
                            await onRefresh();
                          }}
                          className="text-slate-400 hover:text-red-600 cursor-pointer align-middle"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New Booking">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            try {
              const prop = properties.find((p) => p.id === form.propertyId);
              const room = rooms.find((r) => r.id === form.roomId);
              const bed = beds.find((b) => b.id === form.bedId);
              const guest = guests.find((g) => g.id === form.guestId);
              if (!prop || !room || !guest) throw new Error('Select valid property, room, and guest.');
              await createBooking(uid, {
                propertyId: prop.id,
                roomId: room.id,
                bedId: bed?.id || '',
                guestId: guest.id,
                guestName: `${guest.firstName} ${guest.lastName}`.trim(),
                propertyName: prop.name,
                roomLabel: `Room ${room.roomNumber}`,
                bedLabel: bed?.label || '',
                checkInDate: form.checkInDate,
                checkOutDate: form.checkOutDate,
                nights,
                nightlyRate: Number(form.nightlyRate) || 0,
                totalPrice,
                paidAmount: Number(form.paidAmount) || 0,
                source: form.source,
                status: form.status,
                notes: form.notes,
              });
              await onRefresh();
              setOpen(false);
            } catch (err) {
              setError(parseErr(err));
            }
          }}
          className="space-y-4"
        >
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Property</label>
              <select
                required
                className={inputCls}
                value={form.propertyId}
                onChange={(e) => {
                  const pid = e.target.value;
                  const first = rooms.find((r) => r.propertyId === pid);
                  setForm({ ...form, propertyId: pid, roomId: first?.id || '', bedId: '', nightlyRate: first?.nightlyRate ?? 0 });
                }}
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Guest</label>
              <select required className={inputCls} value={form.guestId} onChange={(e) => setForm({ ...form, guestId: e.target.value })}>
                {guests.map((g) => (
                  <option key={g.id} value={g.id}>{g.firstName} {g.lastName}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Room</label>
              <select
                required
                className={inputCls}
                value={form.roomId}
                onChange={(e) => {
                  const rm = rooms.find((r) => r.id === e.target.value);
                  setForm({ ...form, roomId: e.target.value, bedId: '', nightlyRate: rm?.nightlyRate ?? form.nightlyRate });
                }}
              >
                {propRooms.map((r) => (
                  <option key={r.id} value={r.id}>Room {r.roomNumber} {r.name ? `— ${r.name}` : ''}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Bed (optional for dorms)</label>
              <select
                className={inputCls}
                value={form.bedId}
                onChange={(e) => {
                  const bd = beds.find((b) => b.id === e.target.value);
                  setForm({ ...form, bedId: e.target.value, nightlyRate: bd?.nightlyRate ?? form.nightlyRate });
                }}
              >
                <option value="">Entire room</option>
                {roomBeds.map((b) => (
                  <option key={b.id} value={b.id}>{b.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Check-in</label>
              <input type="date" required className={inputCls} value={form.checkInDate} onChange={(e) => setForm({ ...form, checkInDate: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Check-out</label>
              <input type="date" required className={inputCls} value={form.checkOutDate} onChange={(e) => setForm({ ...form, checkOutDate: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Rate / night</label>
              <input type="number" min={0} step="0.01" className={inputCls} value={form.nightlyRate} onChange={(e) => setForm({ ...form, nightlyRate: Number(e.target.value) })} />
            </div>
            <div>
              <label className={labelCls}>Paid now</label>
              <input type="number" min={0} step="0.01" className={inputCls} value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: Number(e.target.value) })} />
            </div>
            <div>
              <label className={labelCls}>Channel</label>
              <select className={inputCls} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value as BookingSource })}>
                {['direct', 'website', 'walk_in', 'booking_com', 'airbnb', 'hostelworld', 'expedia'].map((s) => (
                  <option key={s} value={s}>{labelize(s)}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs flex justify-between tabular-nums">
            <span className="text-slate-500">Estimated total ({nights} night{nights === 1 ? '' : 's'})</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white">
              {formatMoney(totalPrice, properties.find((p) => p.id === form.propertyId)?.currency || 'USD')}
            </span>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Create Booking</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
