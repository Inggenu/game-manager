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

    // Проверяем допустимость введённого игрового времени.
    if (
    playtime.trim() === '' ||    // Поле не должно быть пустым
    !Number.isFinite(hours) ||  // Значение должно быть конечным числом
    hours < 0 ||                // Отрицательное время запрещено
    hours > 100000 ||           // Ограничиваем максимальное значение
    !Number.isInteger(hours * 2) // Допускаем только шаг в полчаса
    ) {
    return // Прекращаем сохранение при ошибке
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

          {/* Управление личной оценкой игры */}
            <div className="rating-field">

            <span className="rating-label">
                Моя оценка
            </span>

            {/* Создаём пять интерактивных звёзд */}
            <div className="rating-stars" role="group" aria-label="Оценка игры">

                {[1, 2, 3, 4, 5].map(star => (
                <button
                    key={star} // Уникальный идентификатор звезды
                    type="button" // Не отправляем форму при нажатии
                    className={
                    star <= rating
                        ? 'rating-star active' // Выбранная звезда
                        : 'rating-star' // Неактивная звезда
                    }
                    onClick={() => setRating(star)} // Сохраняем выбранную оценку
                    aria-label={`Поставить ${star} из 5`}
                    aria-pressed={star === rating} // Отмечаем текущее значение
                >
                    ★
                </button>
                ))}

                {/* Числовое отображение оценки */}
                <span className="rating-number">
                {rating === 0 ? 'Без оценки' : `${rating}/5`}
                </span>
            </div>

            {/* Позволяем убрать личную оценку */}
            <button
                type="button"
                className="rating-reset"
                onClick={() => setRating(0)} // Сбрасываем оценку
            >
                Сбросить оценку
            </button>
            </div>

          {/* Поле ввода проведённого в игре времени */}
            <label className="playtime-field">

            Наигранное время (часы)

            <input
                type="number" // Ввод чисел
                min="0" // Запрещаем отрицательные значения
                max="100000" // Ограничиваем максимальное время
                step="0.5" // Разрешаем половину часа
                required // Поле должно быть заполнено
                value={playtime} // Берём данные из состояния React
                onChange={event => setPlaytime(event.target.value)} // Обновляем значение
            />

            <small>
                Например: 12.5 означает 12 часов 30 минут.
            </small>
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
            {/* Показываем, сколько символов уже введено */}
            <span className="notes-counter">
            {notes.length} / 1000
            </span>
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

export default EditGameModal // Экспортируем компонент для использования в App.tsx