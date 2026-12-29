## Bazaltix CRM 1.0.0

Первая стабильная версия для локальной работы небольшой сервисной команды. Для запуска нужны Git и Docker Compose. Домен, внешняя база и Telegram не обязательны.

- Доска заказов, история изменений, карточки клиентов и календарь команды.
- Запись через Telegram, импорт заявок из Bazaltix CMS и личные уведомления.
- Учёт материалов, оплат, возвратов и расходов. Отчёты владельца с выгрузкой в Excel.
- Мастер настройки, роли, смена пароля с отзывом сеансов, русский и английский интерфейсы.
- Резервное копирование PostgreSQL и проверка восстановления в отдельном проекте Docker.

### Установка

```bash
git clone --branch v1.0.0 https://github.com/pvtarget-glitch/Bazaltix-CRM.git
cd Bazaltix-CRM
docker compose up -d --build
```

Откройте http://127.0.0.1:8080 и создайте первую компанию. Регистрация автоматически закроется.

### Обновление с 0.9.1

Схема базы не менялась. Сначала сохраните резервную копию. После обновления проверьте зелёную метку **v1.0.0**. Не используйте `docker compose down -v` для рабочей установки.

[Инструкция, скриншоты и ограничения](https://github.com/pvtarget-glitch/Bazaltix-CRM/blob/v1.0.0/README.md)

### English

The first stable local release includes team scheduling, work orders, customer history, inventory, payments, XLSX reports and optional Telegram and Bazaltix CMS integrations. Back up PostgreSQL before upgrading. No schema changes since 0.9.1. Keep the default installation on loopback.
