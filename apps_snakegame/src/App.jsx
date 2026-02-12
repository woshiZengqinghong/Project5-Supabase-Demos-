import React, { useState } from 'react';
import SnakeGame from './components/SnakeGame';
import Auth from './components/Auth';
import Leaderboard from './components/Leaderboard';
import { signOut } from './utils/supabaseClient';
import './App.css';

function App() {
  const [user, setUser] = useState(null);
  const [leaderboardRefresh, setLeaderboardRefresh] = useState(0);

  const handleAuthChange = (currentUser) => {
    setUser(currentUser);
    // Refresh leaderboard when auth state changes
    setLeaderboardRefresh(prev => prev + 1);
  };

  return (
    <div className="App">
      {!user ? (
        // 未登录：只显示登录表单
        <div className="auth-section">
          <Auth onAuthChange={handleAuthChange} />
        </div>
      ) : (
        // 已登录：显示游戏和排行榜
        <>
          <div className="app-header">
            <button onClick={() => signOut()} className="logout-btn">退出登录</button>
          </div>
          <div className="app-content">
            <div className="game-section">
              <SnakeGame user={user} />
            </div>

            <div className="leaderboard-section">
              <Leaderboard user={user} refreshTrigger={leaderboardRefresh} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default App;
