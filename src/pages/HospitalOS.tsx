import { useMemo, useState } from 'react';
import { Activity, BedDouble, Building2, Calendar, CheckCircle2, Package, Plus, Stethoscope, Users } from 'lucide-react';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, StatusBadge, Empty, Field, Select, Tabs } from '../components/ui';
import { useApp } from '../state';

type Tab = 'departments' | 'staff' | 'appointments' | 'tasks' | 'inventory' | 'equipment' | 'facilities';

export default function HospitalOS() {
  const { data, t, toast, refresh, lang } = useApp();
  const [tab, setTab] = useState<Tab>('departments');
  const [taskForm, setTaskForm] = useState({ title_en: '', title_ar: '', department: 'Administration', priority: 'medium', assignee: '', due_date: new Date().toISOString().slice(0, 10) });
  const [saving, setSaving] = useState(false);

  const departments = data?.departments || [];
  const staff = data?.staff || [];
  const appointments = data?.appointments || [];
  const tasks = data?.tasks || [];
  const inventory = data?.inventory || [];
  const equipment = data?.equipment || [];
  const facilities = data?.facilities || [];

  const tabs = [
    { id: 'departments', label: t('hospitalOs.tabDepartments') },
    { id: 'staff', label: t('hospitalOs.tabStaff') },
    { id: 'appointments', label: t('hospitalOs.tabAppointments') },
    { id: 'tasks', label: t('hospitalOs.tabTasks') },
    { id: 'inventory', label: t('hospitalOs.tabInventory') },
    { id: 'equipment', label: t('hospitalOs.tabEquipment') },
    { id: 'facilities', label: t('hospitalOs.tabFacilities') },
  ];

  const updateAppointment = async (id: number, status: string) => {
    try { await api(`${PUBLIC}/appointments/${id}`, { method: 'PATCH', body: { status } }); await refresh(); toast(t('hospitalOs.appointmentUpdated'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  const updateTask = async (id: number, status: string) => {
    try { await api(`${PUBLIC}/tasks/${id}`, { method: 'PATCH', body: { status } }); await refresh(); toast(t('hospitalOs.taskUpdated'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  const createTask = async () => {
    if (!taskForm.title_en.trim()) { toast(t('common.required'), 'error'); return; }
    setSaving(true);
    try {
      await api(`${PUBLIC}/tasks`, { method: 'POST', body: { ...taskForm, due_date: taskForm.due_date } });
      setTaskForm({ title_en: '', title_ar: '', department: 'Administration', priority: 'medium', assignee: '', due_date: taskForm.due_date });
      await refresh();
      toast(t('hospitalOs.taskCreated'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
    finally { setSaving(false); }
  };

  const adjustInventory = async (id: number, delta: number) => {
    try { await api(`${PUBLIC}/inventory/${id}`, { method: 'PATCH', body: { delta } }); await refresh(); toast(t('hospitalOs.stockAdjusted'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.hospitalOs.title" subtitleKey="page.hospitalOs.subtitle" icon={Building2} />
      <Tabs tabs={tabs} active={tab} onChange={(x) => setTab(x as Tab)} />

      {tab === 'departments' && (
        <Panel className="mt-4 overflow-hidden">
          <table className="data-table"><thead><tr>
            <th>{t('common.department')}</th><th>{t('common.specialty')}</th><th>{t('hospitalOs.head')}</th><th>{t('hospitalOs.beds')}</th><th>{t('hospitalOs.staff')}</th><th>{t('hospitalOs.kpi')}</th>
          </tr></thead><tbody>
            {departments.map((d: any) => (
              <tr key={d.id}><td className="font-semibold">{lang === 'ar' ? d.name_ar : d.name_en}</td><td>{lang === 'ar' ? d.specialty_ar : d.specialty_en}</td><td>{d.head_name}</td><td>{d.beds}</td><td>{d.staff_count}</td><td><Badge tone={d.kpi_score >= 80 ? 'ok' : 'warn'}>{d.kpi_score}</Badge></td></tr>
            ))}
          </tbody></table>
        </Panel>
      )}

      {tab === 'staff' && (
        <Panel className="mt-4 overflow-hidden">
          <table className="data-table"><thead><tr><th>{t('common.name')}</th><th>{t('hospitalOs.role')}</th><th>{t('common.department')}</th><th>{t('hospitalOs.shift')}</th><th>{t('common.status')}</th></tr></thead><tbody>
            {staff.map((s: any) => (
              <tr key={s.id}><td className="font-semibold">{lang === 'ar' ? s.name_ar : s.name_en}</td><td>{lang === 'ar' ? s.role_ar : s.role_en}</td><td>{lang === 'ar' ? departments.find((d:any)=>d.id===s.department_id)?.name_ar : departments.find((d:any)=>d.id===s.department_id)?.name_en}</td><td>{s.shift}</td><td><StatusBadge status={s.status} /></td></tr>
            ))}
          </tbody></table>
        </Panel>
      )}

      {tab === 'appointments' && (
        <Panel className="mt-4 overflow-hidden">
          <table className="data-table"><thead><tr><th>{t('common.patient')}</th><th>{t('common.department')}</th><th>{t('common.date')}</th><th>{t('common.time')}</th><th>{t('common.type')}</th><th>{t('common.channel')}</th><th>{t('common.status')}</th><th>{t('common.actions')}</th></tr></thead><tbody>
            {appointments.map((a: any) => (
              <tr key={a.id}>
                <td className="font-semibold">{lang === 'ar' ? a.patient_name_ar || a.patient_name : a.patient_name}</td>
                <td>{lang === 'ar' ? a.department_ar || a.department : a.department}</td>
                <td>{a.appointment_date}</td><td>{a.appointment_time}</td><td>{a.type}</td><td>{a.channel}</td><td><StatusBadge status={a.status} /></td>
                <td><div className="flex gap-1.5">
                  {a.status === 'requested' && <button type="button" className="btn btn-sm btn-teal" onClick={() => updateAppointment(a.id, 'confirmed')}>{t('common.confirm')}</button>}
                  {a.status !== 'cancelled' && a.status !== 'completed' && <button type="button" className="btn btn-sm btn-danger" onClick={() => updateAppointment(a.id, 'cancelled')}>{t('common.cancel')}</button>}
                  {a.status === 'confirmed' && <button type="button" className="btn btn-sm" onClick={() => updateAppointment(a.id, 'completed')}>{t('common.complete')}</button>}
                </div></td>
              </tr>
            ))}
          </tbody></table>
        </Panel>
      )}

      {tab === 'tasks' && (
        <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_360px]">
          <Panel className="overflow-hidden">
            <table className="data-table"><thead><tr><th>{t('hospitalOs.task')}</th><th>{t('common.department')}</th><th>{t('common.priority')}</th><th>{t('common.assignee')}</th><th>{t('common.due')}</th><th>{t('common.status')}</th><th>{t('common.actions')}</th></tr></thead><tbody>
              {tasks.map((task: any) => (
                <tr key={task.id}>
                  <td className="font-semibold">{lang === 'ar' ? task.title_ar : task.title_en}</td>
                  <td>{task.department}</td><td><StatusBadge status={task.priority} /></td><td>{task.assignee}</td><td>{task.due_date}</td><td><StatusBadge status={task.status} /></td>
                  <td><Select value={task.status} onChange={(v) => updateTask(task.id, v)} options={[{ value: 'open', label: t('status.open') }, { value: 'in_progress', label: t('status.in_progress') }, { value: 'done', label: t('status.done') }]} /></td>
                </tr>
              ))}
            </tbody></table>
          </Panel>
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('hospitalOs.createTask')}</h3>
            <div className="space-y-3">
              <Field label={t('hospitalOs.taskTitleEn')}><input className="input" value={taskForm.title_en} onChange={(e) => setTaskForm({ ...taskForm, title_en: e.target.value })} /></Field>
              <Field label={t('hospitalOs.taskTitleAr')}><input className="input" value={taskForm.title_ar} onChange={(e) => setTaskForm({ ...taskForm, title_ar: e.target.value })} /></Field>
              <Field label={t('common.department')}><input className="input" value={taskForm.department} onChange={(e) => setTaskForm({ ...taskForm, department: e.target.value })} /></Field>
              <Field label={t('common.priority')}><Select value={taskForm.priority} onChange={(v) => setTaskForm({ ...taskForm, priority: v })} options={[{ value: 'low', label: t('common.low') }, { value: 'medium', label: t('common.medium') }, { value: 'high', label: t('common.high') }]} /></Field>
              <Field label={t('common.assignee')}><input className="input" value={taskForm.assignee} onChange={(e) => setTaskForm({ ...taskForm, assignee: e.target.value })} /></Field>
              <Field label={t('common.due')}><input className="input" type="date" value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })} /></Field>
              <button type="button" className="btn btn-primary w-full" onClick={createTask} disabled={saving}>{saving ? t('common.saving') : t('common.create')}</button>
            </div>
          </Panel>
        </div>
      )}

      {tab === 'inventory' && (
        <Panel className="mt-4 overflow-hidden">
          <table className="data-table"><thead><tr><th>{t('common.item')}</th><th>{t('common.category')}</th><th>{t('hospitalOs.onHand')}</th><th>{t('hospitalOs.reorder')}</th><th>{t('common.unit')}</th><th>{t('common.expiry')}</th><th>{t('common.actions')}</th></tr></thead><tbody>
            {inventory.map((i: any) => (
              <tr key={i.id}>
                <td className="font-semibold">{lang === 'ar' ? i.name_ar : i.name_en}<div className="muted text-[0.68rem]">{i.item_code}</div></td>
                <td>{i.category}</td>
                <td><Badge tone={i.quantity <= i.reorder_level ? 'danger' : 'ok'}>{i.quantity}</Badge></td>
                <td>{i.reorder_level}</td><td>{i.unit}</td><td>{i.expiry_date}</td>
                <td><div className="flex gap-1.5"><button type="button" className="btn btn-sm" onClick={() => adjustInventory(i.id, 10)}>+10</button><button type="button" className="btn btn-sm" onClick={() => adjustInventory(i.id, -5)}>-5</button></div></td>
              </tr>
            ))}
          </tbody></table>
        </Panel>
      )}

      {tab === 'equipment' && (
        <Panel className="mt-4 overflow-hidden">
          <table className="data-table"><thead><tr><th>{t('common.name')}</th><th>{t('common.category')}</th><th>{t('hospitalOs.serial')}</th><th>{t('common.department')}</th><th>{t('common.status')}</th><th>{t('hospitalOs.utilization')}</th></tr></thead><tbody>
            {equipment.map((e: any) => (
              <tr key={e.id}><td className="font-semibold">{lang === 'ar' ? e.name_ar : e.name_en}</td><td>{e.category}</td><td className="mono">{e.serial}</td><td>{e.department}</td><td><StatusBadge status={e.status} /></td><td>{e.utilization_pct}%</td></tr>
            ))}
          </tbody></table>
        </Panel>
      )}

      {tab === 'facilities' && (
        <Panel className="mt-4 overflow-hidden">
          <table className="data-table"><thead><tr><th>{t('common.name')}</th><th>{t('hospitalOs.type')}</th><th>{t('hospitalOs.location')}</th><th>{t('common.status')}</th><th>{t('hospitalOs.area')}</th><th>{t('hospitalOs.lastInspection')}</th></tr></thead><tbody>
            {facilities.map((f: any) => (
              <tr key={f.id}><td className="font-semibold">{lang === 'ar' ? f.name_ar : f.name_en}</td><td>{f.type}</td><td>{f.location}</td><td><StatusBadge status={f.status} /></td><td>{f.area_sqm}</td><td>{f.last_inspection}</td></tr>
            ))}
          </tbody></table>
        </Panel>
      )}
    </>
  );
}
