import React, { useState, useEffect } from 'react';
import { getLeaderboard, getMyRank } from '../utils/supabaseClient';
import './Leaderboard.css';

const Leaderboard = ({ user, refreshTrigger }) => {
  const [leaderboard, setLeaderboard] = useState([]);
  const [myRank, setMyRank] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLeaderboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger]);

  const fetchLeaderboard = async () => {
    setLoading(true);

    // Fetch top 10 leaderboard
    const { data: leaderboardData, error: leaderboardError } = await getLeaderboard(10);

    // Fetch current user's rank if logged in
    let myRankData = null;
    if (user) {
      const { data: rankData } = await getMyRank();
      myRankData = rankData;
    }

    if (!leaderboardError) {
      setLeaderboard(leaderboardData || []);
    }

    setMyRank(myRankData);
    setLoading(false);
  };

  const getRankIcon = (rank) => {
    switch (rank) {
      case 1:
        return '🥇';
      case 2:
        return '🥈';
      case 3:
        return '🥉';
      default:
        return `#${rank}`;
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return '刚刚';
    if (diffMins < 60) return `${diffMins}分钟前`;
    if (diffHours < 24) return `${diffHours}小时前`;
    if (diffDays < 7) return `${diffDays}天前`;
    return date.toLocaleDateString('zh-CN');
  };

  return (
    <div className="leaderboard">
      <div className="leaderboard-header">
        <h2>🏆 排行榜</h2>
        <button onClick={fetchLeaderboard} className="refresh-btn" title="刷新">
          🔄
        </button>
      </div>

      {myRank && myRank.has_score && (
        <div className="my-rank-card">
          <div className="my-rank-info">
            <span className="my-rank-label">我的排名</span>
            <span className="my-rank-position">{getRankIcon(myRank.rank)}</span>
            <span className="my-rank-score">{myRank.score} 分</span>
          </div>
        </div>
      )}

      <div className="leaderboard-content">
        {loading ? (
          <div className="leaderboard-loading">加载中...</div>
        ) : leaderboard.length === 0 ? (
          <div className="leaderboard-empty">暂无排行榜数据</div>
        ) : (
          <table className="leaderboard-table">
            <thead>
              <tr>
                <th>排名</th>
                <th>玩家</th>
                <th>分数</th>
                <th>长度</th>
                <th>时间</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.map((entry) => (
                <tr
                  key={entry.rank}
                  className={user && myRank?.username === entry.username ? 'my-entry' : ''}
                >
                  <td className="rank-cell">{getRankIcon(entry.rank)}</td>
                  <td className="username-cell">{entry.username}</td>
                  <td className="score-cell">{entry.score}</td>
                  <td className="length-cell">{entry.game_length}</td>
                  <td className="date-cell">{formatDate(entry.achieved_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default Leaderboard;
