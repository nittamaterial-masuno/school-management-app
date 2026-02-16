'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { 
  BookOpen, CheckCircle, AlertTriangle, User, LogOut, 
  Loader2, PlusCircle, Calendar, Clock, BarChart3, 
  ListTodo, GraduationCap, FileText, Settings, Target, Award,
  FileUp, History, MapPin, Edit3, Save, X, ChevronRight, Star, Send,
  Type, CheckSquare, List, Trash2, Plus, Ban
} from 'lucide-react';

export default function Home() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]); 
  const [myEnrollments, setMyEnrollments] = useState<any[]>([]); 
  const [timeline, setTimeline] = useState<any[]>([]); 
  const [alerts, setAlerts] = useState<any[]>([]);
  const [config, setConfig] = useState<any>({ total_graduation: 74, grade_standards: { "1": 25, "2": 25, "3": 24 } });
  
  // 特活データ
  const [specialActivities, setSpecialActivities] = useState<any[]>([]);
  const [myActivityRegs, setMyActivityRegs] = useState<any[]>([]);
  const [selectedActivity, setSelectedActivity] = useState<any>(null);
  const [surveyAnswers, setSurveyAnswers] = useState<any>({}); 

  // モーダル管理
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<any>(null);
  
  // 特活作成・編集用ステート
  const [editingActivityId, setEditingActivityId] = useState<number | null>(null);
  const [newActivity, setNewActivity] = useState<{ title: string, schedules: { date: string, periods: number[] }[], deadline: string }>({ 
    title: '', 
    schedules: [{ date: '', periods: [] }], 
    deadline: '' 
  });
  const [formQuestions, setFormQuestions] = useState<any[]>([
    { id: 1, type: 'text', question: '参加の動機を教えてください', options: [] }
  ]);

  const fetchData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push('/login'); return; }

    const [confRes, profRes] = await Promise.all([
      supabase.from('school_config').select('value').eq('config_key', 'credit_requirements').single(),
      supabase.from('profiles').select('*').eq('id', user.id).single()
    ]);

    if (confRes.data) setConfig(confRes.data.value);
    setProfile(profRes.data);

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const { data: spActData } = await supabase.from('special_activities').select('*').order('created_at', { ascending: false });
    setSpecialActivities(spActData || []);

    if (profRes.data?.role === 'teacher') {
      const { data: allEnrollments } = await supabase.from('enrollments').select(`
        id, student_id, profiles!inner(*),
        subjects(name, required_reports, required_schooling, required_tests),
        progress(id, reports_completed, schooling_attended, tests_completed)
      `).order('student_id');

      const studentMap = new Map();
      allEnrollments?.forEach((item: any) => {
        const sId = item.student_id;
        if (!studentMap.has(sId)) studentMap.set(sId, { info: item.profiles, subjects: [] });
        const prog = item.progress?.[0] || { id: null, reports_completed: 0, schooling_attended: 0, tests_completed: 0 };
        studentMap.get(sId).subjects.push({
          progress_id: prog.id, subject: item.subjects.name,
          reports: { current: prog.reports_completed || 0, max: item.subjects.required_reports },
          schooling: { current: prog.schooling_attended || 0, max: item.subjects.required_schooling },
          tests: { current: prog.tests_completed || 0, max: item.subjects.required_tests }
        });
      });
      setStudents(Array.from(studentMap.values()));
    } else {
      const { data: enrolls } = await supabase.from('enrollments').select(`
        status, subjects(*), progress(*)
      `).eq('student_id', user.id);
      setMyEnrollments(enrolls || []);

      const { data: myRegs } = await supabase.from('activity_registrations').select('*').eq('student_id', user.id);
      setMyActivityRegs(myRegs || []);

      const subIds = enrolls?.map((e: any) => e.subjects.id) || [];
      if (subIds.length > 0 || spActData) {
        const [schRes, repRes, tesRes] = await Promise.all([
          supabase.from('course_schedules').select('*, subjects(name)').in('subject_id', subIds).gte('date', todayStr),
          supabase.from('report_deadlines').select('*, subjects(name)').in('subject_id', subIds).gte('date', todayStr),
          supabase.from('test_schedules').select('*, subjects(name)').in('subject_id', subIds).gte('date', todayStr)
        ]);

        const expandedSpecials = (spActData || []).flatMap(act => {
          const schedules = act.schedule_config || (Array.isArray(act.date) ? act.date : [act.date]).map((d:string) => ({ date: d, periods: act.period || [] }));
          return schedules.flatMap((sch: any) => {
            if (sch.date < todayStr) return [];
            const reg = myRegs?.find(r => r.activity_id === act.id);
            const isReg = !!reg;
            const isDeadline = act.deadline && new Date(act.deadline) < now;
            
            return sch.periods.map((p: number) => ({
              ...act, 
              date: sch.date,
              period: p,
              type: 'special',
              label: isReg ? '特別活動 (参加予定)' : '特別活動 (募集中)',
              subjects: { name: act.title },
              isRegistered: isReg,
              isClosed: !isReg && isDeadline,
              regData: reg // 登録データ保持（アンケート回答など）
            }));
          });
        });

        const merged = [
          ...(schRes.data || []).map(i => ({ ...i, type: 'lesson', label: '授業' })),
          ...(repRes.data || []).map(i => ({ ...i, type: 'report', label: 'レポート締切' })),
          ...(tesRes.data || []).map(i => ({ ...i, type: 'test', label: 'テスト' })),
          ...expandedSpecials
        ].sort((a, b) => {
          const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
          return dateDiff !== 0 ? dateDiff : (a.period || 0) - (b.period || 0);
        });
        
        setTimeline(merged);
        
        const imminent = merged.filter(i => {
          const targetDate = i.deadline ? new Date(i.deadline) : new Date(i.date);
          const diff = (targetDate.getTime() - now.getTime()) / (1000 * 3600 * 24);
          return diff >= 0 && diff <= 3 && (i.type === 'report' || i.type === 'test' || (i.type === 'special' && !i.isRegistered));
        });
        setAlerts(imminent);
      }
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [router]);

  const handleLogout = async () => { await supabase.auth.signOut(); router.push('/login'); };
  
  const updateProgress = async (progressId: number, field: string, newVal: number) => {
    if (!progressId) return alert('進捗データが初期化されていません');
    await supabase.from('progress').update({ [field]: newVal }).eq('id', progressId);
    fetchData();
  };

  const handleCheckIn = async (item: any, progId: number, current: number) => {
    await updateProgress(progId, 'schooling_attended', current + 1);
    alert(`${item.subjects.name} の出席を記録しました。`);
  };

  // --- 特活：参加・編集・キャンセル ---
  const handleOpenActivityModal = (item: any) => {
    setSelectedActivity(item);
    // 既に参加済みの場合は、保存されていた回答をセットする
    if (item.isRegistered && item.regData?.survey_data) {
      setSurveyAnswers(item.regData.survey_data);
    } else {
      setSurveyAnswers({});
    }
  };

  const registerActivity = async () => {
    const missing = selectedActivity.survey_schema?.filter((q:any) => q.required && (!surveyAnswers[q.id] || surveyAnswers[q.id].length === 0));
    if (missing?.length > 0) return alert('未回答の項目があります');

    // upsertを使って登録または更新を行う
    const { error } = await supabase.from('activity_registrations').upsert({
      activity_id: selectedActivity.id,
      student_id: profile.id,
      survey_data: surveyAnswers,
      status: 'registered'
    }, { onConflict: 'activity_id, student_id' });

    if (!error) { 
      alert(selectedActivity.isRegistered ? "登録内容を更新しました！" : "参加登録しました！"); 
      setSelectedActivity(null); 
      setSurveyAnswers({}); 
      fetchData(); 
    } else { 
      alert("エラーが発生しました"); 
    }
  };

  const cancelActivity = async () => {
    if (!confirm("本当に参加を取り消しますか？")) return;
    const { error } = await supabase.from('activity_registrations')
      .delete()
      .eq('activity_id', selectedActivity.id)
      .eq('student_id', profile.id);
    
    if (!error) {
      alert("参加を取り消しました");
      setSelectedActivity(null);
      fetchData();
    } else {
      alert("キャンセルに失敗しました");
    }
  };

  // --- 申込者チェック用関数 ---
  const checkRegistrants = async (id: number) => {
    const { count } = await supabase.from('activity_registrations').select('*', { count: 'exact', head: true }).eq('activity_id', id);
    return count && count > 0;
  };

  const handleEditClick = async (act: any) => {
    if (await checkRegistrants(act.id)) {
      alert("既に申込者がいるため、編集できません。");
      return;
    }
    openEditModal(act);
  };

  const handleDeleteClick = async (act: any) => {
    if (await checkRegistrants(act.id)) {
      alert("既に申込者がいるため、削除できません。");
      return;
    }
    if (!confirm(`特別活動「${act.title}」を本当に削除しますか？`)) return;
    const { error } = await supabase.from('special_activities').delete().eq('id', act.id);
    if (!error) { alert("削除しました"); fetchData(); } 
    else { alert("削除に失敗しました"); }
  };

  // --- フォームビルダー操作 ---
  const addQuestion = () => setFormQuestions([...formQuestions, { id: Date.now(), type: 'text', question: '', options: [] }]);
  const removeQuestion = (id: number) => setFormQuestions(formQuestions.filter(q => q.id !== id));
  const updateQuestion = (id: number, field: string, val: any) => setFormQuestions(formQuestions.map(q => q.id === id ? { ...q, [field]: val } : q));
  const addOption = (qId: number) => {
    const q = formQuestions.find(q => q.id === qId);
    updateQuestion(qId, 'options', [...q.options, '新しい選択肢']);
  };
  const updateOption = (qId: number, idx: number, val: string) => {
    const q = formQuestions.find(q => q.id === qId);
    const newOpts = [...q.options];
    newOpts[idx] = val;
    updateQuestion(qId, 'options', newOpts);
  };

  const addScheduleRow = () => setNewActivity({...newActivity, schedules: [...newActivity.schedules, { date: '', periods: [] }]});
  const removeScheduleRow = (idx: number) => setNewActivity({...newActivity, schedules: newActivity.schedules.filter((_, i) => i !== idx)});
  const updateScheduleDate = (idx: number, date: string) => {
    const next = [...newActivity.schedules]; next[idx].date = date; setNewActivity({...newActivity, schedules: next});
  };
  const toggleSchedulePeriod = (idx: number, p: number) => {
    const next = [...newActivity.schedules]; const currentPeriods = next[idx].periods;
    if(currentPeriods.includes(p)) next[idx].periods = currentPeriods.filter(x => x !== p).sort();
    else next[idx].periods = [...currentPeriods, p].sort();
    setNewActivity({...newActivity, schedules: next});
  };

  const openCreateModal = () => {
    setEditingActivityId(null);
    setNewActivity({ title: '', schedules: [{ date: '', periods: [] }], deadline: '' });
    setFormQuestions([{ id: Date.now(), type: 'text', question: '参加の動機を教えてください', options: [] }]);
    setIsActivityModalOpen(true);
  };

  const openEditModal = (act: any) => {
    setEditingActivityId(act.id);
    const schedules = act.schedule_config || (Array.isArray(act.date) ? act.date : [act.date]).map((d:string) => ({ date: d, periods: act.period || [] }));
    setNewActivity({
      title: act.title,
      schedules: schedules.length > 0 ? schedules : [{ date: '', periods: [] }],
      deadline: act.deadline || ''
    });
    setFormQuestions(act.survey_schema || []);
    setIsActivityModalOpen(true);
  };

  const saveActivity = async () => {
    if (!newActivity.title || newActivity.schedules.some(s => !s.date || s.periods.length === 0)) return alert("タイトルと全ての日程（日時・時限）を設定してください");
    const flatDates = newActivity.schedules.map(s => s.date).sort();
    const flatPeriods = Array.from(new Set(newActivity.schedules.flatMap(s => s.periods))).sort();
    const payload = { title: newActivity.title, deadline: newActivity.deadline, survey_schema: formQuestions, schedule_config: newActivity.schedules, date: flatDates, period: flatPeriods };

    let error;
    if (editingActivityId) {
      const res = await supabase.from('special_activities').update(payload).eq('id', editingActivityId);
      error = res.error;
    } else {
      const res = await supabase.from('special_activities').insert(payload);
      error = res.error;
    }
    if (!error) { alert("保存しました"); setIsActivityModalOpen(false); fetchData(); } else alert("エラーが発生しました");
  };

  const saveStudentSettings = async () => {
    const { error } = await supabase.from('profiles').update({ custom_total_target: editingStudent.info.custom_total_target, custom_grade_target: editingStudent.info.custom_grade_target }).eq('id', editingStudent.info.id);
    if (!error) { alert('設定を保存しました'); setIsEditModalOpen(false); fetchData(); }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50"><Loader2 className="animate-spin text-blue-600 w-10 h-10" /></div>;

  // 生徒用ビュー
  if (profile?.role === 'student') {
    const totalTarget = profile.custom_total_target || config.total_graduation;
    const gradeTarget = profile.custom_grade_target || (config.grade_standards[profile.grade] || 25);
    const earnedCredits = myEnrollments.filter(e => e.status === 'completed').reduce((acc, curr) => acc + (curr.subjects.credits || 0), 0);
    const activeCredits = myEnrollments.filter(e => e.status === 'active').reduce((acc, curr) => acc + (curr.subjects.credits || 0), 0);
    const specialHours = myActivityRegs.filter(r => r.status === 'attended').length;

    return (
      <main className="min-h-screen bg-slate-50 pb-20">
        <nav className="bg-white border-b p-4 flex justify-between items-center px-6 shadow-sm">
          <span className="font-bold flex items-center gap-2 text-blue-600"><BookOpen className="w-5 h-5"/> 生徒ポータル</span>
          <div className="flex items-center gap-4">
             <button onClick={() => router.push('/student/transcript')} className="text-sm font-bold text-slate-500 hover:text-blue-600 flex items-center gap-1 transition"><History className="w-4 h-4"/> 過去の成績</button>
             <button onClick={handleLogout} className="text-sm text-red-500 font-bold">ログアウト</button>
          </div>
        </nav>

        <div className="max-w-6xl mx-auto px-6 space-y-6 pt-6">
          {alerts.length > 0 && (
            <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4 space-y-1">
              {alerts.map((a, i) => (
                <div key={i} className="flex items-center gap-2 text-red-700 font-black text-xs">
                  <AlertTriangle className="w-3 h-3 animate-bounce" /> 
                  {a.type === 'special' ? `特活「${a.subjects.name}」の締切が迫っています` : `緊急：${a.subjects.name} の ${a.label} が間近です（${a.date}）`}
                </div>
              ))}
            </div>
          )}

          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 grid md:grid-cols-3 gap-8">
            <div className="space-y-3">
              <div className="flex justify-between items-end"><h2 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><Target className="w-4 h-4"/> 卒業進捗</h2><span className="text-xl font-black text-slate-800">{earnedCredits + activeCredits} / {totalTarget}</span></div>
              <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
                <div className="bg-blue-600 h-full transition-all" style={{ width: `${(earnedCredits/totalTarget)*100}%` }}></div>
                <div className="bg-blue-300 h-full transition-all" style={{ width: `${(activeCredits/totalTarget)*100}%` }}></div>
              </div>
              <div className="flex justify-between text-[9px] font-bold text-slate-400"><span>確定: {earnedCredits}</span><span>履修中: {activeCredits}</span></div>
            </div>
            <div className="space-y-3 border-l pl-8">
              <div className="flex justify-between items-end"><h2 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><Award className="w-4 h-4"/> 学年目標</h2><span className="text-xl font-black text-slate-800">{activeCredits} / {gradeTarget}</span></div>
              <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner"><div className="bg-orange-500 h-full transition-all" style={{ width: `${Math.min((activeCredits/gradeTarget)*100, 100)}%` }}></div></div>
              <p className="text-[9px] text-orange-600 font-bold">必須未完: {myEnrollments.filter(e => e.subjects.is_mandatory && e.status !== 'completed').length}件</p>
            </div>
            <div className="space-y-3 border-l pl-8">
              <div className="flex justify-between items-end"><h2 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><Star className="w-4 h-4"/> 特別活動</h2><span className="text-xl font-black text-slate-800">{specialHours} / 30 H</span></div>
              <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner"><div className="bg-purple-500 h-full transition-all" style={{ width: `${Math.min((specialHours/30)*100, 100)}%` }}></div></div>
              <p className="text-[9px] text-purple-600 font-bold">あと {30 - specialHours} 時間の参加が必要です</p>
            </div>
          </div>

          <div className="grid md:grid-cols-4 gap-6">
            <div className="md:col-span-1 space-y-4">
              <div className="bg-white rounded-2xl border p-5 shadow-sm min-h-[350px]">
                <h3 className="font-bold text-xs mb-6 flex items-center gap-2 text-slate-800 uppercase tracking-widest border-b pb-2"><Clock className="text-blue-500 w-4 h-4"/> 直近のスケジュール</h3>
                <div className="space-y-6 relative pl-3 border-l border-slate-100">
                  {timeline.slice(0, 8).map((item, i) => {
                    const isToday = item.date === new Date().toISOString().split('T')[0];
                    if (item.type === 'special') {
                      return (
                        <div key={i} className="relative mb-6">
                          <div className={`absolute -left-[17px] top-1 w-2 h-2 rounded-full border-2 border-white ${item.isRegistered ? 'bg-purple-500' : 'bg-slate-300'}`}></div>
                          <div className="text-[8px] font-black text-slate-400 uppercase">{item.date} {item.period && `• ${item.period}限`}</div>
                          <div className="text-xs font-bold text-purple-700 leading-tight">{item.subjects.name}</div>
                          <div className="text-[10px] text-slate-500 mb-1">{item.label}</div>
                          {/* 参加済なら編集、未参加なら登録、締切後は表示のみ */}
                          {!item.isClosed && (
                            <button onClick={() => handleOpenActivityModal(item)} className={`w-full px-2 py-1 rounded border text-[10px] font-bold ${item.isRegistered ? 'bg-white text-purple-600 border-purple-300 hover:bg-purple-50' : 'bg-purple-50 text-purple-600 border-purple-200 hover:bg-purple-100'}`}>
                              {item.isRegistered ? '登録内容を確認・編集' : '詳細・アンケート回答'}
                            </button>
                          )}
                          {item.isClosed && <span className="text-[10px] text-red-400 font-bold bg-red-50 px-2 py-0.5 rounded">受付終了</span>}
                        </div>
                      );
                    }
                    return (
                      <div key={i} className="relative mb-6">
                        <div className={`absolute -left-[17px] top-1 w-2 h-2 rounded-full border-2 border-white ${item.type === 'report' ? 'bg-red-400' : item.type === 'lesson' ? 'bg-blue-400' : 'bg-green-400'}`}></div>
                        <div className="text-[8px] font-black text-slate-400 uppercase">{item.date} {item.period && `• ${item.period}限`}</div>
                        <div className="text-xs font-bold text-slate-700 leading-tight">{item.subjects.name}</div>
                        <div className="text-[10px] text-slate-500">{item.title || item.label}</div>
                        {isToday && item.type === 'lesson' && (
                          <button onClick={() => handleCheckIn(item, myEnrollments.find(e => e.subjects.id === item.subject_id).progress[0].id, myEnrollments.find(e => e.subjects.id === item.subject_id).progress[0].schooling_attended)} 
                                  className="mt-2 w-full bg-orange-500 text-white py-1 rounded-lg text-[9px] font-black flex items-center justify-center gap-1 animate-pulse shadow-lg"><MapPin className="w-3 h-3"/> 出席登録</button>
                        )}
                      </div>
                    );
                  })}
                  {timeline.length === 0 && <div className="text-center py-20 text-slate-300 italic text-[10px]">予定なし</div>}
                </div>
              </div>
              <div className="space-y-2">
                <button onClick={() => router.push('/student/schedule')} className="w-full bg-white p-3 rounded-xl border flex items-center gap-3 font-bold text-slate-700 hover:bg-slate-50 transition shadow-sm"><Calendar className="text-orange-500 w-4 h-4"/><span className="text-xs">時間割を詳しく見る</span></button>
                <button onClick={() => router.push('/plan')} className="w-full bg-slate-900 text-white p-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-xl hover:bg-black transition-all active:scale-95"><PlusCircle className="w-4 h-4"/> 履修プランを編集</button>
              </div>
            </div>

            <div className="md:col-span-3 space-y-2">
              <h3 className="font-bold text-xs text-slate-500 px-1 uppercase tracking-widest flex justify-between items-center"><span>教科別学習状況 ({myEnrollments.length} 科目)</span></h3>
              <div className="grid grid-cols-1 gap-2">
                {myEnrollments.map((e: any, i: number) => {
                  const prog = e.progress?.[0] || { id: null, reports_completed: 0, schooling_attended: 0, tests_completed: 0 };
                  const subTimeline = timeline.filter(t => t.subjects?.name === e.subjects.name);
                  return (
                    <div key={i} className={`bg-white rounded-xl border shadow-sm px-5 py-3 hover:border-blue-300 transition-all ${e.subjects.is_mandatory ? 'border-l-4 border-l-blue-500' : ''}`}>
                      <div className="flex justify-between items-center mb-3">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-black text-slate-800">{e.subjects.name}</h4>
                          <span className="text-[8px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-black">{e.subjects.credits}単位</span>
                          {e.subjects.is_mandatory && <span className="text-[8px] text-blue-600 font-black border border-blue-100 px-1 rounded uppercase">必須科目</span>}
                        </div>
                        <button onClick={() => { if(confirm("提出しますか？")) updateProgress(prog.id, 'reports_completed', (prog.reports_completed || 0)+1); }} className="flex items-center gap-1 bg-blue-50 text-blue-600 px-3 py-1 rounded-lg text-[9px] font-black hover:bg-blue-600 hover:text-white transition-colors border border-blue-100"><FileUp className="w-3 h-3"/> 提出</button>
                      </div>
                      <div className="grid grid-cols-3 gap-6 items-center">
                        {['reports_completed', 'schooling_attended', 'tests_completed'].map((field, idx) => {
                          const cur = prog[field] || 0;
                          const max = idx === 0 ? e.subjects.required_reports : idx === 1 ? e.subjects.required_schooling : e.subjects.required_tests;
                          const labels = ['レポート', '出席', 'テスト'];
                          const colors = ['bg-blue-500', 'bg-orange-500', 'bg-green-500'];
                          return (
                            <div key={field} className="space-y-1">
                              <div className="flex justify-between text-[8px] font-black text-slate-400 uppercase"><span>{labels[idx]}</span><span>{cur}/{max}</span></div>
                              <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner"><div className={`${colors[idx]} h-full transition-all duration-700`} style={{ width: `${(cur/max)*100}%` }}></div></div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[8px] border-t pt-2 mt-3 border-slate-50">
                        {['report', 'lesson', 'test'].map(type => {
                          const next = subTimeline.find(t => t.type === type);
                          const labels:any = { report: '次回の締切', lesson: '次回の授業', test: '次回のテスト' };
                          const dotColor:any = { report: 'bg-red-400', lesson: 'bg-blue-400', test: 'bg-green-400' };
                          return (
                            <div key={type} className="flex items-center gap-1 text-slate-500">
                               <div className={`w-1 h-1 rounded-full ${dotColor[type]}`}></div><span className="font-black">{labels[type]}:</span><span className="text-slate-700 font-bold">{next ? `${next.date.slice(5)} ${next.title || ''}` : '--'}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 特活参加 & アンケート回答モーダル */}
        {selectedActivity && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-8 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b pb-4 mb-4">
                <h2 className="text-lg font-black text-slate-800 flex items-center gap-2"><Star className="text-purple-500"/> {selectedActivity.isRegistered ? '登録内容の確認・編集' : '参加登録アンケート'}</h2>
                <button onClick={() => setSelectedActivity(null)}><X className="text-slate-400"/></button>
              </div>
              <div className="bg-purple-50 p-4 rounded-xl border border-purple-100 mb-6">
                <h3 className="font-black text-purple-900 text-lg mb-1">{selectedActivity.subjects.name}</h3>
                <div className="text-xs text-purple-700 font-bold">{selectedActivity.date} • {selectedActivity.periodDisplay}限</div>
                <div className="text-[10px] text-red-500 font-bold mt-2">申込締切: {selectedActivity.deadline || 'なし'}</div>
              </div>
              
              <div className="space-y-6">
                {selectedActivity.survey_schema?.map((q: any) => (
                  <div key={q.id} className="space-y-2">
                    <label className="text-sm font-bold text-slate-700 block">{q.question} {q.required && <span className="text-red-500">*</span>}</label>
                    {q.type === 'text' && (
                      <textarea className="w-full p-3 border rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none" rows={2} 
                        value={surveyAnswers[q.id] || ''}
                        onChange={e => setSurveyAnswers({...surveyAnswers, [q.id]: e.target.value})}></textarea>
                    )}
                    {q.type === 'radio' && (
                      <div className="space-y-1">
                        {q.options.map((opt: string) => (
                          <label key={opt} className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                            <input type="radio" name={`q-${q.id}`} value={opt} checked={surveyAnswers[q.id] === opt} onChange={e => setSurveyAnswers({...surveyAnswers, [q.id]: e.target.value})} /> {opt}
                          </label>
                        ))}
                      </div>
                    )}
                    {q.type === 'checkbox' && (
                      <div className="space-y-1">
                        {q.options.map((opt: string) => (
                          <label key={opt} className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                            <input type="checkbox" value={opt} checked={surveyAnswers[q.id]?.includes(opt)} onChange={e => {
                              const current = surveyAnswers[q.id] || [];
                              const next = e.target.checked ? [...current, opt] : current.filter((v:string) => v !== opt);
                              setSurveyAnswers({...surveyAnswers, [q.id]: next});
                            }} /> {opt}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              
              <div className="mt-8 pt-4 border-t flex justify-between gap-4">
                {selectedActivity.isRegistered && (
                  <button onClick={cancelActivity} className="flex-1 bg-red-50 text-red-600 px-6 py-3 rounded-xl font-bold hover:bg-red-100 flex items-center justify-center gap-2"><Ban className="w-4 h-4"/> 参加を取り消す</button>
                )}
                <button onClick={registerActivity} className="flex-1 bg-purple-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-purple-700 shadow-lg flex items-center justify-center gap-2"><Send className="w-4 h-4"/> {selectedActivity.isRegistered ? '内容を更新' : '回答して参加登録'}</button>
              </div>
            </div>
          </div>
        )}
      </main>
    );
  }

  // ==========================================
  // 先生用ダッシュボード
  // ==========================================
  return (
    <main className="min-h-screen bg-slate-50 pb-12">
      <nav className="bg-white border-b px-6 py-4 flex flex-col md:flex-row justify-between items-center sticky top-0 z-30 shadow-sm gap-4">
        <div className="flex items-center gap-2 font-black text-2xl text-slate-800"><div className="bg-blue-600 p-1.5 rounded-xl text-white shadow-lg shadow-blue-200"><BookOpen className="w-6 h-6" /></div> 教務管理ポータル</div>
        <div className="flex flex-wrap items-center gap-2">
          {['config', 'demand', 'reports', 'tests', 'schedule'].map(m => (
            <button key={m} onClick={() => router.push(`/admin/${m}`)} className="bg-white text-slate-600 px-4 py-2 rounded-xl text-sm font-bold border border-slate-200 hover:bg-slate-50 capitalize shadow-sm transition">
              {m === 'config' ? '設定' : m === 'demand' ? '需要' : m === 'reports' ? 'レポート' : m === 'tests' ? 'テスト' : '時間割'}
            </button>
          ))}
          <button onClick={handleLogout} className="text-red-500 p-2 hover:bg-red-50 rounded-xl transition ml-2"><LogOut/></button>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto p-6 space-y-8">
        {/* 特活管理パネル */}
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-purple-100">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-black text-purple-900 flex items-center gap-2"><Star className="w-5 h-5"/> 特別活動の管理</h2>
            <button onClick={openCreateModal} className="bg-purple-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-purple-700 flex items-center gap-2 shadow-lg shadow-purple-200"><PlusCircle className="w-4 h-4"/> 新規イベント作成</button>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {specialActivities.length > 0 ? specialActivities.map((act, i) => {
              const schedules = act.schedule_config || (Array.isArray(act.date) ? act.date : [act.date]).map((d:string) => ({ date: d, periods: act.period || [] }));
              const dateStr = schedules.map((s:any) => `${s.date.slice(5)}`).join(', ');
              return (
                <div key={i} className="min-w-[200px] bg-purple-50 p-4 rounded-2xl border border-purple-100 relative group">
                  <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition">
                    <button onClick={() => handleEditClick(act)} className="bg-white p-1 rounded-full text-blue-600 hover:text-blue-800 shadow-sm"><Edit3 className="w-3 h-3"/></button>
                    <button onClick={() => handleDeleteClick(act)} className="bg-white p-1 rounded-full text-red-500 hover:text-red-700 shadow-sm"><Trash2 className="w-3 h-3"/></button>
                  </div>
                  <div className="font-black text-purple-800 text-sm pr-4 truncate">{act.title}</div>
                  <div className="text-xs text-purple-600 mt-1 truncate" title={dateStr}>{dateStr}</div>
                  <div className="text-[10px] text-slate-400 mt-2">締切: {act.deadline || 'なし'}</div>
                </div>
              );
            }) : <div className="text-sm text-slate-400 italic">登録された特別活動はありません</div>}
          </div>
        </div>

        <div className="flex justify-between items-end">
           <div><h1 className="text-3xl font-black text-slate-800">生徒別学習進捗一覧</h1><p className="text-slate-500 font-bold text-sm">各項目の＋ボタンから数値を直接更新できます。</p></div>
           <div className="text-xs font-black text-slate-400 bg-white px-3 py-1 rounded-full border">生徒数: {students.length} 名</div>
        </div>
        <div className="grid gap-6">
          {students.map((student, index) => (
            <div key={index} className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md transition">
              <div className="bg-slate-50/80 px-8 py-5 border-b font-bold text-slate-800 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="bg-white p-2 rounded-full border text-slate-400"><User className="w-5 h-5"/></div>
                  <div><span className="text-lg">{student.info.name}</span><span className="ml-3 text-xs bg-white px-2 py-1 rounded-lg border text-slate-500">{student.info.grade}年生 / {student.info.class_name || '一般'}</span></div>
                </div>
                <button onClick={() => { setEditingStudent(student); setIsEditModalOpen(true); }} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-100 rounded-xl transition border border-transparent hover:border-blue-200"><Edit3 className="w-5 h-5"/></button>
              </div>
              <div className="p-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-slate-400 text-[10px] uppercase tracking-widest border-b"><th className="pb-4 px-2">科目名</th><th className="pb-4 px-2">レポート</th><th className="pb-4 px-2">出席</th><th className="pb-4 px-2">テスト</th></tr></thead>
                  <tbody className="divide-y divide-slate-50">
                    {student.subjects.map((sub: any, i: number) => (
                      <tr key={i} className="hover:bg-slate-50/50 transition">
                        <td className="py-5 px-2 font-bold text-slate-700">{sub.subject}</td>
                        <td className="py-5 px-2"><div className="flex items-center gap-3"><span className="font-black text-blue-600 text-base">{sub.reports.current}/{sub.reports.max}</span><button onClick={() => updateProgress(sub.progress_id, 'reports_completed', sub.reports.current + 1)} className="text-blue-500 hover:scale-110 active:scale-90 transition"><PlusCircle className="w-5 h-5"/></button></div></td>
                        <td className="py-5 px-2"><div className="flex items-center gap-3"><span className="font-black text-orange-600 text-base">{sub.schooling.current}/{sub.schooling.max}</span><button onClick={() => updateProgress(sub.progress_id, 'schooling_attended', sub.schooling.current + 1)} className="text-orange-500 hover:scale-110 active:scale-90 transition"><PlusCircle className="w-5 h-5"/></button></div></td>
                        <td className="py-5 px-2"><div className="flex items-center gap-3"><span className="font-black text-green-600 text-base">{sub.tests.current}/{sub.tests.max}</span><button onClick={() => updateProgress(sub.progress_id, 'tests_completed', sub.tests.current + 1)} className="text-green-500 hover:scale-110 active:scale-90 transition"><PlusCircle className="w-5 h-5"/></button></div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 個別目標設定モーダル */}
      {isEditModalOpen && editingStudent && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-8 space-y-6">
            <div className="flex justify-between items-center"><h2 className="text-xl font-black text-slate-800">個別目標：{editingStudent.info.name}</h2><button onClick={() => setIsEditModalOpen(false)}><X/></button></div>
            <div className="space-y-5">
              <div className="space-y-2"><label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">卒業に必要な合計単位数</label>
                <input type="number" value={editingStudent.info.custom_total_target || config.total_graduation} onChange={e => setEditingStudent({...editingStudent, info: {...editingStudent.info, custom_total_target: Number(e.target.value)}})} className="w-full p-4 bg-slate-50 border-0 rounded-2xl font-black text-2xl outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="space-y-2"><label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{editingStudent.info.grade}年次の標準目標単位</label>
                <input type="number" value={editingStudent.info.custom_grade_target || config.grade_standards[editingStudent.info.grade]} onChange={e => setEditingStudent({...editingStudent, info: {...editingStudent.info, custom_grade_target: Number(e.target.value)}})} className="w-full p-4 bg-slate-50 border-0 rounded-2xl font-black text-2xl outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <button onClick={saveStudentSettings} className="w-full bg-blue-600 text-white font-black py-5 rounded-2xl shadow-xl hover:bg-blue-700 transition flex items-center justify-center gap-2"><Save className="w-5 h-5"/> 設定を保存する</button>
          </div>
        </div>
      )}

      {/* 特活作成フォーム（複数日付・複数時限） */}
      {isActivityModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-4 mb-4">
              <h2 className="text-xl font-black text-slate-800 flex items-center gap-2"><Star className="text-purple-500"/> {editingActivityId ? '特別活動の編集' : '特別活動の作成'}</h2>
              <button onClick={() => setIsActivityModalOpen(false)}><X className="text-slate-400"/></button>
            </div>
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-500">イベント名</label>
                  <input type="text" placeholder="例: 進路ガイダンス" className="w-full p-3 border rounded-xl font-bold" value={newActivity.title} onChange={e => setNewActivity({...newActivity, title: e.target.value})} />
                </div>
                
                {/* 複数日付・時限設定UI */}
                <div className="col-span-2 space-y-2">
                  <label className="text-xs font-bold text-slate-500">開催日程（各行に日付と時限を設定）</label>
                  {newActivity.schedules.map((sch, idx) => (
                    <div key={idx} className="flex gap-2 items-center bg-slate-50 p-2 rounded-xl border">
                      <input type="date" className="p-2 border rounded-lg text-sm" value={sch.date} onChange={e => updateScheduleDate(idx, e.target.value)} />
                      <div className="flex flex-wrap gap-1 flex-1">
                        {[1,2,3,4,5,6].map(p => (
                          <label key={p} className={`text-xs px-2 py-1 rounded cursor-pointer border transition ${sch.periods.includes(p) ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-500 border-slate-200'}`}>
                            <input type="checkbox" className="hidden" checked={sch.periods.includes(p)} onChange={() => toggleSchedulePeriod(idx, p)} />
                            {p}限
                          </label>
                        ))}
                      </div>
                      <button onClick={() => removeScheduleRow(idx)} className="text-red-400 hover:text-red-600 p-2"><Trash2 className="w-4 h-4"/></button>
                    </div>
                  ))}
                  <button onClick={addScheduleRow} className="text-xs font-bold text-purple-600 flex gap-1 items-center hover:bg-purple-50 px-2 py-1 rounded"><Plus className="w-3 h-3"/> 日程を追加</button>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500">申込締切</label>
                  <input type="date" className="w-full p-3 border rounded-xl" value={newActivity.deadline} onChange={e => setNewActivity({...newActivity, deadline: e.target.value})} />
                </div>
              </div>

              {/* アンケートビルダー */}
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-6">
                <h3 className="font-bold text-slate-700 flex items-center gap-2"><List className="w-4 h-4"/> 参加アンケートの作成</h3>
                {formQuestions.map((q, idx) => (
                  <div key={q.id} className="bg-white p-4 rounded-xl border shadow-sm relative group">
                    <button onClick={() => removeQuestion(q.id)} className="absolute top-2 right-2 text-slate-300 hover:text-red-500"><Trash2 className="w-4 h-4"/></button>
                    <div className="flex gap-4 mb-2">
                      <input type="text" placeholder="質問文を入力" className="flex-1 p-2 border-b border-slate-200 font-bold focus:border-purple-500 outline-none" value={q.question} onChange={e => updateQuestion(q.id, 'question', e.target.value)} />
                      <select className="p-2 bg-slate-50 rounded border text-xs font-bold" value={q.type} onChange={e => updateQuestion(q.id, 'type', e.target.value)}>
                        <option value="text">記述式</option><option value="radio">ラジオボタン</option><option value="checkbox">チェックボックス</option>
                      </select>
                    </div>
                    {(q.type === 'radio' || q.type === 'checkbox') && (
                      <div className="pl-4 space-y-2">
                        {q.options.map((opt: string, optIdx: number) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            {q.type === 'radio' ? <div className="w-3 h-3 rounded-full border"></div> : <div className="w-3 h-3 border"></div>}
                            <input type="text" className="text-sm p-1 border-b border-transparent hover:border-slate-200 focus:border-purple-300 outline-none" value={opt} onChange={e => updateOption(q.id, optIdx, e.target.value)} />
                          </div>
                        ))}
                        <button onClick={() => addOption(q.id)} className="text-xs text-purple-600 font-bold hover:underline flex items-center gap-1"><Plus className="w-3 h-3"/> 選択肢を追加</button>
                      </div>
                    )}
                  </div>
                ))}
                <button onClick={addQuestion} className="w-full py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-500 font-bold hover:border-purple-400 hover:text-purple-600 transition flex items-center justify-center gap-2"><PlusCircle className="w-4 h-4"/> 質問を追加する</button>
              </div>
            </div>
            <button onClick={saveActivity} className="w-full bg-purple-600 text-white font-black py-4 rounded-2xl shadow-lg mt-6 hover:bg-purple-700 transition flex items-center justify-center gap-2"><Send className="w-4 h-4"/> {editingActivityId ? '更新して保存' : 'イベントを作成して公開'}</button>
          </div>
        </div>
      )}
    </main>
  );
}