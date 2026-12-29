import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Check,
  LogIn,
  MessageSquare,
  Plus,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildConversationId,
  formatPrice,
  formatReadableDate,
  KURDISTAN_CITIES,
  sanitizeText,
  slugifyServiceId,
  STARTER_SERVICE_TEMPLATE,
  statusLabelKu,
  VALIDATION_LIMITS,
} from '../lib/catalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Booking, BookingStatus, CurrencyCode, ShopService } from '../types';
import { useAuth } from './AuthContext';

interface StudioViewProps {
  onOpenConversation: (conversationId: string) => void;
  onNotify: (message: string) => void;
}

const FILTERS: Array<{ value: 'all' | BookingStatus; label: string }> = [
  { value: 'all', label: 'هەموو' },
  { value: 'pending', label: 'چاوەڕوان' },
  { value: 'confirmed', label: 'پەسەندکراو' },
  { value: 'completed', label: 'تەواوبوو' },
  { value: 'cancelled', label: 'هەڵوەشاوە' },
];

export function StudioView({ onOpenConversation, onNotify }: StudioViewProps) {
  const { user, authReady, isAdmin, myShop, loadingShop, signingIn, signInWithGoogle, refreshMyShop } =
    useAuth();

  const [tab, setTab] = useState<'bookings' | 'profile'>('bookings');

  // Shop Profile Form State
  const [shopName, setShopName] = useState('');
  const [barberName, setBarberName] = useState('');
  const [city, setCity] = useState(KURDISTAN_CITIES[0]);
  const [address, setAddress] = useState('');
  const [hours, setHours] = useState('09:00 - 21:00');
  const [bio, setBio] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('IQD');
  const [active, setActive] = useState(true);
  const [services, setServices] = useState<ShopService[]>(STARTER_SERVICE_TEMPLATE);

  const [savingShop, setSavingShop] = useState(false);
  const [shopError, setShopError] = useState<string | null>(null);

  // Incoming Bookings State
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [filter, setFilter] = useState<'all' | BookingStatus>('all');

  useEffect(() => {
    if (myShop) {
      setShopName(myShop.shopName);
      setBarberName(myShop.barberName);
      setCity(myShop.city);
      setAddress(myShop.address);
      setHours(myShop.hours);
      setBio(myShop.bio);
      setCurrency(myShop.currency);
      setActive(myShop.active);
      setServices(myShop.services.length > 0 ? myShop.services : STARTER_SERVICE_TEMPLATE);
    } else if (user) {
      setBarberName(user.displayName || '');
      setTab('profile');
    }
  }, [myShop, user]);

  // Listen to bookings for this barber's shop (or all for admin)
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid || (!myShop && !isAdmin)) {
      setBookings([]);
      setLoadingBookings(false);
      return;
    }
    setLoadingBookings(true);
    const q = isAdmin && !myShop
      ? query(collection(db, 'bookings'), limit(100))
      : query(collection(db, 'bookings'), where('shopOwnerId', '==', uid), limit(100));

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
  }, [authReady, uid, myShop, isAdmin]);

  const counts = useMemo(() => {
    return bookings.reduce(
      (acc, b) => {
        acc[b.status] += 1;
        if (b.status === 'confirmed' || b.status === 'completed') {
          acc.revenue += b.price;
        }
        return acc;
      },
      { pending: 0, confirmed: 0, completed: 0, cancelled: 0, revenue: 0 }
    );
  }, [bookings]);

  const filtered = filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);

  const handleAddService = () => {
    if (services.length >= VALIDATION_LIMITS.MAX_SERVICES) return;
    setServices((prev) => [
      ...prev,
      {
        id: `svc-${Date.now().toString(36)}`,
        name: '',
        durationMinutes: 30,
        price: currency === 'USD' ? 15 : 10000,
      },
    ]);
  };

  const handleRemoveService = (idx: number) => {
    if (services.length <= 1) return;
    setServices((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateService = (idx: number, patch: Partial<ShopService>) => {
    setServices((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setShopError(null);
    if (!user || !user.emailVerified) {
      setShopError('تکایە بە هەژمارێکی پشتڕاستکراوی گووگڵ بچۆ ژوورەوە.');
      return;
    }

    const cleanShopName = sanitizeText(shopName, VALIDATION_LIMITS.NAME_MAX);
    const cleanBarberName = sanitizeText(barberName, VALIDATION_LIMITS.NAME_MAX);
    const cleanCity = sanitizeText(city, VALIDATION_LIMITS.CITY_MAX);
    const cleanAddress = sanitizeText(address, VALIDATION_LIMITS.ADDRESS_MAX);
    const cleanHours = sanitizeText(hours, VALIDATION_LIMITS.HOURS_MAX);
    const cleanBio = sanitizeText(bio, VALIDATION_LIMITS.BIO_MAX);

    if (cleanShopName.length < 2) {
      setShopError('تکایە ناوی سەرتاشخانە بنووسە (لانیکەم ٢ پیت).');
      return;
    }
    if (cleanBarberName.length < 2) {
      setShopError('تکایە ناوی سەرتاش بنووسە.');
      return;
    }
    if (cleanAddress.length < 2) {
      setShopError('تکایە ناونیشانی ورد یان شەقام بنووسە.');
      return;
    }

    const cleanServices: ShopService[] = services
      .map((svc, idx) => ({
        id: svc.id && VALIDATION_LIMITS.ID_PATTERN.test(svc.id)
          ? svc.id.slice(0, 64)
          : slugifyServiceId(svc.name, idx),
        name: sanitizeText(svc.name, VALIDATION_LIMITS.NAME_MAX),
        durationMinutes: Math.max(5, Math.min(240, Math.round(Number(svc.durationMinutes) || 30))),
        price: Math.max(0, Math.min(10000000, Number(svc.price) || 0)),
      }))
      .filter((svc) => svc.name.length >= 1)
      .slice(0, VALIDATION_LIMITS.MAX_SERVICES);

    if (cleanServices.length === 0) {
      setShopError('لانیکەم یەک خزمەتگوزاری زیاد بکە.');
      return;
    }

    setSavingShop(true);
    const ref = doc(db, 'barberShops', user.uid);
    try {
      const payload = {
        ownerId: user.uid,
        shopName: cleanShopName,
        barberName: cleanBarberName,
        city: cleanCity,
        address: cleanAddress,
        hours: cleanHours || '09:00 - 21:00',
        bio: cleanBio,
        currency,
        services: cleanServices,
        active,
      };
      if (myShop) {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await refreshMyShop();
      setTab('bookings');
      onNotify(
        myShop
          ? 'زانیارییەکانی سەرتاشخانە نوێکرانەوە.'
          : 'پیرۆزە! سەرتاشخانەکەت بە سەرکەوتوویی تۆمار کرا.'
      );
    } catch (error) {
      setShopError('نەتوانرا زانیارییەکان پاشەکەوت بکرێن. تکایە دووبارە هەوڵ بدەرەوە.');
      handleFirestoreError(error, OperationType.WRITE, `barberShops/${user.uid}`);
    } finally {
      setSavingShop(false);
    }
  };

  const handleDeleteShop = async () => {
    if (!user || !myShop) return;
    try {
      await deleteDoc(doc(db, 'barberShops', user.uid));
      await refreshMyShop();
      onNotify('سەرتاشخانەکەت لە لیست لابرا.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `barberShops/${user.uid}`);
    }
  };

  const handleStatusChange = async (booking: Booking, nextStatus: BookingStatus) => {
    try {
      if (nextStatus === 'cancelled') {
        const batch = writeBatch(db);
        batch.update(doc(db, 'bookings', booking.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        batch.delete(doc(db, 'barberSlots', booking.slotId));
        await batch.commit();
      } else {
        await updateDoc(doc(db, 'bookings', booking.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      onNotify(`دۆخی حجزی ${booking.clientName} گۆڕدرا.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-20">
        <div className="bg-black/85 backdrop-blur-md border border-white/20 p-10 text-center space-y-6">
          <div className="w-14 h-14 mx-auto border border-[#FACC15] bg-[#121210] flex items-center justify-center text-[#FACC15]">
            <Store className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold text-white">
              هەژماری سەرتاش دروست بکە
            </h1>
            <p className="text-sm text-[#C4C4BC] max-w-md mx-auto leading-relaxed">
              هەر سەرتاشێک دەتوانێت بە گووگڵ بچێتە ژوورەوە، ناوی سەرتاشخانە و ناونیشان و نرخەکانی
              بنووسێت و دەست بکات بە وەرگرتنی کڕیار و پەیامی ڕاستەوخۆ.
            </p>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-[#FACC15] hover:bg-[#FDE047] text-black text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            <LogIn className="w-4 h-4" />
            <span>{signingIn ? 'چاوەڕوان بە...' : 'چوونە ژوورەوە بە گووگڵ'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (loadingShop) {
    return (
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-20 text-center text-sm text-[#C4C4BC]">
        بارکردنی زانیارییەکانی دوکان...
      </div>
    );
  }

  const displayCurrency: CurrencyCode = myShop?.currency || currency;

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-24 md:pb-16 space-y-8">
      {/* Header */}
      <div className="bg-black/82 backdrop-blur-md border border-white/20 p-6 sm:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            {myShop ? myShop.shopName : 'تۆمارکردنی سەرتاشخانە'}
          </h1>
          <p className="text-sm text-[#C4C4BC]">
            {myShop
              ? `${myShop.city} · ${myShop.address} · ${myShop.hours}`
              : 'زانیارییەکانی دوکانەکەت پڕبکەرەوە تا کڕیارەکان بتدۆزنەوە و کات حجز بکەن.'}
          </p>
        </div>

        {(myShop || isAdmin) && (
          <div className="flex items-center gap-1 p-1 bg-[#121210] border border-white/20 shrink-0">
            <button
              type="button"
              onClick={() => setTab('bookings')}
              className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'bookings' ? 'bg-[#FACC15] text-black' : 'text-white/80 hover:text-white'
              }`}
            >
              داواکاری کڕیاران ({bookings.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'profile' ? 'bg-[#FACC15] text-black' : 'text-white/80 hover:text-white'
              }`}
            >
              {myShop ? 'دەستکاری دوکان' : 'کردنەوەی دوکان'}
            </button>
          </div>
        )}
      </div>

      {/* Bookings Management Tab */}
      {tab === 'bookings' && (myShop || isAdmin) && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-black/82 backdrop-blur-md border border-white/20 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-white/15">
            <div className="p-5">
              <div className="text-xs text-[#C4C4BC]">چاوەڕێی پەسەندکردن</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#FACC15] mt-1">
                {counts.pending}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#C4C4BC]">پەسەندکراو</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-white mt-1">
                {counts.confirmed}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#C4C4BC]">تەواوبوو</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-white mt-1">
                {counts.completed}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#C4C4BC]">کۆی داهاتی حجزکراو</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#FACC15] mt-1">
                {formatPrice(counts.revenue, displayCurrency)}
              </div>
            </div>
          </div>

          <div className="bg-black/82 backdrop-blur-md border border-white/20 p-6 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFilter(f.value)}
                  className={`px-3.5 py-1.5 text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                    filter === f.value
                      ? 'bg-[#FACC15] border-[#FACC15] text-black'
                      : 'border-white/20 text-white hover:border-[#FACC15]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {loadingBookings ? (
              <p className="text-sm text-[#C4C4BC] py-8">بارکردنی حجزەکان...</p>
            ) : filtered.length === 0 ? (
              <div className="py-12 text-center border border-white/15 bg-[#121210] space-y-2">
                <p className="text-sm font-bold text-white">هیچ حجزێک لەم بەشەدا نییە</p>
                <p className="text-xs text-[#C4C4BC]">
                  کاتێک کڕیارەکان کات دەگرن، دەستبەجێ لێرە دەردەکەون.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-white/15 bg-[#121210]">
                <table className="w-full text-right text-sm min-w-[760px]">
                  <thead className="border-b border-white/15 text-xs text-[#C4C4BC]">
                    <tr>
                      <th className="py-3.5 px-5 font-medium">کات</th>
                      <th className="py-3.5 px-5 font-medium">کڕیار</th>
                      <th className="py-3.5 px-5 font-medium">خزمەتگوزاری</th>
                      <th className="py-3.5 px-5 font-medium">دۆخ</th>
                      <th className="py-3.5 px-5 font-medium">نرخ</th>
                      <th className="py-3.5 px-5 font-medium">کردار</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filtered.map((b) => {
                      const st = statusLabelKu(b.status);
                      return (
                        <tr key={b.id} className="hover:bg-white/5 transition-colors">
                          <td className="py-4 px-5 whitespace-nowrap">
                            <div className="text-white text-xs">{formatReadableDate(b.date)}</div>
                            <div className="font-mono tabular-nums text-xs text-[#FACC15]">
                              {b.time}
                            </div>
                          </td>
                          <td className="py-4 px-5">
                            <div className="text-white font-medium">{b.clientName}</div>
                            {b.note && (
                              <div className="text-xs text-[#C4C4BC] max-w-[200px] truncate">
                                {b.note}
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-5 text-white">{b.serviceName}</td>
                          <td className="py-4 px-5">
                            <span className={`text-xs font-bold ${st.color}`}>{st.text}</span>
                          </td>
                          <td className="py-4 px-5 font-mono tabular-nums text-white whitespace-nowrap">
                            {formatPrice(b.price, b.currency)}
                          </td>
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-2">
                              {b.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(b, 'confirmed')}
                                  className="px-2.5 py-1 bg-[#FACC15] hover:bg-[#FDE047] text-black text-xs font-bold cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>پەسەند</span>
                                </button>
                              )}
                              {b.status === 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(b, 'completed')}
                                  className="px-2.5 py-1 border border-white/30 hover:border-[#FACC15] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                                >
                                  تەواوبوو
                                </button>
                              )}
                              {(b.status === 'pending' || b.status === 'confirmed') && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(b, 'cancelled')}
                                  className="px-2 py-1 text-xs text-[#F87171] hover:underline cursor-pointer inline-flex items-center gap-1"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>هەڵوەشاندن</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenConversation(buildConversationId(b.clientId, b.shopOwnerId))
                                }
                                className="p-1.5 text-white/80 hover:text-[#FACC15] cursor-pointer"
                                aria-label="پەیام بۆ کڕیار"
                                title="پەیام بۆ کڕیار"
                              >
                                <MessageSquare className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Barber Shop Registration / Editor Form */}
      {(tab === 'profile' || (!myShop && !isAdmin)) && (
        <form
          onSubmit={(e) => void handleSaveShop(e)}
          className="bg-black/85 backdrop-blur-md border border-white/20 p-6 sm:p-8 space-y-8"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="shop-name" className="block text-sm font-bold text-white">
                ناوی سەرتاشخانە *
              </label>
              <input
                id="shop-name"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.NAME_MAX}
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="بۆ نموونە: سەرتاشخانەی ئازادی"
                className="w-full bg-[#121210] border border-white/20 px-4 py-3 text-sm text-white placeholder:text-white/40 focus:border-[#FACC15] outline-none"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="barber-name" className="block text-sm font-bold text-white">
                ناوی سەرتاش *
              </label>
              <input
                id="barber-name"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.NAME_MAX}
                value={barberName}
                onChange={(e) => setBarberName(e.target.value)}
                placeholder="ناوی تۆ"
                className="w-full bg-[#121210] border border-white/20 px-4 py-3 text-sm text-white placeholder:text-white/40 focus:border-[#FACC15] outline-none"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="shop-city" className="block text-sm font-bold text-white">
                شار / ناوچە *
              </label>
              <select
                id="shop-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-[#121210] border border-white/20 px-4 py-3 text-sm text-white focus:border-[#FACC15] outline-none"
              >
                {KURDISTAN_CITIES.map((c) => (
                  <option key={c} value={c} className="bg-[#121210] text-white">
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="shop-hours" className="block text-sm font-bold text-white">
                کاتی کارکردن *
              </label>
              <input
                id="shop-hours"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.HOURS_MAX}
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                placeholder="بۆ نموونە: 09:00 - 21:00"
                className="w-full bg-[#121210] border border-white/20 px-4 py-3 text-sm text-white placeholder:text-white/40 focus:border-[#FACC15] outline-none"
              />
            </div>

            <div className="space-y-2 md:col-span-2">
              <label htmlFor="shop-address" className="block text-sm font-bold text-white">
                ناونیشانی ورد / شەقام / گەڕەک *
              </label>
              <input
                id="shop-address"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.ADDRESS_MAX}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="بۆ نموونە: شەقامی ٦٠ مەتری، بەرامبەر پارکی سامی عەبدولڕەحمان"
                className="w-full bg-[#121210] border border-white/20 px-4 py-3 text-sm text-white placeholder:text-white/40 focus:border-[#FACC15] outline-none"
              />
            </div>

            <div className="space-y-2 md:col-span-2">
              <label htmlFor="shop-bio" className="block text-sm font-bold text-white">
                زانیاری زیاتر و تایبەتمەندی (ئارەزوومەندانە)
              </label>
              <textarea
                id="shop-bio"
                rows={3}
                maxLength={VALIDATION_LIMITS.BIO_MAX}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="بۆ نموونە: پسپۆڕی فەید و چاککردنی ڕیش، شوێنی وەستانی ئۆتۆمبێل بەردەستە..."
                className="w-full bg-[#121210] border border-white/20 px-4 py-3 text-sm text-white placeholder:text-white/40 focus:border-[#FACC15] outline-none resize-none"
              />
            </div>
          </div>

          {/* Currency & Services */}
          <div className="pt-6 border-t border-white/15 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white">خزمەتگوزارییەکان و نرخ</h2>
                <p className="text-xs text-[#C4C4BC]">دەتوانیت تا ١٢ خزمەتگوزاری زیاد بکەیت.</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center border border-white/20 bg-[#121210] p-0.5">
                  <button
                    type="button"
                    onClick={() => setCurrency('IQD')}
                    className={`px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      currency === 'IQD' ? 'bg-[#FACC15] text-black' : 'text-white/80'
                    }`}
                  >
                    دینار (IQD)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      currency === 'USD' ? 'bg-[#FACC15] text-black' : 'text-white/80'
                    }`}
                  >
                    دۆلار ($)
                  </button>
                </div>

                <button
                  type="button"
                  disabled={services.length >= VALIDATION_LIMITS.MAX_SERVICES}
                  onClick={handleAddService}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#FACC15] text-[#FACC15] hover:bg-[#FACC15] hover:text-black text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>زیادکردن</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {services.map((svc, idx) => (
                <div
                  key={svc.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 bg-[#121210] border border-white/15 items-end"
                >
                  <div className="sm:col-span-5 space-y-1">
                    <label className="text-[11px] text-[#C4C4BC]">ناوی خزمەتگوزاری</label>
                    <input
                      type="text"
                      required
                      maxLength={VALIDATION_LIMITS.NAME_MAX}
                      value={svc.name}
                      onChange={(e) => handleUpdateService(idx, { name: e.target.value })}
                      placeholder="قژبڕین، ڕیش..."
                      className="w-full bg-black border border-white/20 px-3 py-2 text-sm text-white focus:border-[#FACC15] outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] text-[#C4C4BC]">کات (خولەک)</label>
                    <input
                      type="number"
                      min={5}
                      max={240}
                      value={svc.durationMinutes}
                      onChange={(e) =>
                        handleUpdateService(idx, { durationMinutes: Number(e.target.value) })
                      }
                      className="w-full bg-black border border-white/20 px-3 py-2 text-sm text-white font-mono tabular-nums focus:border-[#FACC15] outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] text-[#C4C4BC]">
                      نرخ ({currency === 'USD' ? '$' : 'د.ع'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      value={svc.price}
                      onChange={(e) =>
                        handleUpdateService(idx, { price: Number(e.target.value) })
                      }
                      className="w-full bg-black border border-white/20 px-3 py-2 text-sm text-white font-mono tabular-nums focus:border-[#FACC15] outline-none"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={services.length <= 1}
                      onClick={() => handleRemoveService(idx)}
                      className="p-2 text-[#F87171] hover:bg-white/5 disabled:opacity-30 cursor-pointer"
                      aria-label="سڕینەوەی خزمەتگوزاری"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Open / Closed Toggle */}
          <label className="flex items-center gap-3 cursor-pointer select-none pt-2">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="w-4 h-4 accent-[#FACC15]"
            />
            <span className="text-sm text-white font-medium">
              سەرتاشخانە کراوەیە و لە لیستی گشتیدا دەردەکەوێت
            </span>
          </label>

          {shopError && (
            <p className="text-xs text-[#FCA5A5] bg-[#2B1111] border border-[#7F1D1D] px-4 py-3">
              {shopError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/15">
            <button
              type="submit"
              disabled={savingShop}
              className="px-8 py-3.5 bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-50 text-black text-sm font-bold transition-colors cursor-pointer"
            >
              {savingShop
                ? 'پاشەکەوت دەکرێت...'
                : myShop
                ? 'پاشەکەوتکردنی گۆڕانکارییەکان'
                : 'تۆمارکردن و دەستپێکردن'}
            </button>

            {myShop && (
              <button
                type="button"
                onClick={() => void handleDeleteShop()}
                className="text-xs text-[#F87171] hover:underline cursor-pointer"
              >
                سڕینەوەی دوکان لە لیست
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
