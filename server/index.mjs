import { registerAuthRoutes } from './auth.mjs' // Подключаем регистрацию, вход и сессии
import { registerLibraryRoutes } from './library.mjs' // Подключаем API библиотеки
import express from 'express'  // Express создаёт HTTP-сервер с маршрутизатором.
import cors from 'cors'  // CORS разрешает React-сайту с другого порта обращаться к серверу.
import 'dotenv/config'  // Загружаем настройки из .env в process.env при старте сервера.

const app = express() // Создаём экземпляр приложения Express.
const PORT = Number(process.env.PORT) || 3001 // Берём порт из окружения либо 3001.

// Разрешаем запросы только от локального frontend Vite.
app.use(cors({
  origin: [
    'http://localhost:5173', // Vite через имя localhost.
    'http://127.0.0.1:5173', // Vite через IP loopback.
  ],
   credentials: true, // Разрешаем передачу сессионных cookies
}))
app.use(express.json({ limit: '5mb' })) // Разбираем JSON из форм регистрации и входа

// Регистрируем маршруты для аутентификации.
registerAuthRoutes(app)

// Проверка работоспособности сервера без обращения к RAWG.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' }) // Отправляем JSON, подтверждающий работу backend.
})

// Поиск игр, который принимает строку через параметр ?search=...
app.get('/api/games/search', async (req, res) => {
  const search = String(req.query.search ?? '').trim() // Читаем параметр, убираем пробелы.

  // Ограничиваем длину поисковой строки, чтобы отсеять бессмысленные запросы.
  if (search.length < 2 || search.length > 100) {
    return res.status(400).json({ error: 'Введите от 2 до 100 символов' })
  }

  // API-ключ хранится только на сервере. Отсутствие ключа — ошибка конфигурации.
  if (!process.env.RAWG_API_KEY) {
    return res.status(500).json({ error: 'RAWG API Key не настроен' })
  }

  try {
    const url = new URL('https://api.rawg.io/api/games')  // URL умеет безопасно собирать параметры запроса.
    url.searchParams.set('key', process.env.RAWG_API_KEY) // Ключ доступа для RAWG.
    url.searchParams.set('search', search) // Текст пользовательского поиска.
    url.searchParams.set('page_size', '10') // Не более десяти результатов в ответе.

    const response = await fetch(url, { signal: AbortSignal.timeout(30000), })  // Выполняем запрос RAWG; через 30 секунд прерываем ожидание.

    // Если RAWG вернул неуспешный статус, отдаём frontend ошибку 502.
    if (!response.ok) {
      return res.status(502).json({ error: `RAWG вернул HTTP ${response.status}` })
    }

    const data = await response.json() // Декодируем JSON, полученный от RAWG.

    // Приводим RAWG-объекты к компактному внутреннему формату приложения.
    const games = (data.results ?? []).map(game => ({
      id: game.id, // ID игры в RAWG.
      title: game.name, // Название из поля name.
      coverUrl: game.background_image, // URL изображения (может быть null).
      released: game.released, // Дата выхода.
      rating: game.rating, // Рейтинг RAWG.
      genres: (game.genres ?? []).map(genre => genre.name), // Названия жанров.
    }))

    res.json(games) // Возвращаем нормализованный массив React-приложению.
  } catch (error) {
    console.error('RAWG request failed:', error) // Записываем техническую ошибку в серверный лог.
    res.status(502).json({ error: 'Не удалось получить список игр' }) // Сообщаем об ошибке клиенту.
  }
})

await registerAuthRoutes(app) // Создаём таблицы пользователей и подключаем API авторизации
await registerLibraryRoutes(app) // Создаём таблицы и подключаем маршруты библиотеки
// Слушаем только локальный адрес; сервер доступен на компьютере разработчика.
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Game Manager API: http://127.0.0.1:${PORT}`)
})
