'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { BarChart3, Users, BookOpen, ChevronRight, Loader2 } from 'lucide-react';

export default function DemandPage() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<any[]>([]);

  const fetchDemandData = async () => {
    setLoading(true);
    // 1. 科目ごとの履修者数を集計
    const { data: demandData } = await supabase
      .from('subjects')
      .select(`
        id, name, required_reports,
        enrollments (count)
      `);

    // 2. 詳細な進捗リストも取得
    const { data: progressData } = await supabase
      .from('enrollments')
      .select(`
        subject_id,
        profiles(name),
        progress(reports_completed)
      `);

    // データを結合
    const formatted = demandData?.map(sub => ({
      ...sub,
      studentCount: sub.enrollments[0]?.count || 0,
      students: progressData?.filter(p => p.subject_id === sub.id) || []
    })) || [];

    setSummary(formatted);
    setLoading(false);
  };

  useEffect(() => { fetchDemandData(); }, []);

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-blue-600" /></div>;

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex justify-between items-end mb-8">
          <div>
            <h1 className="text-3xl font-black text-slate-800 flex items-center gap-2">
              <BarChart3 className="text-blue-600" /> 履修需要・進捗統計
            </h1>
            <p className="text-slate-500">時間割作成の参考に、生徒の希望と現在の進み具合を確認します。</p>
          </div>
          <button onClick={() => window.history.back()} className="text-sm text-slate-400 hover:text-slate-600">戻る</button>
        </div>

        <div className="grid gap-6">
          {summary.map((sub) => (
            <div key={sub.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="bg-blue-50 p-4 rounded-xl">
                    <BookOpen className="text-blue-600 w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-slate-800">{sub.name}</h2>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="flex items-center gap-1 text-sm text-slate-500">
                        <Users className="w-4 h-4" /> 履修希望: <b className="text-slate-800">{sub.studentCount}名</b>
                      </span>
                    </div>
                  </div>
                </div>

                {/* 簡易統計：レポート完了率の平均など */}
                <div className="bg-slate-50 px-4 py-2 rounded-lg border">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">全生徒の平均進捗</div>
                  <div className="text-lg font-black text-blue-600">
                    {sub.studentCount > 0 
                      ? Math.round((sub.students.reduce((acc:any, curr:any) => acc + (curr.progress[0]?.reports_completed || 0), 0) / (sub.studentCount * sub.required_reports)) * 100)
                      : 0}%
                  </div>
                </div>
              </div>

              {/* 生徒別詳細リスト（折りたたみっぽく表示） */}
              <div className="bg-slate-50/50 border-t px-6 py-4">
                <div className="text-xs font-bold text-slate-400 mb-3">生徒別レポート提出状況</div>
                <div className="flex flex-wrap gap-2">
                  {sub.students.map((s: any, i: number) => (
                    <div key={i} className="bg-white border rounded-lg px-3 py-1.5 text-xs flex items-center gap-2 shadow-sm">
                      <span className="font-bold text-slate-700">{s.profiles.name}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                        (s.progress[0]?.reports_completed || 0) >= sub.required_reports ? 'bg-green-100 text-green-600' : 'bg-blue-100 text-blue-600'
                      }`}>
                        {s.progress[0]?.reports_completed || 0} / {sub.required_reports}
                      </span>
                    </div>
                  ))}
                  {sub.studentCount === 0 && <span className="text-slate-400 text-xs italic">希望者はいません</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}