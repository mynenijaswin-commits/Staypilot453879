import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, CheckCircle2, QrCode, Search, AlertCircle, Upload } from 'lucide-react';
import { getIdToken } from '../firebase';
import { updateBookingStatus } from '../lib/dataService';
import { formatMoney, labelize } from '../lib/format';
import type { Booking, Guest, Property } from '../types';

interface Props {
  uid: string;
  guests: Guest[];
  bookings: Booking[];
  properties: Property[];
  onRefresh: () => Promise<void>;
}

export function QrCheckInView({ uid, guests, bookings, properties, onRefresh }: Props) {
  const [codeInput, setCodeInput] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [matchedGuest, setMatchedGuest] = useState<Guest | null>(null);
  const [matchedBookings, setMatchedBookings] = useState<Booking[]>([]);
  const [sigVerified, setSigVerified] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  function stopCamera() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  }

  useEffect(() => () => stopCamera(), []);

  async function verifyCode(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/qr/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not verify code.');

      setSigVerified(Boolean(data.sigVerified));
      if (data.kind === 'guest_pass') {
        const guest = guests.find((g) => g.id === data.guestId) || null;
        const gBookings = bookings.filter((b) => b.guestId === data.guestId);
        if (!guest && !gBookings.length) throw new Error('No matching guest found in your workspace.');
        setMatchedGuest(guest);
        setMatchedBookings(gBookings);
      } else if (data.kind === 'booking_ref') {
        const found = bookings.filter((b) => b.reference.toUpperCase() === data.reference);
        if (!found.length) throw new Error(`No booking found with reference ${data.reference}.`);
        setMatchedBookings(found);
        setMatchedGuest(guests.find((g) => g.id === found[0].guestId) || null);
      }
      stopCamera();
    } catch (err) {
      setMatchedGuest(null);
      setMatchedBookings([]);
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  }

  async function startCamera() {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is not available in this browser. Upload a QR image or type a booking reference.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
          scanLoop();
        }
      });
    } catch {
      setError('Camera permission denied. Allow camera access or enter a booking reference manually.');
    }
  }

  function scanLoop() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
        if (decoded?.data) {
          setCodeInput(decoded.data);
          void verifyCode(decoded.data);
          return;
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanLoop);
  }

  function handleFileScan(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(data.data, data.width, data.height);
        if (decoded?.data) {
          setCodeInput(decoded.data);
          void verifyCode(decoded.data);
        } else {
          setError('No QR code detected in that image.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleCheckIn(booking: Booking) {
    setError('');
    setNotice('');
    try {
      await updateBookingStatus(uid, booking, 'checked_in');
      await onRefresh();
      setMatchedBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? { ...b, status: 'checked_in' } : b))
      );
      setNotice(`Checked in ${booking.reference} (${booking.guestName}). Room marked occupied.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">QR Express Check-In</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Scan a signed StayPilot guest pass, upload a pass image, or look up a booking reference like SP-XXXXXX.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verifyCode(codeInput);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Enter SP-XXXXXX or SP1 pass token"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !codeInput.trim()}
              className="px-4 py-2 rounded-lg bg-[#0b192c] dark:bg-teal-600 text-white text-sm font-medium disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              {loading ? 'Checking…' : 'Verify'}
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {!cameraOn ? (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4" />
                Start Camera Scanner
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-200 dark:border-red-900 text-sm font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CameraOff className="w-4 h-4" />
                Stop Camera
              </button>
            )}
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-4 h-4" />
              Upload QR Image
              <input type="file" accept="image/*" className="hidden" onChange={handleFileScan} />
            </label>
          </div>

          <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 aspect-video flex items-center justify-center">
            {cameraOn ? (
              <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
            ) : (
              <div className="text-center p-6 text-slate-500 dark:text-slate-400">
                <QrCode className="w-10 h-10 mx-auto mb-2 opacity-60" />
                <p className="text-sm font-medium">Scanner idle</p>
                <p className="text-xs mt-1">Start the camera or upload a guest QR pass screenshot.</p>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">Verification Result</h2>
          {!matchedGuest && matchedBookings.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No pass scanned yet. You can generate a signed QR pass from any guest profile in the Guests directory.
            </p>
          ) : (
            <div className="space-y-5">
              {matchedGuest && (
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="text-lg font-semibold text-slate-900 dark:text-white">
                    {matchedGuest.firstName} {matchedGuest.lastName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap gap-x-2 gap-y-1">
                    <span>{matchedGuest.email || 'No email'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{matchedGuest.phone || 'No phone'}</span>
                    {sigVerified && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-teal-700 dark:text-teal-400 font-medium">Signature verified</span>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {matchedBookings.map((b) => {
                  const prop = properties.find((p) => p.id === b.propertyId);
                  const balance = Math.max(0, b.totalPrice - b.paidAmount);
                  const canCheckIn = b.status === 'pending' || b.status === 'confirmed';
                  return (
                    <div
                      key={b.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold font-mono text-slate-900 dark:text-white">
                          {b.reference}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {b.propertyName} · {b.roomLabel}
                          {b.bedLabel ? ` · ${b.bedLabel}` : ''}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                          {b.checkInDate} → {b.checkOutDate} · {labelize(b.status)} · Balance due{' '}
                          {formatMoney(balance, prop?.currency || 'USD')}
                        </div>
                      </div>
                      {canCheckIn && (
                        <button
                          type="button"
                          onClick={() => void handleCheckIn(b)}
                          className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Check In Guest
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
