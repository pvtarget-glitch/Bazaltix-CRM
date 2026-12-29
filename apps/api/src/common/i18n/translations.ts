export const translations = {
  ru: {
    // Auth errors
    'auth.invalidCredentials': 'Неверный email или пароль',
    'auth.emailExists': 'Email уже используется',
    'auth.unauthorized': 'Необходима авторизация',
    'auth.tokenExpired': 'Сессия истекла, войдите снова',

    // Validation errors
    'validation.required': 'Поле обязательно для заполнения',
    'validation.email': 'Некорректный email',
    'validation.minLength': 'Минимальная длина: {min} символов',
    'validation.maxLength': 'Максимальная длина: {max} символов',
    'validation.invalidDate': 'Некорректная дата',
    'validation.invalidTime': 'Некорректное время',

    // Slot errors
    'slot.notFound': 'Слот не найден',
    'slot.occupied': 'Это время уже занято',
    'slot.alreadyBooked': 'Слот уже забронирован',
    'slot.pastTime': 'Нельзя создать слот в прошлом',
    'slot.invalidDuration': 'Некорректная длительность слота',

    // Booking errors
    'booking.notFound': 'Запись не найдена',
    'booking.alreadyConfirmed': 'Запись уже подтверждена',
    'booking.alreadyCancelled': 'Запись уже отменена',
    'booking.cannotModify': 'Нельзя изменить эту запись',

    // Service errors
    'service.notFound': 'Услуга не найдена',
    'service.nameExists': 'Услуга с таким названием уже существует',
    'service.inUse': 'Нельзя удалить услугу, которая используется',

    // Schedule errors
    'schedule.invalidTemplate': 'Некорректный шаблон расписания',
    'schedule.overlappingSlots': 'Обнаружены пересекающиеся слоты',

    // Bot errors
    'bot.invalidToken': 'Некорректный токен бота',
    'bot.alreadyRunning': 'Бот уже запущен',
    'bot.notRunning': 'Бот не запущен',
    'bot.connectionFailed': 'Не удалось подключить бота',

    // General errors
    'error.serverError': 'Ошибка сервера',
    'error.notFound': 'Не найдено',
    'error.forbidden': 'Доступ запрещён',
    'error.badRequest': 'Некорректный запрос',
  },

  en: {
    // Auth errors
    'auth.invalidCredentials': 'Invalid email or password',
    'auth.emailExists': 'Email already in use',
    'auth.unauthorized': 'Authorization required',
    'auth.tokenExpired': 'Session expired, please log in again',

    // Validation errors
    'validation.required': 'This field is required',
    'validation.email': 'Invalid email',
    'validation.minLength': 'Minimum length: {min} characters',
    'validation.maxLength': 'Maximum length: {max} characters',
    'validation.invalidDate': 'Invalid date',
    'validation.invalidTime': 'Invalid time',

    // Slot errors
    'slot.notFound': 'Slot not found',
    'slot.occupied': 'This time slot is already occupied',
    'slot.alreadyBooked': 'Slot already booked',
    'slot.pastTime': 'Cannot create slot in the past',
    'slot.invalidDuration': 'Invalid slot duration',

    // Booking errors
    'booking.notFound': 'Booking not found',
    'booking.alreadyConfirmed': 'Booking already confirmed',
    'booking.alreadyCancelled': 'Booking already cancelled',
    'booking.cannotModify': 'Cannot modify this booking',

    // Service errors
    'service.notFound': 'Service not found',
    'service.nameExists': 'Service with this name already exists',
    'service.inUse': 'Cannot delete service that is in use',

    // Schedule errors
    'schedule.invalidTemplate': 'Invalid schedule template',
    'schedule.overlappingSlots': 'Overlapping slots detected',

    // Bot errors
    'bot.invalidToken': 'Invalid bot token',
    'bot.alreadyRunning': 'Bot is already running',
    'bot.notRunning': 'Bot is not running',
    'bot.connectionFailed': 'Failed to connect bot',

    // General errors
    'error.serverError': 'Server error',
    'error.notFound': 'Not found',
    'error.forbidden': 'Access denied',
    'error.badRequest': 'Bad request',
  },
}

export function translate(
  key: string,
  lang: string = 'ru',
  params?: Record<string, string | number>,
): string {
  const locale = lang in translations ? lang : 'ru'
  let message = translations[locale][key] || key

  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      message = message.replace(`{${k}}`, String(v))
    })
  }

  return message
}
