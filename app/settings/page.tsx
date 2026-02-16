'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Mail, Save, User } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function SettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [currentEmail, setCurrentEmail] = useState('');

  // 画面を開いた時に、今のメールアドレスを取得する
  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user && user.email) {
        setCurrentEmail(user.email);
        // もし「仮のアドレス」なら、入力欄は空にしておく
        if (!user.email.includes('@kanon-high.jp')) {
          setEmail(user.email);
        }
      } else {
        router.push('/login'); // ログインしてなければ追い出す
      }
    };
    getUser();
  }, [router]);

  // メールアドレス更新処理
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      // 1. Supabaseのログイン情報を書き換える
      const { data, error } = await supabase.auth.updateUser({
        email: email
      });

      if (error) throw error;

      // 2. 成功したら表示を更新
      if (data.user) {
        setCurrentEmail(data.user.email || '');
        setMessage('✅ メールアドレスを更新しました！次からこのアドレスでログインできます。');
      }
      
    } catch (err: any) {
      setMessage(`❌ エラー: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-md mx-auto bg-white rounded-xl shadow-sm p-6 mt-10">
        <h1 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
          <User className="w-6 h-6" />
          アカウント設定
        </h1>

        <div className="mb-6 p-4 bg-blue-50 rounded-lg text-sm text-blue-800">
          <p className="font-bold">現在のログインID (Email):</p>
          <p className="font-mono mt-1">{currentEmail}</p>
        </div>

        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              新しいメールアドレス
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="taro@gmail.com"
                required
              />
            </div>
            <p className="text-xs text-slate-500 mt-2">
              ※ 変更すると、次回から学籍番号の代わりにこのメールアドレスでもログインできるようになります。
            </p>
          </div>

          {message && (
            <div className={`text-sm p-3 rounded-lg ${message.includes('✅') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-3 rounded-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {loading ? '更新中...' : '変更を保存する'}
          </button>
        </form>
        
        <div className="mt-6 text-center">
          <a href="/" className="text-sm text-slate-500 hover:underline">
            ← トップページに戻る
          </a>
        </div>
      </div>
    </div>
  );
}