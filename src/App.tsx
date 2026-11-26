
import { useEffect, useState } from 'react'
import GameCard from './components/GameCard'
import type { Game, GameStatus } from './types/game'
import './App.css'

function loadGames(): Game[] {
  try {
    const saved = localStorage.getItem('game-manager-games')
    return saved ? JSON.parse(saved) as Game[] : []
  } catch {
    return []
  }
}

function App() {
  const [games, setGames] = useState<Game[]>(loadGames)
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [platformFilter, setPlatformFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')

  const [title, setTitle] = useState('')
  const [platform, setPlatform] = useState('PC')
  const [status, setStatus] = useState<GameStatus>('planned')
  const [coverUrl, setCoverUrl] = useState('')

  useEffect(() => {
    localStorage.setItem('game-manager-games', JSON.stringify(games))
  }, [games])

  const totalGames = games.length
  const playingGames = games.filter(game => game.status === 'playing').length
  const completedGames = games.filter(game => game.status === 'completed').length
  const plannedGames = games.filter(game => game.status === 'planned').length

  const filteredGames = games
  .filter(game =>
    game.title.toLowerCase().includes(search.trim().toLowerCase())
  )
  .filter(game =>
    statusFilter === 'all' || game.status === statusFilter
  )
  .filter(game =>
    platformFilter === 'all' || game.platform === platformFilter
  )
  .sort((a, b) => {
    if (sortBy === 'alphabetical') {
      return a.title.localeCompare(b.title, 'ru')
    }

    if (sortBy === 'oldest') {
      return a.addedAt.localeCompare(b.addedAt)
    }

    return b.addedAt.localeCompare(a.addedAt)
  })

  function addGame(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!title.trim()) return

    const newGame: Game = {
      id: crypto.randomUUID(),
      title: title.trim(),
      platform,
      status,
      coverUrl: coverUrl.trim(),
      addedAt: new Date().toISOString(),
    }

    setGames(current => [newGame, ...current])

    setTitle('')
    setPlatform('PC')
    setStatus('planned')
    setCoverUrl('')
    setShowForm(false)
  }

  function changeGameStatus(id: string, newStatus: GameStatus) {
    setGames(current =>
      current.map(game =>
        game.id === id ? { ...game, status: newStatus } : game
      )
    )
  }

  function deleteGame(id: string) {
    setGames(current => current.filter(game => game.id !== id))
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">GAME<span>MANAGER</span></div>

        <nav className="navigation">
          <a href="#home" className="active">Главная</a>
          <a href="#library">Моя библиотека</a>
          <a href="#wishlist">Хочу пройти</a>
          <a href="#statistics">Статистика</a>
          <a href="#import">Импорт игр</a>
        </nav>

        <div className="sidebar-footer">
          <p>Game Manager</p>
          <small>Твой игровой мир в одном месте</small>
        </div>
      </aside>

      <main className="main" id="home">
        <header className="header">
          <div>
            <h1>Моя игровая библиотека</h1>
            <p>Отслеживай игры, сохраняй прогресс и открывай новое.</p>
          </div>
          <button className="profile-button" type="button">
            Мой профиль
          </button>
        </header>

        <section className="stats" id="statistics">
          <div className="stat-card">
            <span>Всего игр</span>
            <strong>{totalGames}</strong>
          </div>
          <div className="stat-card">
            <span>Прохожу</span>
            <strong>{playingGames}</strong>
          </div>
          <div className="stat-card">
            <span>Пройдено</span>
            <strong>{completedGames}</strong>
          </div>
          <div className="stat-card">
            <span>Хочу пройти</span>
            <strong>{plannedGames}</strong>
          </div>
        </section>

        <section className="library" id="library">
          <div className="section-heading">
            <h2>Моя библиотека</h2>
            <button
              className="add-button"
              type="button"
              onClick={() => setShowForm(true)}
            >
              + Добавить игру
            </button>
          </div>
        
            <div className="library-toolbar">
              <input
                type="search"
                placeholder="Поиск по названию игры..."
                value={search}
                onChange={event => setSearch(event.target.value)}
                aria-label="Поиск игр"
              />

              <select
                value={statusFilter}
                onChange={event => setStatusFilter(event.target.value)}
                aria-label="Фильтр по статусу"
              >
                <option value="all">Все статусы</option>
                <option value="playing">Прохожу</option>
                <option value="completed">Пройдено</option>
                <option value="planned">Хочу пройти</option>
              </select>

              <select
                value={platformFilter}
                onChange={event => setPlatformFilter(event.target.value)}
                aria-label="Фильтр по платформе"
              >
                <option value="all">Все платформы</option>
                <option value="PC">PC</option>
                <option value="PlayStation">PlayStation</option>
                <option value="Xbox">Xbox</option>
                <option value="Nintendo Switch">Nintendo Switch</option>
              </select>

              <select
                value={sortBy}
                onChange={event => setSortBy(event.target.value)}
                aria-label="Сортировка игр"
              >
                <option value="newest">Сначала новые</option>
                <option value="oldest">Сначала старые</option>
                <option value="alphabetical">По алфавиту</option>
              </select>
            </div>

            {games.length === 0 ? (
            <div className="empty-library">
              <h3>В библиотеке пока нет игр</h3>
              <p>
                Добавь свою первую игру или импортируй
                библиотеку из Steam.
              </p>
            </div>
          ) : filteredGames.length === 0 ? (
            <div className="empty-library">
              <h3>Игры не найдены</h3>
              <p>Попробуй изменить поисковый запрос или фильтры.</p>
            </div>
          ) : (
            <div className="games-grid">
              {filteredGames.map(game => (
                <GameCard
                  key={game.id}
                  game={game}
                  onStatusChange={changeGameStatus}
                  onDelete={deleteGame}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-game-title"
            onClick={event => event.stopPropagation()}
          >
            <div className="modal-heading">
              <h2 id="add-game-title">Добавить игру</h2>
              <button
                type="button"
                className="close-button"
                onClick={() => setShowForm(false)}
              >
              </button>
            </div>

            <form className="game-form" onSubmit={addGame}>
              <label>
                Название игры
                <input
                  required
                  value={title}
                  onChange={event => setTitle(event.target.value)}
                  placeholder="Например, Cyberpunk 2077"
                />
              </label>

              <label>
                Платформа
                <select
                  value={platform}
                  onChange={event => setPlatform(event.target.value)}
                >
                  <option value="PC">PC</option>
                  <option value="PlayStation">PlayStation</option>
                  <option value="Xbox">Xbox</option>
                  <option value="Nintendo Switch">Nintendo Switch</option>
                </select>
              </label>

              <label>
                Статус
                <select
                  value={status}
                  onChange={event =>
                    setStatus(event.target.value as GameStatus)
                  }
                >
                  <option value="planned">Хочу пройти</option>
                  <option value="playing">Прохожу</option>
                  <option value="completed">Пройдено</option>
                </select>
              </label>

              <label>
                Ссылка на обложку (необязательно)
                <input
                  type="url"
                  value={coverUrl}
                  onChange={event => setCoverUrl(event.target.value)}
                  placeholder="https://..."
                />
              </label>

              <button className="add-button" type="submit">
                Сохранить игру
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
