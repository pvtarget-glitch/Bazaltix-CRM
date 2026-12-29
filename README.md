# Bazaltix CRM

Самостоятельная CRM для небольшой команды в сфере услуг. Владелец ведёт заказы и назначает исполнителей, сотрудники работают с общей клиентской базой и личным расписанием. Для ручного приёма заказов Telegram не нужен.

**0.1.0 · предварительная версия для локального тестирования** · [English](#english) · [MIT](LICENSE)

## Быстрый запуск

Нужны Git и Docker с Compose v2. Выполните в терминале

```bash
git clone https://github.com/pvtarget-glitch/Bazaltix-CRM.git
cd Bazaltix-CRM
docker compose up -d --build
docker compose ps
```

Откройте [127.0.0.1:8080/register](http://127.0.0.1:8080/register). Инициализатор один раз генерирует пароль PostgreSQL и два ключа JWT в именованных томах. После успешного завершения контейнер init показывает статус Exited (0). При старте API применяет миграции TypeORM.

1. Зарегистрируйте владельца и укажите название организации. Каждая самостоятельная регистрация создаёт **отдельную компанию**.
2. В разделе **Команда** создайте учётные записи сотрудников. Для входа им нужны назначенные почта и пароль. Отправки приглашений пока нет.
3. В разделе **Заказы** нажмите **Новый заказ**, выберите клиента или укажите его имя, добавьте описание и выберите исполнителя.
4. Меняйте статус на карточке. Владелец управляет всеми заказами компании, сотрудник меняет статус назначенных ему заказов. Клиенты и доска доступны всей команде.
5. Для записи через Telegram настройте услуги, график и свободное время в личном кабинете мастера. Затем подключите его бота в разделе **Telegram-бот**. Для каждого мастера нужен отдельный бот.

Чтобы закрыть регистрацию новых компаний после создания своей, выполните в каталоге проекта

```bash
echo 'ALLOW_REGISTRATION=false' >> .env
docker compose up -d
```

Владелец по-прежнему может добавлять сотрудников. Другие необязательные параметры в .env — CRM_PORT (8080), TZ (Europe/Moscow) и COOKIE_SECURE (false для локального HTTP).

## Обслуживание

```bash
docker compose logs --tail 100 api
curl -fsS http://127.0.0.1:8080/api/health
docker compose down
```

Обычная остановка сохраняет тома. Флаг `-v` удаляет данные и ключи. Для тестов используйте чистую БД. Не подключайте существующую БД BookMe — схема отличается, импорт старых записей пока не реализован.

## Границы первой версии

- Настроена локальная публикация только на 127.0.0.1. Не открывайте тестовый стенд в интернет. Регистрация организаций по умолчанию открыта. Токены подключённых Telegram-ботов хранятся в PostgreSQL, защищайте БД и резервные копии.
- Командные заказы и календарные записи BookMe пока независимы. При отмене календарная запись удаляется и время освобождается. График, услуги и Telegram-бот принадлежат конкретному сотруднику.
- Отключение сотрудника закрывает вход и останавливает его бота. Перед отключением закройте его записи. Переназначение заказов и самостоятельная смена пароля ещё не реализованы.
- Интерфейс поддерживает русский и английский. Часть уведомлений Telegram остаётся на русском. Подключение Bazaltix CMS, склад и финансовый учёт запланированы отдельно.

## Разработка

Монорепозиторий npm workspaces. В apps/api находятся NestJS, TypeORM, grammY и очередь Bull на Redis. В apps/web находятся Vue 3, Pinia, Vite и конфигурация nginx. Node.js 24, PostgreSQL 16, Redis 7.

Используйте только отдельные тестовые экземпляры PostgreSQL и Redis. Тесты создают данные и запускают обработчики приложения. Укажите в окружении DATABASE_URL и REDIS_URL, затем выполните

```bash
export JWT_SECRET="$(openssl rand -hex 32)"
export JWT_REFRESH_SECRET="$(openssl rand -hex 32)"
npm ci
npm run build
CRM_TEST=1 npm test
npm run dev
```

В режиме разработки откройте [localhost:5173](http://localhost:5173). API работает на порту 3000. Интеграционные тесты проверяют права сотрудников, границы организаций, изменение заказа, конкурентное бронирование, повторную запись после отмены и отзыв доступа.

## English

Bazaltix CRM is a self-hosted service desk for small teams, built from BookMe. Run `docker compose up -d --build`, open [registration](http://127.0.0.1:8080/register) and create your organization. Add staff under Team, then assign work from the Orders board. Each self-registration creates a separate organization. To switch the interface language, open Настройки and select English.

This is a local development preview. Use an empty database. Do not expose it publicly. Registration is open by default and Telegram credentials are stored in the database. Manual orders and personal Telegram appointments are separate workflows.
