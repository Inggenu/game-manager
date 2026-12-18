import { Router } from 'express' // Маршруты авторизации отдельно от RAWG
import pg from 'pg' // Подключение к PostgreSQL
import { randomBytes, randomUUID, scrypt as scryptCallback, createHash, timingSafeEqual } from 'node:crypto' // Криптографические функции
import { promisify } from 'node:util' // Превращаем scrypt в Promise

const scrypt = promisify(scryptCallback) // Асинхронный алгоритм хеширования
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL }) // Подключение к БД из .env
const SESSION_MS = 7 * 24 * 60 * 60 * 1000 // Сессия действует семь дней
const COOKIE_NAME = 'gm_session' // Название cookie
const production = process.env.NODE_ENV === 'production' // В HTTPS-окружении включается Secure

function cookieOptions() {
  return { httpOnly: true, secure: production, sameSite: 'lax', path: '/', maxAge: SESSION_MS } // JS в браузере не может читать HttpOnly-cookie
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex') // В базе храним хеш токена, не сам токен
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex') // Уникальная соль для каждого пароля
  const key = await scrypt(password, salt, 64) // Вычисляем ключ через scrypt
  return `${salt}:${key.toString('hex')}` // Сохраняем соль вместе с хешем
}

async function verifyPassword(password, saved) {
  if (typeof saved !== 'string') return false
  const [salt, hex] = saved.split(':') // Извлекаем соль и ожидаемый хеш
  if (!salt || !hex || !/^[0-9a-f]{128}$/.test(hex)) return false
  const actual = await scrypt(password, salt, 64) // Вычисляем хеш введённого пароля
  return timingSafeEqual(actual, Buffer.from(hex, 'hex')) // Сравнение без утечки информации о совпавших байтах
}

function getSessionToken(req) {
  const item = (req.headers.cookie ?? '').split(';').map(x => x.trim()).find(x => x.startsWith(`${COOKIE_NAME}=`))
  return item ? item.slice(COOKIE_NAME.length + 1) : null // Получаем токен из cookie
}

async function createSession(userId, res) {
  const token = randomBytes(32).toString('hex') // Криптографически случайный токен
  await pool.query('INSERT INTO gm_sessions(token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [tokenHash(token), userId, new Date(Date.now() + SESSION_MS)])
  res.cookie(COOKIE_NAME, token, cookieOptions()) // Отправляем HttpOnly-cookie браузеру
}

function publicUser(row) {
  return { id: row.id, username: row.username, email: row.email } // Никогда не возвращаем хеш пароля
}

// Создаём таблицы при старте — не удаляем уже существующие записи.
export async function registerAuthRoutes(app) {
  if (!process.env.DATABASE_URL) throw new Error('В .env отсутствует DATABASE_URL')
  await pool.query(`
    CREATE TABLE IF NOT EXISTS gm_users (
      id UUID PRIMARY KEY, username VARCHAR(40) NOT NULL,
      email VARCHAR(254) NOT NULL UNIQUE, password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS gm_sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES gm_users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS gm_sessions_user_idx ON gm_sessions(user_id);
  `)
  const router = Router()

  router.post('/register', async (req, res) => {
    const username = String(req.body?.username ?? '').trim()
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    const password = req.body?.password
    if (username.length < 2 || username.length > 40 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Проверь имя, email и пароль (8–128 символов).' })
    }
    try {
      const user = { id: randomUUID(), username, email }
      const passwordHash = await hashPassword(password)
      await pool.query('INSERT INTO gm_users(id, username, email, password_hash) VALUES ($1, $2, $3, $4)', [user.id, username, email, passwordHash])
      await createSession(user.id, res)
      return res.status(201).json({ user })
    } catch (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'Такой email уже зарегистрирован.' })
      console.error('Registration failed:', error)
      return res.status(500).json({ error: 'Не удалось создать аккаунт.' })
    }
  })

  router.post('/login', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    const password = req.body?.password
    if (!email || typeof password !== 'string' || password.length > 128) return res.status(400).json({ error: 'Введи email и пароль.' })
    try {
      const { rows } = await pool.query('SELECT id, username, email, password_hash FROM gm_users WHERE email = $1', [email])
      if (!rows[0] || !(await verifyPassword(password, rows[0].password_hash))) return res.status(401).json({ error: 'Неверный email или пароль.' })
      await createSession(rows[0].id, res)
      return res.json({ user: publicUser(rows[0]) })
    } catch (error) {
      console.error('Login failed:', error)
      return res.status(500).json({ error: 'Ошибка входа.' })
    }
  })

  router.get('/me', async (req, res) => {
    const token = getSessionToken(req)
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return res.status(401).json({ error: 'Вход не выполнен.' })
    try {
      const { rows } = await pool.query(`
        SELECT u.id, u.username, u.email FROM gm_sessions s
        JOIN gm_users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > NOW()
      `, [tokenHash(token)])
      if (!rows[0]) return res.status(401).json({ error: 'Сессия истекла.' })
      return res.json({ user: publicUser(rows[0]) })
    } catch (error) {
      console.error('Session check failed:', error)
      return res.status(500).json({ error: 'Ошибка проверки сессии.' })
    }
  })

  router.post('/logout', async (req, res) => {
    try {
      const token = getSessionToken(req)
      if (token && /^[a-f0-9]{64}$/.test(token)) await pool.query('DELETE FROM gm_sessions WHERE token_hash = $1', [tokenHash(token)])
      res.clearCookie(COOKIE_NAME, { path: '/', httpOnly: true, secure: production, sameSite: 'lax' }) // Стираем cookie
      return res.json({ ok: true })
    } catch (error) {
      console.error('Logout failed:', error)
      return res.status(500).json({ error: 'Не удалось завершить сессию.' })
    }
  })

  app.use('/api/auth', router) // Подключаем четыре API-метода
}
