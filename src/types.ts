import type { Timestamp } from 'firebase/firestore';

export type ViewTab = 'home' | 'booking' | 'messages' | 'studio';

export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export type CurrencyCode = 'IQD' | 'USD';

export interface ShopService {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
}

export interface BarberShop {
  ownerId: string;
  shopName: string;
  barberName: string;
  city: string;
  address: string;
  hours: string;
  bio: string;
  currency: CurrencyCode;
  services: ShopService[];
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  photoURL?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Booking {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  shopOwnerId: string;
  shopName: string;
  barberName: string;
  city: string;
  address: string;
  serviceId: string;
  serviceName: string;
  price: number;
  currency: CurrencyCode;
  durationMinutes: number;
  date: string;
  time: string;
  slotId: string;
  note: string;
  status: BookingStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Conversation {
  id: string;
  clientId: string;
  clientName: string;
  shopOwnerId: string;
  shopName: string;
  barberName: string;
  lastMessage: string;
  lastSenderId: string;
  lastMessageAt: Timestamp;
  clientUnread: number;
  barberUnread: number;
  createdAt: Timestamp;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'barber';
  text: string;
  createdAt: Timestamp;
}
