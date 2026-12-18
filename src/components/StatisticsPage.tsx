import type { Game } from '../types/game' // Используем общую модель игры из проекта
import './StatisticsPage.css' // Стили только для страницы статистики

interface StatisticsPageProps {
  games: Game[] // Игры передаются из App, чтобы не дублировать состояние
}

const statusLabels = [
  { id: 'playing', label: 'Прохожу', color: '#8b5cf6' },
  { id: 'completed', label: 'Пройдено', color: '#22c55e' },
  { id: 'planned', label: 'Хочу пройти', color: '#38bdf8' },
] as const // Фиксируем допустимые статусы для TypeScript

/**
 * Страница автоматически пересчитывает показатели из пользовательской библиотеки.
 * Отдельного хранения статистики нет: источником истины остаётся массив games.
 */
export default function StatisticsPage({ games }: StatisticsPageProps) {
  const total = games.length // Всего записей в библиотеке
  const counts = statusLabels.map(item => ({
    ...item, // Сохраняем название и цвет статуса
    count: games.filter(game => game.status === item.id).length, // Считаем игры нужного статуса
  }))
  const hours = games.reduce((sum, game) => {
    const value = Number(game.playtime) // Получаем игровое время
    return sum + (Number.isFinite(value) && value > 0 ? value : 0) // Игнорируем некорректные значения
  }, 0)
  const ratedGames = games.filter(game => typeof game.userRating === 'number' && game.userRating >= 1 && game.userRating <= 5) // Только оценки от 1 до 5
  const averageRating = ratedGames.length > 0
    ? (ratedGames.reduce((sum, game) => sum + (game.userRating ?? 0), 0) / ratedGames.length).toFixed(1) // Средняя личная оценка
    : '—' // Если пользователь ничего не оценивал

  const platformCounts = Array.from(new Set(games.map(game => game.platform))) // Получаем список платформ без повторов
    .map(platform => ({
      name: platform, // Название платформы
      count: games.filter(game => game.platform === platform).length, // Число игр платформы
    }))
    .sort((a, b) => b.count - a.count) // Сначала самые популярные платформы

  const longestGames = games
    .filter(game => typeof game.playtime === 'number' && Number.isFinite(game.playtime) && game.playtime > 0) // Исключаем игры без часов
    .sort((a, b) => (b.playtime ?? 0) - (a.playtime ?? 0)) // Сортируем по времени
    .slice(0, 5) // Показываем пять игр

  return (
    <section className="statistics-page" aria-label="Статистика библиотеки">
      <div className="statistics-intro">
        <h2>Твоя игровая статистика</h2>
        <p>Показатели обновляются автоматически, когда ты добавляешь или редактируешь игры.</p>
      </div>

      {/* Сводные показатели */}
      <div className="statistics-summary">
        <div className="statistics-tile"><span>Всего игр</span><strong>{total}</strong></div>
        <div className="statistics-tile"><span>Наиграно часов</span><strong>{Number(hours.toFixed(1)).toLocaleString('ru-RU')}</strong></div>
        <div className="statistics-tile"><span>Средняя моя оценка</span><strong>{averageRating}{averageRating === '—' ? '' : ' / 5'}</strong></div>
        <div className="statistics-tile"><span>Оценено игр</span><strong>{ratedGames.length}</strong></div>
      </div>

      {total === 0 ? (
        <div className="statistics-panel statistics-empty">
          <h3>Пока нечего анализировать</h3>
          <p>Добавь игры через «Моя библиотека» — и здесь появятся диаграммы.</p>
        </div>
      ) : (
        <div className="statistics-layout">
          {/* Диаграмма распределения статусов */}
          <div className="statistics-panel">
            <h3>Игры по статусам</h3>
            <div className="statistics-bars">
              {counts.map(item => (
                <div className="statistics-bar-row" key={item.id}>
                  <div className="statistics-bar-top"><span>{item.label}</span><strong>{item.count}</strong></div>
                  <div className="statistics-track" role="meter" aria-label={item.label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={item.count}>
                    <div className="statistics-fill" style={{ width: `${(item.count / total) * 100}%`, background: item.color }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Диаграмма по платформам */}
          <div className="statistics-panel">
            <h3>Платформы</h3>
            <div className="statistics-bars">
              {platformCounts.map(item => (
                <div className="statistics-bar-row" key={item.name}>
                  <div className="statistics-bar-top"><span>{item.name}</span><strong>{item.count}</strong></div>
                  <div className="statistics-track" role="meter" aria-label={item.name} aria-valuemin={0} aria-valuemax={total} aria-valuenow={item.count}>
                    <div className="statistics-fill" style={{ width: `${(item.count / total) * 100}%`, background: '#a78bfa' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Самые долгие игры пользователя */}
          <div className="statistics-panel statistics-wide">
            <h3>Топ-5 игр по наигранному времени</h3>
            {longestGames.length === 0 ? (
              <p className="statistics-muted">Укажи игровое время в окне редактирования игры.</p>
            ) : (
              <ol className="statistics-top-list">
                {longestGames.map(game => (
                  <li key={game.id}>
                    <span title={game.title}>{game.title}</span>
                    <strong>{game.playtime} ч</strong>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
