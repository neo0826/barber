import { Calendar, Home, MessageSquare, Store } from 'lucide-react';
import type { ViewTab } from '../types';

interface HeaderProps {
  activeTab: ViewTab;
  hasShop: boolean;
  unreadCount: number;
  onNavigate: (tab: ViewTab, sectionId?: string) => void;
}

export function Header({ activeTab, hasShop, unreadCount, onNavigate }: HeaderProps) {
  const navLinkClass = (active: boolean) =>
    `relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      active ? 'text-[#FACC15]' : 'text-white/80 hover:text-white'
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 h-14 md:h-16 bg-[#090909]/88 backdrop-blur-md border-b border-white/15">
        <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-xl sm:text-2xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            KurdBarber
          </button>

          {/* Zone 2: 4 single-line Kurdish nav links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="سەرەکی">
            <button
              type="button"
              onClick={() => onNavigate('home', 'shops')}
              className={navLinkClass(activeTab === 'home')}
            >
              سەرتاشخانەکان
              {activeTab === 'home' && (
                <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#FACC15]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('booking')}
              className={navLinkClass(activeTab === 'booking')}
            >
              حجزکردن
              {activeTab === 'booking' && (
                <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#FACC15]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className={navLinkClass(activeTab === 'messages')}
            >
              پەیامەکان{unreadCount > 0 ? ` (${unreadCount})` : ''}
              {activeTab === 'messages' && (
                <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#FACC15]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className={navLinkClass(activeTab === 'studio')}
            >
              {hasShop ? 'سەرتاشخانەم' : 'ببە بە سەرتاش'}
              {activeTab === 'studio' && (
                <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#FACC15]" />
              )}
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="px-4 py-2 bg-[#FACC15] hover:bg-[#FDE047] text-black text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {hasShop ? 'بەڕێوەبردن' : 'تۆمارکردنی دوکان'}
            </button>
          </div>
        </div>
      </header>

      {/* Compact mobile bottom tab bar (112px aggregate sticky <= 15%) */}
      <nav
        aria-label="مۆبایل"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#090909]/95 backdrop-blur-md border-t border-white/15 grid grid-cols-4"
      >
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer min-h-[44px] ${
            activeTab === 'home' ? 'text-[#FACC15]' : 'text-white/75'
          }`}
        >
          <Home className="w-[18px] h-[18px]" />
          <span>سەرەتا</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('booking')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer min-h-[44px] ${
            activeTab === 'booking' ? 'text-[#FACC15]' : 'text-white/75'
          }`}
        >
          <Calendar className="w-[18px] h-[18px]" />
          <span>حجز</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('messages')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer min-h-[44px] ${
            activeTab === 'messages' ? 'text-[#FACC15]' : 'text-white/75'
          }`}
        >
          <MessageSquare className="w-[18px] h-[18px]" />
          <span>پەیام{unreadCount > 0 ? ` (${unreadCount})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('studio')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer min-h-[44px] ${
            activeTab === 'studio' ? 'text-[#FACC15]' : 'text-white/75'
          }`}
        >
          <Store className="w-[18px] h-[18px]" />
          <span>{hasShop ? 'دوکانم' : 'سەرتاش'}</span>
        </button>
      </nav>
    </>
  );
}
