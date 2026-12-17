import type { RawgGame } from '../types/rawg'  // Тип ответа, который должен вернуть наш сервер поиска.

// Асинхронно ищем игры на нашем сервере, который уже общается с RAWG.
// API-ключ RAWG не передаётся в React и остаётся только на сервере.
export async function searchRawgGames(query: string): Promise<RawgGame[]> {
  // encodeURIComponent корректно кодирует пробелы, кириллицу и спецсимволы в URL.
  const response = await fetch(
    `http://127.0.0.1:3001/api/games/search?search=${encodeURIComponent(query)}`
  )

  // fetch сам по себе не выбрасывает ошибку при HTTP 4xx/5xx: проверяем response.ok.
  if (!response.ok) {
    throw new Error('Не удалось загрузить игры') // Передаём ошибку вызывающей функции.
  }

  const data: RawgGame[] = await response.json()  // Преобразуем JSON-ответ в JavaScript-массив (тип описан в TypeScript).
  return data // Возвращаем игры в компонент App.
}
