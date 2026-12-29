export const botMessages = {
  ru: {
    // Main menu & buttons
    'menu.welcome': '👋 Привет, {name}!\n\nЯ бот для записи к {master}.',
    'menu.services': '📋 Наши услуги:',
    'menu.today': '📅 Сегодня: {date}',
    'menu.selectAction': 'Выберите действие:',
    'menu.book': '📅 Записаться',
    'menu.myBookings': '📋 Мои записи',
    'menu.help': '❓ Помощь',
    'menu.settings': '⚙️ Настройки',
    'menu.back': '↩️ Главное меню',
    'menu.language': '🌐 Язык / Language',
    'button.back': '← Назад',
    'button.changeTime': '← Изменить',
    'button.otherDate': '← Другая дата',
    'button.confirm': '✅ Подтвердить запись',
    'button.cancel': '❌ Отменить',

    // Language settings
    'language.select': '🌐 Выберите язык / Select language:',
    'language.changed': '✅ Язык изменён',

    // Booking flow - date & time
    'booking.selectDate': '📅 Выберите дату:',
    'booking.availableDates': 'Доступны ближайшие свободные дни',
    'booking.noDates': '📅 К сожалению, свободных дат пока нет.\nОбратитесь к мастеру напрямую.',
    'booking.selectTime': '🕐 Выберите удобное время:',
    'booking.noSlots': 'На {date} свободных слотов нет. Выберите другую дату.',

    // Booking flow - services
    'booking.selectService': '✨ Выберите услугу:',
    'booking.noServices': '❌ К сожалению, у мастера пока нет доступных услуг.\nОбратитесь к мастеру напрямую.',
    'booking.priceChanged': 'было {oldPrice}₽ до {date}',

    // Booking flow - confirmation
    'booking.confirmTitle': '📋 Подтверждение записи',
    'booking.master': '👤 Мастер: {name}',
    'booking.date': '📅 Дата: {date}',
    'booking.time': '🕐 Время: {time}',
    'booking.service': '✨ Услуга: {name} — {price}₽',
    'booking.priceChangeNote': '💡 Цена изменилась с {date} (было {oldPrice}₽)',
    'booking.confirmQuestion': 'Всё верно?',
    'booking.creating': '⏳ Создаём запись...',

    // Booking flow - success & errors
    'booking.success': '🎉 Запись создана!',
    'booking.successDetails': '📅 {date} в {time}\n⏳ Ожидает подтверждения мастера.\n\nВы получите уведомление, как только мастер подтвердит запись.',
    'booking.error': '❌ Не удалось создать запись: {error}\n\nПопробуйте выбрать другое время.',
    'booking.serviceNotFound': '❌ Услуга не найдена. Попробуйте выбрать снова.',

    // My bookings
    'myBookings.title': '📋 Ваши записи:',
    'myBookings.empty': '📋 У вас нет активных записей.\n\nЗапишитесь через кнопку «Записаться»!',
    'myBookings.item': '{status} {date} в {time}',
    'myBookings.withService': ' — {service}',
    'myBookings.status.pending': '⏳',
    'myBookings.status.confirmed': '✅',
    'myBookings.cancelButton': '❌ Отменить {date} {time}',
    'myBookings.cancelSuccess': '✅ Запись отменена.\n\nЕсли захотите перезаписаться — нажмите «Записаться».',
    'myBookings.cancelError': '❌ Ошибка: {error}',

    // Help
    'help.title': 'ℹ️ Помощь',
    'help.bookInfo': '📅 Записаться — выберите удобную дату и время',
    'help.bookingsInfo': '📋 Мои записи — посмотреть активные записи',
    'help.footer': 'По всем вопросам обращайтесь напрямую к мастеру.',

    // Notifications
    'notification.bookingConfirmed': '✅ <b>Запись подтверждена!</b>\n\n{details}\n\nЖдём вас!',
    'notification.bookingCancelled': '❌ <b>Запись отменена</b>\n\nЗапись на {date} в {time} была отменена {by}.\n{reason}\n\nВы можете записаться на другое время.',
    'notification.cancelledByYou': 'вами',
    'notification.cancelledByMaster': 'мастером',
    'notification.cancelReason': 'Причина: {reason}',

    // Errors
    'error.general': '❌ Произошла ошибка. Попробуйте позже.',
    'error.unauthorized': '❌ Доступ запрещён',
    'error.bookingNotFound': '❌ Запись не найдена',
    'error.slotOccupied': '❌ Это время уже занято. Выберите другое.',
    'error.invalidDate': '❌ Некорректная дата',
  },

  en: {
    // Main menu & buttons
    'menu.welcome': '👋 Hello, {name}!\n\nI am a booking bot for {master}.',
    'menu.services': '📋 Our services:',
    'menu.today': '📅 Today: {date}',
    'menu.selectAction': 'Choose an action:',
    'menu.book': '📅 Book Appointment',
    'menu.myBookings': '📋 My Bookings',
    'menu.help': '❓ Help',
    'menu.settings': '⚙️ Settings',
    'menu.back': '↩️ Main Menu',
    'menu.language': '🌐 Language / Язык',
    'button.back': '← Back',
    'button.changeTime': '← Change',
    'button.otherDate': '← Other Date',
    'button.confirm': '✅ Confirm Booking',
    'button.cancel': '❌ Cancel',

    // Language settings
    'language.select': '🌐 Select language / Выберите язык:',
    'language.changed': '✅ Language changed',

    // Booking flow - date & time
    'booking.selectDate': '📅 Select a date:',
    'booking.availableDates': 'Available nearest free days',
    'booking.noDates': '📅 Unfortunately, no free dates yet.\nContact the master directly.',
    'booking.selectTime': '🕐 Select a convenient time:',
    'booking.noSlots': 'No available slots on {date}. Choose another date.',

    // Booking flow - services
    'booking.selectService': '✨ Select a service:',
    'booking.noServices': '❌ Unfortunately, the master has no available services yet.\nContact the master directly.',
    'booking.priceChanged': 'was {oldPrice}₽ until {date}',

    // Booking flow - confirmation
    'booking.confirmTitle': '📋 Booking Confirmation',
    'booking.master': '👤 Master: {name}',
    'booking.date': '📅 Date: {date}',
    'booking.time': '🕐 Time: {time}',
    'booking.service': '✨ Service: {name} — {price}₽',
    'booking.priceChangeNote': '💡 Price changed since {date} (was {oldPrice}₽)',
    'booking.confirmQuestion': 'Is everything correct?',
    'booking.creating': '⏳ Creating booking...',

    // Booking flow - success & errors
    'booking.success': '🎉 Booking created!',
    'booking.successDetails': '📅 {date} at {time}\n⏳ Pending master confirmation.\n\nYou will receive a notification once the master confirms your booking.',
    'booking.error': '❌ Failed to create booking: {error}\n\nPlease try selecting another time.',
    'booking.serviceNotFound': '❌ Service not found. Please try selecting again.',

    // My bookings
    'myBookings.title': '📋 Your bookings:',
    'myBookings.empty': '📋 You have no active bookings.\n\nBook via the «Book Appointment» button!',
    'myBookings.item': '{status} {date} at {time}',
    'myBookings.withService': ' — {service}',
    'myBookings.status.pending': '⏳',
    'myBookings.status.confirmed': '✅',
    'myBookings.cancelButton': '❌ Cancel {date} {time}',
    'myBookings.cancelSuccess': '✅ Booking cancelled.\n\nIf you want to reschedule — press «Book Appointment».',
    'myBookings.cancelError': '❌ Error: {error}',

    // Help
    'help.title': 'ℹ️ Help',
    'help.bookInfo': '📅 Book Appointment — choose a convenient date and time',
    'help.bookingsInfo': '📋 My Bookings — view active bookings',
    'help.footer': 'For any questions, contact the master directly.',

    // Notifications
    'notification.bookingConfirmed': '✅ <b>Booking confirmed!</b>\n\n{details}\n\nSee you!',
    'notification.bookingCancelled': '❌ <b>Booking cancelled</b>\n\nBooking for {date} at {time} was cancelled {by}.\n{reason}\n\nYou can book another time.',
    'notification.cancelledByYou': 'by you',
    'notification.cancelledByMaster': 'by master',
    'notification.cancelReason': 'Reason: {reason}',

    // Errors
    'error.general': '❌ An error occurred. Please try again later.',
    'error.unauthorized': '❌ Access denied',
    'error.bookingNotFound': '❌ Booking not found',
    'error.slotOccupied': '❌ This time is already taken. Please choose another.',
    'error.invalidDate': '❌ Invalid date',
  },
}

export function t(
  key: string,
  lang: string = 'ru',
  params?: Record<string, string | number>,
): string {
  const locale = lang in botMessages ? lang : 'ru'
  let message = botMessages[locale][key] || key

  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      message = message.replaceAll(`{${k}}`, String(v))
    })
  }

  return message
}

// Helper to get date locale for date-fns
import { enUS, ru } from 'date-fns/locale'

export function getDateLocale(lang: string) {
  return lang === 'en' ? enUS : ru
}
