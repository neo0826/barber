import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Calendar,
  Check,
  Clock,
  LogIn,
  MapPin,
  MessageSquare,
  RotateCcw,
  Store,
  X,
} from 'lucide-react';
import {
  buildSlotId,
  formatPrice,
  formatReadableDate,
  getUpcomingDates,
  sanitizeText,
  statusLabelKu,
  TIME_SLOTS,
  VALIDATION_LIMITS,
} from '../lib/catalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { BarberShop, Booking, ViewTab } from '../types';
import { useAuth } from './AuthContext';

interface BookingViewProps {
  shops: BarberShop[];
  initialShopOwnerId?: string;
  initialServiceId?: string;
  onMessageShop: (shopOwnerId: string) => void;
  onNavigate: (tab: ViewTab) => void;
  onNotify: (message: string) => void;
}

export function BookingView({
  shops,
  initialShopOwnerId,
  initialServiceId,
  onMessageShop,
  onNavigate,
  onNotify,
}: BookingViewProps) {
  const { user, authReady, signingIn, signInWithGoogle } = useAuth();
  const upcomingDates = useMemo(() => getUpcomingDates(14), []);

  const [shopOwnerId, setShopOwnerId] = useState(initialShopOwnerId || '');
  const [serviceId, setServiceId] = useState(initialServiceId || '');
  const [selectedDate, setSelectedDate] = useState(upcomingDates[0]?.iso || '');
  const [selectedTime, setSelectedTime] = useState('');
  const [note, setNote] = useState('');

  const [takenSlots, setTakenSlots] = useState<Set<string>>(new Set());
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [bookingTab, setBookingTab] = useState<'upcoming' | 'history'>('upcoming');
  const [reschedulingBooking, setReschedulingBooking] = useState<Booking | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  useEffect(() => {
    if (initialShopOwnerId) setShopOwnerId(initialShopOwnerId);
  }, [initialShopOwnerId]);

  useEffect(() => {
    if (!shopOwnerId && shops.length > 0) {
      setShopOwnerId(shops[0].ownerId);
    }
  }, [shopOwnerId, shops]);

  const selectedShop = useMemo(
    () => shops.find((s) => s.ownerId === shopOwnerId) || null,
    [shops, shopOwnerId]
  );

  useEffect(() => {
    if (initialServiceId) {
      setServiceId(initialServiceId);
    } else if (selectedShop && !selectedShop.services.some((sv) => sv.id === serviceId)) {
      setServiceId(selectedShop.services[0]?.id || '');
    }
  }, [initialServiceId, selectedShop, serviceId]);

  const selectedService = useMemo(
    () => selectedShop?.services.find((s) => s.id === serviceId) || selectedShop?.services[0] || null,
    [selectedShop, serviceId]
  );

  const uid = user?.uid;

  const loadDaySlots = useCallback(async (dateIso: string, targetOwnerId: string) => {
    if (!authReady || !uid || !dateIso || !targetOwnerId) {
      setTakenSlots(new Set());
      return;
    }
    setLoadingSlots(true);
    try {
      const q = query(
        collection(db, 'barberSlots'),
        where('active', '==', true),
        where('date', '==', dateIso),
        limit(100)
      );
      const snap = await getDocs(q);
      const busy = new Set<string>();
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.shopOwnerId === targetOwnerId && typeof data.time === 'string') {
          busy.add(data.time);
        }
      });
      setTakenSlots(busy);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'barberSlots');
    } finally {
      setLoadingSlots(false);
    }
  }, [authReady, uid]);

  useEffect(() => {
    void loadDaySlots(selectedDate, shopOwnerId);
    setSelectedTime('');
  }, [selectedDate, shopOwnerId, loadDaySlots]);

  useEffect(() => {
    if (!authReady || !uid) {
      setBookings([]);
      setLoadingBookings(false);
      return;
    }
    setLoadingBookings(true);
    const q = query(collection(db, 'bookings'), where('clientId', '==', uid), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: Booking[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Booking, 'id'>),
        }));
        list.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
        setBookings(list);
        setLoadingBookings(false);
      },
      (error) => {
        setLoadingBookings(false);
        handleFirestoreError(error, OperationType.LIST, 'bookings');
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  const handleConfirmBooking = async () => {
    setBookingError(null);
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!user.emailVerified || !user.email) {
      setBookingError('تکایە بە هەژمارێکی پشتڕاستکراوی گووگڵ بچۆ ژوورەوە.');
      return;
    }
    if (!selectedShop || !selectedService) {
      setBookingError('تکایە سەرتاشخانە و خزمەتگوزاری هەڵبژێرە.');
      return;
    }
    if (!selectedDate || !selectedTime) {
      setBookingError('تکایە بەروار و کاتێکی بەتاڵ هەڵبژێرە.');
      return;
    }
    if (takenSlots.has(selectedTime)) {
      setBookingError('ئەم کاتە پێشتر گیراوە، تکایە کاتێکی تر هەڵبژێرە.');
      return;
    }

    const cleanNote = sanitizeText(note, VALIDATION_LIMITS.NOTE_MAX);
    const cleanName = sanitizeText(
      user.displayName || user.email.split('@')[0] || 'کڕیار',
      VALIDATION_LIMITS.NAME_MAX
    );
    const cleanEmail = sanitizeText(user.email, VALIDATION_LIMITS.EMAIL_MAX);
    const slotId = buildSlotId(selectedShop.ownerId, selectedDate, selectedTime);
    const bookingRef = doc(collection(db, 'bookings'));
    const slotRef = doc(db, 'barberSlots', slotId);

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      if (reschedulingBooking) {
        batch.update(doc(db, 'bookings', reschedulingBooking.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        batch.delete(doc(db, 'barberSlots', reschedulingBooking.slotId));
      }

      batch.set(bookingRef, {
        clientId: user.uid,
        clientName: cleanName,
        clientEmail: cleanEmail,
        shopOwnerId: selectedShop.ownerId,
        shopName: selectedShop.shopName,
        barberName: selectedShop.barberName,
        city: selectedShop.city,
        address: selectedShop.address,
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        price: selectedService.price,
        currency: selectedShop.currency,
        durationMinutes: selectedService.durationMinutes,
        date: selectedDate,
        time: selectedTime,
        slotId,
        note: cleanNote,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(slotRef, {
        shopOwnerId: selectedShop.ownerId,
        date: selectedDate,
        time: selectedTime,
        bookingId: bookingRef.id,
        active: true,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      onNotify(
        `حجزەکەت لە ${selectedShop.shopName} بۆ ${formatReadableDate(selectedDate)} کاتژمێر ${selectedTime} تۆمار کرا.`
      );
      setNote('');
      setSelectedTime('');
      setReschedulingBooking(null);
      await loadDaySlots(selectedDate, selectedShop.ownerId);
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('already exists') || msg.includes('permission')) {
        setBookingError('ئەم کاتە بەردەست نییە. تکایە کاتێکی تر هەڵبژێرە.');
        await loadDaySlots(selectedDate, selectedShop.ownerId);
      } else {
        handleFirestoreError(error, OperationType.WRITE, 'bookings');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelBooking = async (booking: Booking) => {
    if (!user) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'bookings', booking.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'barberSlots', booking.slotId));
      await batch.commit();
      onNotify('حجزەکە هەڵوەشێنرایەوە.');
      if (booking.shopOwnerId === shopOwnerId && booking.date === selectedDate) {
        await loadDaySlots(selectedDate, shopOwnerId);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    }
  };

  const handleStartReschedule = (booking: Booking) => {
    setReschedulingBooking(booking);
    setShopOwnerId(booking.shopOwnerId);
    setServiceId(booking.serviceId);
    setSelectedDate(booking.date);
    setSelectedTime('');
    setNote(booking.note);
    setBookingError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveNote = async (booking: Booking) => {
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        note: sanitizeText(editingNoteText, VALIDATION_LIMITS.NOTE_MAX),
        updatedAt: serverTimestamp(),
      });
      setEditingNoteId(null);
      onNotify('تێبینی نوێکرایەوە.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    }
  };

  const upcomingBookings = bookings.filter((b) => b.status === 'pending' || b.status === 'confirmed');
  const historyBookings = bookings.filter((b) => b.status === 'completed' || b.status === 'cancelled');
  const shownBookings = bookingTab === 'upcoming' ? upcomingBookings : historyBookings;

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-24 md:pb-16 space-y-8">
      <div className="bg-black/82 backdrop-blur-md border border-white/20 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            {reschedulingBooking ? 'گۆڕینی کاتی حجز' : 'حجزکردنی سەرتاشخانە'}
          </h1>
          <p className="text-sm text-[#C4C4BC]">
            سەرتاشخانە و خزمەتگوزاری و کاتێکی بەتاڵ هەڵبژێرە. کاتەکە دەستبەجێ بۆ تۆ قوفڵ دەکرێت.
          </p>
        </div>

        {reschedulingBooking && (
          <button
            type="button"
            onClick={() => {
              setReschedulingBooking(null);
              setNote('');
            }}
            className="inline-flex items-center gap-1.5 text-xs text-white/80 hover:text-[#FACC15] cursor-pointer whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span>هەڵوەشاندنەوەی گۆڕانکاری</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Composer */}
        <div className="lg:col-span-7 bg-black/85 backdrop-blur-md border border-white/20 p-6 sm:p-8 space-y-8">
          {shops.length === 0 ? (
            <div className="py-12 text-center space-y-4">
              <Store className="w-8 h-8 text-[#FACC15] mx-auto" />
              <h2 className="text-xl font-bold text-white">
                هێشتا هیچ سەرتاشخانەیەک تۆمار نەکراوە
              </h2>
              <p className="text-sm text-[#C4C4BC] max-w-md mx-auto">
                تۆمارکردن بۆ هەموو سەرتاشەکان کراوەیە — لە بەشی سەرتاشخانە دەتوانیت یەکەم دوکان زیاد بکەیت.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="px-6 py-3 bg-[#FACC15] hover:bg-[#FDE047] text-black text-sm font-bold cursor-pointer"
              >
                سەرتاشخانەکەت تۆمار بکە
              </button>
            </div>
          ) : (
            <>
              {/* Step 1: Select Shop */}
              <section className="space-y-3">
                <h2 className="text-lg font-bold text-white">١. هەڵبژاردنی سەرتاشخانە</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {shops.map((shop) => {
                    const active = shop.ownerId === shopOwnerId;
                    return (
                      <button
                        key={shop.ownerId}
                        type="button"
                        onClick={() => setShopOwnerId(shop.ownerId)}
                        className={`p-4 border text-right transition-colors cursor-pointer space-y-1 ${
                          active
                            ? 'border-[#FACC15] bg-[#1B1B18]'
                            : 'border-white/20 bg-[#121210] hover:border-white/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-white truncate">
                            {shop.shopName}
                          </span>
                          {active && <Check className="w-4 h-4 text-[#FACC15] shrink-0" />}
                        </div>
                        <div className="text-xs text-[#FACC15]">{shop.barberName}</div>
                        <div className="text-[11px] text-[#C4C4BC] flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {shop.city} · {shop.address}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Step 2: Select Service */}
              {selectedShop && (
                <section className="space-y-3">
                  <h2 className="text-lg font-bold text-white">٢. هەڵبژاردنی خزمەتگوزاری</h2>
                  <div className="divide-y divide-white/10 border border-white/15 bg-[#121210]">
                    {selectedShop.services.map((svc) => {
                      const active = svc.id === selectedService?.id;
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => setServiceId(svc.id)}
                          className={`w-full p-4 flex items-center justify-between gap-4 text-right transition-colors cursor-pointer ${
                            active ? 'bg-[#1F1F18]' : 'hover:bg-white/5'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-white">{svc.name}</span>
                              {active && <Check className="w-4 h-4 text-[#FACC15]" />}
                            </div>
                            <div className="text-xs text-[#C4C4BC] font-mono tabular-nums">
                              {svc.durationMinutes} خولەک
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-sm font-semibold text-[#FACC15] shrink-0">
                            {formatPrice(svc.price, selectedShop.currency)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Step 3: Date */}
              <section className="space-y-3">
                <h2 className="text-lg font-bold text-white">٣. بەروار</h2>
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {upcomingDates.map((d) => {
                    const active = d.iso === selectedDate;
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => setSelectedDate(d.iso)}
                        className={`min-w-[66px] py-2.5 px-2 border text-center transition-colors shrink-0 cursor-pointer ${
                          active
                            ? 'border-[#FACC15] bg-[#FACC15] text-black font-bold'
                            : 'border-white/20 bg-[#121210] text-white hover:border-[#FACC15]'
                        }`}
                      >
                        <div className={`text-[11px] ${active ? 'text-black/80' : 'text-[#C4C4BC]'}`}>
                          {d.dayShort}
                        </div>
                        <div className="font-mono tabular-nums text-lg font-bold leading-tight mt-0.5">
                          {d.dayNum}
                        </div>
                        <div className={`text-[11px] ${active ? 'text-black/80' : 'text-[#C4C4BC]'}`}>
                          /{d.monthNum}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Step 4: Time */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-white">٤. کاتژمێر</h2>
                  {loadingSlots && (
                    <span className="text-xs text-[#FACC15]">پشکنینی کاتەکان...</span>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {TIME_SLOTS.map((slot) => {
                    const busy = takenSlots.has(slot);
                    const active = selectedTime === slot && !busy;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={busy}
                        onClick={() => setSelectedTime(slot)}
                        className={`py-2.5 border font-mono tabular-nums text-xs transition-colors min-h-[42px] ${
                          busy
                            ? 'border-white/10 bg-black text-white/30 line-through cursor-not-allowed'
                            : active
                            ? 'border-[#FACC15] bg-[#FACC15] text-black font-bold cursor-pointer'
                            : 'border-white/20 bg-[#121210] text-white hover:border-[#FACC15] cursor-pointer'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Step 5: Note */}
              <section className="space-y-2">
                <label htmlFor="booking-note" className="block text-lg font-bold text-white">
                  ٥. تێبینی بۆ سەرتاش (ئارەزوومەندانە)
                </label>
                <textarea
                  id="booking-note"
                  rows={3}
                  maxLength={VALIDATION_LIMITS.NOTE_MAX}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="بۆ نموونە: فەیدی نزمم دەوێت یان ڕیشم کەم کورت بکرێتەوە..."
                  className="w-full bg-[#121210] border border-white/20 px-4 py-3 text-sm text-white placeholder:text-white/40 focus:border-[#FACC15] outline-none resize-none"
                />
              </section>
            </>
          )}
        </div>

        {/* Right: Summary & My Visits */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
          {selectedShop && selectedService && (
            <div className="bg-black/85 backdrop-blur-md border border-white/20 p-6 space-y-5">
              <h2 className="text-xl font-bold text-white">پوختەی حجزکردن</h2>
              <dl className="space-y-3 text-sm divide-y divide-white/10">
                <div className="flex items-center justify-between pt-1">
                  <dt className="text-[#C4C4BC]">سەرتاشخانە</dt>
                  <dd className="text-white font-bold">{selectedShop.shopName}</dd>
                </div>
                <div className="flex items-center justify-between pt-3">
                  <dt className="text-[#C4C4BC]">سەرتاش</dt>
                  <dd className="text-white">{selectedShop.barberName}</dd>
                </div>
                <div className="flex items-center justify-between pt-3">
                  <dt className="text-[#C4C4BC]">خزمەتگوزاری</dt>
                  <dd className="text-white">{selectedService.name}</dd>
                </div>
                <div className="flex items-center justify-between pt-3">
                  <dt className="text-[#C4C4BC]">بەروار</dt>
                  <dd className="text-white text-xs">{formatReadableDate(selectedDate)}</dd>
                </div>
                <div className="flex items-center justify-between pt-3">
                  <dt className="text-[#C4C4BC]">کات</dt>
                  <dd className="font-mono tabular-nums text-[#FACC15]">
                    {selectedTime || 'کات هەڵبژێرە'}
                  </dd>
                </div>
                <div className="flex items-center justify-between pt-4">
                  <dt className="text-white font-bold">نرخ</dt>
                  <dd className="font-mono tabular-nums text-xl font-bold text-[#FACC15]">
                    {formatPrice(selectedService.price, selectedShop.currency)}
                  </dd>
                </div>
              </dl>

              {bookingError && (
                <p className="text-xs text-[#FCA5A5] bg-[#2B1111] border border-[#7F1D1D] px-3 py-2.5">
                  {bookingError}
                </p>
              )}

              <button
                type="button"
                disabled={submitting || signingIn || (Boolean(user) && !selectedTime)}
                onClick={() => void handleConfirmBooking()}
                className="w-full py-3.5 px-5 bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-45 disabled:cursor-not-allowed text-black text-sm font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {!user ? (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>{signingIn ? 'چاوەڕوان بە...' : 'چوونە ژوورەوە و حجزکردن'}</span>
                  </>
                ) : submitting ? (
                  <span>پاشەکەوت دەکرێت...</span>
                ) : (
                  <span>پەسەندکردنی حجز</span>
                )}
              </button>
            </div>
          )}

          {/* Client Bookings */}
          <div className="bg-black/85 backdrop-blur-md border border-white/20 p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-white">حجزەکانم</h2>
              <div className="flex items-center gap-1 p-0.5 bg-[#121210] border border-white/20">
                <button
                  type="button"
                  onClick={() => setBookingTab('upcoming')}
                  className={`px-3 py-1 text-xs font-bold cursor-pointer ${
                    bookingTab === 'upcoming' ? 'bg-[#FACC15] text-black' : 'text-white/80'
                  }`}
                >
                  داهاتوو ({upcomingBookings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBookingTab('history')}
                  className={`px-3 py-1 text-xs font-bold cursor-pointer ${
                    bookingTab === 'history' ? 'bg-[#FACC15] text-black' : 'text-white/80'
                  }`}
                >
                  پێشوو ({historyBookings.length})
                </button>
              </div>
            </div>

            {!user ? (
              <p className="text-sm text-[#C4C4BC] py-4">
                بۆ بینین و بەڕێوەبردنی حجزەکانت بە گووگڵ بچۆ ژوورەوە.
              </p>
            ) : loadingBookings ? (
              <p className="text-sm text-[#C4C4BC] py-4">بارکردنی حجزەکان...</p>
            ) : shownBookings.length === 0 ? (
              <p className="text-sm text-[#C4C4BC] py-4">
                {bookingTab === 'upcoming' ? 'هیچ حجزێکی داهاتووت نییە.' : 'هیچ حجزێکی پێشوو نییە.'}
              </p>
            ) : (
              <div className="divide-y divide-white/10 border-t border-white/15">
                {shownBookings.map((b) => {
                  const st = statusLabelKu(b.status);
                  const active = b.status === 'pending' || b.status === 'confirmed';
                  return (
                    <div key={b.id} className="py-4 space-y-2.5">
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-white">{b.shopName}</div>
                        <div className="text-xs text-[#C4C4BC]">
                          {b.serviceName} · {b.barberName}
                        </div>
                        <div className="text-xs text-[#C4C4BC] flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-[#FACC15]" />
                            {formatReadableDate(b.date)}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-white">
                            <Clock className="w-3 h-3 text-[#FACC15]" />
                            {b.time}
                          </span>
                        </div>
                        <div className={`text-xs font-bold ${st.color}`}>
                          {st.text} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatPrice(b.price, b.currency)}
                          </span>
                        </div>
                      </div>

                      {editingNoteId === b.id ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            maxLength={VALIDATION_LIMITS.NOTE_MAX}
                            value={editingNoteText}
                            onChange={(e) => setEditingNoteText(e.target.value)}
                            className="w-full bg-[#121210] border border-white/20 px-3 py-2 text-xs text-white focus:border-[#FACC15] outline-none"
                          />
                          <div className="flex items-center gap-3 text-xs">
                            <button
                              type="button"
                              onClick={() => void handleSaveNote(b)}
                              className="text-[#FACC15] font-bold hover:underline cursor-pointer"
                            >
                              پاشەکەوتکردن
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="text-[#C4C4BC] cursor-pointer"
                            >
                              پاشگەزبوونەوە
                            </button>
                          </div>
                        </div>
                      ) : b.note ? (
                        <p className="text-xs text-[#C4C4BC] italic">“{b.note}”</p>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                        <button
                          type="button"
                          onClick={() => onMessageShop(b.shopOwnerId)}
                          className="inline-flex items-center gap-1 text-white hover:text-[#FACC15] cursor-pointer font-medium"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>پەیام</span>
                        </button>
                        {active && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartReschedule(b)}
                              className="inline-flex items-center gap-1 text-[#C4C4BC] hover:text-white cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>گۆڕینی کات</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(b.id);
                                setEditingNoteText(b.note);
                              }}
                              className="text-[#C4C4BC] hover:text-white cursor-pointer"
                            >
                              تێبینی
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCancelBooking(b)}
                              className="text-[#F87171] hover:underline cursor-pointer"
                            >
                              هەڵوەشاندن
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
