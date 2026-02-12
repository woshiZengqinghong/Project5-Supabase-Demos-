import { createClient } from '@supabase/supabase-js';

// Get Supabase URL and anon key from environment variables
// You need to create a .env.local file with:
// VITE_SUPABASE_URL=your_supabase_project_url
// VITE_SUPABASE_ANON_KEY=your_supabase_anon_key

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'Missing Supabase environment variables. Please create a .env.local file with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  );
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '');

// Auth helper functions
export const signUp = async (email, password, username) => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username,
      },
    },
  });
  return { data, error };
};

export const signIn = async (email, password) => {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  return { data, error };
};

export const signOut = async () => {
  const { error } = await supabase.auth.signOut();
  return { error };
};

export const getCurrentUser = async () => {
  const { data: { user } } = await supabase.auth.getUser();
  return user;
};

// Leaderboard functions
export const submitScore = async (score, gameLength) => {
  const { data, error } = await supabase.rpc('submit_score', {
    p_score: score,
    p_game_length: gameLength,
  });
  return { data, error };
};

export const getLeaderboard = async (limit = 10) => {
  const { data, error } = await supabase.rpc('get_leaderboard', {
    limit_count: limit,
  });
  return { data, error };
};

export const getMyRank = async () => {
  const { data, error } = await supabase.rpc('get_my_rank');
  return { data, error };
};

// Profile functions
export const updateProfile = async (updates) => {
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', (await getCurrentUser())?.id)
    .select()
    .single();
  return { data, error };
};

export const getProfile = async (userId) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  return { data, error };
};
