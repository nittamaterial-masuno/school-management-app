'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { BookOpen, CheckSquare, Square, Save, Target, Award, AlertCircle } from 'lucide-react';

// データの設計図（インターフェース）を定義
interface Subject {
  id: number;
  name: string;
  credits: number;
  required_reports: number;
  required_schooling: number;
  required_tests: number;
  is_mandatory: boolean;
}

export default function PlanPage() {
  const router = useRouter();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [config, setConfig] = useState<any>({ total_graduation: 74, grade_standards: { "1": 25, "2": 25, "3": 24 } });
  const [pastCredits, setPastCredits] = useState(0);
  const [loading, setLoading] = useState(true);
  const [userGrade, setUserGrade] = useState("1");

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const [confRes, profRes, subRes, enrollRes] = await Promise.all([
        supabase.from('school_config').select('value').eq('config_key', 'credit_requirements').single(),
        supabase.from('profiles').select('grade').eq('id', user.id).single(),
        supabase.from('subjects').select('*').order('is_mandatory', { ascending: false }),
        supabase.from('enrollments').select('subject_id, status, subjects(credits)').eq('student_id', user.id)
      ]);

      if (confRes.data) setConfig(confRes.data.value);
      if (profRes.data) setUserGrade(profRes.data.grade?.toString() || "1");
      setSubjects(subRes.data || []);

      // 過去の取得済み単位を計算（型を any で強制指定して never 回避）
      const completed = (enrollRes.data as any[])?.filter((e) => e.status === 'completed')
        .reduce((acc, curr) => {
          // Supabaseの結合データが配列かオブジェクトかに関わらず取得
          const subjectData = Array.isArray(curr.subjects) ? curr.subjects[0] : curr.subjects;
          const credits = subjectData?.credits || 0;
          return acc + credits;
        }, 0) || 0;
      
      setPastCredits(completed);

      const activeIds = new Set(enrollRes.data?.filter((e: any) => e.status === 'active').map((e: any) => e.subject_id));
      setSelectedIds(activeIds as Set<number>);
      setLoading(false);
    };
    init();
  }, []);

  // 今回選択している単位数の合計
  const totalSelectedCredits = subjects
    .filter(s => selectedIds.has(s.id))
    .reduce((acc, curr) => acc + (curr.credits || 0), 0);

  const totalProgressCredits = pastCredits + totalSelectedCredits;
  const gradeTarget = config.grade_standards[userGrade] || 25;

  const toggleSubject = (id: number) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedIds(newSet);
  };

  if (loading) return <div className="p-10 text-center font-bold text-slate-400">ロード中...</div>;

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        {/* ステータスパネル：進捗バー */}
        <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-200 grid md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <Target className="w-4 h-4" /> 卒業までの合計 ({totalProgressCredits} / {config.total_graduation})
            </h2>
            <div className="h-4 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner">
              <div 
                className="bg-blue-600 h-full transition-all duration-1000" 
                style={{ width: `${Math.min((totalProgressCredits / config.total_graduation) * 100, 100)}%` }}
              ></div>
            </div>
            <p className="text-xs text-slate-500 font-bold">既得: {pastCredits}単位 + 登録中: {totalSelectedCredits}単位</p>
          </div>
          <div className="space-y-4">
            <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <Award className="w-4 h-4" /> {userGrade}年次の目標 ({totalSelectedCredits} / {gradeTarget})
            </h2>
            <div className="h-4 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner">
              <div 
                className={`h-full transition-all duration-1000 ${totalSelectedCredits >= gradeTarget ? 'bg-green-500' : 'bg-orange-400'}`} 
                style={{ width: `${Math.min((totalSelectedCredits / gradeTarget) * 100, 100)}%` }}
              ></div>
            </div>
            <p className="text-[10px] font-bold text-slate-400">学年標準: {gradeTarget} 単位</p>
          </div>
        </div>

        {/* 科目選択リスト */}
        <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6 border-b bg-slate-50/50 flex justify-between items-center">
            <h1 className="text-xl font-black text-slate-800">履修希望科目の選択</h1>
            <div className="text-right">
              <div className="text-xs font-bold text-blue-600">現在選択中</div>
              <div className="text-2xl font-black text-slate-800">{totalSelectedCredits} <span className="text-sm">単位</span></div>
            </div>
          </div>
          <div className="p-6 grid gap-3">
            {subjects.map((sub) => {
              const isSelected = selectedIds.has(sub.id);
              return (
                <div 
                  key={sub.id}
                  onClick={() => toggleSubject(sub.id)}
                  className={`group relative flex items-center p-5 rounded-2xl border-2 transition-all cursor-pointer ${
                    isSelected ? 'border-blue-600 bg-blue-50/30' : 'border-slate-100 hover:border-slate-200'
                  }`}
                >
                  <div className={`mr-4 transition-colors ${isSelected ? 'text-blue-600' : 'text-slate-200'}`}>
                    {isSelected ? <CheckSquare className="w-7 h-7" /> : <Square className="w-7 h-7" />}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-black text-slate-800">{sub.name}</h3>
                      {sub.is_mandatory && (
                        <span className="text-[10px] bg-red-100 text-red-600 px-2 py-0.5 rounded-md font-black flex items-center gap-1 shadow-sm">
                          <AlertCircle className="w-3 h-3"/> 必須
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 font-bold mt-1 flex gap-4">
                      <span>{sub.credits} 単位</span>
                      <span className="opacity-50">|</span>
                      <span>レ: {sub.required_reports}枚</span>
                      <span className="opacity-50">|</span>
                      <span>出: {sub.required_schooling}回</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <button 
          onClick={async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            await supabase.from('enrollments').delete().eq('student_id', user.id).eq('status', 'active');
            const records = Array.from(selectedIds).map(id => ({ 
              student_id: user.id, 
              subject_id: id, 
              status: 'active' 
            }));
            await supabase.from('enrollments').insert(records);
            alert('履修プランを保存しました');
            router.push('/');
          }}
          className="w-full bg-slate-900 text-white font-black py-5 rounded-3xl shadow-xl shadow-slate-200 hover:translate-y-[-2px] active:translate-y-[0px] transition-all flex items-center justify-center gap-3"
        >
          <Save className="w-6 h-6" /> この内容で登録する
        </button>
      </div>
    </div>
  );
}