# Структура проекта ZAYAVKI_SVET

```
ZAYAVKI_SVET/
├── index.html                 # Публичный сайт (форма заявок)
├── admin.html                 # Админ-панель
├── styles.css                 # Все стили
├── script.js                  # Логика публичного сайта
├── admin.js                   # Логика админ-панели
├── wrangler.toml              # Конфиг Cloudflare Pages
├── package.json               # Зависимости (wrangler)
├── .env.example               # Шаблон переменных окружения
├── .gitignore                 # Игнорируемые файлы
├── README.md                  # Документация
├── DEPLOY.md                  # Инструкция по деплою
├── PROJECT_STRUCTURE.md       # Этот файл
├── supabase/
│   └── schema.sql             # Схема БД + RLS + индексы
├── functions/
│   ├── _middleware.js         # JWT-аутентификация
│   └── api/
│       ├── auth.js            # Логин / верификация / логаут
│       └── requests.js        # CRUD заявок + email через Resend
└── assets/                    # (пусто — картинки с CDN)
```

## Как получить все файлы на Android (без компьютера)

### Способ 1: GitHub через браузер (самый простой)
1. Зайдите на **github.com** в браузере телефона → войдите в аккаунт
2. Нажмите **«+» → New repository** → имя `ZAYAVKI_SVET` → Public → **Create repository**
3. На странице репозитория: **uploading an existing file** → перетащите **всю папку `ZAYAVKI_SVET`** (или выберите все файлы внутри)
4. Нажмите **Commit changes**
5. Готово — проект в GitHub. Далее: Cloudflare Pages → Connect to Git → выберите репозиторий

### Способ 2: GitHub Desktop (если есть доступ к ПК)
```bash
git clone https://github.com/ВАШ_ЛОГИН/ZAYAVKI_SVET.git
cd ZAYAVKI_SVET
# работайте с файлами, затем:
git add . && git commit -m "update" && git push
```

## Переменные окружения (заполните в Cloudflare Pages → Settings → Environment variables)

| Переменная | Пример / где взять |
|------------|-------------------|
| `SUPABASE_URL` | `https://xxx.supabase.co` (Dashboard → Settings → API) |
| `SUPABASE_ANON_KEY` | `eyJ...` (Dashboard → Settings → API) |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJ...` (Dashboard → Settings → API, **secret**) |
| `RESEND_API_KEY` | `re_...` (resend.com → API Keys) |
| `JWT_SECRET` | `openssl rand -base64 32` (любая длинная строка) |
| `ADMIN_PASSWORD` | Придумайте надёжный пароль |
| `ADMIN_URL` | `https://zayavki-svet.pages.dev` (ваш домен после деплоя) |

## Публикация на Cloudflare Pages (бесплатно, 1 раз)

1. **Supabase**: создайте проект → SQL Editor → выполните `supabase/schema.sql`
2. **Resend**: зарегистрируйтесь → API Keys → создайте ключ → добавьте домен (или используйте `onrender.com` для теста)
3. **GitHub**: залейте папку `ZAYAVKI_SVET` (см. способ 1)
4. **Cloudflare Pages**: 
   - Create project → Connect to Git → выберите репозиторий
   - Build command: *(оставьте пустым)*
   - Output directory: `.` (точка)
   - Environment variables: добавьте все из таблицы выше
   - **Save and Deploy**

## Проверка после деплоя
- `https://ваш-домен.pages.dev/` — публичная форма
- `https://ваш-домен.pages.dev/admin.html` — админка (логин: `yuldasheff.artem@yandex.ru`, пароль из `ADMIN_PASSWORD`)

---

**Итог:** 14 файлов + 3 папки. Всё готово к работе. Залейте на GitHub через браузер телефона — дальше Cloudflare сам соберёт и развернёт.
