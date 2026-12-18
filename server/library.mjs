import { Router } from 'express' // Отдельный модуль данных пользователя
import pg from 'pg' // Драйвер PostgreSQL
import { createHash } from 'node:crypto' // Хеш токена авторизации

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL }) // Подключение к существующей БД
const router = Router() // Маршруты /api/library, /api/profile, /api/steam

// По cookie находим именно текущего пользователя, а не доверяем ID из браузера.
async function requireUser(req, res, next) {
  try {
    const token = (req.headers.cookie ?? '').split(';').map(x => x.trim()).find(x => x.startsWith('gm_session='))?.slice(11)
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return res.status(401).json({ error: 'Сначала войди в аккаунт.' })
    const hash = createHash('sha256').update(token).digest('hex')
    const result = await pool.query(`SELECT u.id, u.username, u.email FROM gm_sessions s
      JOIN gm_users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > NOW()`, [hash])
    if (!result.rows[0]) return res.status(401).json({ error: 'Сессия истекла.' })
    req.gmUser = result.rows[0] // Проверенный пользователь для следующих обработчиков
    next()
  } catch (error) {
    console.error('Library authentication:', error)
    res.status(500).json({ error: 'Ошибка проверки сессии.' })
  }
}

// Нормализуем игровую запись: сервер не принимает произвольные огромные объекты.
function sanitizeGame(game) {
  if (!game || typeof game !== 'object' || Array.isArray(game)) return null
  if (typeof game.id !== 'string' || game.id.length > 100) return null
  if (typeof game.title !== 'string' || !game.title.trim() || game.title.length > 200) return null
  const status = ['playing', 'completed', 'planned'].includes(game.status) ? game.status : 'planned'
  const number = (value, max) => Number.isFinite(value) && value >= 0 && value <= max ? value : undefined
  return {
    id: game.id, title: game.title.trim(), status,
    platform: typeof game.platform === 'string' ? game.platform.slice(0, 60) : 'PC',
    coverUrl: typeof game.coverUrl === 'string' ? game.coverUrl.slice(0, 600) : '',
    addedAt: typeof game.addedAt === 'string' && !Number.isNaN(Date.parse(game.addedAt)) ? game.addedAt : new Date().toISOString(),
    rawgId: number(game.rawgId, 2147483647), rawgRating: number(game.rawgRating, 5),
    genres: Array.isArray(game.genres) ? game.genres.filter(x => typeof x === 'string').slice(0, 12).map(x => x.slice(0, 80)) : undefined,
    released: typeof game.released === 'string' ? game.released.slice(0, 40) : null,
    userRating: number(game.userRating, 5), playtime: number(game.playtime, 100000),
    notes: typeof game.notes === 'string' ? game.notes.slice(0, 1000) : '',
    steamAppId: number(game.steamAppId, 2147483647),
  }
}

function normalizeLibrary(items) {
  if (!Array.isArray(items) || items.length > 5000) return null // Защита от чрезмерного JSON
  const games = items.map(sanitizeGame)
  if (games.some(x => x === null)) return null
  if (new Set(games.map(x => x.id)).size !== games.length) return null
  return games
}

async function getGames(userId) {
  const { rows } = await pool.query('SELECT games FROM gm_libraries WHERE user_id = $1', [userId])
  return Array.isArray(rows[0]?.games) ? rows[0].games : []
}
async function writeGames(userId, games) {
  await pool.query(`INSERT INTO gm_libraries(user_id, games, updated_at) VALUES ($1, $2::jsonb, NOW())
    ON CONFLICT (user_id) DO UPDATE SET games = EXCLUDED.games, updated_at = NOW()`, [userId, JSON.stringify(games)])
}

// Инициализируем таблицы один раз при старте, не трогая существующие gm_users и gm_sessions.
export async function registerLibraryRoutes(app) {
  await pool.query(`CREATE TABLE IF NOT EXISTS gm_libraries (
    user_id UUID PRIMARY KEY REFERENCES gm_users(id) ON DELETE CASCADE,
    games JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`)
  await pool.query(`CREATE TABLE IF NOT EXISTS gm_user_profiles (
    user_id UUID PRIMARY KEY REFERENCES gm_users(id) ON DELETE CASCADE,
    steam_id VARCHAR(17), bio VARCHAR(500) NOT NULL DEFAULT ''
  )`)

  router.use(requireUser) // Все маршруты доступны только после входа

  router.get('/library', async (req, res) => {
    try { return res.json({ games: await getGames(req.gmUser.id) }) }
    catch (error) { console.error(error); return res.status(500).json({ error: 'Не удалось загрузить библиотеку.' }) }
  })

  router.put('/library', async (req, res) => {
    const games = normalizeLibrary(req.body?.games)
    if (!games) return res.status(400).json({ error: 'Некорректный формат библиотеки.' })
    try { await writeGames(req.gmUser.id, games); return res.json({ ok: true, count: games.length }) }
    catch (error) { console.error(error); return res.status(500).json({ error: 'Не удалось сохранить библиотеку.' }) }
  })

  router.get('/profile', async (req, res) => {
    try {
      const { rows } = await pool.query('SELECT steam_id, bio FROM gm_user_profiles WHERE user_id = $1', [req.gmUser.id])
      return res.json({ user: req.gmUser, steamId: rows[0]?.steam_id ?? '', bio: rows[0]?.bio ?? '' })
    } catch (error) { console.error(error); return res.status(500).json({ error: 'Не удалось получить профиль.' }) }
  })

  router.patch('/profile', async (req, res) => {
    const username = String(req.body?.username ?? '').trim()
    const steamId = String(req.body?.steamId ?? '').trim()
    const bio = String(req.body?.bio ?? '').trim()
    if (username.length < 2 || username.length > 40 || (steamId !== '' && !/^7656119\d{10}$/.test(steamId)) || bio.length > 500)
      return res.status(400).json({ error: 'Проверь никнейм (2–40), SteamID64 и описание (до 500 символов).' })
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const { rows } = await client.query('UPDATE gm_users SET username=$1 WHERE id=$2 RETURNING id, username, email', [username, req.gmUser.id])
      await client.query(`INSERT INTO gm_user_profiles(user_id, steam_id, bio) VALUES ($1, $2, $3)
        ON CONFLICT(user_id) DO UPDATE SET steam_id=EXCLUDED.steam_id, bio=EXCLUDED.bio`, [req.gmUser.id, steamId || null, bio])
      await client.query('COMMIT')
      return res.json({ user: rows[0], steamId, bio })
    } catch (error) {
      await client.query('ROLLBACK'); console.error(error)
      return res.status(500).json({ error: 'Не удалось обновить профиль.' })
    } finally { client.release() }
  })

  router.get('/steam/preview', async (req, res) => {
    if (!process.env.STEAM_API_KEY) return res.status(503).json({ error: 'Для импорта добавь STEAM_API_KEY в .env.' })
    const raw = String(req.query.steamid ?? '').trim()
    const steamId = raw.match(/(?:\/profiles\/)?(7656119\d{10})(?:\/|$)/)?.[1]
    if (!steamId) return res.status(400).json({ error: 'Укажи SteamID64 или ссылку вида steamcommunity.com/profiles/7656...' })
    try {
      const url = new URL('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/')
      url.searchParams.set('key', process.env.STEAM_API_KEY)
      url.searchParams.set('steamid', steamId)
      url.searchParams.set('include_appinfo', 'true')
      url.searchParams.set('include_played_free_games', 'true')
      url.searchParams.set('format', 'json')
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
      if (!response.ok) return res.status(502).json({ error: `Steam API: HTTP ${response.status}` })
      const data = await response.json()
      const owned = data.response?.games
      if (!Array.isArray(owned)) return res.status(422).json({ error: 'Steam не вернул библиотеку. Проверь настройки приватности «Детали игр» и ключ API.' })
      const games = owned.map(item => ({
        steamAppId: item.appid, title: item.name ?? `Steam App ${item.appid}`,
        playtime: Math.round((item.playtime_forever ?? 0) / 60 * 10) / 10,
        coverUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${item.appid}/header.jpg`,
      })).filter(x => Number.isSafeInteger(x.steamAppId) && x.steamAppId > 0)
      return res.json({ steamId, games })
    } catch (error) { console.error('Steam preview:', error); return res.status(502).json({ error: 'Не удалось получить игры Steam.' }) }
  })

  router.post('/steam/import', async (req, res) => {
    const selected = req.body?.games
    if (!Array.isArray(selected) || selected.length > 5000) return res.status(400).json({ error: 'Некорректный список игр.' })
    const ids = selected.map(Number)
    if (ids.some(x => !Number.isSafeInteger(x) || x <= 0) || new Set(ids).size !== ids.length)
      return res.status(400).json({ error: 'Повторяющиеся или некорректные AppID.' })
    // Важно: каталог обновляется лишь из Steam API. Нельзя доверять названиям из браузера.
    // Получаем актуальный список по SteamID, сохранённому в профиле пользователя.
    try {
      const { rows } = await pool.query('SELECT steam_id FROM gm_user_profiles WHERE user_id=$1', [req.gmUser.id])
      const steamId = rows[0]?.steam_id
      if (!steamId) return res.status(400).json({ error: 'Сначала сохрани SteamID64 в профиле.' })
      if (!process.env.STEAM_API_KEY) return res.status(503).json({ error: 'STEAM_API_KEY не задан.' })
      const url = new URL('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/')
      url.searchParams.set('key', process.env.STEAM_API_KEY)
      url.searchParams.set('steamid', steamId)
      url.searchParams.set('include_appinfo', 'true')
      url.searchParams.set('include_played_free_games', 'true')
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
      if (!response.ok) return res.status(502).json({ error: 'Steam API недоступен.' })
      const data = await response.json()
      const owned = new Map((data.response?.games ?? []).map(item => [item.appid, item]))
      const selectedGames = ids.map(id => owned.get(id))
      if (selectedGames.some(item => !item)) return res.status(400).json({ error: 'В списке есть игры, отсутствующие в Steam-профиле.' })
      const existing = await getGames(req.gmUser.id)
      const appIds = new Set(existing.map(game => game.steamAppId))
      const names = new Set(existing.map(game => game.title.toLocaleLowerCase().trim()))
      const added = []
      for (const item of selectedGames) {
        if (appIds.has(item.appid) || names.has((item.name ?? '').toLocaleLowerCase().trim())) continue
        added.push({ id: `steam-${item.appid}`, title: item.name ?? `Steam App ${item.appid}`, platform: 'PC', status: 'planned',
          coverUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${item.appid}/header.jpg`, addedAt: new Date().toISOString(),
          playtime: Math.round((item.playtime_forever ?? 0) / 60 * 10) / 10, steamAppId: item.appid })
        appIds.add(item.appid)
      }
      const games = [...added, ...existing]
      if (games.length > 5000) return res.status(413).json({ error: 'Библиотека превышает допустимый размер.' })
      await writeGames(req.gmUser.id, games)
      return res.json({ added: added.length, skipped: ids.length - added.length, games })
    } catch (error) { console.error('Steam import:', error); return res.status(500).json({ error: 'Ошибка импорта Steam.' }) }
  })

  app.use('/api', router) // Регистрируем маршруты без изменения RAWG и auth
}
