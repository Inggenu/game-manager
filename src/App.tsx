
// Подключаем React-хуки: useState хранит состояние, useEffect запускает побочные действия.
import { useEffect, useState, useRef } from 'react'
import type { FormEvent } from 'react' // Тип события отправки формы
import { searchRawgGames } from './api/rawg'  // Импорт функции, которая обращается к нашему Express backend для поиска игр RAWG.
import type { RawgGame } from './types/rawg'  // Тип ответа RAWG: используется только при проверке TypeScript, не попадает в JavaScript.
import AuthModal from './components/AuthModal' // Окно входа и регистрации
import type { AuthUser } from './components/AuthModal' // Данные пользователя
import SteamImportModal from './components/SteamImportModal' // Окно Steam-импорта
import ProfilePage from './components/ProfilePage' // Страница профиля
import StatisticsPage from './components/StatisticsPage' // Отдельная страница расширенной статистики
import GameCard from './components/GameCard'  // Подключаем отдельный компонент для отображения одной игровой карточки.
import EditGameModal from './components/EditGameModel' // В твоём проекте файл называется EditGameModel.tsx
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

type Page = 'home' | 'library' | 'wishlist' | 'statistics' | 'profile' // Доступные страницы

// Главный React-компонент: объединяет данные, обработчики и JSX интерфейса.
function App() {
  const [games, setGames] = useState<Game[]>([])  // Массив игр и функция его изменения; loadGames вызывается при инициализации состояния.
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
  const [activePage, setActivePage] = useState<Page>(() => {
    const savedPage = sessionStorage.getItem('game-manager-active-page') // Читаем последнюю открытую страницу

    const allowedPages: Page[] = [
      'home',
      'library',
      'wishlist',
      'statistics',
      'profile',
    ] // Список разрешённых страниц

    return allowedPages.includes(savedPage as Page)
      ? savedPage as Page // Восстанавливаем сохранённую страницу
      : 'home' // Если сохранения нет, открываем главную
  })
  useEffect(() => {
  sessionStorage.setItem('game-manager-active-page', activePage) // Запоминаем текущий раздел
  }, [activePage]) // Запускаем эффект при смене страницы
  const [showAuth, setShowAuth] = useState(false) // Открыто ли окно авторизации
  const [authUser, setAuthUser] = useState<AuthUser | null>(null) // Пользователь, подтверждённый сервером
  const [sessionChecked, setSessionChecked] = useState(false) // Дождались ответа /auth/me
  const [libraryReady, setLibraryReady] = useState(false) // Игры загружены из PostgreSQL
  const [libraryError, setLibraryError] = useState('') // Ошибки сохранения данных
  const [showSteamImport, setShowSteamImport] = useState(false) // Окно Steam
  const [steamId, setSteamId] = useState('') // SteamID64 из профиля
  const saveQueue = useRef(Promise.resolve()) // Сохраняем изменения последовательно
  const activeUserRef = useRef<string | null>(null) // Защита от сохранения игр не того аккаунта
  const authUserId = authUser?.id ?? null // Стабильный идентификатор для зависимостей эффектов
  // Обновляем ref после рендера, а не во время него (react-hooks/refs).
  useEffect(() => {
    activeUserRef.current = authUserId // Текущий аккаунт для проверки очереди сохранения
  }, [authUserId])

  // При старте восстанавливаем сессию. Старые игры в localStorage НЕ удаляем.
  useEffect(() => {
    let mounted = true
    fetch('http://127.0.0.1:3001/api/auth/me', { credentials: 'include' })
      .then(async response => response.ok ? response.json() as Promise<{ user: AuthUser }> : null)
      .then(result => { if (mounted && result?.user) setAuthUser(result.user) })
      .catch(() => { if (mounted) setLibraryError('Сервер авторизации недоступен.') })
      .finally(() => { if (mounted) setSessionChecked(true) })
    return () => { mounted = false }
  }, [])

  // После входа запрашиваем только библиотеку текущего аккаунта.
  useEffect(() => {
    if (!sessionChecked) return
    // У гостя игр на сервере нет; они уже сбрасываются в handleLogout.
    if (!authUserId) return
    let alive = true
    // Не вызываем setState синхронно внутри эффекта.
    // Перед началом входа libraryReady сбрасывается в onAuthenticated.
    fetch('http://127.0.0.1:3001/api/library', { credentials: 'include' })
      .then(async response => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Не удалось получить библиотеку.')
        return data as { games: Game[] }
      })
      .then(data => { if (alive) { setGames(data.games); setLibraryReady(true) } })
      .catch(reason => { if (alive) setLibraryError(reason instanceof Error ? reason.message : 'Ошибка загрузки игр.') })
    fetch('http://127.0.0.1:3001/api/profile', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (alive && data) setSteamId(data.steamId ?? '') })
      .catch(() => {})
    return () => { alive = false }
  }, [authUserId, sessionChecked])

  // При изменении игр сохраняем их в PostgreSQL. JSON-копия остаётся на компьютере как резерв.
  useEffect(() => {
    if (!authUserId || !libraryReady) return
    const userId = authUserId
    localStorage.setItem(`game-manager-backup-${userId}`, JSON.stringify(games)) // Резерв именно аккаунта
    const timer = window.setTimeout(() => {
      const snapshot = games
      saveQueue.current = saveQueue.current.catch(() => {}).then(async () => {
        if (activeUserRef.current !== userId) return // За время ожидания пользователь мог выйти
        const response = await fetch('http://127.0.0.1:3001/api/library', {
          method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ games: snapshot }), // Обновляем библиотеку текущего пользователя
        })
        if (!response.ok) throw new Error('Не удалось сохранить игры в PostgreSQL. Резервная копия осталась в браузере.')
      }).then(() => setLibraryError(''), error => setLibraryError(error.message))
    }, 350) // Объединяем быстрые последовательные изменения
    return () => window.clearTimeout(timer)
  }, [games, authUserId, libraryReady])

  // Выход через backend, затем очищаем отображение чужой библиотеки.
  async function handleLogout() {
    try {
      const response = await fetch('http://127.0.0.1:3001/api/auth/logout', { method: 'POST', credentials: 'include' })
      if (!response.ok) throw new Error('Не удалось завершить сессию.')
      setLibraryReady(false)
      setGames([])
      setSteamId('')
      setAuthUser(null)
      setActivePage('home')
    } catch { window.alert('Сервер авторизации недоступен. Попробуй позже.') }
  }

  // Перенос старых игр из localStorage выполняем только по нажатию пользователя.
  async function migrateLegacyGames() {
    try {
      const legacy = loadGames()
      if (!legacy.length) { window.alert('В localStorage текущего адреса нет старых игр. На localhost и 127.0.0.1 данные хранятся отдельно.'); return }
      if (!window.confirm(`Перенести ${legacy.length} старых игр в текущий аккаунт?`)) return
      const ids = new Set(games.map(game => game.id))
      const titles = new Set(games.map(game => `${game.platform}:${game.title.toLowerCase().trim()}`))
      const added = legacy.filter(game => !ids.has(game.id) && !titles.has(`${game.platform}:${game.title.toLowerCase().trim()}`))
      setGames(current => [...added, ...current])
      window.alert(`Добавлено ${added.length} игр. Старые данные не удалены.`)
    } catch { window.alert('Некорректный формат старых игр в браузере.') }
  }

  const totalGames = games.length  // Счётчик всех добавленных игр.
  const playingGames = games.filter(game => game.status === 'playing').length  // Считаем игры со статусом «Прохожу».
  const completedGames = games.filter(game => game.status === 'completed').length  // Считаем игры со статусом «Пройдено».
  const plannedGames = games.filter(game => game.status === 'planned').length  // Считаем игры, запланированные к прохождению.

  // Отбираем игры по названию, статусу и платформе, затем сортируем.
  const filteredGames = games
    .filter(game => game.title.toLowerCase().includes(search.trim().toLowerCase())) // Поиск без учёта регистра
    .filter(game => activePage === 'wishlist' || statusFilter === 'all' || game.status === statusFilter) // На wishlist отдельный статусный фильтр не нужен
    .filter(game => platformFilter === 'all' || game.platform === platformFilter) // Фильтр платформы
    .sort((a, b) => {
      if (sortBy === 'alphabetical') return a.title.localeCompare(b.title, 'ru') // Сортировка по названию
      if (sortBy === 'oldest') return a.addedAt.localeCompare(b.addedAt) // Сначала старые игры
      return b.addedAt.localeCompare(a.addedAt) // Сначала новые игры
    })

  const visibleGames = activePage === 'wishlist'
    ? filteredGames.filter(game => game.status === 'planned') // Только запланированные игры
    : filteredGames // Все игры с учётом обычных фильтров

  const pageTitles: Record<Page, string> = {
    home: 'Главная',               // Начальный экран
    library: 'Моя библиотека',     // Каталог всех игр
    wishlist: 'Хочу пройти',       // Запланированные игры
    statistics: 'Статистика',      // Показатели библиотеки
    profile: 'Мой профиль',        // Аккаунт пользователя
  }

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
  function addGame(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()  // Предотвращаем обычную отправку формы и перезагрузку страницы браузером.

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
    setSelectedRawgGame(null) // Сбрасываем данные RAWG после сохранения игры
    setRawgResults([]) // Убираем результаты поиска RAWG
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

  // Объединяем игры из экспортированного JSON без удаления существующей библиотеки.
  function importLegacyJson(items: Game[]) {
    if (!authUser || !libraryReady) return
    if (!window.confirm(`Добавить игры из файла (${items.length}) в текущий аккаунт?`)) return
    const ids = new Set(games.map(game => game.id))
    const names = new Set(games.map(game => `${game.platform}:${game.title.toLowerCase().trim()}`))
    const added = items.filter(game => !ids.has(game.id) && !names.has(`${game.platform}:${game.title.toLowerCase().trim()}`))
    setGames(current => [...added, ...current])
    window.alert(`Добавлено: ${added.length}. Пропущено: ${items.length - added.length}.`)
  }

  // Не показываем устаревшие игры, пока неизвестно, чья сессия открыта.
  if (!sessionChecked || (authUser && !libraryReady)) {
    return <div className="app"><main className="main"><h2>Загружаем твою библиотеку...</h2>{libraryError && <p role="alert">{libraryError}</p>}</main></div>
  }

  // Возвращаем JSX — описание элементов, которые React покажет на странице.
  return (
    <div className="app">
      {/* Левая боковая панель с логотипом и навигацией. */}
      <aside className="sidebar">
        {/* Название проекта; span окрашивает вторую часть логотипа отдельно. */}
        <div className="logo">GAME<span>MANAGER</span></div>

        {/* Список ссылок для перехода к разделам страницы. */}
        <nav className="navigation" aria-label="Основная навигация">
          {/* Главная страница */}
          <button
            type="button"
            className={activePage === 'home' ? 'active' : ''}
            onClick={() => setActivePage('home')}
          >
            Главная
          </button>

          {/* Полная библиотека игр */}
          <button
            type="button"
            className={activePage === 'library' ? 'active' : ''}
            onClick={() => setActivePage('library')}
          >
            Моя библиотека
          </button>

          {/* Список игр, которые планируем пройти */}
          <button
            type="button"
            className={activePage === 'wishlist' ? 'active' : ''}
            onClick={() => setActivePage('wishlist')}
          >
            Хочу пройти
          </button>

          {/* Статистика игровой библиотеки */}
          <button
            type="button"
            className={activePage === 'statistics' ? 'active' : ''}
            onClick={() => setActivePage('statistics')}
          >
            Статистика
          </button>

          {/* Страница пользовательского профиля */}
          <button type="button" className={activePage === 'profile' ? 'active' : ''} onClick={() => setActivePage('profile')}>
            Мой профиль
          </button>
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
            <h1>{pageTitles[activePage]}</h1>
            <p>Отслеживай игры, сохраняй прогресс и открывай новое.</p>
          </div>
          {/* Гость видит кнопку входа; пользователь — переход в профиль. */}
          <button className="profile-button" type="button" onClick={() => authUser ? setActivePage('profile') : setShowAuth(true)}>
            {authUser ? authUser.username : 'Войти / Регистрация'}
          </button>
        </header>
        {libraryError && <p role="alert" style={{ color: '#ffa6a6', padding: '8px 0' }}>{libraryError}</p>}

        {/* Отображаем статистику на главной и на странице статистики */}
        {/* Блок с автоматическими счётчиками игр. */}
        {activePage === 'home' && (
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
        )}

        {/* Подробная статистика доступна в собственном разделе */}
        {activePage === 'statistics' && <StatisticsPage games={games} />}

        {/* Профиль отображает реальные данные пользователя или гостевой экран. */}
        {activePage === 'profile' && <ProfilePage key={authUser?.id ?? 'guest'} user={authUser} onOpenAuth={() => setShowAuth(true)} onLogout={handleLogout} gameCount={games.length} onUserUpdated={(user, id) => { setAuthUser(user); setSteamId(id) }} onImport={() => setShowSteamImport(true)} onMigrate={migrateLegacyGames} onImportJson={importLegacyJson} />}

        {/* Отображаем библиотеку и список желаемого */}
        {/* Основная секция личной библиотеки. */}
        {(activePage === 'library' || activePage === 'wishlist') && (
        <section className="library" id="library">
          {/* Заголовок секции и кнопка открытия формы. */}
          <div className="section-heading">
            <h2>{activePage === 'wishlist' ? 'Хочу пройти' : 'Моя библиотека'}</h2>
            {/* Кнопка добавления: клик переводит showForm в true. */}
            <button
              className="add-button"
              type="button"
              onClick={() => authUser ? setShowForm(true) : setShowAuth(true)}
            >
              + Добавить игру
            </button>
            <button type="button" className="add-button" onClick={() => authUser ? setShowSteamImport(true) : setShowAuth(true)}>
              Импорт из Steam
            </button>
          </div>
        
            {/* Панель поиска, фильтров и сортировки библиотеки. */}
            <div className="library-toolbar">
              {/* Поле ввода для поиска по названиям; значение синхронизируется с состоянием search. */}
              <input
                type="search"
                placeholder="Поиск по названию игры..."
                value={search}
                onChange={event => setSearch(event.target.value)} // Поиск только по своей библиотеке
                aria-label="Поиск игр"
              />

              {/* Фильтр статуса доступен только в общей библиотеке. */}
              {activePage === 'library' && (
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
              )}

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
            {!authUser ? (
            <div className="empty-library"><h3>Войди, чтобы открыть библиотеку</h3><button className="add-button" onClick={() => setShowAuth(true)}>Войти / Регистрация</button></div>
          ) : games.length === 0 ? (
            <div className="empty-library">
              <h3>В библиотеке пока нет игр</h3>
              <p>
                Добавь свою первую игру или импортируй
                библиотеку из Steam.
              </p>
            </div>
          ) : visibleGames.length === 0 ? (
            <div className="empty-library">
              <h3>Игры не найдены</h3>
              <p>Попробуй изменить поисковый запрос или фильтры.</p>
            </div>
          ) : (
            <div className="games-grid">
              {/* map создаёт по одному компоненту GameCard на каждую подходящую игру. */}
              {visibleGames.map(game => (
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
        )}

        {/* Последние добавленные игры на главной странице */}
        {activePage === 'home' && (
          <section className="library">
            <div className="section-heading">
              <h2>Недавно добавленные</h2>
              <button type="button" className="add-button" onClick={() => setActivePage('library')}>
                Все игры
              </button>
            </div>
            {games.length === 0 ? (
              <div className="empty-library">
                <h3>Пока нет игр</h3>
                <p>Открой библиотеку и добавь первую игру.</p>
              </div>
            ) : (
              <div className="games-grid">
                {[...games]
                  .sort((a, b) => b.addedAt.localeCompare(a.addedAt)) // Самые недавно добавленные
                  .slice(0, 4) // Не более четырёх игр
                  .map(game => (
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
        )}
      </main>

      {/* Окно входа и регистрации; успешный вход подтверждает только backend. */}
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} onAuthenticated={user => { setLibraryReady(false); setGames([]); setLibraryError(''); setAuthUser(user); setShowAuth(false); setActivePage('profile') }} />}

      {/* Steam-импорт с выбором всех игр и проверкой дубликатов */}
      {showSteamImport && authUser && (
        <SteamImportModal
          steamId={steamId}
          existingGames={games}
          onClose={() => setShowSteamImport(false)}
          onImported={(items, message) => { setGames(items); window.alert(message) }}
        />
      )}

      {/* Показываем окно редактирования, если пользователь выбрал игру */}
      {editingGame && (
        <EditGameModal
          game={editingGame}
          onSave={updateGame}
          onClose={() => setEditingGame(null)}
        />
      )}

      {/* Показываем модальное окно только когда showForm равно true. */}
      {showForm && authUser && (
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
                aria-label="Закрыть окно"
              >
                ×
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
                  onChange={event => {
                  setTitle(event.target.value) // Обновляем название в форме добавления
                  setSelectedRawgGame(null) // Убираем привязку к RAWG после ручного изменения названия
                }}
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

              {/* Ручной ввод ссылки на обложку, если автоматическая ссылка RAWG не подходит. */}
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
