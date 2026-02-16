'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { Calendar as CalIcon, ChevronLeft, ChevronRight, Copy, Grid3X3, CalendarDays, List, UserCheck, Star, Trash2 } from 'lucide-react';

const PERIODS = [1, 2, 3, 4, 5, 6];
const getMonday = (d: Date) => { const date = new Date(d); const day = date.getDay(); const diff = date.getDate() - day + (day === 0 ? -6 : 1); return new Date(date.setDate(diff)); };
const addDays = (date: Date, days: number) => { const result = new Date(date); result.setDate(result.getDate() + days); return result; };
const formatDate = (date: Date) => date.toISOString().split('T')[0];

export default function SchedulePage() {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<'week' | 'month' | 'year'>('week');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [weekDates, setWeekDates] = useState<Date[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // モーダル用
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<{date: string, period: number, id?: number, type: 'course'|'special', subjectId?: number} | null>(null);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [enrolledStudents, setEnrolledStudents] = useState<any[]>([]);
  const [specialActivityDetail, setSpecialActivityDetail] = useState<any>(null); // 特活の詳細用

  useEffect(() => { const mon = getMonday(currentDate); setWeekDates(Array.from({ length: 7 }, (_, i) => addDays(mon, i))); }, [currentDate]);

  const fetchData = async () => {
    setLoading(true);
    // 科目マスタ
    const { data: subData } = await supabase.from('subjects').select('*').order('id');
    setSubjects(subData || []);

    // 日付範囲の決定
    let startStr = '', endStr = '';
    if (viewMode === 'week') {
      startStr = formatDate(weekDates[0]);
      endStr = formatDate(weekDates[6]);
    } else if (viewMode === 'month') {
      startStr = formatDate(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1));
      endStr = formatDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0));
    } else {
      startStr = formatDate(new Date(currentDate.getFullYear(), 0, 1));
      endStr = formatDate(new Date(currentDate.getFullYear(), 11, 31));
    }

    // 1. 通常授業の取得
    const courses = await supabase.from('course_schedules')
      .select('id, date, period, teacher_name, subjects(id, name)')
      .gte('date', startStr).lte('date', endStr);

    // 2. 特別活動の取得
    const specials = await supabase.from('special_activities')
      .select('*')
      .order('created_at', { ascending: false }); // 全件取得してJSで展開（件数が少ない前提）

    // 特活データを「授業コマ形式」に展開・変換
    const expandedSpecials: any[] = [];
    specials.data?.forEach(act => {
      // schedule_config (JSON) があればそれを使う、なければ旧形式(date[], period[])を使う
      const configs = act.schedule_config || (act.date || []).map((d:string) => ({ date: d, periods: act.period || [] }));
      
      configs.forEach((conf: any) => {
        if (conf.date >= startStr && conf.date <= endStr) {
          conf.periods.forEach((p: number) => {
            expandedSpecials.push({
              id: act.id, // 特活ID
              date: conf.date,
              period: p,
              teacher_name: '特別活動',
              subjects: { id: 0, name: act.title }, // 擬似的な科目オブジェクト
              type: 'special',
              original: act // 元データ保持
            });
          });
        }
      });
    });

    // 結合してセット
    const merged = [
      ...(courses.data || []).map(c => ({ ...c, type: 'course' })),
      ...expandedSpecials
    ];
    setSchedules(merged);
    setLoading(false);
  };

  useEffect(() => { if (weekDates.length > 0) fetchData(); }, [weekDates, viewMode, currentDate]);

  // 出席名簿取得 (通常授業のみ)
  const fetchStudents = async (subjectId: number) => {
    const { data } = await supabase.from('enrollments').select(`id, profiles(name), progress(id, schooling_attended, subjects(required_schooling))`).eq('subject_id', subjectId);
    setEnrolledStudents(data || []);
  };

  // 特活の参加者取得
  const fetchSpecialParticipants = async (activityId: number) => {
    const { data } = await supabase.from('activity_registrations').select(`id, profiles:student_id(name), status`).eq('activity_id', activityId);
    // 形式を合わせる
    setEnrolledStudents(data?.map(d => ({
      profiles: d.profiles,
      progress: [{ schooling_attended: d.status === 'attended' ? '済' : '未', subjects: { required_schooling: '-' }, reg_id: d.id }]
    })) || []);
  };

  const handleCellClick = (dateStr: string, period: number) => {
    const sch = schedules.find(s => s.date === dateStr && s.period === period);
    
    // 新規登録 or 通常授業 or 特別活動で分岐
    if (sch?.type === 'special') {
      setEditingSlot({ date: dateStr, period, id: sch.id, type: 'special' });
      setSpecialActivityDetail(sch.original);
      fetchSpecialParticipants(sch.id);
    } else {
      setEditingSlot({ date: dateStr, period, id: sch?.id, type: 'course', subjectId: sch?.subjects?.id });
      setSelectedSubject(sch?.subjects?.id || '');
      setTeacherName(sch?.teacher_name || '');
      setSpecialActivityDetail(null);
      if (sch?.subjects?.id) fetchStudents(sch.subjects.id);
      else setEnrolledStudents([]);
    }
    setIsModalOpen(true);
  };

  // 通常授業の保存
  const saveCourse = async () => {
    if (!selectedSubject) return;
    if (editingSlot?.id) await supabase.from('course_schedules').delete().eq('id', editingSlot.id);
    await supabase.from('course_schedules').insert({ subject_id: selectedSubject, date: editingSlot?.date, period: editingSlot?.period, teacher_name: teacherName });
    fetchData(); setIsModalOpen(false);
  };

  // 通常授業の削除
  const deleteCourse = async () => {
    if (editingSlot?.id) await supabase.from('course_schedules').delete().eq('id', editingSlot.id);
    fetchData(); setIsModalOpen(false);
  };

  // 特活出席処理
  const markSpecialAttendance = async (regId: number) => {
    await supabase.from('activity_registrations').update({ status: 'attended' }).eq('id', regId);
    if(editingSlot?.id) fetchSpecialParticipants(editingSlot.id);
  };

  // 通常授業出席処理
  const markCourseAttendance = async (progId: number, cur: number) => {
    await supabase.from('progress').update({ schooling_attended: cur + 1 }).eq('id', progId);
    if(editingSlot?.subjectId) fetchStudents(editingSlot.subjectId);
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3"><CalIcon className="text-blue-600 w-8 h-8"/><h1 className="text-2xl font-black text-slate-800">スクーリング管理</h1></div>
          <div className="flex bg-white border rounded-xl p-1 shadow-sm">
            {['week', 'month', 'year'].map(m => <button key={m} onClick={() => setViewMode(m as any)} className={`px-4 py-2 rounded-lg text-sm font-bold ${viewMode === m ? 'bg-blue-600 text-white' : 'text-slate-500'}`}>{m === 'week' ? '週間' : m === 'month' ? '月間' : '年間'}</button>)}
          </div>
          <button onClick={() => router.push('/')} className="font-bold text-slate-400">戻る</button>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-sm border flex justify-between items-center">
          <button onClick={() => setCurrentDate(addDays(currentDate, -7))}><ChevronLeft/></button>
          <span className="text-xl font-black">{currentDate.getFullYear()}年 {currentDate.getMonth()+1}月</span>
          <button onClick={() => setCurrentDate(addDays(currentDate, 7))}><ChevronRight/></button>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
          {viewMode === 'week' ? (
            <table className="w-full border-collapse table-fixed">
              <thead><tr className="bg-slate-50 border-b"><th className="p-4 w-16">時限</th>{weekDates.map(d => <th key={d.toString()} className="p-4 border-l text-center font-bold">{d.getMonth()+1}/{d.getDate()}</th>)}</tr></thead>
              <tbody>{PERIODS.map(p => <tr key={p} className="border-b"><td className="p-4 text-center font-bold bg-slate-50">{p}</td>{weekDates.map(d => {
                const dateStr = formatDate(d);
                const sch = schedules.find(s => s.date === dateStr && s.period === p);
                const isSpecial = sch?.type === 'special';
                return (
                  <td key={dateStr} onClick={() => handleCellClick(dateStr, p)} className={`p-1 border-l cursor-pointer hover:bg-slate-50 transition h-24 align-top`}>
                    {sch && (
                      <div className={`w-full h-full p-2 rounded-xl text-xs font-bold flex flex-col justify-center items-center text-center ${isSpecial ? 'bg-purple-100 text-purple-800' : 'bg-blue-50 text-blue-800'}`}>
                        {isSpecial && <Star className="w-3 h-3 mb-1"/>}
                        {sch.subjects.name}
                        <div className="mt-1 opacity-70">{sch.teacher_name}</div>
                      </div>
                    )}
                  </td>
                );
              })}</tr>)}</tbody>
            </table>
          ) : <div className="p-10 text-center text-slate-400">月間・年間ビューは省略</div>}
        </div>
      </div>

      {/* 編集モーダル */}
      {isModalOpen && editingSlot && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl flex h-[80vh] overflow-hidden">
            {/* 左：設定 */}
            <div className="p-8 border-r w-1/3 bg-slate-50">
              <h2 className="text-xl font-black mb-6">{editingSlot.date} ({editingSlot.period}限)</h2>
              
              {editingSlot.type === 'special' ? (
                <div className="space-y-4">
                  <div className="bg-purple-100 text-purple-800 p-4 rounded-xl font-bold">
                    <Star className="w-5 h-5 mb-2"/>
                    特別活動：{specialActivityDetail?.title}
                  </div>
                  <p className="text-xs text-slate-500">※特別活動の内容変更はトップページの設定から行ってください。</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div><label className="text-xs font-bold text-slate-400">科目</label>
                    <select value={selectedSubject} onChange={e => { setSelectedSubject(e.target.value); if(e.target.value) fetchStudents(Number(e.target.value)); }} className="w-full p-3 border rounded-xl font-bold">
                      <option value="">選択</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div><label className="text-xs font-bold text-slate-400">教員名</label><input type="text" value={teacherName} onChange={e => setTeacherName(e.target.value)} className="w-full p-3 border rounded-xl" /></div>
                  <button onClick={saveCourse} className="w-full bg-blue-600 text-white p-3 rounded-xl font-bold">保存</button>
                  {editingSlot.id && <button onClick={deleteCourse} className="w-full text-red-500 p-3 font-bold"><Trash2 className="inline w-4 h-4"/> 削除</button>}
                </div>
              )}
              <button onClick={() => setIsModalOpen(false)} className="w-full mt-4 text-slate-400 font-bold">閉じる</button>
            </div>

            {/* 右：名簿 */}
            <div className="p-8 flex-1 overflow-y-auto">
              <h3 className="font-bold mb-4 flex items-center gap-2"><UserCheck/> {editingSlot.type === 'special' ? '参加申込者' : '履修生徒'}</h3>
              <div className="space-y-2">
                {enrolledStudents.map((s, i) => (
                  <div key={i} className="flex justify-between items-center p-3 border rounded-xl">
                    <div><div className="font-bold">{s.profiles?.name}</div><div className="text-[10px] text-slate-400">状況: {s.progress[0]?.schooling_attended}</div></div>
                    {editingSlot.type === 'special' ? (
                      <button onClick={() => markSpecialAttendance(s.progress[0].reg_id)} disabled={s.progress[0].schooling_attended === '済'} className="bg-purple-600 text-white px-3 py-1 rounded-lg text-xs font-bold disabled:opacity-50">出席済にする</button>
                    ) : (
                      <button onClick={() => markCourseAttendance(s.progress[0].id, s.progress[0].schooling_attended)} className="bg-blue-600 text-white px-3 py-1 rounded-lg text-xs font-bold">出席 +1</button>
                    )}
                  </div>
                ))}
                {enrolledStudents.length === 0 && <div className="text-center py-10 text-slate-300">対象者なし</div>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}