
// Подключаем React-хуки: useState хранит состояние, useEffect запускает побочные действия.
import { useEffect, useState } from 'react'
import { searchRawgGames } from './api/rawg'  // Импорт функции, которая обращается к нашему Express backend для поиска игр RAWG.
import type { RawgGame } from './types/rawg'  // Тип ответа RAWG: используется только при проверке TypeScript, не попадает в JavaScript.
import GameCard from './components/GameCard'  // Подключаем отдельный компонент для отображения одной игровой карточки.
import EditGameModal from './components/EditGameModel' // Окно редактирования игры
import type { Game, GameStatus } from './types/game'  // Тип Game задаёт структуру игры; GameStatus ограничивает допустимые статусы.
import './App.css'  // Подключаем стили, которые задают внешний вид страницы.

// Загружаем игры из localStorage при первом создании состояния React.
function loadGames(): Game[] {
  // try защищает приложение от повреждённого JSON или недоступного localStorage.
  try {
    const saved = localStorage.getItem('game-manager-games')  // Читаем сохранённую JSON-строку по постоянному ключу.
    return saved ? JSON.parse(saved) as Game[] : []  // Если сохранение есть, преобразуем JSON в массив; иначе используем пустой массив.
  // При ошибке загрузки возвращаем пустую библиотеку, не ломая страницу.
  } catch {
    return []
  }
}

// Главный React-компонент: объединяет данные, обработчики и JSX интерфейса.
function App() {
  const [games, setGames] = useState<Game[]>(loadGames)  // Массив игр и функция его изменения; loadGames вызывается при инициализации состояния.
  const [showForm, setShowForm] = useState(false)  // Указывает, открыто ли модальное окно добавления игры.
  const [editingGame, setEditingGame] = useState<Game | null>(null) // Игра открытая для редактироования
  const [search, setSearch] = useState('')  // Текст, введённый в строку поиска по собственной библиотеке.
  const [statusFilter, setStatusFilter] = useState('all')  // Текущий фильтр статуса; all означает отсутствие ограничения.
  const [platformFilter, setPlatformFilter] = useState('all')  // Фильтр по платформе пользователя.
  const [sortBy, setSortBy] = useState('newest')  // Порядок сортировки списка: новые, старые или алфавитный.

  const [title, setTitle] = useState('')  // Название игры в форме добавления; также служит поисковой строкой RAWG.
  const [platform, setPlatform] = useState('PC')  // Выбранная платформа новой игры (изначально PC).
  const [rawgResults, setRawgResults] = useState<RawgGame[]>([])  // Список результатов RAWG; отображаем ниже кнопки поиска.
  const [rawgLoading, setRawgLoading] = useState(false)  // true во время сетевого запроса RAWG, чтобы показать загрузку и отключить кнопку.
  const [rawgError, setRawgError] = useState('')  // Текст последней ошибки поиска в RAWG.
  const [status, setStatus] = useState<GameStatus>('planned')  // Статус добавляемой игры; planned соответствует «Хочу пройти».
  const [coverUrl, setCoverUrl] = useState('')  // URL обложки, введённый вручную либо выбранный из каталога RAWG.
  const [selectedRawgGame, setSelectedRawgGame] = useState<RawgGame | null>(null) // Выбранная игра из RAWG или null, если игра не выбрана

  // useEffect запускается после изменения массива games.
  useEffect(() => {
    // Сериализуем игры в JSON и сохраняем в хранилище текущего браузера.
    localStorage.setItem('game-manager-games', JSON.stringify(games))
  // Массив зависимостей [games] означает: повторить эффект, когда games изменится.
  }, [games])

  const totalGames = games.length  // Счётчик всех добавленных игр.
  const playingGames = games.filter(game => game.status === 'playing').length  // Считаем игры со статусом «Прохожу».
  const completedGames = games.filter(game => game.status === 'completed').length  // Считаем игры со статусом «Пройдено».
  const plannedGames = games.filter(game => game.status === 'planned').length  // Считаем игры, запланированные к прохождению.

  // Создаём список для отображения; исходный games остаётся неизменным.
  const filteredGames = games
  // Первый фильтр выбирает игры, название которых содержит поисковый текст без учёта регистра.
  .filter(game =>
    game.title.toLowerCase().includes(search.trim().toLowerCase())
  )
  // Второй фильтр оставляет игры выбранного статуса либо все, если all.
  .filter(game =>
    statusFilter === 'all' || game.status === statusFilter
  )
  // Третий фильтр аналогично ограничивает платформу.
  .filter(game =>
    platformFilter === 'all' || game.platform === platformFilter
  )
  // Сортируем уже отфильтрованный массив (он создан .filter, поэтому games не изменяется).
  .sort((a, b) => {
    // Алфавитный порядок сортируем через localeCompare с русской локалью.
    if (sortBy === 'alphabetical') {
      return a.title.localeCompare(b.title, 'ru')
    }

    // Для режима oldest сравниваем ISO-даты по возрастанию.
    if (sortBy === 'oldest') {
      return a.addedAt.localeCompare(b.addedAt)
    }

    // По умолчанию сортируем ISO-даты по убыванию: сначала новые.
    return b.addedAt.localeCompare(a.addedAt)
  })

  // Асинхронный обработчик нажатия «Найти в RAWG».
  async function handleRawgSearch() {
    const query = title.trim()  // Убираем лишние пробелы из названия перед отправкой запроса.

    // Не отправляем запросы короче двух символов.
    if (query.length < 2) {
      setRawgResults([])  // Очищаем старые результаты слишком короткого запроса.
      setRawgError('')  // Сбрасываем возможную предыдущую ошибку.
      // Выходим из функции раньше, не обращаясь к серверу.
      return
    }

    setRawgLoading(true)  // Сообщаем React, что началась загрузка.
    setRawgError('')  // Удаляем текст старой ошибки перед новым запросом.

    // В try выполняем запрос, который может завершиться ошибкой.
    try {
      const foundGames = await searchRawgGames(query)  // Ждём массив результатов из функции searchRawgGames.
      setRawgResults(foundGames)  // Сохраняем результаты, чтобы показать их в окне добавления игры.
    // catch перехватывает ошибку запроса.
    } catch (error) {
      setRawgResults([])  // При ошибке очищаем результаты, чтобы не показывать устаревшие данные.
      // Сохраняем сообщение ошибки в состоянии.
      setRawgError(
        // Проверяем, действительно ли error является объектом Error.
        error instanceof Error
          // Для Error используем его message.
          ? error.message
          // Для неизвестного типа ошибки подставляем понятный текст.
          :'Неизвестная ошибка поиска'
      )
    // finally выполняется после успеха и после ошибки.
    } finally {
      setRawgLoading(false)  // Обязательно снимаем признак загрузки.
    }
  }

  // Обработчик отправки формы «Добавить игру».
  function addGame(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()  // Предотвращаем обычную отправку формы и перезагрузку страницы браузером.
    setSelectedRawgGame(null) // Сбрасываем выбранную игру после сохранения
    setRawgResults([]) // Очищаем результат поиска

    // Не добавляем игру с пустым названием.
    if (!title.trim()) return

    // Создаём объект игры по интерфейсу Game.
    const newGame: Game = {
      id: crypto.randomUUID(), // Генерируем уникальный локальный идентификатор карточки.
      title: title.trim(), // Сохраняем название без пробелов по краям.
      platform, // Берём платформу из состояния формы.
      status, // Берём статус из состояния формы.
      coverUrl: coverUrl.trim(), // Сохраняем ссылку на обложку без внешних пробелов.
      addedAt: new Date().toISOString(), // Фиксируем время добавления в ISO-формате для последующей сортировки.
      rawgId: selectedRawgGame?.id, // Идентификатор игры в RAWG
      rawgRating: selectedRawgGame?.rating, // Оценка игры RAWG
      genres: selectedRawgGame?.genres, // Список жанров
      released: selectedRawgGame?.released, // Дата выхода 
    }

    setGames(current => [newGame, ...current])  // Добавляем новую игру в начало массива, не изменяя старый массив напрямую.

    setTitle('')  // После сохранения очищаем название в форме.
    setPlatform('PC')  // Возвращаем платформу по умолчанию.
    setStatus('planned')  // Возвращаем статус «Хочу пройти» по умолчанию.
    setCoverUrl('')  // Очищаем ручную ссылку на обложку.
    setShowForm(false)  // Закрываем окно добавления игры.
  }

  // Функция принимает ID карточки и новый статус.
  function changeGameStatus(id: string, newStatus: GameStatus) {
    // Обновляем массив через функциональную форму setGames.
    setGames(current =>
      // map проходит по всем играм и возвращает новый массив.
      current.map(game =>
        // У нужной игры заменяем статус, у остальных сохраняем исходный объект.
        game.id === id ? { ...game, status: newStatus } : game
      )
    )
  }

  /**
   * Обновляет данные существующей игры.
   * Принимает идентификатор игры и объекта с изменёнными полями.
   * Неизменённые свойиства игры сохраняются.
   */
  function updateGame(id: string, updates: Partial<Game>) { 
    setGames(current => // Получаем актуальный массив игры
      current.map(game => // Перебираем все игры
        game.id === id // Проверяем индификатор
         ? {...game, ...updates } // Обновляем нужну. игры 
         :game // остальное оставляем без изменений
      )
    )
  }

  // Удаляем игру по её ID.
  function deleteGame(id: string) {
    // filter создаёт массив без удаляемой игры; эффект затем сохраняет его в localStorage.
    setGames(current => current.filter(game => game.id !== id))
  }

  // Возвращаем JSX — описание элементов, которые React покажет на странице.
  return (
    <div className="app">
      {/* Левая боковая панель с логотипом и навигацией. */}
      <aside className="sidebar">
        {/* Название проекта; span окрашивает вторую часть логотипа отдельно. */}
        <div className="logo">GAME<span>MANAGER</span></div>

        {/* Список ссылок для перехода к разделам страницы. */}
        <nav className="navigation">
          {/* Ссылка на начало страницы; class active пока задан статически. */}
          <a href="#home" className="active">Главная</a>
          {/* Якорь прокрутки к разделу библиотеки. */}
          <a href="#library">Моя библиотека</a>
          {/* Ссылка на #wishlist; отдельный раздел с таким id пока не создан. */}
          <a href="#wishlist">Хочу пройти</a>
          {/* Ссылка на блок статистики. */}
          <a href="#statistics">Статистика</a>
          {/* Ссылка на #import; отдельного блока импорта пока нет. */}
          <a href="#import">Импорт игр</a>
        </nav>

        {/* Текст внизу боковой панели. */}
        <div className="sidebar-footer">
          <p>Game Manager</p>
          <small>Твой игровой мир в одном месте</small>
        </div>
      </aside>

      {/* Основная область содержимого страницы. */}
      <main className="main" id="home">
        {/* Шапка с названием страницы и кнопкой профиля. */}
        <header className="header">
          <div>
            <h1>Моя игровая библиотека</h1>
            <p>Отслеживай игры, сохраняй прогресс и открывай новое.</p>
          </div>
          {/* Кнопка профиля пока визуальная: обработчик нажатия не добавлен. */}
          <button className="profile-button" type="button">
            Мой профиль
          </button>
        </header>

        {/* Блок с автоматическими счётчиками игр. */}
        <section className="stats" id="statistics">
          {/* Карточка общего числа игр. */}
          <div className="stat-card">
            <span>Всего игр</span>
            <strong>{totalGames}</strong>
          </div>
          {/* Карточка числа игр в процессе. */}
          <div className="stat-card">
            <span>Прохожу</span>
            <strong>{playingGames}</strong>
          </div>
          {/* Карточка числа завершённых игр. */}
          <div className="stat-card">
            <span>Пройдено</span>
            <strong>{completedGames}</strong>
          </div>
          {/* Карточка числа запланированных игр. */}
          <div className="stat-card">
            <span>Хочу пройти</span>
            <strong>{plannedGames}</strong>
          </div>
        </section>

        {/* Основная секция личной библиотеки. */}
        <section className="library" id="library">
          {/* Заголовок секции и кнопка открытия формы. */}
          <div className="section-heading">
            <h2>Моя библиотека</h2>
            {/* Кнопка добавления: клик переводит showForm в true. */}
            <button
              className="add-button"
              type="button"
              onClick={() => setShowForm(true)}
            >
              + Добавить игру
            </button>
          </div>
        
            {/* Панель поиска, фильтров и сортировки библиотеки. */}
            <div className="library-toolbar">
              {/* Поле ввода для поиска по названиям; значение синхронизируется с состоянием search. */}
              <input
                type="search"
                placeholder="Поиск по названию игры..."
                value={search}
                onChange={event => {
                  setSearch(event.target.value) //Обновляем введённое название
                  setSelectedRawgGame(null) // Сбрасываем ранее выьранную игру
                }}
                aria-label="Поиск игр"
              />

              {/* Выпадающий список статусов: выбор изменяет statusFilter. */}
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

              {/* Выпадающий список платформ: выбор изменяет platformFilter. */}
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

              {/* Выпадающий список сортировки: выбор изменяет sortBy. */}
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

            {/* Условный рендеринг: пустая библиотека, отсутствие совпадений или сетка игр. */}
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
              {/* map создаёт по одному компоненту GameCard на каждую подходящую игру. */}
              {filteredGames.map(game => (
                <GameCard
                  key={game.id}
                  game={game}
                  onStatusChange={changeGameStatus}
                  onDelete={deleteGame}
                  onEdit={setEditingGame}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Показываем окно редактирования, если пользователь выбрал игру */}
      {editingGame && (
        <EditGameModal
          game={editingGame} // Передаём выбранную игру
          onSave={updateGame} // Передаём функцию сохранения изменений
          onClose={() => setEditingGame(null)} // Закрываем окно, очищая выбранную игру
        />
      )}

      {/* Показываем модальное окно только когда showForm равно true. */}
      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          {/* Само модальное окно; stopPropagation не даёт клику внутри закрыть его через подложку. */}
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-game-title"
            onClick={event => event.stopPropagation()}
          >
            {/* Заголовок формы и кнопка закрытия. */}
            <div className="modal-heading">
              <h2 id="add-game-title">Добавить игру</h2>
              {/* Кнопка закрывает окно, но не отправляет форму. */}
              <button
                type="button"
                className="close-button"
                onClick={() => setShowForm(false)}
              >
              </button>
            </div>

            {/* Форма: при отправке вызывает addGame. */}
            <form className="game-form" onSubmit={addGame}>
              {/* Поле ввода названия для будущей карточки и для поиска RAWG. */}
              <label>
                Название игры
                <input
                  required
                  value={title}
                  onChange={event => setTitle(event.target.value)}
                  placeholder="Например, Cyberpunk 2077"
                />
              </label>

              {/* Отдельная кнопка поиска во внешнем каталоге без отправки формы. */}
              <button
              type='button'
              className="rawg-search-button"
              onClick={handleRawgSearch}
              disabled={rawgLoading || title.trim().length < 2}
              >
                {rawgLoading ? 'Поиск...' : 'Найти в RAWG'}
              </button>

              {/* Если поиск RAWG завершился ошибкой, отображаем её текст. */}
              {rawgError && (
                <p className="rawg-error">{rawgError}</p>
              )}

              {/* Показываем список результатов, только если он непустой. */}
              {rawgResults.length > 0 && (
                <div className="rawg-results">
                  {/* Заголовок списка предложенных игр из RAWG. */}
                  <h3>Найденные игры</h3>

                  {/* map создаёт кнопку для каждого результата RAWG.
                      key помогает React отслеживать элементы; type="button" не отправляет форму. */}
                  {rawgResults.map(game => (
                    <button
                      key={game.id}
                      type="button"
                      className="rawg-result"
                      onClick={() => {
                        setTitle(game.title) // Заполняем поле названия выбранной игрой.
                        setCoverUrl(game.coverUrl ?? '') // Если изображения нет, используем пустую строку.
                        setRawgResults([]) // Прячем список после выбора.
                        setSelectedRawgGame(game) //Сохраняем данные выьранной игры
                      }}
                    >
                      {/* Показываем изображение только при наличии URL. */}
                      {game.coverUrl && (
                        <img
                          src={game.coverUrl}
                          alt={`Обложка ${game.title}`}
                        />
                      )}
                      <span>{game.title}</span> {/* Название найденной игры. */}
                    </button>
                  ))}
                </div>
              )}

              {/* Выбор платформы, на которой будет числиться игра. */}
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

              {/* Выбор статуса добавляемой игры. */}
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

              {/* Ручной ввод ссылки на обложку (пока RAWG не подставляет её автоматически). */}
              <label>
                Ссылка на обложку (необязательно)
                <input
                  type="url"
                  value={coverUrl}
                  onChange={event => setCoverUrl(event.target.value)}
                  placeholder="https://..."
                />
              </label>

              {/* Кнопка type submit запускает onSubmit формы (addGame). */}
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
