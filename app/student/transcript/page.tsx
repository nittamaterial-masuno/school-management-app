'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Award, ChevronLeft, Book } from 'lucide-react';

export default function TranscriptPage() {
  const [records, setRecords] = useState<any[]>([]);

  useEffect(() => {
    const fetch = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const { data } = await supabase.from('enrollments').select('*, subjects(*)').eq('student_id', user?.id).eq('status', 'completed');
      setRecords(data || []);
    };
    fetch();
  }, []);

  return (
    <div className="min-h-screen bg-white p-8">
      <div className="max-w-3xl mx-auto space-y-8">
        <button onClick={() => window.history.back()} className="flex items-center gap-2 text-slate-400 font-bold hover:text-slate-800 transition"><ChevronLeft/> 戻る</button>
        <div className="text-center space-y-2">
          <Award className="w-12 h-12 text-blue-600 mx-auto" />
          <h1 className="text-3xl font-black">学習成績通知表</h1>
          <p className="text-slate-400 font-bold">これまでに取得した全単位の記録</p>
        </div>
        <div className="border-2 border-slate-100 rounded-3xl overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-slate-50">
              <tr><th className="p-4 font-black text-slate-500 uppercase text-xs">年度</th><th className="p-4 font-black text-slate-500 uppercase text-xs">科目名</th><th className="p-4 font-black text-slate-500 uppercase text-xs text-center">単位</th><th className="p-4 font-black text-slate-500 uppercase text-xs text-center">評価</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50/50 transition">
                  <td className="p-4 font-bold text-slate-400">{r.earned_year || '--'}</td>
                  <td className="p-4 font-black text-slate-800">{r.subjects.name}</td>
                  <td className="p-4 font-bold text-center">{r.subjects.credits}</td>
                  <td className="p-4 text-center"><span className="bg-blue-50 text-blue-600 px-3 py-1 rounded-lg font-black">{r.grade_value || '認'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {records.length === 0 && <div className="p-20 text-center text-slate-300 font-bold">まだ取得済みの単位はありません。</div>}
        </div>
      </div>
    </div>
  );
}