
import type { Game, GameStatus } from '../types/game'

interface GameCardProps {
  game: Game
  onStatusChange: (id: string, status: GameStatus) => void
  onDelete: (id: string) => void
}

const statusLabels: Record<GameStatus, string> = {
  playing: 'Прохожу',
  completed: 'Пройдено',
  planned: 'Хочу пройти',
}

function GameCard({
  game,
  onStatusChange,
  onDelete,
}: GameCardProps) {
  return (
    <article className="game-card">
      <div className="game-cover">
        {game.coverUrl ? (
          <img src={game.coverUrl} alt={`Обложка ${game.title}`} />
        ) : (
          <div className="cover-placeholder">GAME</div>
        )}
      </div>

      <div className="game-info">
        <h3>{game.title}</h3>
        <p>{game.platform}</p>

        <select
          value={game.status}
          onChange={(event) =>
            onStatusChange(game.id, event.target.value as GameStatus)
          }
          aria-label={`Статус игры ${game.title}`}
        >
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>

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

export default GameCard
