import { useState } from 'react';
import { BellRing, CalendarPlus, MessageSquareText, Send, UserPlus } from 'lucide-react';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, StatusBadge, Empty, Field, Select, Tabs, Banner } from '../components/ui';
import { useApp } from '../state';

export default function PatientConnect() {
  const { data, t, toast, refresh, lang } = useApp();
  const [tab, setTab] = useState('appointments');
  const [appt, setAppt] = useState({ patientName: 'Synthetic Portal Request', department: data?.departments?.[0]?.name_en || '', date: '', time: '09:00', type: 'consultation', locale: 'en' });
  const [enq, setEnq] = useState({ patientName: 'Synthetic Enquiry A', subject: 'Appointment question', message: 'Synthetic demo enquiry: can I move my appointment to next week?', language: 'en' });
  const [saving, setSaving] = useState(false);
  const departments = data?.departments || [];
  const appointments = data?.appointments || [];
  const enquiries = data?.enquiries || [];
  const reminders = data?.reminders || [];
  const templates = data?.templates || [];

  const tabs = [
    { id: 'appointments', label: t('patientConnect.tabAppointments') },
    { id: 'enquiries', label: t('patientConnect.tabEnquiries') },
    { id: 'reminders', label: t('patientConnect.tabReminders') },
    { id: 'templates', label: t('patientConnect.tabTemplates') },
  ];

  const createAppointment = async () => {
    setSaving(true);
    try {
      await api(`${PUBLIC}/appointments`, { method: 'POST', body: { ...appt, date: appt.date || new Date().toISOString().slice(0, 10) } });
      await refresh();
      toast(t('patientConnect.bookingCreated'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
    finally { setSaving(false); }
  };

  const createEnquiry = async () => {
    setSaving(true);
    try {
      await api(`${PUBLIC}/enquiries`, { method: 'POST', body: enq });
      await refresh();
      toast(t('patientConnect.enquiryCreated'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
    finally { setSaving(false); }
  };

  const updateEnquiry = async (id: number, status: string) => {
    try { await api(`${PUBLIC}/enquiries/${id}`, { method: 'PATCH', body: { status } }); await refresh(); toast(t('patientConnect.enquiryUpdated'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  const sendReminder = async (appointmentId: number) => {
    try { await api(`${PUBLIC}/appointments/${appointmentId}/reminder`, { method: 'POST', body: { channel: 'sms', language: 'en' } }); await refresh(); toast(t('patientConnect.reminderQueued'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.patientConnect.title" subtitleKey="page.patientConnect.subtitle" icon={CalendarPlus} />
      <Banner tone="info">{t('patientConnect.demoOnly')}</Banner>
      <div className="mt-4"><Tabs tabs={tabs} active={tab} onChange={setTab} /></div>

      {tab === 'appointments' && (
        <div className="mt-4 grid gap-4 xl:grid-cols-[360px_1fr]">
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('patientConnect.requestBooking')}</h3>
            <div className="space-y-3">
              <Field label={t('common.patient')}><input className="input" value={appt.patientName} onChange={(e) => setAppt({ ...appt, patientName: e.target.value })} /></Field>
              <Field label={t('common.department')}><Select value={appt.department} onChange={(v) => setAppt({ ...appt, department: v })} options={departments.map((d: any) => ({ value: d.name_en, label: lang === 'ar' ? d.name_ar : d.name_en }))} /></Field>
              <Field label={t('common.date')}><input className="input" type="date" value={appt.date} onChange={(e) => setAppt({ ...appt, date: e.target.value })} /></Field>
              <Field label={t('common.time')}><input className="input" type="time" value={appt.time} onChange={(e) => setAppt({ ...appt, time: e.target.value })} /></Field>
              <Field label={t('common.type')}><Select value={appt.type} onChange={(v) => setAppt({ ...appt, type: v })} options={[{ value: 'consultation', label: t('type.consultation') }, { value: 'follow_up', label: t('type.follow_up') }, { value: 'screening', label: t('type.screening') }, { value: 'procedure', label: t('type.procedure') }]} /></Field>
              <Field label={t('common.language')}><Select value={appt.locale} onChange={(v) => setAppt({ ...appt, locale: v })} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} /></Field>
              <button type="button" className="btn btn-primary w-full" onClick={createAppointment} disabled={saving}>{saving ? t('common.saving') : t('common.create')}</button>
            </div>
          </Panel>
          <Panel className="overflow-hidden">
            <table className="data-table"><thead><tr><th>{t('common.patient')}</th><th>{t('common.department')}</th><th>{t('common.date')}</th><th>{t('common.time')}</th><th>{t('common.status')}</th><th>{t('common.actions')}</th></tr></thead><tbody>
              {appointments.map((a: any) => (
                <tr key={a.id}>
                  <td className="font-semibold">{lang === 'ar' ? a.patient_name_ar || a.patient_name : a.patient_name}</td>
                  <td>{lang === 'ar' ? a.department_ar : a.department}</td>
                  <td>{a.appointment_date}</td><td>{a.appointment_time}</td><td><StatusBadge status={a.status} /></td>
                  <td>{a.status === 'confirmed' && <button type="button" className="btn btn-sm" onClick={() => sendReminder(a.id)}>{t('patientConnect.sendReminder')}</button>}</td>
                </tr>
              ))}
            </tbody></table>
          </Panel>
        </div>
      )}

      {tab === 'enquiries' && (
        <div className="mt-4 grid gap-4 xl:grid-cols-[360px_1fr]">
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('patientConnect.newEnquiry')}</h3>
            <div className="space-y-3">
              <Field label={t('common.patient')}><input className="input" value={enq.patientName} onChange={(e) => setEnq({ ...enq, patientName: e.target.value })} /></Field>
              <Field label={t('patientConnect.subject')}><input className="input" value={enq.subject} onChange={(e) => setEnq({ ...enq, subject: e.target.value })} /></Field>
              <Field label={t('common.message')}><textarea className="input" value={enq.message} onChange={(e) => setEnq({ ...enq, message: e.target.value })} /></Field>
              <Field label={t('common.language')}><Select value={enq.language} onChange={(v) => setEnq({ ...enq, language: v })} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} /></Field>
              <button type="button" className="btn btn-primary w-full" onClick={createEnquiry} disabled={saving}>{saving ? t('common.saving') : t('common.create')}</button>
            </div>
          </Panel>
          <Panel className="overflow-hidden">
            <table className="data-table"><thead><tr><th>{t('common.patient')}</th><th>{t('patientConnect.subject')}</th><th>{t('common.message')}</th><th>{t('common.language')}</th><th>{t('common.status')}</th><th>{t('common.actions')}</th></tr></thead><tbody>
              {enquiries.map((e: any) => (
                <tr key={e.id}>
                  <td className="font-semibold">{e.patient_name}</td><td>{e.subject}</td><td className="max-w-xs truncate">{e.message}</td><td>{e.language}</td><td><StatusBadge status={e.status} /></td>
                  <td><div className="flex gap-1.5">
                    {e.status !== 'resolved' && <button type="button" className="btn btn-sm" onClick={() => updateEnquiry(e.id, 'in_progress')}>{t('status.in_progress')}</button>}
                    {e.status !== 'escalated' && e.status !== 'resolved' && <button type="button" className="btn btn-sm btn-danger" onClick={() => updateEnquiry(e.id, 'escalated')}>{t('patientConnect.escalate')}</button>}
                    <button type="button" className="btn btn-sm btn-teal" onClick={() => updateEnquiry(e.id, 'resolved')}>{t('status.resolved')}</button>
                  </div></td>
                </tr>
              ))}
            </tbody></table>
          </Panel>
        </div>
      )}

      {tab === 'reminders' && (
        <Panel className="mt-4 overflow-hidden">
          {reminders.length === 0 ? <Empty text={t('common.noRecords')} /> : (
            <table className="data-table"><thead><tr><th>{t('patientConnect.reminder')}</th><th>{t('common.channel')}</th><th>{t('common.language')}</th><th>{t('common.status')}</th><th>{t('common.date')}</th></tr></thead><tbody>
              {reminders.map((r: any) => (
                <tr key={r.id}><td className="max-w-md text-xs">{r.message}</td><td>{r.channel}</td><td>{r.language}</td><td><StatusBadge status={r.status} /></td><td>{new Date(r.created_at).toLocaleString()}</td></tr>
              ))}
            </tbody></table>
          )}
        </Panel>
      )}

      {tab === 'templates' && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {templates.map((tmpl: any) => (
            <Panel key={tmpl.id} className="p-4">
              <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">{lang === 'ar' ? tmpl.name_ar : tmpl.name_en}</h3><Badge tone="info">{tmpl.channel}</Badge></div>
              <p className="muted mb-2 text-xs">{lang === 'ar' ? tmpl.subject_ar : tmpl.subject_en}</p>
              <pre className="mono whitespace-pre-wrap rounded-xl bg-[var(--surface-2)] p-3 text-xs">{lang === 'ar' ? tmpl.body_ar : tmpl.body_en}</pre>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}

