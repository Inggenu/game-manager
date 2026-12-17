import { useState } from 'react' // Хук для хранения состояния полей формы
import type { FormEvent } from 'react' // Тип события отправки формы
import type { Game } from '../types/game' // Интерфейс игровой записи

// Описываем параметры, которые компонент получает от App.
interface EditGameModalProps {
  game: Game // Игра, которую пользователь редактирует
  onSave: (id: string, updates: Partial<Game>) => void // Сохранение изменений
  onClose: () => void // Закрытие окна
}

// Компонент модального окна редактирования игры.
function EditGameModal({
  game,
  onSave,
  onClose,
}: EditGameModalProps) {

  // Храним личную оценку. Если оценки ещё нет, используем 0.
  const [rating, setRating] = useState(game.userRating ?? 0)

  // Храним игровое время строкой, чтобы удобно работать с input.
  const [playtime, setPlaytime] = useState(
    String(game.playtime ?? 0)
  )

  // Храним заметки. Если они отсутствуют, используем пустую строку.
  const [notes, setNotes] = useState(game.notes ?? '')

  /**
   * Обработчик сохранения.
   * Отменяет стандартную отправку HTML-формы,
   * проверяет введённое игровое время
   * и передаёт изменения родительскому компоненту.
   */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // Не перезагружаем страницу

    const hours = Number(playtime) // Преобразуем строку в число

    // Запрещаем отрицательное и некорректное игровое время.
    if (!Number.isFinite(hours) || hours < 0) {
      return
    }

    // Передаём идентификатор игры и новые значения.
    onSave(game.id, {
      userRating: rating === 0 ? undefined : rating, // 0 означает отсутствие оценки
      playtime: hours, // Количество часов
      notes: notes.trim(), // Удаляем пробелы по краям заметки
    })

    onClose() // Закрываем окно после сохранения
  }

  return (
    <div
      className="modal-backdrop" // Затемнение основного интерфейса
      onClick={onClose} // Закрытие при нажатии на фон
    >
      <div
        className="modal edit-game-modal" // Оформление окна
        role="dialog" // Обозначаем диалог для средств доступности
        aria-modal="true" // Диалог является модальным
        aria-labelledby="edit-game-title"
        onClick={event => event.stopPropagation()} // Не закрываем при клике внутри
      >
        {/* Заголовок окна */}
        <div className="modal-heading">
          <h2 id="edit-game-title">Редактировать игру</h2>

          <button
            type="button"
            className="close-button"
            onClick={onClose}
            aria-label="Закрыть окно"
          >
            ×
          </button>
        </div>

        {/* Название игры, которую редактируем */}
        <h3 className="edit-game-name">{game.title}</h3>

        {/* Форма для редактирования пользовательских данных */}
        <form className="game-form" onSubmit={handleSubmit}>

          <label>
            Моя оценка

            <select
              value={rating}
              onChange={event => setRating(Number(event.target.value))}
            >
              <option value={0}>Без оценки</option>
              <option value={1}>1 / 5</option>
              <option value={2}>2 / 5</option>
              <option value={3}>3 / 5</option>
              <option value={4}>4 / 5</option>
              <option value={5}>5 / 5</option>
            </select>
          </label>

          <label>
            Игровое время (в часах)

            <input
              type="number" // Разрешаем ввод чисел
              min="0" // Минимум — ноль
              step="0.5" // Шаг увеличения — половина часа
              required
              value={playtime}
              onChange={event => setPlaytime(event.target.value)}
            />
          </label>

          <label>
            Личные заметки

            <textarea
              rows={4} // Высота поля — четыре строки
              maxLength={1000} // Максимальная длина заметки
              value={notes}
              onChange={event => setNotes(event.target.value)}
              placeholder="Что тебе понравилось в игре?"
            />
          </label>

          {/* Кнопки отмены и сохранения */}
          <div className="edit-game-actions">
            <button
              type="button"
              className="cancel-button"
              onClick={onClose}
            >
              Отмена
            </button>

            <button
              type="submit"
              className="add-button"
            >
              Сохранить
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default EditGameModal // Разрешаем импорт компонента в App.tsx