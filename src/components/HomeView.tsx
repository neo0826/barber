import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Search,
  Store,
} from 'lucide-react';
import { formatPrice, KURDISTAN_CITIES } from '../lib/catalog';
import type { BarberShop, ViewTab } from '../types';
import { useAuth } from './AuthContext';

interface HomeViewProps {
  shops: BarberShop[];
  loadingShops: boolean;
  onBookShop: (shopOwnerId: string, serviceId?: string) => void;
  onMessageShop: (shopOwnerId: string) => void;
  onNavigate: (tab: ViewTab, sectionId?: string) => void;
}

export function HomeView({
  shops,
  loadingShops,
  onBookShop,
  onMessageShop,
  onNavigate,
}: HomeViewProps) {
  const { user, myShop, signingIn, signInWithGoogle, signOut } = useAuth();
  const [searchText, setSearchText] = useState('');
  const [cityFilter, setCityFilter] = useState('هەموو');

  const citiesInFilter = useMemo(() => ['هەموو', ...KURDISTAN_CITIES.slice(0, 6)], []);

  const filteredShops = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return shops.filter((shop) => {
      if (cityFilter !== 'هەموو' && shop.city !== cityFilter) return false;
      if (!q) return true;
      return (
        shop.shopName.toLowerCase().includes(q) ||
        shop.barberName.toLowerCase().includes(q) ||
        shop.city.toLowerCase().includes(q) ||
        shop.address.toLowerCase().includes(q)
      );
    });
  }, [shops, searchText, cityFilter]);

  return (
    <div className="w-full">
      {/* Hero Section floating crisply over Kurdish flag background */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-14 pb-16 lg:pt-24 lg:pb-20">
        <div className="max-w-3xl space-y-6">
          <p className="text-xs sm:text-sm font-bold text-[#FACC15] tracking-wide">
            پلاتفۆرمی حجزکردن و پەیام بۆ سەرتاشخانەکانی کوردستان
          </p>
          <h1
            className="font-bold text-white leading-[1.16] tracking-tight"
            style={{ fontSize: 'clamp(2.25rem, 4.8vw, 4rem)', textWrap: 'balance' }}
          >
            سەرتاشخانەکەت بدۆزەرەوە، کات حجز بکە و ڕاستەوخۆ پەیام بنێرە
          </h1>
          <p className="text-base sm:text-lg text-white/85 leading-relaxed max-w-2xl">
            لێرە هەموو سەرتاشێک دەتوانێت هەژماری خۆی دروست بکات، ناوی دوکان و ناونیشان و نرخەکانی
            دابنێت و ڕاستەوخۆ کڕیار وەربگرێت.
          </p>

          <div className="pt-4 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('home', 'shops')}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-[#FACC15] hover:bg-[#FDE047] text-black text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>بینینی سەرتاشخانەکان</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-black/75 hover:bg-black border border-white text-white text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Store className="w-4 h-4 text-[#FACC15]" />
              <span>{myShop ? 'چوونە سەرتاشخانەکەم' : 'وەک سەرتاش تۆمار بە'}</span>
            </button>
          </div>
        </div>

        {/* Full-width 4-column summary strip */}
        <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 bg-black/75 backdrop-blur-sm border border-white/20 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-white/15">
          <div className="p-5 sm:p-6">
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#FACC15]">
              {shops.length}
            </div>
            <div className="text-xs text-white/80 mt-1">سەرتاشخانەی تۆمارکراو</div>
          </div>
          <div className="p-5 sm:p-6">
            <div className="text-lg font-bold text-white">حجزی ڕاستەوخۆ</div>
            <div className="text-xs text-white/80 mt-1">بێ دووبارەبوونەوەی کات</div>
          </div>
          <div className="p-5 sm:p-6">
            <div className="text-lg font-bold text-white">پەیامی نێوانتان</div>
            <div className="text-xs text-white/80 mt-1">گفتوگۆی ڕاستەوخۆ لەگەڵ سەرتاش</div>
          </div>
          <div className="p-5 sm:p-6">
            <div className="text-lg font-bold text-white">تۆمارکردنی خۆڕایی</div>
            <div className="text-xs text-white/80 mt-1">بۆ هەموو سەرتاشەکان</div>
          </div>
        </div>
      </section>

      {/* Real Barber Shops Directory */}
      <section id="shops" className="max-w-7xl mx-auto px-5 sm:px-8 py-12 lg:py-16 scroll-mt-16">
        <div className="bg-black/80 backdrop-blur-md border border-white/20 p-6 sm:p-8 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-white/15">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                سەرتاشخانە تۆمارکراوەکان
              </h2>
              <p className="text-sm text-[#C4C4BC]">
                هەموویان هەژماری ڕاستەقینەی سەرتاشەکانن — هەر دوکانێک هەڵبژێریت دەتوانیت حجز بکەیت یان پەیام بنێریت.
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-[#FACC15] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="گەڕان بە ناوی دوکان، سەرتاش یان شار..."
                className="w-full bg-[#121210] border border-white/20 pr-10 pl-4 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#FACC15] outline-none"
              />
            </div>
          </div>

          {/* City Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="فلتەری شار">
            {citiesInFilter.map((city) => {
              const active = cityFilter === city;
              return (
                <button
                  key={city}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCityFilter(city)}
                  className={`px-3.5 py-2 text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#FACC15] border-[#FACC15] text-black'
                      : 'bg-transparent border-white/20 text-white hover:border-[#FACC15]'
                  }`}
                >
                  {city}
                </button>
              );
            })}
          </div>

          {/* Shops List / Empty State */}
          {loadingShops ? (
            <div className="py-16 text-center text-sm text-[#C4C4BC]">
              بارکردنی سەرتاشخانەکان...
            </div>
          ) : filteredShops.length === 0 ? (
            <div className="py-16 px-6 border border-white/15 bg-[#121210] text-center space-y-5">
              <div className="w-12 h-12 mx-auto border border-[#FACC15] bg-black flex items-center justify-center text-[#FACC15]">
                <Store className="w-6 h-6" />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <h3 className="text-xl font-bold text-white">
                  {shops.length === 0
                    ? 'هێشتا هیچ سەرتاشخانەیەک تۆمار نەکراوە'
                    : 'هیچ سەرتاشخانەیەک بەم گەڕانە نەدۆزرایەوە'}
                </h3>
                <p className="text-sm text-[#C4C4BC] leading-relaxed">
                  {shops.length === 0
                    ? 'ئەگەر سەرتاشیت، یەکەم کەس بە کە دوکان و ناونیشان و نرخەکانت لێرە تۆمار دەکەیت و دەست دەکەیت بە وەرگرتنی کڕیار.'
                    : 'فلتەری شار یان وشەی گەڕان بگۆڕە بۆ بینینی سەرتاشخانەکانی تر.'}
                </p>
              </div>
              {shops.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onNavigate('studio')}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#FACC15] hover:bg-[#FDE047] text-black text-sm font-bold transition-colors cursor-pointer"
                >
                  <Store className="w-4 h-4" />
                  <span>سەرتاشخانەکەت تۆمار بکە</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setCityFilter('هەموو');
                  }}
                  className="px-5 py-2.5 border border-white/30 hover:border-[#FACC15] text-white text-xs font-bold cursor-pointer"
                >
                  پیشاندانی هەموو سەرتاشخانەکان
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredShops.map((shop) => {
                const minPrice = shop.services.reduce(
                  (min, s) => (s.price < min ? s.price : min),
                  shop.services[0]?.price ?? 0
                );
                return (
                  <article
                    key={shop.ownerId}
                    className="flex flex-col justify-between bg-[#121210] border border-white/20 hover:border-[#FACC15] transition-colors p-6 space-y-6"
                  >
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <h3 className="text-xl font-bold text-white leading-snug">
                          {shop.shopName}
                        </h3>
                        <div className="text-xs text-[#FACC15] font-medium">
                          سەرتاش: {shop.barberName}
                        </div>
                      </div>

                      <div className="space-y-2 text-xs text-[#C4C4BC]">
                        <div className="flex items-start gap-2">
                          <MapPin className="w-3.5 h-3.5 text-[#FACC15] shrink-0 mt-0.5" />
                          <span>
                            {shop.city} · {shop.address}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                          <span className="font-mono tabular-nums">{shop.hours}</span>
                        </div>
                      </div>

                      {shop.bio && (
                        <p className="text-sm text-white/80 leading-relaxed line-clamp-2">
                          {shop.bio}
                        </p>
                      )}

                      <div className="pt-3 border-t border-white/10 space-y-2">
                        {shop.services.slice(0, 3).map((svc) => (
                          <div
                            key={svc.id}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => onBookShop(shop.ownerId, svc.id)}
                              className="text-white/90 hover:text-[#FACC15] text-right truncate cursor-pointer"
                            >
                              {svc.name}
                            </button>
                            <span className="font-mono tabular-nums text-[#FACC15] shrink-0">
                              {formatPrice(svc.price, shop.currency)}
                            </span>
                          </div>
                        ))}
                        <div className="text-[11px] text-[#C4C4BC] pt-1">
                          دەستپێکی نرخ:{' '}
                          <span className="font-mono tabular-nums text-white">
                            {formatPrice(minPrice, shop.currency)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-4 border-t border-white/15">
                      <button
                        type="button"
                        onClick={() => onBookShop(shop.ownerId)}
                        className="py-2.5 px-3 bg-[#FACC15] hover:bg-[#FDE047] text-black text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>حجزکردن</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onMessageShop(shop.ownerId)}
                        className="py-2.5 px-3 border border-white/30 hover:border-[#FACC15] text-white hover:text-[#FACC15] text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>پەیام</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Open Barber Registration Callout */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 pb-16">
        <div className="bg-[#FACC15] text-black p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              سەرتاشیت؟ سەرتاشخانەکەت لێرە دابنێ
            </h2>
            <p className="text-sm text-black/80 leading-relaxed">
              بە یەک کلیک هەژمار بکەرەوە، ناوی دوکان و ناونیشان و نرخەکانت بنووسە و ڕاستەوخۆ کڕیار
              وەربگرە و لەگەڵیان گفتوگۆ بکە.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="px-7 py-3.5 bg-black hover:bg-[#1B1B18] text-white text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {myShop ? 'بەڕێوەبردنی دوکانەکەم' : 'ئێستا تۆمار ببە'}
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-5 sm:px-8 pt-8 pb-24 md:pb-10 border-t border-white/15">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-black/70 px-6 py-5 border border-white/15">
          <div className="space-y-1">
            <div className="text-lg font-extrabold text-white">KurdBarber</div>
            <p className="text-xs text-[#C4C4BC]">
              بەستنەوەی کڕیاران و سەرتاشخانە ڕاستەقینەکانی کوردستان
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-white/80">
            <button
              type="button"
              onClick={() => onNavigate('booking')}
              className="hover:text-[#FACC15] transition-colors cursor-pointer"
            >
              حجزکردن
            </button>
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className="hover:text-[#FACC15] transition-colors cursor-pointer"
            >
              پەیامەکان
            </button>
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="hover:text-[#FACC15] transition-colors cursor-pointer"
            >
              {myShop ? 'سەرتاشخانەم' : 'ببە بە سەرتاش'}
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1.5 text-white hover:text-[#FACC15] transition-colors cursor-pointer font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>چوونە دەرەوە ({user.displayName?.split(' ')[0] || 'هەژمار'})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 text-[#FACC15] hover:text-white transition-colors cursor-pointer font-bold disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{signingIn ? 'چاوەڕوان بە...' : 'چوونە ژوورەوە بە گووگڵ'}</span>
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
