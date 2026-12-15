import express from 'express'
import cors from 'cors'
import 'dotenv/config'

const app = express()
const PORT = Number(process.env.PORT) || 3001

app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ],
}))

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' })
})

app.get('/api/games/search', async (req, res) => {
  const search = String(req.query.search ?? '').trim()

  if (search.length < 2 || search.length > 100) {
    return res.status(400).json({
      error: 'Введите от 2 до 100 символов',
    })
  }

  if (!process.env.RAWG_API_KEY) {
    return res.status(500).json({
      error: 'RAWG API Key не настроен',
    })
  }

  try {
    const url = new URL('https://api.rawg.io/api/games')

    url.searchParams.set('key', process.env.RAWG_API_KEY)
    url.searchParams.set('search', search)
    url.searchParams.set('page_size', '10')

    const response = await fetch(url, {
      signal: AbortSignal.timeout(10000),
    })

    if (!response.ok) {
      return res.status(502).json({
        error: `RAWG вернул HTTP ${response.status}`,
      })
    }

    const data = await response.json()

    const games = (data.results ?? []).map(game => ({
      id: game.id,
      title: game.name,
      coverUrl: game.background_image,
      released: game.released,
      rating: game.rating,
      genres: (game.genres ?? []).map(genre => genre.name),
    }))

    res.json(games)
  } catch (error) {
    console.error('RAWG request failed:', error)

    res.status(502).json({
      error: 'Не удалось получить список игр',
    })
  }
})

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Game Manager API: http://127.0.0.1:${PORT}`)
})
