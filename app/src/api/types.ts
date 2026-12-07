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

/** Optional extra word after the pollution type ("Smoke or mist · bakhoor"). null = unknown, show nothing. */
export const LIKELY_SOURCES = ['bakhoor', 'vape', 'cooking', 'perfume'] as const;
export type LikelySource = (typeof LIKELY_SOURCES)[number];

/**
 * Why the decision was made. The app shows t(`reason.${code}`); `reason` (English) is the
 * fallback for a code the app doesn't know yet. Add a new code to en.json and ar.json first.
 */
export const REASON_CODES = ['air_clean', 'co2_high', 'pm_rising', 'pm_high', 'dust_high', 'gas_high'] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

/** What to do. Same rules as ReasonCode, with t(`advice.${code}`). */
export const ADVICE_CODES = ['none_needed', 'ventilate', 'leave_room_inhaler', 'close_windows', 'avoid_source'] as const;
export type AdviceCode = (typeof ADVICE_CODES)[number];

/** Level of one reading, set by the API. */
export const READING_LEVELS = ['good', 'moderate', 'high'] as const;
export type ReadingLevel = (typeof READING_LEVELS)[number];

/** The readings that get a level (the three chips on Home). */
export const LEVELED_READINGS = ['pm25', 'voc', 'co2'] as const;
export type LeveledReading = (typeof LEVELED_READINGS)[number];

/** What the user answers in "What do you see or smell?". "Nothing" = clean; "Not sure" = unsure (not used as a training label). */
export type AnswerLabel = PollutionClass | 'unsure';
/** The sheet's order (design frame 6). */
export const ANSWER_LABELS = ['dust', 'smoke', 'smell', 'stuffy', 'clean', 'unsure'] as const satisfies readonly AnswerLabel[];

export interface Readings {
  pm25: number; // µg/m³
  pm10: number; // µg/m³
  voc: number; // SGP41 VOC index
  nox: number; // SGP41 NOx index
  co2: number; // ppm
}
export type ReadingKey = keyof Readings;

/** Shared by the live state and an event: why, what to do, and how each reading looks. */
export interface Assessment {
  decision: Decision;
  type: PollutionClass;
  likely_source: LikelySource | null;
  confidence: number; // 0–1
  reason_code: ReasonCode;
  reason: string; // English fallback
  advice_code: AdviceCode;
  advice: string; // English fallback
  readings: Readings;
  levels: Record<LeveledReading, ReadingLevel>;
  rising: Record<LeveledReading, boolean>;
}

export interface DeviceRef {
  id: string;
  name: string;
}

/** "Room monitor" stays in one room; "On the go" is clipped to a bag or clothes. */
export const DEVICE_MODES = ['room', 'on_the_go'] as const;
export type DeviceMode = (typeof DEVICE_MODES)[number];

/** POST /devices and GET /devices/{id} — device.json */
export interface Device extends DeviceRef {
  mode: DeviceMode;
  online: boolean;
  simulated: boolean;
}

/** POST /devices request: the ID printed on the device (or in its QR code), a mode and a name. */
export interface AddDeviceRequest {
  device_id: string;
  name: string;
  mode: DeviceMode;
}

export interface UserAnswer {
  label: AnswerLabel;
  note: string | null;
  answered_at: string; // ISO 8601
}

/** POST /devices/{id}/answers request ("What do you see or smell?"). */
export interface AnswerRequest {
  label: AnswerLabel;
  note: string | null;
}

/** POST /devices/{id}/answers response — answer.json. The API links it to the device's current event (null if none). */
export interface SavedAnswer {
  id: string;
  device_id: string;
  event_id: string | null;
  label: AnswerLabel;
  note: string | null;
  answered_at: string; // ISO 8601
  simulated: boolean;
}

/** POST /events/{id}/ok — "I'm OK" on the serious alert stops the countdown to contacts. event-ok.json */
export interface AlertAck {
  event_id: string;
  acknowledged_at: string; // ISO 8601
  /** True if the countdown had already run out and contacts were told before the user answered. */
  contacts_notified: boolean;
}

/** GET /devices/{id}/state — device-state.json */
export interface DeviceState extends Assessment {
  /** The open event behind a Careful / Leave decision ("I'm OK" acknowledges it); null when there is none. */
  event_id: string | null;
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
  likely_source: LikelySource | null;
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
export interface EventDetail extends Assessment {
  id: string;
  device: DeviceRef;
  started_at: string;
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

export const CONDITIONS = ['asthma', 'allergy', 'copd', 'child', 'none'] as const;
export type Condition = (typeof CONDITIONS)[number];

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

/** PUT /me/profile request. Response: User — me.json */
export interface ProfileUpdate {
  condition: Condition;
}

export interface LoginRequest {
  email: string;
  password: string;
}

/** POST /sos request: which device's live air status the contacts see. */
export interface SosRequest {
  device_id: string;
}

/** POST /sos — sos.json. Confirmed contacts get a text with the live link. */
export interface SosSent {
  id: string;
  device_id: string;
  sent_at: string;
  contact_ids: string[];
  live_url: string;
}

/** POST /events/{id}/feedback request — "Was this right?". label is the correction when correct is false. */
export interface FeedbackRequest {
  correct: boolean;
  label: AnswerLabel | null;
}

/** POST /events/{id}/feedback — feedback.json. A correction becomes a training label. */
export interface Feedback {
  event_id: string;
  correct: boolean;
  label: AnswerLabel | null;
  answered_at: string; // ISO 8601
}

/** POST /contacts request. The contact gets an SMS and stays pending until they confirm. */
export interface NewContact {
  name: string;
  phone: string; // E.164
  email: string | null;
}

/** GET /me/settings — settings.json. PUT /me/settings takes any subset and returns the whole object. */
export interface Settings {
  language: 'en' | 'ar';
  night_mode: boolean;
  night_start: string; // HH:MM, the device's local time
  night_end: string;
  dim_device_light: boolean;
  /** At night only Leave alerts make a sound. */
  night_serious_only: boolean;
  morning_summary: boolean;
}
