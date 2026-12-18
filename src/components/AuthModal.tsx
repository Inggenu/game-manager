import { useState } from 'react' // Хук для локального состояния формы
import type { FormEvent } from 'react' // Тип события отправки формы
import './AuthModal.css' // Оформление авторизации и профиля

export interface AuthUser {
  id: string // Идентификатор аккаунта на сервере
  username: string // Отображаемое имя
  email: string // Email пользователя
}

interface AuthModalProps {
  onClose: () => void // Закрыть форму
  onAuthenticated: (user: AuthUser) => void // Сообщить App об успешном входе
}

/**
 * Один компонент для регистрации и входа: режим меняется без перезагрузки.
 * Пароль не записывается в localStorage; запрос отправляется серверу.
 * Пока маршруты /api/auth/* не созданы, форма честно показывает ошибку.
 */
export default function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login') // Режим формы
  const [username, setUsername] = useState('') // Имя для регистрации
  const [email, setEmail] = useState('') // Email
  const [password, setPassword] = useState('') // Пароль
  const [confirmation, setConfirmation] = useState('') // Повтор пароля
  const [showPassword, setShowPassword] = useState(false) // Показать пароль
  const [loading, setLoading] = useState(false) // Ожидание API
  const [error, setError] = useState('') // Сообщение об ошибке

  /** Проверяем форму и отправляем данные на сервер авторизации. */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault() // Не обновляем страницу
    setError('') // Убираем прошлую ошибку
    if (mode === 'register' && username.trim().length < 2) {
      setError('Имя пользователя должно содержать хотя бы два символа.')
      return
    }
    if (password.length < 8) {
      setError('Пароль должен содержать не менее восьми символов.')
      return
    }
    if (mode === 'register' && password !== confirmation) {
      setError('Пароли не совпадают.')
      return
    }

    setLoading(true) // Блокируем повторную отправку
    try {
      const response = await fetch(`http://127.0.0.1:3001/api/auth/${mode}`, {
        method: 'POST', // Отправляем данные в теле запроса
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // Разрешаем безопасную сессионную cookie от backend
        body: JSON.stringify({ email: email.trim(), password, ...(mode === 'register' ? { username: username.trim() } : {}) }),
      })
      const result: { user?: AuthUser; error?: string } = await response.json() // Ответ API
      if (!response.ok || !result.user) throw new Error(result.error ?? 'Не удалось войти.')
      setPassword('') // Очищаем пароль после успешного входа
      setConfirmation('') // Очищаем подтверждение
      onAuthenticated(result.user) // Передаём подтверждённого сервером пользователя
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Ошибка подключения к серверу.')
    } finally {
      setLoading(false) // Возвращаем доступ к кнопке
    }
  }

  return (
    <div className="auth-backdrop" onClick={onClose}>
      <section className="auth-panel" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={event => event.stopPropagation()}>
        <button type="button" className="auth-close" aria-label="Закрыть" onClick={onClose}>×</button>
        <p className="auth-brand">GAME <span>MANAGER</span></p>
        <h2 id="auth-title">{mode === 'login' ? 'Вход в аккаунт' : 'Создание аккаунта'}</h2>
        <p className="auth-description">{mode === 'login' ? 'Войди, чтобы открыть личный профиль.' : 'Зарегистрируй свой игровой профиль.'}</p>
        <div className="auth-switch" role="group" aria-label="Режим авторизации">
          <button type="button" className={mode === 'login' ? 'selected' : ''} onClick={() => { setMode('login'); setError('') }}>Вход</button>
          <button type="button" className={mode === 'register' ? 'selected' : ''} onClick={() => { setMode('register'); setError('') }}>Регистрация</button>
        </div>
        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && <label>Имя пользователя<input autoComplete="username" minLength={2} maxLength={40} required value={username} onChange={event => setUsername(event.target.value)} placeholder="Твой никнейм" /></label>}
          <label>Email<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="example@mail.com" /></label>
          <label>Пароль<div className="auth-password"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={event => setPassword(event.target.value)} placeholder="Не менее 8 символов" /><button type="button" aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Скрыть' : 'Показать'}</button></div></label>
          {mode === 'register' && <label>Повтор пароля<input type="password" autoComplete="new-password" required value={confirmation} onChange={event => setConfirmation(event.target.value)} placeholder="Повтори пароль" /></label>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={loading}>{loading ? 'Проверяем...' : mode === 'login' ? 'Войти' : 'Зарегистрироваться'}</button>
        </form>
        <p className="auth-hint">Учётные записи будут работать после подключения серверных маршрутов авторизации.</p>
      </section>
    </div>
  )
}
