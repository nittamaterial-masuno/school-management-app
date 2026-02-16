'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Calendar, Star, MapPin } from 'lucide-react';

const PERIODS = [1, 2, 3, 4, 5, 6];
const DAYS = ['月', '火', '水', '木', '金', '土', '日'];

export default function StudentSchedulePage() {
  const router = useRouter();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [scheduleData, setScheduleData] = useState<any[]>([]);
  const [weekDates, setWeekDates] = useState<Date[]>([]);

  useEffect(() => {
    // 今週の月曜〜日曜の日付配列を生成
    const d = new Date(currentDate);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    const dates = Array.from({ length: 7 }, (_, i) => {
      const temp = new Date(monday);
      temp.setDate(monday.getDate() + i);
      return temp;
    });
    setWeekDates(dates);
  }, [currentDate]);

  useEffect(() => {
    const fetch = async () => {
      if (weekDates.length === 0) return;
      const start = weekDates[0].toISOString().split('T')[0];
      const end = weekDates[6].toISOString().split('T')[0];
      
      const { data: { user } } = await supabase.auth.getUser();
      const { data: enrolls } = await supabase.from('enrollments').select('subject_id').eq('student_id', user?.id);
      const subIds = enrolls?.map((e:any) => e.subject_id) || [];

      // 授業と特別活動を同時取得
      const [courses, specials, myRegs] = await Promise.all([
        supabase.from('course_schedules').select('*, subjects(name)').in('subject_id', subIds).gte('date', start).lte('date', end),
        supabase.from('special_activities').select('*').gte('date', start).lte('date', end),
        supabase.from('activity_registrations').select('activity_id').eq('student_id', user?.id)
      ]);

      // データを統合
      const merged = [
        ...(courses.data || []).map((c:any) => ({ ...c, type: 'course', title: c.subjects.name, periods: [c.period] })),
        ...(specials.data || []).map((s:any) => ({ 
          ...s, 
          type: 'special', 
          title: s.title, 
          periods: s.period, // 配列
          isRegistered: myRegs.data?.some((r:any) => r.activity_id === s.id) 
        }))
      ];
      setScheduleData(merged);
    };
    fetch();
  }, [weekDates]);

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button onClick={() => router.push('/')} className="flex items-center gap-2 font-bold text-slate-500 hover:text-slate-800"><ChevronLeft/> 戻る</button>
          <div className="flex items-center gap-4 bg-white px-4 py-2 rounded-xl shadow-sm">
            <button onClick={() => setCurrentDate(new Date(currentDate.setDate(currentDate.getDate() - 7)))}>◀</button>
            <span className="font-black text-lg">{weekDates[0]?.toLocaleDateString()} の週</span>
            <button onClick={() => setCurrentDate(new Date(currentDate.setDate(currentDate.getDate() + 7)))}>▶</button>
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-sm border overflow-hidden">
          <table className="w-full border-collapse table-fixed">
            <thead>
              <tr className="bg-slate-50 border-b">
                <th className="p-4 w-16 text-center text-slate-400 font-bold">時限</th>
                {weekDates.map((d, i) => (
                  <th key={i} className={`p-4 border-l text-center ${d.toISOString().split('T')[0] === new Date().toISOString().split('T')[0] ? 'bg-blue-50 text-blue-600' : 'text-slate-700'}`}>
                    <div className="text-sm font-black">{d.getDate()}日 ({DAYS[i]})</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERIODS.map(p => (
                <tr key={p} className="border-b last:border-0 h-32">
                  <td className="p-4 text-center font-black text-slate-300 bg-slate-50/50">{p}</td>
                  {weekDates.map((d, i) => {
                    const dateStr = d.toISOString().split('T')[0];
                    // その日のその時限にある予定を探す
                    const items = scheduleData.filter(item => item.date === dateStr && item.periods.includes(p));
                    
                    return (
                      <td key={i} className="p-1 border-l align-top hover:bg-slate-50 transition">
                        {items.map((item, idx) => (
                          <div key={idx} className={`m-1 p-2 rounded-xl text-xs font-bold shadow-sm mb-1 ${
                            item.type === 'special' 
                              ? item.isRegistered ? 'bg-purple-100 text-purple-800 border border-purple-200' : 'bg-white border-2 border-dashed border-slate-300 text-slate-400'
                              : 'bg-blue-50 text-blue-700 border border-blue-100'
                          }`}>
                            <div className="flex items-center gap-1 mb-1">
                              {item.type === 'special' ? <Star className="w-3 h-3"/> : <MapPin className="w-3 h-3"/>}
                              <span className="truncate">{item.title}</span>
                            </div>
                            {item.type === 'special' && !item.isRegistered && <div className="text-[9px] text-center bg-slate-200 rounded px-1 mt-1">未登録</div>}
                          </div>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}