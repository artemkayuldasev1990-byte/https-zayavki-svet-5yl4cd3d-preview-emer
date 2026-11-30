...
| Метод | Эндпоинт | Описание | Авторизация |
|-------|----------|----------|-------------|
| POST | `/api/requests` | Создать заявку (публично) | ❌ |
| GET | `/api/requests` | Список с фильтрами/пагинацией | ✅ Admin |
| GET | `/api/requests?id=UUID` | Получить одну заявку | ✅ Admin |
| PATCH | `/api/requests?id=UUID` | Обновить статус/комментарий | ✅ Admin |
| DELETE | `/api/requests?id=UUID` | Удалить заявку | ✅ Admin |
...
