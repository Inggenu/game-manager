import type { RawgGame } from "../types/rawg";

export async function searchRawgGames(
    query:string
): Promise<RawgGame[]> {
    const response = await fetch(
        `http://127.0.0.1:3001/api/games/search?search=${encodeURIComponent(query)}`
    )

    if (!response.ok) {
        throw new Error('Не удалось загрузить игры')
    }

    const data: RawgGame[] = await response.json()

    return data
}