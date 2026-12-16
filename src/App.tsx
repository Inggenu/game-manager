
import { useEffect, useState } from 'react'                  // Подключаем React-хуки: useState хранит состояние, useEffect запускает побочные действия.
import { searchRawgGames } from './api/rawg'                 // Импорт функции, которая обращается к нашему Express backend для поиска игр RAWG.
import type { RawgGame } from './types/rawg'                 // Тип ответа RAWG: используется только при проверке TypeScript, не попадает в JavaScript.
import GameCard from './components/GameCard'                 // Подключаем отдельный компонент для отображения одной игровой карточки.
import type { Game, GameStatus } from './types/game'         // Тип Game задаёт структуру игры; GameStatus ограничивает допустимые статусы.
import './App.css'                                           // Подключаем стили, которые задают внешний вид страницы.

function loadGames(): Game[] {                               // Загружаем игры из localStorage при первом создании состояния React.
  try {                                                      // try защищает приложение от повреждённого JSON или недоступного localStorage.
    const saved = localStorage.getItem('game-manager-games') // Читаем сохранённую JSON-строку по постоянному ключу.
    return saved ? JSON.parse(saved) as Game[] : []          // Если сохранение есть, преобразуем JSON в массив; иначе используем пустой массив.
  } catch {                                                  // При ошибке загрузки возвращаем пустую библиотеку, не ломая страницу.
    return []
  }
}

function App() {                                             // Главный React-компонент: объединяет данные, обработчики и JSX интерфейса.
  const [games, setGames] = useState<Game[]>(loadGames)      // Массив игр и функция его изменения; loadGames вызывается при инициализации состояния.
  const [showForm, setShowForm] = useState(false)            // Указывает, открыто ли модальное окно добавления игры.
  const [search, setSearch] = useState('')                   // Текст, введённый в строку поиска по собственной библиотеке.
  const [statusFilter, setStatusFilter] = useState('all')    // Текущий фильтр статуса; all означает отсутствие ограничения.
  const [platformFilter, setPlatformFilter] = useState('all')// Фильтр по платформе пользователя.
  const [sortBy, setSortBy] = useState('newest')             // Порядок сортировки списка: новые, старые или алфавитный.

  const [title, setTitle] = useState('')                     // Название игры в форме добавления; также служит поисковой строкой RAWG.
  const [platform, setPlatform] = useState('PC')             // Выбранная платформа новой игры (изначально PC).
  const [rawgResults, setRawgResults] = useState<RawgGame[]>([]) // Список игр, полученных из RAWG; пока не отображается в интерфейсе.
  const [rawgLoading, setRawgLoading] = useState(false)      // true во время сетевого запроса RAWG, чтобы показать загрузку и отключить кнопку.
  const [rawgError, setRawgError] = useState('')             // Текст последней ошибки поиска в RAWG.
  const [status, setStatus] = useState<GameStatus>('planned')// Статус добавляемой игры; planned соответствует «Хочу пройти».
  const [coverUrl, setCoverUrl] = useState('')               // URL изображения, вводимый вручную в форме.

  useEffect(() => {                                          // useEffect запускается после изменения массива games.
    localStorage.setItem('game-manager-games', JSON.stringify(games)) // Сериализуем игры в JSON и сохраняем в хранилище текущего браузера.
  }, [games])                                                // Массив зависимостей [games] означает: повторить эффект, когда games изменится.

  const totalGames = games.length                            // Счётчик всех добавленных игр.
  const playingGames = games.filter(game => game.status === 'playing').length     // Считаем игры со статусом «Прохожу».
  const completedGames = games.filter(game => game.status === 'completed').length // Считаем игры со статусом «Пройдено».
  const plannedGames = games.filter(game => game.status === 'planned').length     // Считаем игры, запланированные к прохождению.

  const filteredGames = games                                // Создаём список для отображения; исходный games остаётся неизменным.
  .filter(game =>                                            // Первый фильтр выбирает игры, название которых содержит поисковый текст без учёта регистра.
    game.title.toLowerCase().includes(search.trim().toLowerCase())
  )
  .filter(game =>                                            // Второй фильтр оставляет игры выбранного статуса либо все, если all.
    statusFilter === 'all' || game.status === statusFilter
  )
  .filter(game =>                                            // Третий фильтр аналогично ограничивает платформу.
    platformFilter === 'all' || game.platform === platformFilter
  )
  .sort((a, b) => {                                          // Сортируем уже отфильтрованный массив (он создан .filter, поэтому games не изменяется).
    if (sortBy === 'alphabetical') {                         // Алфавитный порядок сортируем через localeCompare с русской локалью.
      return a.title.localeCompare(b.title, 'ru')
    }

    if (sortBy === 'oldest') {                               // Для режима oldest сравниваем ISO-даты по возрастанию.
      return a.addedAt.localeCompare(b.addedAt)
    }

    return b.addedAt.localeCompare(a.addedAt)                // По умолчанию сортируем ISO-даты по убыванию: сначала новые.
  })

  async function handleRawgSearch() {                        // Асинхронный обработчик нажатия «Найти в RAWG».
    const query = title.trim()                               // Убираем лишние пробелы из названия перед отправкой запроса.

    if (query.length < 2) {                                  // Не отправляем запросы короче двух символов.
      setRawgResults([])                                     // Очищаем старые результаты слишком короткого запроса.
      setRawgError('')                                       // Сбрасываем возможную предыдущую ошибку.
      return                                                 // Выходим из функции раньше, не обращаясь к серверу.
    }

    setRawgLoading(true)                                     // Сообщаем React, что началась загрузка.
    setRawgError('')                                         // Удаляем текст старой ошибки перед новым запросом.

    try {                                                    // В try выполняем запрос, который может завершиться ошибкой.
      const game = await searchRawgGames(query)              // Ждём массив результатов из функции searchRawgGames.
      setRawgResults(game)                                   // Записываем массив в состояние; его показ в форме будет следующим этапом разработки.
    } catch (error) {                                        // catch перехватывает ошибку запроса.
      setRawgResults([])                                     // При ошибке очищаем результаты, чтобы не показывать устаревшие данные.
      setRawgError(                                          // Сохраняем сообщение ошибки в состоянии.
        error instanceof Error                               // Проверяем, действительно ли error является объектом Error.
          ? error.message                                    // Для Error используем его message.
          :'Неизвестная ошибка поиска'                       // Для неизвестного типа ошибки подставляем понятный текст.
      )
    } finally {                                              // finally выполняется после успеха и после ошибки.
      setRawgLoading(false)                                  // Обязательно снимаем признак загрузки.
    }
  }

  function addGame(event: React.SubmitEvent<HTMLFormElement>) { // Обработчик отправки формы «Добавить игру».
    event.preventDefault()                                      // Предотвращаем обычную отправку формы и перезагрузку страницы браузером.

    if (!title.trim()) return                                   // Не добавляем игру с пустым названием.

    const newGame: Game = {                                     // Создаём объект игры по интерфейсу Game.
      id: crypto.randomUUID(),                                  // Генерируем уникальный локальный идентификатор карточки.
      title: title.trim(),                                      // Сохраняем название без пробелов по краям.
      platform,                                                 // Берём платформу из состояния формы.
      status,                                                   // Берём статус из состояния формы.
      coverUrl: coverUrl.trim(),                                // Сохраняем ссылку на обложку без внешних пробелов.
      addedAt: new Date().toISOString(),                        // Фиксируем время добавления в ISO-формате для последующей сортировки.
    }

    setGames(current => [newGame, ...current])                  // Добавляем новую игру в начало массива, не изменяя старый массив напрямую.

    setTitle('')                                                // После сохранения очищаем название в форме.
    setPlatform('PC')                                           // Возвращаем платформу по умолчанию.
    setStatus('planned')                                        // Возвращаем статус «Хочу пройти» по умолчанию.
    setCoverUrl('')                                             // Очищаем ручную ссылку на обложку.
    setShowForm(false)                                          // Закрываем окно добавления игры.
  }

  function changeGameStatus(id: string, newStatus: GameStatus) {// Функция принимает ID карточки и новый статус.
    setGames(current =>                                         // Обновляем массив через функциональную форму setGames.
      current.map(game =>                                       // map проходит по всем играм и возвращает новый массив.
        game.id === id ? { ...game, status: newStatus } : game  // У нужной игры заменяем статус, у остальных сохраняем исходный объект.
      )
    )
  }

  function deleteGame(id: string) {                             // Удаляем игру по её ID.
    setGames(current => current.filter(game => game.id !== id)) // filter создаёт массив без удаляемой игры; эффект затем сохраняет его в localStorage.
  }

  return (                                                      // Возвращаем JSX — описание элементов, которые React покажет на странице.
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

              <button
              type='button'
              className="rawg-search-button"
              onClick={handleRawgSearch}
              disabled={rawgLoading || title.trim().length < 2}
              >
                {rawgLoading ? 'Поиск...' : 'Найти в RAWG'}
              </button>

              {rawgError && (
                <p className="rawg-error">{rawgError}</p>
              )}

              {rawgResults.length > 0 && (
                <div className="rawg-results">
                  <h3>Найденные игры</h3>

                  {rawgResults.map(game => (
                    <button
                      key={game.id}
                      type="button"
                      className="rawg-result"
                      onClick={() => {
                        setTitle(game.title)
                        setCoverUrl(game.coverUrl ?? '')
                        setRawgResults([])
                      }}
                    >
                      {game.coverUrl && (
                        <img
                          src={game.coverUrl}
                          alt={`Обложка ${game.title}`}
                        />
                      )}

                      <span>{game.title}</span>
                    </button>
                  ))}
                </div>
              )}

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
