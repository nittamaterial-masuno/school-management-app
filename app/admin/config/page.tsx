'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { Settings, Save, AlertCircle, ShieldCheck } from 'lucide-react';

export default function AdminConfigPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<any>({
    total_graduation: 74,
    grade_standards: { "1": 25, "2": 25, "3": 24 }
  });

  useEffect(() => {
    const fetchConfig = async () => {
      const { data } = await supabase.from('school_config').select('value').eq('config_key', 'credit_requirements').single();
      if (data) setConfig(data.value);
      setLoading(false);
    };
    fetchConfig();
  }, []);

  const handleSave = async () => {
    const { error } = await supabase
      .from('school_config')
      .upsert({ config_key: 'credit_requirements', value: config }, { onConflict: 'config_key' });
    
    if (error) alert('保存に失敗しました');
    else alert('設定を更新しました！');
  };

  if (loading) return <div className="p-10 text-center">読み込み中...</div>;

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-2xl mx-auto space-y-8">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-black text-slate-800 flex items-center gap-3">
            <Settings className="text-blue-600" /> 学校・卒業要件設定
          </h1>
          <button onClick={() => router.push('/')} className="text-sm text-slate-400 font-bold">戻る</button>
        </div>

        <div className="bg-white rounded-3xl p-8 shadow-sm border space-y-8">
          {/* 卒業合計単位 */}
          <div className="space-y-4">
            <label className="text-sm font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-500" /> 卒業に必要な合計単位数
            </label>
            <input 
              type="number" 
              value={config.total_graduation} 
              onChange={e => setConfig({...config, total_graduation: Number(e.target.value)})}
              className="text-3xl font-black w-full p-4 bg-slate-50 border-0 rounded-2xl focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <hr />

          {/* 学年別標準単位 */}
          <div className="space-y-6">
            <label className="text-sm font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-orange-500" /> 学年別の標準取得単位（目標値）
            </label>
            <div className="grid grid-cols-3 gap-4">
              {["1", "2", "3"].map(grade => (
                <div key={grade} className="space-y-2">
                  <div className="text-xs font-bold text-slate-500 text-center">{grade}年生</div>
                  <input 
                    type="number" 
                    value={config.grade_standards[grade]} 
                    onChange={e => {
                      const newStandards = {...config.grade_standards, [grade]: Number(e.target.value)};
                      setConfig({...config, grade_standards: newStandards});
                    }}
                    className="w-full p-4 bg-slate-50 border-0 rounded-2xl text-center font-black text-xl"
                  />
                </div>
              ))}
            </div>
          </div>

          <button 
            onClick={handleSave}
            className="w-full bg-blue-600 text-white font-black py-5 rounded-3xl shadow-xl shadow-blue-100 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            <Save className="w-5 h-5" /> 設定を保存する
          </button>
        </div>

        <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100">
          <p className="text-xs text-blue-600 leading-relaxed font-medium">
            ※ ここで設定した数値は、全生徒のダッシュボードおよび履修計画画面の「目標バー」に即座に反映されます。<br />
            生徒個別の例外設定は、各生徒のプロフィール編集画面（開発予定）から行えます。
          </p>
        </div>
      </div>
    </div>
  );
}