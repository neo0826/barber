/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { X } from 'lucide-react';
import { db } from './lib/firebase';
import type { BarberShop, ViewTab } from './types';
import { AuthProvider, useAuth } from './components/AuthContext';
import { BookingView } from './components/BookingView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { KurdishFlagBg } from './components/KurdishFlagBg';
import { MessagesView } from './components/MessagesView';
import { StudioView } from './components/StudioView';

function AppShell() {
  const { myShop, authError, clearAuthError } = useAuth();
  const [activeTab, setActiveTab] = useState<ViewTab>('home');
  const [shops, setShops] = useState<BarberShop[]>([]);
  const [loadingShops, setLoadingShops] = useState(true);

  const [preselectedShopId, setPreselectedShopId] = useState<string | undefined>(undefined);
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | undefined>(undefined);
  const [messageShopId, setMessageShopId] = useState<string | null>(null);
  const [messageConvId, setMessageConvId] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Live public directory of real registered active barber shops
  useEffect(() => {
    setLoadingShops(true);
    const q = query(collection(db, 'barberShops'), where('active', '==', true), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as BarberShop);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setShops(list);
        setLoadingShops(false);
      },
      (error) => {
        console.error('Error loading barberShops:', error);
        setLoadingShops(false);
      }
    );
    return unsubscribe;
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleNavigate = useCallback((tab: ViewTab, sectionId?: string) => {
    setActiveTab(tab);
    if (sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleBookShop = useCallback((shopOwnerId: string, serviceId?: string) => {
    setPreselectedShopId(shopOwnerId);
    setPreselectedServiceId(serviceId);
    setActiveTab('booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleMessageShop = useCallback((shopOwnerId: string) => {
    setMessageConvId(null);
    setMessageShopId(shopOwnerId);
    setActiveTab('messages');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenConversation = useCallback((conversationId: string) => {
    setMessageShopId(null);
    setMessageConvId(conversationId);
    setActiveTab('messages');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <div className="min-h-screen text-white flex flex-col relative" dir="rtl">
      <KurdishFlagBg />

      <Header
        activeTab={activeTab}
        hasShop={Boolean(myShop)}
        unreadCount={unreadCount}
        onNavigate={handleNavigate}
      />

      {authError && (
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8 pt-4">
          <div className="flex items-center justify-between gap-4 bg-[#2B1111] border border-[#7F1D1D] px-4 py-3 text-xs text-[#FCA5A5]">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-white hover:text-[#FACC15] cursor-pointer"
              aria-label="داخستن"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 w-full">
        {activeTab === 'home' && (
          <HomeView
            shops={shops}
            loadingShops={loadingShops}
            onBookShop={handleBookShop}
            onMessageShop={handleMessageShop}
            onNavigate={handleNavigate}
          />
        )}
        {activeTab === 'booking' && (
          <BookingView
            shops={shops}
            initialShopOwnerId={preselectedShopId}
            initialServiceId={preselectedServiceId}
            onMessageShop={handleMessageShop}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}
        {activeTab === 'messages' && (
          <MessagesView
            shops={shops}
            initialShopOwnerId={messageShopId}
            initialConversationId={messageConvId}
            onBookShop={handleBookShop}
            onConversationsUnreadChange={setUnreadCount}
            onNotify={notify}
          />
        )}
        {activeTab === 'studio' && (
          <StudioView
            onOpenConversation={handleOpenConversation}
            onNotify={notify}
          />
        )}
      </main>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-5 z-50 max-w-sm bg-black border border-[#FACC15] px-4 py-3 shadow-lg flex items-center gap-3"
        >
          <span className="text-xs text-white leading-relaxed">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-white/70 hover:text-[#FACC15] cursor-pointer shrink-0"
            aria-label="داخستن"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
