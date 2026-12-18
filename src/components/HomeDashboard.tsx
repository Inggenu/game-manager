import type { Game, GameStatus } from '../types/game' // Типы данных игр и статусов
import GameCard from './GameCard' // Используем действующую карточку с редактированием
import './HomeDashboard.css' // Отдельные стили главной страницы

interface HomeDashboardProps {
  games: Game[] // Игры текущего авторизованного пользователя
  onOpenLibrary: () => void // Переход к полной библиотеке
  onOpenStatistics: () => void // Переход к подробной статистике
  onAddGame: () => void // Открытие формы добавления игры
  onStatusChange: (id: string, status: GameStatus) => void // Смена статуса
  onDelete: (id: string) => void // Удаление игры
  onEdit: (game: Game) => void // Редактирование игры
}

/**
 * Главная панель: считает показатели на основе уже загруженных игр.
 * Здесь нет запросов к серверу: источником остаётся состояние App.tsx.
 */
export default function HomeDashboard({
  games,
  onOpenLibrary,
  onOpenStatistics,
  onAddGame,
  onStatusChange,
  onDelete,
  onEdit,
}: HomeDashboardProps) {
  const completed = games.filter(game => game.status === 'completed').length // Пройденные
  const playing = games.filter(game => game.status === 'playing') // Игры в процессе
  const planned = games.filter(game => game.status === 'planned').length // Запланированные
  const hours = games.reduce((sum, game) => sum + (Number.isFinite(game.playtime) ? Math.max(0, game.playtime ?? 0) : 0), 0) // Суммарные часы
  const rated = games.filter(game => typeof game.userRating === 'number' && game.userRating >= 1 && game.userRating <= 5) // Только корректные личные оценки
  const average = rated.length ? rated.reduce((sum, game) => sum + (game.userRating ?? 0), 0) / rated.length : null // Средняя оценка
  const progress = games.length ? Math.round(completed / games.length * 100) : 0 // Процент пройденных
  const recentlyAdded = [...games].sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, 4) // Четыре последних
  const currentlyPlaying = [...playing].sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, 4) // Четыре игры в процессе
  const formatHours = (value: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value) // Красивый формат числа

  return (
    <div className="home-dashboard">
      {/* Верхняя сводка библиотеки */}
      <section className="home-metrics" aria-label="Краткая статистика">
        <article className="home-metric"><span>Всего игр</span><strong>{games.length}</strong></article>
        <article className="home-metric"><span>В процессе</span><strong>{playing.length}</strong></article>
        <article className="home-metric"><span>Наиграно часов</span><strong>{formatHours(hours)}</strong></article>
        <article className="home-metric"><span>Моя средняя оценка</span><strong>{average === null ? '—' : `${average.toFixed(1)} / 5`}</strong></article>
      </section>

      {/* Прогресс рассчитывается по играм со статусом completed */}
      <section className="home-overview">
        <div className="home-overview-top">
          <div>
            <h2>Прогресс библиотеки</h2>
            <p>Пройдено {completed} из {games.length} · Хочу пройти: {planned}</p>
          </div>
          <strong>{progress}%</strong>
        </div>
        <div className="home-progress" role="progressbar" aria-label="Доля пройденных игр" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="home-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="home-actions">
          <button type="button" className="home-primary-action" onClick={onAddGame}>+ Добавить игру</button>
          <button type="button" className="home-secondary-action" onClick={onOpenLibrary}>Моя библиотека</button>
          <button type="button" className="home-secondary-action" onClick={onOpenStatistics}>Вся статистика</button>
        </div>
      </section>

      {/* Показываем игры, которые пользователь сейчас проходит */}
      <section className="home-games-section">
        <div className="home-section-heading"><h2>Сейчас прохожу</h2><span>{playing.length} игр</span></div>
        {currentlyPlaying.length === 0 ? (
          <div className="home-empty">Пока нет игр со статусом «Прохожу». Выбери игру в библиотеке и измени её статус.</div>
        ) : (
          <div className="games-grid home-games-grid">
            {currentlyPlaying.map(game => (
              <GameCard key={game.id} game={game} onStatusChange={onStatusChange} onDelete={onDelete} onEdit={onEdit} />
            ))}
          </div>
        )}
      </section>

      {/* Последние добавленные игры, независимо от статуса */}
      <section className="home-games-section">
        <div className="home-section-heading">
          <h2>Недавно добавленные</h2>
          <button type="button" className="home-text-link" onClick={onOpenLibrary}>Все игры</button>
        </div>
        {recentlyAdded.length === 0 ? (
          <div className="home-empty">В библиотеке ещё нет игр. Добавь первую игру или импортируй её из Steam.</div>
        ) : (
          <div className="games-grid home-games-grid">
            {recentlyAdded.map(game => (
              <GameCard key={game.id} game={game} onStatusChange={onStatusChange} onDelete={onDelete} onEdit={onEdit} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
