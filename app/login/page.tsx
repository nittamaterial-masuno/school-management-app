'use client'; // ユーザーが操作する画面なので必須

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { GraduationCap, KeyRound, User } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ログイン処理
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    // 🪄 ここが魔法のトリック！
    // 入力されたIDに、勝手に学校のドメインをくっつけてメール形式にする
    const email = `${id.trim()}@kanon-high.jp`;

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      // 成功したらトップページへ
      router.push('/');
      router.refresh(); // 画面を更新してデータを読み込む
      
    } catch (err: any) {
      setError('IDまたはパスワードが違います');
    } finally {
      setLoading(false);
    }
  };

  // （開発用）新規登録処理
  // 本来は管理者が裏で作るものですが、テスト用にここから作れるようにしておきます
  const handleSignUp = async () => {
    const email = `${id.trim()}@kanon-high.jp`;
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name: '新規生徒' } // 初期データ
      }
    });
    if (error) alert(error.message);
    else alert('登録しました！そのままログインしてください。');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8">
        
        <div className="text-center mb-8">
          <div className="bg-blue-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
            <GraduationCap className="w-8 h-8 text-blue-600" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">ポータルサイト</h1>
          <p className="text-slate-500 text-sm">IDとパスワードを入力してください</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              学籍番号 / 職員ID
            </label>
            <div className="relative">
              <User className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
              <input
                type="text"
                value={id}
                onChange={(e) => setId(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="例: 24001"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              パスワード
            </label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="••••••••"
                required
              />
            </div>
          </div>

          {error && (
            <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg transition-all disabled:opacity-50"
          >
            {loading ? '認証中...' : 'ログイン'}
          </button>

          {/* 開発用の登録ボタン */}
          <button
            type="button"
            onClick={handleSignUp}
            className="w-full text-sm text-slate-400 hover:text-slate-600 mt-4 underline"
          >
            （開発用）このIDとパスワードで新規登録する
          </button>
        </form>
      </div>
    </div>
  );
}