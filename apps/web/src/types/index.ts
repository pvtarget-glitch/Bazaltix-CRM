// ── Enums (зеркало бэкенда) ──────────────────────────────────

export enum SlotStatus {
  FREE = 'free',
  BOOKED = 'booked',
  BLOCKED = 'blocked',
}

export enum BookingStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  CANCELLED_BY_CLIENT = 'cancelled_by_client',
  CANCELLED_BY_MASTER = 'cancelled_by_master',
  COMPLETED = 'completed',
  NO_SHOW = 'no_show',
}

// ── Entities ──────────────────────────────────────────────────

export interface Master {
  id: string
  name: string
  email: string
  phone?: string
  description?: string
  avatarUrl?: string
  telegramBotUsername?: string
  telegramChatId?: string
  botIsRunning: boolean
  scheduleHorizonDays: number
  language: string
  createdAt: string
}

export interface Service {
  id: string
  name: string
  description?: string
  durationMinutes: number
  price: number
  color?: string
  isActive: boolean
  masterId: string
}

export interface Slot {
  id: string
  startsAt: string
  endsAt: string
  status: SlotStatus
  service?: Service
  booking?: Booking
  note?: string
  masterId: string
}

export interface Client {
  id: string
  telegramId: string
  firstName: string
  lastName?: string
  username?: string
  phone?: string
  notes?: string
  language: string
  createdAt: string
  bookings?: Booking[]
}

export interface Booking {
  id: string
  status: BookingStatus
  client: Client
  clientId: string
  slot: Slot
  slotId: string
  clientNote?: string
  masterNote?: string
  createdAt: string
  updatedAt: string
}

export interface ScheduleTemplate {
  id: string
  dayOfWeek: number  // 0=Mon, 6=Sun
  startTime: string  // "09:00"
  endTime: string    // "18:00"
  slotDurationMinutes: number
  isActive: boolean
}

// ── API Response types ────────────────────────────────────────

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  master: Master
}

export interface StatsResponse {
  pendingCount: number
  confirmedCount: number
  freeSlots: number
}

export interface BotStatus {
  isRunning: boolean
  username?: string
}

// ── UI helper types ───────────────────────────────────────────

export type DayStatus = 'free' | 'partial' | 'full'

export interface ToastOptions {
  type: 'success' | 'error' | 'info' | 'warning'
  message: string
  duration?: number
}
