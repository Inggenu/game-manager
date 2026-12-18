import { useMemo, useState } from 'react' // Состояния формы и вычисление выбранных игр
import type { Game } from '../types/game' // Существующий формат игры
import './SteamImportModal.css' // Оформление импорта

interface SteamItem { steamAppId: number; title: string; playtime: number; coverUrl: string }
interface Props {
  onClose: () => void // Закрыть окно
  onImported: (games: Game[], message: string) => void // Получить библиотеку с сервера
  steamId: string // Сохранённый SteamID64
  existingGames: Game[] // Игры для определения дубликатов
}
const API = 'http://127.0.0.1:3001/api' // Локальный Express backend

/** Превью Steam с поиском, массовым выделением и защитой от повторного импорта. */
export default function SteamImportModal({ onClose, onImported, steamId, existingGames }: Props) {
  const [results, setResults] = useState<SteamItem[]>([]) // Игры, найденные в Steam
  const [selected, setSelected] = useState<number[]>([]) // Выбранные Steam AppID
  const [query, setQuery] = useState('') // Фильтр по названию
  const [loading, setLoading] = useState(false) // Блокировка запросов
  const [error, setError] = useState('') // Сообщение об ошибке
  const [loaded, setLoaded] = useState(false) // Был ли запрос к Steam
  const duplicates = useMemo(() => new Set(existingGames.map(x => x.steamAppId).filter(x => x !== undefined)), [existingGames])
  const existingNames = useMemo(() => new Set(existingGames.map(x => x.title.toLowerCase().trim())), [existingGames])
  const isDuplicate = (game: SteamItem) => duplicates.has(game.steamAppId) || existingNames.has(game.title.toLowerCase().trim())
  const filtered = results.filter(game => game.title.toLowerCase().includes(query.toLowerCase().trim())) // Фильтр списка
  const selectable = filtered.filter(game => !isDuplicate(game)) // Исключаем дубликаты из выделения
  const allVisibleSelected = selectable.length > 0 && selectable.every(game => selected.includes(game.steamAppId))

  /** Загружаем игры с сервера; изначально отмечаем только отсутствующие в библиотеке. */
  async function loadSteam() {
    setLoading(true); setError('')
    try {
      const response = await fetch(`${API}/steam/preview?steamid=${encodeURIComponent(steamId)}`, { credentials: 'include' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Не удалось получить библиотеку Steam.')
      const list = data.games as SteamItem[]
      setResults(list)
      setSelected(list.filter(item => !isDuplicate(item)).map(item => item.steamAppId))
      setLoaded(true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Ошибка Steam API.') }
    finally { setLoading(false) }
  }

  /** Выделяем или снимаем все галочки только у видимых после поиска игр. */
  function toggleAllVisible() {
    const visibleIds = selectable.map(item => item.steamAppId)
    setSelected(current => allVisibleSelected
      ? current.filter(id => !visibleIds.includes(id)) // Снять выделение с результатов поиска
      : [...new Set([...current, ...visibleIds])]) // Добавить все видимые игры без повторов
  }

  /** Сервер сам проверит, что выбранные AppID принадлежат указанной Steam-библиотеке. */
  async function importSelected() {
    if (!selected.length) return
    setLoading(true); setError('')
    try {
      const response = await fetch(`${API}/steam/import`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ games: selected }), // Передаём только AppID, без доверия данным браузера
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Импорт не удался.')
      onImported(data.games as Game[], `Добавлено: ${data.added}. Пропущено дубликатов: ${data.skipped}.`)
      onClose()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Ошибка импорта.') }
    finally { setLoading(false) }
  }

  return (
    <div className="steam-backdrop" onClick={onClose}>
      <section className="steam-panel" role="dialog" aria-modal="true" aria-label="Импорт игр из Steam" onClick={e => e.stopPropagation()}>
        <div className="steam-head"><h2>Импорт из Steam</h2><button type="button" onClick={onClose} aria-label="Закрыть">×</button></div>
        <p>SteamID64: <strong>{steamId || 'не указан'}</strong></p>
        {!steamId && <p className="steam-warning">Сначала укажи и сохрани SteamID64 на странице «Мой профиль».</p>}
        <button type="button" disabled={!steamId || loading} onClick={() => { void loadSteam() }} className="steam-primary">{loading ? 'Загрузка...' : 'Загрузить библиотеку Steam'}</button>
        {loaded && <>
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Поиск по найденным играм" aria-label="Поиск игр Steam"/>
          <div className="steam-select-all">
            <label><input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} disabled={selectable.length === 0}/> Выбрать все найденные</label>
            <button type="button" onClick={() => setSelected([])}>Снять выделение</button>
          </div>
          <p>Найдено: {results.length} · Выбрано: {selected.length} · Уже в библиотеке: {results.filter(isDuplicate).length}</p>
          <div className="steam-list">
            {filtered.map(item => <label className="steam-item" key={item.steamAppId}>
              <input type="checkbox" disabled={isDuplicate(item)} checked={selected.includes(item.steamAppId)} onChange={event => {
                setSelected(current => event.target.checked ? [...current, item.steamAppId] : current.filter(id => id !== item.steamAppId))
              }}/>
              <img src={item.coverUrl} loading="lazy" alt=""/>
              <span>{item.title}{isDuplicate(item) && <small> · Уже добавлена</small>}</span>
              <small>{item.playtime} ч</small>
            </label>)}
          </div>
          <button type="button" className="steam-primary" disabled={loading || selected.length === 0} onClick={() => { void importSelected() }}>Импортировать выбранные ({selected.length})</button>
        </>}
        {error && <p className="steam-error" role="alert">{error}</p>}
      </section>
    </div>
  )
}
