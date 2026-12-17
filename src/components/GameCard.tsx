import { useState } from 'react' // Подключаем хук для хранения состояния
import type { Game, GameStatus } from '../types/game'  // Подключаем типы игры и её статуса из общего файла types/game.ts.

// Props — данные и обработчики, которые родитель App передаёт карточке.
interface GameCardProps {
  game: Game  // Объект игры, который нужно показать.
  onStatusChange: (id: string, status: GameStatus) => void // Функция обратного вызова: сообщает App об изменении статуса.
  onDelete: (id: string) => void // Функция обратного вызова: просит App удалить игру по ID.
  onEdit: (game: Game) => void // Функция передаёт выбранную игру в App
}

// Словарь: переводит внутренние статусы в понятные пользователю подписи.
const statusLabels: Record<GameStatus, string> = {
  playing: 'Прохожу',
  completed: 'Пройдено',
  planned: 'Хочу пройти',
}

// Компонент получает данные из props, используя деструктуризацию.
function GameCard({
  game, // Данные отображаемой игры
  onStatusChange, // Функция изменения статуса
  onDelete, // Функция удаления игры
  onEdit, // Функция открытия редактирования
}: GameCardProps) {
  const [imageError, setImageError] = useState(false) // Ошибка загрузки обложки
  // Возвращаем JSX карточки.
  return (
    <article className="game-card">
      {/* Область обложки с фиксированными пропорциями. */}
      <div className="game-cover">
        {/* Проверяем наличие ссылки и отсутствие ошибки загрузки */}
        {game.coverUrl && !imageError ? (
          <img
            src={game.coverUrl} // URL изображения игры
            alt={`Обложка ${game.title}`} // Альтернативный текст
            onError={() => setImageError(true)} // Фиксируем ошибку загрузки
            loading="lazy" // Загружаем изображение по мере необходимости
          />
        ) : (
          <div className="cover-placeholder">
            GAME
          </div>
        )}
      </div>

      {/* Текстовая часть карточки с названием, платформой и действиями. */}
      <div className="game-info">
        {/* Дополнительная информация об игре из каталога RAWG */}
        <div className="game-details">

          {/* Показываем рейтинг, если он существует и больше нуля */}
          {game.rawgRating !== undefined && game.rawgRating > 0 && (
            <span className="game-rating">
              ★ {game.rawgRating.toFixed(1)} / 5
            </span>
          )}

          {/* Извлекаем год из даты выхода игры */}
          {game.released && (
            <span className="game-release">
              {game.released.slice(0, 4)}
            </span>
          )}

          {/* Отображаем не более двух жанров игры */}
          {game.genres && game.genres.length > 0 && (
            <div className="game-genres">
              {game.genres.slice(0, 2).map(genre => (
                <span key={genre} className="genre-tag">
                  {genre}
                </span>
              ))}
            </div>
          )}

        </div>
        {/* Название выводится из свойства game.title. */}
        <h3>{game.title}</h3>
        {/* Показываем платформу. */}
        <p>{game.platform}</p>

        {/* select — управляемое поле: его значение берётся из game.status. */}
        <select
          value={game.status}
          onChange={(event) =>
            onStatusChange(game.id, event.target.value as GameStatus)
          }
          aria-label={`Статус игры ${game.title}`}
        >
          {/* Генерируем варианты выбора из словаря statusLabels. */}
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="edit-game-button"
          onClick={() => onEdit(game)}
        >
          Редактировать
        </button>

        {/* Кнопка вызывает callback удаления с идентификатором текущей игры. */}
        <button
          type="button" 
          className="delete-game"
          onClick={() => onDelete(game.id)}
        >
          Удалить
        </button>
      </div>
    </article>
  )
}

// Экспортируем компонент, чтобы App мог его импортировать.
export default GameCard
