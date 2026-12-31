export interface DraftResult {
  content: Record<string, string>;
  sourceSentences: number;
  disclaimer: string;
}

const DISCLAIMER = 'SYNTHETIC DEMO DRAFT — not for clinical use. A qualified clinician must review and approve before any use.';

function sentences(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Deterministic draft generator. It only restructures the supplied synthetic transcript.
 * It does not diagnose, prescribe, or invent facts that are not in the transcript.
 */
export function generateDraft(kind: 'soap' | 'discharge', transcript: string): DraftResult {
  const parts = sentences(transcript).slice(0, 60);
  const vitalRe = /\b(temperature|temp|pulse|bp|blood pressure|heart rate|oxygen|spo2|saturation|mmhg|respiratory rate|weight|kg)\b/i;
  const planRe = /\b(plan|follow[- ]?up|review|rest|fluids|return|book|refer|monitor|advise|medication|dose|prescri)\b/i;
  const medRe = /\b(medication|medicine|tablet|dose|mg|prescri|inhaler|syrup)\b/i;
  const vitals = parts.filter((s) => vitalRe.test(s)).slice(0, 4);
  const plans = parts.filter((s) => planRe.test(s)).slice(0, 4);
  const meds = parts.filter((s) => medRe.test(s)).slice(0, 4);
  const subjectiveParts = parts.filter((s) => !vitalRe.test(s) && !planRe.test(s)).slice(0, 4);

  const subjective =
    subjectiveParts.length > 0
      ? `From the synthetic transcript: ${subjectiveParts.join(' ')}`
      : 'No subjective statements were detected in the synthetic transcript. Clinician to complete.';
  const objective =
    vitals.length > 0
      ? `Measurements stated in the synthetic transcript: ${vitals.join(' ')}`
      : 'No objective measurements were stated in the synthetic transcript. Clinician to complete.';
  const assessment =
    'Documentation draft generated from the supplied synthetic transcript. This section is not a diagnosis, and no clinical inference has been added. Clinician review is required.';
  const plan =
    plans.length > 0
      ? `Statements from the synthetic transcript, for clinician confirmation: ${plans.join(' ')}`
      : 'No plan statements were detected in the synthetic transcript. Clinician to complete.';

  if (kind === 'soap') {
    return {
      content: { disclaimer: DISCLAIMER, subjective, objective, assessment, plan },
      sourceSentences: parts.length,
      disclaimer: DISCLAIMER,
    };
  }
  return {
    content: {
      disclaimer: DISCLAIMER,
      summary: `Synthetic encounter summary (from transcript only): ${parts.slice(0, 2).join(' ') || 'No summary statements detected.'}`,
      course: objective,
      medications: meds.length > 0 ? `Medication statements in the synthetic transcript, for clinician confirmation: ${meds.join(' ')}` : 'No medication statements were detected in the synthetic transcript. Clinician to complete.',
      followUp: plans.length > 0 ? `Statements from the synthetic transcript, for clinician confirmation: ${plans.join(' ')}` : 'No follow-up statements were detected. Clinician to complete.',
      dischargeConditions: 'Draft only. This is not a discharge authorization, prescription, or medical advice.',
    },
    sourceSentences: parts.length,
    disclaimer: DISCLAIMER,
  };
}

export const DRAFT_DISCLAIMER = DISCLAIMER;
