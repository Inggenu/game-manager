
export type GameStatus = 'playing' | 'completed' | 'planned'

export interface Game {
  id: string
  title: string
  status: GameStatus
  platform: string
  coverUrl: string
  addedAt: string
} 