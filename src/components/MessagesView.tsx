import { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ArrowRight, Calendar, LogIn, MessageSquare, Plus, Send, Store } from 'lucide-react';
import {
  buildConversationId,
  formatTimestampTime,
  QUICK_MESSAGE_PROMPTS,
  sanitizeText,
  VALIDATION_LIMITS,
} from '../lib/catalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { BarberShop, ChatMessage, Conversation } from '../types';
import { useAuth } from './AuthContext';

interface MessagesViewProps {
  shops: BarberShop[];
  initialShopOwnerId?: string | null;
  initialConversationId?: string | null;
  onBookShop: (shopOwnerId: string) => void;
  onConversationsUnreadChange: (count: number) => void;
  onNotify: (message: string) => void;
}

export function MessagesView({
  shops,
  initialShopOwnerId,
  initialConversationId,
  onBookShop,
  onConversationsUnreadChange,
  onNotify,
}: MessagesViewProps) {
  const { user, authReady, isAdmin, signingIn, signInWithGoogle } = useAuth();
  const [clientThreads, setClientThreads] = useState<Conversation[]>([]);
  const [shopThreads, setShopThreads] = useState<Conversation[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);

  const [draftShopOwnerId, setDraftShopOwnerId] = useState<string | null>(initialShopOwnerId || null);
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConversationId || null);
  const [showNewPicker, setShowNewPicker] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(
    Boolean(initialShopOwnerId || initialConversationId)
  );

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const uid = user?.uid;

  useEffect(() => {
    if (initialConversationId) {
      setActiveConvId(initialConversationId);
      setDraftShopOwnerId(null);
      setMobileShowChat(true);
    } else if (initialShopOwnerId) {
      setDraftShopOwnerId(initialShopOwnerId);
      if (uid) {
        setActiveConvId(buildConversationId(uid, initialShopOwnerId));
      }
      setMobileShowChat(true);
    }
  }, [initialShopOwnerId, initialConversationId, uid]);

  // Listen to threads where user is the client
  useEffect(() => {
    if (!authReady || !uid) {
      setClientThreads([]);
      return;
    }
    setLoadingThreads(true);
    const q = query(collection(db, 'conversations'), where('clientId', '==', uid), limit(30));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setClientThreads(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Conversation, 'id'>),
          }))
        );
        setLoadingThreads(false);
      },
      (error) => {
        setLoadingThreads(false);
        handleFirestoreError(error, OperationType.LIST, 'conversations');
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  // Listen to threads where user is the barber shop owner (or all for admin)
  useEffect(() => {
    if (!authReady || !uid) {
      setShopThreads([]);
      return;
    }
    const q = isAdmin
      ? query(collection(db, 'conversations'), limit(40))
      : query(collection(db, 'conversations'), where('shopOwnerId', '==', uid), limit(40));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setShopThreads(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Conversation, 'id'>),
          }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'conversations');
      }
    );
    return unsubscribe;
  }, [authReady, uid, isAdmin]);

  // Merge and sort threads cleanly
  const conversations = useMemo(() => {
    const map = new Map<string, Conversation>();
    for (const c of clientThreads) map.set(c.id, c);
    for (const c of shopThreads) map.set(c.id, c);
    return Array.from(map.values()).sort((a, b) => {
      const ta = a.lastMessageAt?.toMillis?.() ?? 0;
      const tb = b.lastMessageAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
  }, [clientThreads, shopThreads]);

  useEffect(() => {
    if (!uid) {
      onConversationsUnreadChange(0);
      return;
    }
    const unread = conversations.reduce((sum, conv) => {
      if (conv.clientId === uid) return sum + (conv.clientUnread || 0);
      return sum + (conv.barberUnread || 0);
    }, 0);
    onConversationsUnreadChange(unread);
  }, [conversations, uid, onConversationsUnreadChange]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  useEffect(() => {
    if (!activeConvId && !draftShopOwnerId && conversations.length > 0) {
      setActiveConvId(conversations[0].id);
    }
  }, [activeConvId, draftShopOwnerId, conversations]);

  useEffect(() => {
    if (!authReady || !uid || !activeConversation) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }
    setLoadingMessages(true);
    const path = `conversations/${activeConversation.id}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatMessage, 'id'>),
          }))
        );
        setLoadingMessages(false);
      },
      (error) => {
        setLoadingMessages(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, uid, activeConversation]);

  // Mark thread read on open
  useEffect(() => {
    if (!uid || !activeConversation) return;
    if (activeConversation.clientId === uid && activeConversation.clientUnread > 0) {
      void updateDoc(doc(db, 'conversations', activeConversation.id), {
        clientUnread: 0,
      }).catch(() => {});
    } else if (
      (activeConversation.shopOwnerId === uid || isAdmin) &&
      activeConversation.clientId !== uid &&
      activeConversation.barberUnread > 0
    ) {
      void updateDoc(doc(db, 'conversations', activeConversation.id), {
        barberUnread: 0,
      }).catch(() => {});
    }
  }, [uid, isAdmin, activeConversation]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const targetShop = useMemo(() => {
    const ownerId = activeConversation?.shopOwnerId || draftShopOwnerId;
    if (!ownerId) return null;
    return shops.find((s) => s.ownerId === ownerId) || null;
  }, [activeConversation, draftShopOwnerId, shops]);

  const handleSelectShopToStart = (ownerId: string) => {
    setShowNewPicker(false);
    setDraftShopOwnerId(ownerId);
    if (uid) {
      setActiveConvId(buildConversationId(uid, ownerId));
    }
    setMobileShowChat(true);
    setSendError(null);
  };

  const handleSend = async () => {
    setSendError(null);
    if (!user || !user.emailVerified) {
      setSendError('تکایە بە گووگڵ بچۆ ژوورەوە.');
      return;
    }
    const cleanText = sanitizeText(draft, VALIDATION_LIMITS.MESSAGE_MAX);
    if (!cleanText) return;

    const ownerId = activeConversation?.shopOwnerId || draftShopOwnerId;
    if (!ownerId) return;

    const resolvedShopName = activeConversation?.shopName || targetShop?.shopName || 'سەرتاشخانە';
    const resolvedBarberName = activeConversation?.barberName || targetShop?.barberName || 'سەرتاش';
    const targetConvId = activeConversation?.id || buildConversationId(user.uid, ownerId);
    const isExisting = Boolean(activeConversation);
    const isClientSide = !isExisting || activeConversation!.clientId === user.uid;
    const senderRole: 'client' | 'barber' = isClientSide ? 'client' : 'barber';
    const senderName = sanitizeText(
      senderRole === 'barber'
        ? resolvedBarberName
        : user.displayName || user.email?.split('@')[0] || 'کڕیار',
      VALIDATION_LIMITS.NAME_MAX
    );
    const preview = sanitizeText(cleanText, VALIDATION_LIMITS.LAST_MESSAGE_MAX);

    setSending(true);
    try {
      const batch = writeBatch(db);
      const convRef = doc(db, 'conversations', targetConvId);
      const msgRef = doc(collection(db, `conversations/${targetConvId}/messages`));

      if (!isExisting) {
        batch.set(convRef, {
          clientId: user.uid,
          clientName: sanitizeText(
            user.displayName || user.email?.split('@')[0] || 'کڕیار',
            VALIDATION_LIMITS.NAME_MAX
          ),
          shopOwnerId: ownerId,
          shopName: sanitizeText(resolvedShopName, VALIDATION_LIMITS.NAME_MAX),
          barberName: sanitizeText(resolvedBarberName, VALIDATION_LIMITS.NAME_MAX),
          lastMessage: preview,
          lastSenderId: user.uid,
          lastMessageAt: serverTimestamp(),
          clientUnread: 0,
          barberUnread: 1,
          createdAt: serverTimestamp(),
        });
      } else {
        batch.update(convRef, {
          lastMessage: preview,
          lastSenderId: user.uid,
          lastMessageAt: serverTimestamp(),
          clientUnread: senderRole === 'barber' ? increment(1) : 0,
          barberUnread: senderRole === 'client' ? increment(1) : 0,
        });
      }

      batch.set(msgRef, {
        conversationId: targetConvId,
        senderId: user.uid,
        senderName,
        senderRole,
        text: cleanText,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setDraft('');
      setActiveConvId(targetConvId);
      if (!isExisting) {
        onNotify(`پەیامەکەت نێردرا بۆ ${resolvedShopName}.`);
      }
    } catch (error) {
      setSendError('نەتوانرا پەیامەکە بنێردرێت. تکایە دووبارە هەوڵ بدەرەوە.');
      handleFirestoreError(error, OperationType.WRITE, `conversations/${targetConvId}`);
    } finally {
      setSending(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-20">
        <div className="bg-black/85 backdrop-blur-md border border-white/20 p-10 text-center space-y-6">
          <div className="w-12 h-12 mx-auto border border-[#FACC15] bg-[#121210] flex items-center justify-center text-[#FACC15]">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold text-white">پەیامی ڕاستەوخۆ</h1>
            <p className="text-sm text-[#C4C4BC] max-w-md mx-auto leading-relaxed">
              بە گووگڵ بچۆ ژوورەوە بۆ ئەوەی ڕاستەوخۆ پەیام لەگەڵ سەرتاشەکان و کڕیارەکانت بگۆڕیتەوە.
            </p>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#FACC15] hover:bg-[#FDE047] text-black text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            <LogIn className="w-4 h-4" />
            <span>{signingIn ? 'چاوەڕوان بە...' : 'چوونە ژوورەوە بە گووگڵ'}</span>
          </button>
        </div>
      </div>
    );
  }

  const headerTitle = activeConversation
    ? activeConversation.clientId === uid
      ? activeConversation.shopName
      : `${activeConversation.clientName} · ${activeConversation.shopName}`
    : targetShop?.shopName || '';

  const headerSubtitle = activeConversation
    ? activeConversation.clientId === uid
      ? `سەرتاش: ${activeConversation.barberName}`
      : 'پەیامی کڕیار'
    : targetShop
    ? `سەرتاش: ${targetShop.barberName} · ${targetShop.city}`
    : '';

  const hasActivePane = Boolean(activeConversation || targetShop);

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-6 pb-20 md:pb-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-white/20 bg-black/88 backdrop-blur-md h-[calc(100vh-170px)] md:h-[calc(100vh-130px)] min-h-[520px] overflow-hidden">
        {/* Threads Sidebar */}
        <aside
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-l border-white/15 flex flex-col min-h-0 ${
            mobileShowChat ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-5 border-b border-white/15 flex items-center justify-between gap-3 shrink-0">
            <div>
              <h1 className="text-xl font-bold text-white">پەیامەکان</h1>
              <p className="text-xs text-[#C4C4BC]">گفتوگۆی ڕاستەوخۆ</p>
            </div>
            {shops.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNewPicker((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-white/25 hover:border-[#FACC15] text-xs font-bold text-white hover:text-[#FACC15] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>نوێ</span>
              </button>
            )}
          </div>

          {showNewPicker && (
            <div className="p-3 bg-[#121210] border-b border-white/15 space-y-1.5 shrink-0 max-h-60 overflow-y-auto">
              <div className="text-[11px] text-[#FACC15] px-2 pb-1 font-bold">
                گفتوگۆ لەگەڵ دوکانێک دەست پێبکە
              </div>
              {shops.map((shop) => (
                <button
                  key={shop.ownerId}
                  type="button"
                  onClick={() => handleSelectShopToStart(shop.ownerId)}
                  className="w-full flex items-center gap-3 p-2.5 hover:bg-white/5 transition-colors text-right cursor-pointer"
                >
                  <div className="w-8 h-8 border border-[#FACC15]/50 bg-black flex items-center justify-center text-[#FACC15] shrink-0">
                    <Store className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{shop.shopName}</div>
                    <div className="text-xs text-[#C4C4BC] truncate">
                      {shop.barberName} · {shop.city}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-white/10">
            {loadingThreads ? (
              <div className="p-5 text-sm text-[#C4C4BC]">بارکردنی گفتوگۆکان...</div>
            ) : conversations.length === 0 ? (
              <div className="p-6 space-y-3">
                <p className="text-sm text-[#C4C4BC] leading-relaxed">
                  هێشتا هیچ پەیامێکت نییە. دوکانێک هەڵبژێرە بۆ ناردنی یەکەم پەیام.
                </p>
                {shops.slice(0, 4).map((shop) => (
                  <button
                    key={shop.ownerId}
                    type="button"
                    onClick={() => handleSelectShopToStart(shop.ownerId)}
                    className="w-full p-3 border border-white/15 hover:border-[#FACC15] bg-[#121210] text-right transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-bold text-white truncate">{shop.shopName}</div>
                    <div className="text-xs text-[#C4C4BC] truncate">
                      {shop.barberName} · {shop.city}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.id === activeConvId;
                const actingAsClient = conv.clientId === uid;
                const title = actingAsClient ? conv.shopName : conv.clientName;
                const subtitle = actingAsClient ? conv.barberName : `کڕیار · ${conv.shopName}`;
                const unread = actingAsClient ? conv.clientUnread : conv.barberUnread;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setActiveConvId(conv.id);
                      setDraftShopOwnerId(null);
                      setMobileShowChat(true);
                      setSendError(null);
                    }}
                    className={`w-full p-4 flex items-start gap-3 text-right transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#1B1B18]' : 'hover:bg-white/5'
                    }`}
                  >
                    <div className="w-10 h-10 border border-[#FACC15]/50 bg-[#121210] flex items-center justify-center text-[#FACC15] font-bold shrink-0">
                      {title.slice(0, 1)}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white truncate">{title}</span>
                        <span className="font-mono tabular-nums text-[11px] text-[#C4C4BC] shrink-0">
                          {formatTimestampTime(conv.lastMessageAt)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#FACC15] truncate">{subtitle}</div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-[#C4C4BC] truncate">{conv.lastMessage}</p>
                        {unread > 0 && (
                          <span className="font-mono tabular-nums text-[11px] font-bold text-[#FACC15] shrink-0">
                            {unread} نوێ
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Chat Pane */}
        <section
          className={`lg:col-span-8 flex flex-col min-h-0 bg-[#0D0D0B]/90 ${
            mobileShowChat ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {hasActivePane ? (
            <>
              <div className="p-4 sm:p-5 bg-black border-b border-white/15 flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center text-white hover:text-[#FACC15] cursor-pointer"
                    aria-label="گەڕانەوە"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>
                  <div className="w-10 h-10 border border-[#FACC15]/60 bg-[#121210] flex items-center justify-center text-[#FACC15] shrink-0">
                    <Store className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-bold text-white truncate">
                      {headerTitle}
                    </div>
                    <div className="text-xs text-[#C4C4BC] truncate">{headerSubtitle}</div>
                  </div>
                </div>

                {(!activeConversation || activeConversation.clientId === uid) &&
                  (activeConversation?.shopOwnerId || draftShopOwnerId) && (
                    <button
                      type="button"
                      onClick={() =>
                        onBookShop(activeConversation?.shopOwnerId || draftShopOwnerId!)
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#FACC15] text-[#FACC15] hover:bg-[#FACC15] hover:text-black text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>حجزکردن</span>
                    </button>
                  )}
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {loadingMessages ? (
                  <div className="text-sm text-[#C4C4BC]">بارکردنی پەیامەکان...</div>
                ) : messages.length === 0 ? (
                  <div className="py-10 max-w-md space-y-4">
                    <h2 className="text-xl font-bold text-white">
                      گفتوگۆ لەگەڵ {headerTitle} دەست پێبکە
                    </h2>
                    <p className="text-sm text-[#C4C4BC] leading-relaxed">
                      دەتوانیت پرسیار لە کاتی بەتاڵ، نرخ، شێوازی قژبڕین یان ناونیشان بکەیت.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2">
                      {QUICK_MESSAGE_PROMPTS.map((promptText) => (
                        <button
                          key={promptText}
                          type="button"
                          onClick={() => setDraft(promptText)}
                          className="px-3 py-2 border border-white/20 bg-[#121210] hover:border-[#FACC15] text-xs text-white transition-colors cursor-pointer text-right"
                        >
                          {promptText}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-start' : 'items-end'}`}
                      >
                        <div className="text-[11px] text-[#C4C4BC] mb-1 px-1 flex items-center gap-1.5">
                          <span>{isMine ? 'تۆ' : msg.senderName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatTimestampTime(msg.createdAt)}
                          </span>
                        </div>
                        <div
                          className={`max-w-[82%] sm:max-w-[70%] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words border ${
                            isMine
                              ? 'bg-[#FACC15] border-[#FACC15] text-black font-medium'
                              : 'bg-[#121210] border-white/20 text-white'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              <div className="p-4 bg-black border-t border-white/15 space-y-2 shrink-0">
                {sendError && <p className="text-xs text-[#FCA5A5]">{sendError}</p>}
                <div className="flex items-end gap-3">
                  <textarea
                    rows={1}
                    maxLength={VALIDATION_LIMITS.MESSAGE_MAX}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder="پەیامەکەت لێرە بنووسە..."
                    className="flex-1 bg-[#121210] border border-white/20 px-4 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#FACC15] outline-none resize-none max-h-32 min-h-[44px]"
                  />
                  <button
                    type="button"
                    disabled={sending || !draft.trim()}
                    onClick={() => void handleSend()}
                    className="h-[44px] px-5 bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-40 disabled:cursor-not-allowed text-black text-sm font-bold transition-colors inline-flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">ناردن</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <MessageSquare className="w-7 h-7 text-[#FACC15]" />
              <h2 className="text-xl font-bold text-white">گفتوگۆیەک هەڵبژێرە</h2>
              <p className="text-sm text-[#C4C4BC] max-w-sm">
                گفتوگۆیەک هەڵبژێرە یان لە سەرتاشخانەکان پەنجە بنێ بە پەیام بۆ دەستپێکردنی چاتی نوێ.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
