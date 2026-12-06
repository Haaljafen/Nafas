/**
 * Types for the Nafas API responses. They match contract/api-examples/*.json —
 * change those files (with team agreement) before changing these types.
 */

/** Decision words are exactly these (AGENTS.md). */
export const DECISIONS = ['Stay', 'Careful', 'Leave'] as const;
export type Decision = (typeof DECISIONS)[number];

/** Pollution classes are exactly these (AGENTS.md). */
export const POLLUTION_CLASSES = ['clean', 'dust', 'smoke', 'smell', 'stuffy'] as const;
export type PollutionClass = (typeof POLLUTION_CLASSES)[number];

/** What the user answers in "What do you see or smell?". "Nothing" = clean; "Not sure" = unsure (not used as a training label). */
export type AnswerLabel = PollutionClass | 'unsure';

export interface Readings {
  pm25: number; // µg/m³
  pm10: number; // µg/m³
  voc: number; // SGP41 VOC index
  nox: number; // SGP41 NOx index
  co2: number; // ppm
}
export type ReadingKey = keyof Readings;

export interface DeviceRef {
  id: string;
  name: string;
}

export interface UserAnswer {
  label: AnswerLabel;
  note: string | null;
  answered_at: string; // ISO 8601
}

/** GET /devices/{id}/state — device-state.json */
export interface DeviceState {
  decision: Decision;
  type: PollutionClass;
  confidence: number; // 0–1
  reason: string;
  advice: string;
  readings: Readings;
  device: DeviceRef & { online: boolean };
  model_version: string;
  simulated: boolean;
  updated_at: string; // ISO 8601
}

/** One item in the history list. */
export interface HistoryEvent {
  id: string;
  started_at: string; // ISO 8601
  decision: Decision;
  type: PollutionClass;
  confidence: number;
  answer: UserAnswer | null;
  simulated: boolean;
}

/** GET /devices/{id}/history?date=YYYY-MM-DD — history.json */
export interface History {
  device: DeviceRef;
  date: string; // YYYY-MM-DD, the device's local day
  summary: {
    most_of_day: Decision;
    counts: Record<Decision, number>; // number of events per decision that day
  };
  events: HistoryEvent[];
  simulated: boolean;
}

/** GET /events/{id} — event.json */
export interface EventDetail {
  id: string;
  device: DeviceRef;
  started_at: string;
  decision: Decision;
  type: PollutionClass;
  confidence: number;
  reason: string;
  advice: string;
  readings: Readings;
  answer: UserAnswer | null;
  /** "Was this right?": null until the user answers. */
  user_confirmed: boolean | null;
  model_version: string;
  simulated: boolean;
}

export type ContactStatus = 'confirmed' | 'pending';

export interface Contact {
  id: string;
  name: string;
  relation: string | null;
  phone: string; // E.164
  email: string | null;
  /** Contacts get alerts only after they confirm by SMS (AGENTS.md). */
  status: ContactStatus;
}

/** GET /contacts — contacts.json */
export interface ContactList {
  contacts: Contact[];
}

export type Condition = 'asthma' | 'allergy' | 'copd' | 'child' | 'none';

export interface User {
  id: string;
  email: string;
  condition: Condition | null; // null until the profile step is done
  language: 'en' | 'ar';
}

/** POST /auth/login and POST /auth/register — auth-login.json */
export interface AuthSession {
  access_token: string;
  token_type: 'bearer';
  expires_in: number; // seconds
  user: User;
}

export interface LoginRequest {
  email: string;
  password: string;
}
