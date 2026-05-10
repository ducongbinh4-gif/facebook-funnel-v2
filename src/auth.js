import bcrypt from 'bcryptjs';
import { supabase } from './supabase.js';

export async function registerUser(username, password) {
  if (!username || !password) throw new Error('Thiếu tài khoản hoặc mật khẩu');

  const passwordHash = await bcrypt.hash(password, 10);

  const { error } = await supabase.from('app_users').insert({
    username,
    password_hash: passwordHash,
    role: 'admin'
  });

  if (error) throw new Error(error.message);
}

export async function loginUser(username, password) {
  if (!username || !password) throw new Error('Thiếu tài khoản hoặc mật khẩu');

  const { data: user, error } = await supabase
    .from('app_users')
    .select('*')
    .eq('username', username)
    .single();

  if (error || !user) throw new Error('Không tìm thấy tài khoản');

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) throw new Error('Sai mật khẩu');

  return { id: user.id, username: user.username, role: user.role || 'admin' };
}
