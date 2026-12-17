// Описывает один результат поиска, который возвращает наш Express backend.
// Это не та же модель, что Game: здесь нет пользовательского статуса прохождения.
export interface RawgGame {
  id: number            // Числовой ID игры в каталоге RAWG.
  title: string         // Название игры.
  coverUrl: string | null // Ссылка на обложку либо null, когда изображения нет.
  released: string | null // Дата выхода либо null, когда дата неизвестна.
  rating: number        // Средний рейтинг RAWG.
  genres: string[]      // Названия жанров, полученных от RAWG.
}
