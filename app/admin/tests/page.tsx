'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { Calendar as CalIcon, ChevronLeft, ChevronRight, X, Save, Trash2, Plus, GraduationCap, CheckCircle2, Loader2 } from 'lucide-react';

const getMonday = (d: Date) => { const date = new Date(d); const day = date.getDay(); const diff = date.getDate() - day + (day === 0 ? -6 : 1); return new Date(date.setDate(diff)); };
const addDays = (date: Date, days: number) => { const result = new Date(date); result.setDate(result.getDate() + days); return result; };
const formatDate = (date: Date) => date.toISOString().split('T')[0];

export default function TestManagementPage() {
  const router = useRouter();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [weekDates, setWeekDates] = useState<Date[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [testSchedules, setTestSchedules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<{date: string, period: number, id?: number, subjectId?: number} | null>(null);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [enrolledStudents, setEnrolledStudents] = useState<any[]>([]);
  const [markingId, setMarkingId] = useState<number | null>(null);

  useEffect(() => { setWeekDates(Array.from({ length: 7 }, (_, i) => addDays(getMonday(currentDate), i))); }, [currentDate]);

  const fetchData = async () => {
    setLoading(true);
    const { data: subData } = await supabase.from('subjects').select('*').order('id');
    setSubjects(subData || []);
    const { data: tsData } = await supabase.from('test_schedules').select('*, subjects(id, name)').gte('date', formatDate(weekDates[0])).lte('date', formatDate(weekDates[6]));
    setTestSchedules(tsData || []);
    setLoading(false);
  };

  useEffect(() => { if (weekDates.length > 0) fetchData(); }, [weekDates]);

  const fetchStudents = async (subjectId: number) => {
    const { data } = await supabase.from('enrollments').select(`id, profiles(name), progress(id, tests_completed, subjects(required_tests))`).eq('subject_id', subjectId);
    setEnrolledStudents(data || []);
  };

  const handleCellClick = (dateStr: string, period: number) => {
    const ts = testSchedules.find(t => t.date === dateStr && t.period === period);
    setEditingSlot({ date: dateStr, period, id: ts?.id, subjectId: ts?.subjects?.id });
    setSelectedSubject(ts?.subjects?.id || '');
    setTeacherName(ts?.teacher_name || '');
    if (ts?.subjects?.id) fetchStudents(ts.subjects.id);
    else setEnrolledStudents([]);
    setIsModalOpen(true);
  };

  const markPassed = async (progressId: number, current: number) => {
    setMarkingId(progressId);
    await supabase.from('progress').update({ tests_completed: current + 1 }).eq('id', progressId);
    if (editingSlot?.subjectId) fetchStudents(editingSlot.subjectId);
    setMarkingId(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-black text-slate-800 flex items-center gap-3"><GraduationCap className="text-green-600 w-8 h-8"/> テスト日程管理</h1>
          <button onClick={() => router.push('/')} className="text-slate-400 font-bold">戻る</button>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
          <table className="w-full border-collapse">
            <thead><tr className="bg-slate-50 border-b"><th className="p-4 border-r w-20 text-xs font-bold text-slate-400">時限</th>{weekDates.map(d => <th key={d.toString()} className="p-4 border-r text-center"><div className="text-sm font-black text-slate-700">{d.getMonth()+1}/{d.getDate()}</div></th>)}</tr></thead>
            <tbody>
              {[1,2,3,4,5,6].map(p => (
                <tr key={p} className="border-b last:border-0">
                  <td className="p-4 border-r text-center font-black text-slate-400 bg-slate-50/50">{p}</td>
                  {weekDates.map(d => {
                    const dateStr = formatDate(d);
                    const ts = testSchedules.find(t => t.date === dateStr && t.period === p);
                    return (
                      <td key={dateStr} onClick={() => handleCellClick(dateStr, p)} className={`p-2 h-24 border-r cursor-pointer transition-all ${ts ? 'bg-green-50/50 hover:bg-green-100/50' : 'hover:bg-slate-50'}`}>
                        {ts && <div className="text-[10px] font-black text-green-800 text-center bg-green-100 p-2 rounded-lg border border-green-200">{ts.subjects.name}<br/>(試験)</div>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && editingSlot && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl flex h-[80vh] overflow-hidden">
            <div className="p-8 border-r md:w-1/3 bg-slate-50/50 space-y-4">
              <h2 className="text-xl font-black">試験設定</h2>
              <div><label className="text-[10px] font-black text-slate-400">科目</label>
                <select value={selectedSubject} onChange={e => { setSelectedSubject(e.target.value); if(e.target.value) fetchStudents(Number(e.target.value)); }} className="w-full p-3 bg-white border rounded-xl font-bold">
                  {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <button onClick={async () => {
                if(selectedSubject) {
                  if(editingSlot.id) await supabase.from('test_schedules').delete().eq('id', editingSlot.id);
                  await supabase.from('test_schedules').insert({ subject_id: selectedSubject, date: editingSlot.date, period: editingSlot.period });
                  fetchData(); setIsModalOpen(false);
                }
              }} className="w-full bg-green-600 text-white p-3 rounded-xl font-bold">保存</button>
              <button onClick={() => setIsModalOpen(false)} className="w-full text-slate-400 font-bold">閉じる</button>
            </div>
            <div className="p-8 flex-1 overflow-y-auto bg-white">
              <h3 className="text-xl font-black mb-6 flex items-center gap-2"><CheckCircle2 className="text-green-500"/> 受験者名簿（合格登録）</h3>
              <div className="grid gap-3">
                {enrolledStudents.map((s, i) => (
                  <div key={i} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border">
                    <div><div className="font-black">{s.profiles.name}</div><div className="text-[10px] text-slate-400 font-bold">合格済み: {s.progress[0]?.tests_completed} / {s.progress[0]?.subjects?.required_tests}</div></div>
                    <button onClick={() => markPassed(s.progress[0].id, s.progress[0].tests_completed)} disabled={markingId === s.progress[0].id} className="bg-white text-green-600 px-4 py-2 rounded-xl text-xs font-black border hover:bg-green-600 hover:text-white transition shadow-sm">
                      {markingId === s.progress[0].id ? <Loader2 className="animate-spin w-4 h-4" /> : '合格にする'}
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