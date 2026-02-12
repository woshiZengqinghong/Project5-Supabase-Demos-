import React, { useState, useEffect } from 'react';
import { supabase, signUp, signIn, signOut, getCurrentUser } from '../utils/supabaseClient';
import './Auth.css';

const Auth = ({ onAuthChange }) => {
  const [mode, setMode] = useState('login'); // 'login' or 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);

  // Check for existing session on mount
  useEffect(() => {
    checkUser();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user || null;
      setUser(currentUser);
      onAuthChange(currentUser);
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkUser = async () => {
    const currentUser = await getCurrentUser();
    setUser(currentUser);
    onAuthChange(currentUser);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (mode === 'signup') {
        if (!username.trim()) {
          setError('请输入用户名');
          setLoading(false);
          return;
        }
        const { data, error } = await signUp(email, password, username.trim());
        if (error) throw error;
        // After signup, user needs to verify email (if enabled) or is automatically logged in
        setUser(data.user);
        onAuthChange(data.user);
      } else {
        const { data, error } = await signIn(email, password);
        if (error) throw error;
        setUser(data.user);
        onAuthChange(data.user);
      }
    } catch (err) {
      setError(err.message || '操作失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    const { error } = await signOut();
    if (!error) {
      setUser(null);
      onAuthChange(null);
      setEmail('');
      setPassword('');
      setUsername('');
    }
  };

  if (user) {
    return (
      <div className="auth-container">
        <div className="auth-card logged-in">
          <div className="user-info">
            <span className="welcome-text">欢迎, {user.user_metadata?.username || user.email}!</span>
          </div>
          <button onClick={handleSignOut} className="auth-btn logout-btn">
            退出登录
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>{mode === 'login' ? '登录' : '注册'}</h2>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <input
              type="email"
              placeholder="邮箱"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="auth-input"
            />
          </div>

          <div className="form-group">
            <input
              type="password"
              placeholder="密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="auth-input"
            />
          </div>

          {mode === 'signup' && (
            <div className="form-group">
              <input
                type="text"
                placeholder="用户名"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="auth-input"
              />
            </div>
          )}

          <button type="submit" disabled={loading} className="auth-btn submit-btn">
            {loading ? '处理中...' : mode === 'login' ? '登录' : '注册'}
          </button>
        </form>

        <div className="auth-switch">
          {mode === 'login' ? (
            <>
              还没有账号?{' '}
              <button onClick={() => setMode('signup')} className="link-btn">
                立即注册
              </button>
            </>
          ) : (
            <>
              已有账号?{' '}
              <button onClick={() => setMode('login')} className="link-btn">
                立即登录
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Auth;
