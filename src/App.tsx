
import './App.css'

function App() {
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">GAME<span>MANAGER</span></div>

        <nav className="navigation">
          <a href="#home" className="active">Главная</a>
          <a href="#library">Моя библиотека</a>
          <a href="#wishlist">Хочу пройти</a>
          <a href="#statistics">Статистика</a>
          <a href="#import">Импорт игр</a>
        </nav>

        <div className="sidebar-footer">
          <p>Game Manager</p>
          <small>Твой игровой мир в одном месте</small>
        </div>
      </aside>

      <main className="main">
        <header className="header">
          <div>
            <h1>Моя игровая библиотека</h1>
            <p>Отслеживай игры, сохраняй прогресс и открывай новое.</p>
          </div>
          <button className="profile-button">Мой профиль</button>
        </header>

        <section className="stats">
          <div className="stat-card">
            <span>Всего игр</span>
            <strong>0</strong>
          </div>
          <div className="stat-card">
            <span>Прохожу</span>
            <strong>0</strong>
          </div>
          <div className="stat-card">
            <span>Пройдено</span>
            <strong>0</strong>
          </div>
          <div className="stat-card">
            <span>Хочу пройти</span>
            <strong>0</strong>
          </div>
        </section>

        <section className="library" id="library">
          <div className="section-heading">
            <h2>Моя библиотека</h2>
            <button className="add-button">+ Добавить игру</button>
          </div>

          <div className="empty-library">
            <h3>В библиотеке пока нет игр</h3>
            <p>
              Добавь свою первую игру или импортируй
              библиотеку из Steam.
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}

export default App

