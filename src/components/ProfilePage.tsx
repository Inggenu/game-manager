import { useEffect, useState } from 'react'
import type { FormEvent } from 'react' // Хуки для редактирования профиля
import type { Game } from '../types/game' // Формат игры для импорта JSON
import type { AuthUser } from './AuthModal' // Тип пользователя
import './AuthModal.css' // Существующие стили профиля
import './ProfilePage.css' // Дополнительные поля

interface Props {
  user: AuthUser | null // Авторизованный аккаунт или гость
  onOpenAuth: () => void // Открыть форму авторизации
  onLogout: () => Promise<void> // Выйти
  onUserUpdated: (user: AuthUser, steamId: string) => void // Обновить никнейм в App
  onImport: () => void // Открыть Steam-импорт
  onMigrate: () => Promise<void> // Перенести игры из локального хранилища
  onImportJson: (games: Game[]) => void // Импорт из экспортированного JSON
  gameCount: number // Количество игр именно текущего пользователя
}
const API = 'http://127.0.0.1:3001/api' // API приложения

/** Редактирование никнейма, SteamID64 и описания без перезаписи других аккаунтов. */
export default function ProfilePage({ user, onOpenAuth, onLogout, onUserUpdated, onImport, onMigrate, onImportJson, gameCount }: Props) {
  const [username, setUsername] = useState(user?.username ?? '') // Отображаемое имя
  const [steamId, setSteamId] = useState('') // SteamID64
  const [bio, setBio] = useState('') // Краткое описание профиля
  const [saving, setSaving] = useState(false) // Блокировка повторной отправки
  const [notice, setNotice] = useState('') // Результат операции
  const userId = user?.id ?? null // Стабильный ключ для загрузки профиля

  useEffect(() => {
    if (!userId) return
    // username задаётся при монтировании компонента.
    // key={authUser?.id ?? 'guest'} в App обеспечивает новый компонент при смене аккаунта.
    fetch(`${API}/profile`, { credentials: 'include' })
      .then(async r => { if (!r.ok) throw new Error('Не удалось загрузить профиль.'); return r.json() })
      .then(data => { setSteamId(data.steamId ?? ''); setBio(data.bio ?? '') })
      .catch(() => setNotice('Не удалось загрузить настройки профиля.'))
  }, [userId]) // Перезагружаем настройки при смене аккаунта

  /** Сохраняем профиль в PostgreSQL, а не только в состоянии React. */
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setNotice('')
    try {
      const response = await fetch(`${API}/profile`, {
        method:'PATCH', credentials:'include', headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ username, steamId, bio }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Ошибка сохранения профиля.')
      onUserUpdated(data.user, data.steamId)
      setNotice('Профиль сохранён.')
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : 'Ошибка сети.') }
    finally { setSaving(false) }
  }

  if (!user) return <section className="profile-page"><div className="profile-card profile-column"><h2>Гостевой профиль</h2><p>Войди, чтобы сохранять игры и настройки в своём аккаунте.</p><button className="profile-action" onClick={onOpenAuth}>Войти или зарегистрироваться</button></div></section>

  return <section className="profile-page gm-profile">
    <div className="profile-card"><div className="profile-avatar" aria-hidden="true">{user.username.slice(0,1).toUpperCase()}</div><div><h2>{user.username}</h2><p>{user.email}</p></div></div>
    <form className="profile-card profile-column gm-profile-form" onSubmit={event => { void saveProfile(event) }}>
      <h3>Настройки профиля</h3>
      <label>Имя пользователя<input required minLength={2} maxLength={40} value={username} onChange={e => setUsername(e.target.value)}/></label>
      <label>SteamID64<input value={steamId} onChange={e => setSteamId(e.target.value.trim())} placeholder="7656119..." maxLength={17}/></label>
      <small>SteamID64 находится в ссылке вида steamcommunity.com/profiles/7656119…</small>
      <label>О себе<textarea rows={3} maxLength={500} value={bio} onChange={e => setBio(e.target.value)} placeholder="Во что любишь играть?"/></label>
      <button type="submit" className="profile-action" disabled={saving}>{saving ? 'Сохранение...' : 'Сохранить профиль'}</button>
    </form>
    <div className="profile-card profile-column gm-profile-actions">
      <h3>Моя библиотека · {gameCount} игр</h3>
      <button type="button" className="profile-action" onClick={onImport} disabled={!steamId}>Импорт библиотеки Steam</button>
      <button type="button" className="profile-action gm-secondary" onClick={() => { void onMigrate() }}>Перенести старые игры из браузера</button>
      <label className="gm-json-upload">Загрузить библиотеку из JSON-файла
        <input type="file" accept=".json,application/json" onChange={async event => {
          const file = event.target.files?.[0]
          if (!file) return
          if (file.size > 5_000_000) { setNotice('Файл слишком большой (максимум 5 МБ).'); return }
          try {
            const parsed: unknown = JSON.parse(await file.text())
            if (!Array.isArray(parsed) || !parsed.every(item => item && typeof item.id === 'string' && typeof item.title === 'string'))
              throw new Error('В файле должен быть массив объектов Game.')
            onImportJson(parsed as Game[])
            setNotice(`Прочитано записей: ${parsed.length}.`)
          } catch (reason) { setNotice(reason instanceof Error ? reason.message : 'Ошибка файла JSON.') }
          event.target.value = ''
        }}/>
      </label>
      <small>Если игры остались на localhost, экспортируй старое значение ключа game-manager-games в файл .json и загрузи его здесь.</small>
    </div>
    {notice && <p role="status">{notice}</p>}
    <button type="button" className="profile-action gm-secondary" onClick={() => { void onLogout() }}>Выйти из аккаунта</button>
  </section>
}
