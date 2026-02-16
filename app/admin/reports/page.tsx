'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { Calendar as CalIcon, ChevronLeft, ChevronRight, X, Save, Trash2, Plus, FileText, CheckCircle, Loader2 } from 'lucide-react';

const getMonday = (d: Date) => { const date = new Date(d); const day = date.getDay(); const diff = date.getDate() - day + (day === 0 ? -6 : 1); return new Date(date.setDate(diff)); };
const addDays = (date: Date, days: number) => { const result = new Date(date); result.setDate(result.getDate() + days); return result; };
const formatDate = (date: Date) => date.toISOString().split('T')[0];

export default function ReportManagementPage() {
  const router = useRouter();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [weekDates, setWeekDates] = useState<Date[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [deadlines, setDeadlines] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<{date: string, id?: number, subjectId?: number} | null>(null);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [title, setTitle] = useState('');
  const [enrolledStudents, setEnrolledStudents] = useState<any[]>([]);
  const [markingId, setMarkingId] = useState<number | null>(null);

  useEffect(() => { setWeekDates(Array.from({ length: 7 }, (_, i) => addDays(getMonday(currentDate), i))); }, [currentDate]);

  const fetchData = async () => {
    setLoading(true);
    const { data: subData } = await supabase.from('subjects').select('*').order('id');
    setSubjects(subData || []);
    const { data: dlData } = await supabase.from('report_deadlines').select('*, subjects(id, name)').gte('date', formatDate(weekDates[0])).lte('date', formatDate(weekDates[6]));
    setDeadlines(dlData || []);
    setLoading(false);
  };

  useEffect(() => { if (weekDates.length > 0) fetchData(); }, [weekDates]);

  const fetchStudents = async (subjectId: number) => {
    const { data } = await supabase.from('enrollments').select(`id, profiles(name), progress(id, reports_completed, subjects(required_reports))`).eq('subject_id', subjectId);
    setEnrolledStudents(data || []);
  };

  const handleCellClick = (dateStr: string) => {
    const dl = deadlines.find(d => d.date === dateStr);
    setEditingSlot({ date: dateStr, id: dl?.id, subjectId: dl?.subjects?.id });
    setSelectedSubject(dl?.subjects?.id || '');
    setTitle(dl?.title || 'レポート締切');
    if (dl?.subjects?.id) fetchStudents(dl.subjects.id);
    else setEnrolledStudents([]);
    setIsModalOpen(true);
  };

  const receiveReport = async (progressId: number, current: number) => {
    setMarkingId(progressId);
    await supabase.from('progress').update({ reports_completed: current + 1 }).eq('id', progressId);
    if (editingSlot?.subjectId) fetchStudents(editingSlot.subjectId);
    setMarkingId(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-black text-slate-800 flex items-center gap-3"><FileText className="text-blue-600 w-8 h-8"/> レポート締切管理</h1>
          <button onClick={() => router.push('/')} className="text-slate-400 font-bold">戻る</button>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-sm border flex items-center justify-between">
          <button onClick={() => setCurrentDate(addDays(currentDate, -7))} className="p-2 border rounded-full"><ChevronLeft/></button>
          <span className="text-xl font-black">{currentDate.getFullYear()}年 {currentDate.getMonth() + 1}月</span>
          <button onClick={() => setCurrentDate(addDays(currentDate, 7))} className="p-2 border rounded-full"><ChevronRight/></button>
        </div>

        <div className="grid grid-cols-7 gap-4">
          {weekDates.map(d => {
            const dateStr = formatDate(d);
            const dls = deadlines.filter(dl => dl.date === dateStr);
            return (
              <div key={dateStr} onClick={() => handleCellClick(dateStr)} className="bg-white border rounded-2xl h-48 p-4 cursor-pointer hover:border-blue-300 transition shadow-sm">
                <div className="text-xs font-bold text-slate-400 mb-2">{d.getMonth()+1}/{d.getDate()} ({'日月火水木金土'[d.getDay()]})</div>
                {dls.map(dl => (
                  <div key={dl.id} className="bg-blue-50 text-blue-700 p-2 rounded-lg text-[10px] font-bold mb-1 border border-blue-100">
                    {dl.subjects.name}<br/>{dl.title}
                  </div>
                ))}
                <Plus className="w-4 h-4 text-slate-200 mt-auto"/>
              </div>
            );
          })}
        </div>
      </div>

      {isModalOpen && editingSlot && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl flex h-[80vh] overflow-hidden">
            <div className="p-8 border-r md:w-1/3 bg-slate-50/50 space-y-6">
              <h2 className="text-xl font-black">締切設定</h2>
              <input type="text" value={title} onChange={e => setTitle(e.target.value)} className="w-full p-3 border rounded-xl font-bold" placeholder="締切タイトル" />
              <select value={selectedSubject} onChange={e => { setSelectedSubject(e.target.value); if(e.target.value) fetchStudents(Number(e.target.value)); }} className="w-full p-3 border rounded-xl font-bold">
                <option value="">科目を選択</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <button onClick={async () => {
                if(selectedSubject) {
                  if(editingSlot.id) await supabase.from('report_deadlines').delete().eq('id', editingSlot.id);
                  await supabase.from('report_deadlines').insert({ subject_id: selectedSubject, date: editingSlot.date, title });
                  fetchData(); setIsModalOpen(false);
                }
              }} className="w-full bg-blue-600 text-white p-3 rounded-xl font-bold">保存</button>
              <button onClick={() => setIsModalOpen(false)} className="w-full text-slate-400 font-bold">閉じる</button>
            </div>
            <div className="p-8 flex-1 overflow-y-auto bg-white">
              <h3 className="text-xl font-black mb-6 flex items-center gap-2"><CheckCircle className="text-green-500"/> 未提出者リスト（受理登録）</h3>
              <div className="grid gap-3">
                {enrolledStudents.map((s, i) => (
                  <div key={i} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border">
                    <div><div className="font-black">{s.profiles.name}</div><div className="text-[10px] text-slate-400 font-bold">提出済み: {s.progress[0]?.reports_completed} / {s.progress[0]?.subjects?.required_reports}</div></div>
                    <button onClick={() => receiveReport(s.progress[0].id, s.progress[0].reports_completed)} disabled={markingId === s.progress[0].id} className="bg-white text-blue-600 px-4 py-2 rounded-xl text-xs font-black border hover:bg-blue-600 hover:text-white transition">
                      {markingId === s.progress[0].id ? <Loader2 className="animate-spin w-4 h-4" /> : 'レポート受理'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}