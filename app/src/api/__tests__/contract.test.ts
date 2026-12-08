/** The contract examples agree with themselves and with the enums in types.ts. */
import fs from 'fs';
import path from 'path';

import { DECISIONS, POLLUTION_CLASSES, PROFILE_FOR, RELATIONS, SEVERITIES, SUMMARY_PERIODS, TIMES_OF_DAY, TRIGGERS, type HistorySummary } from '@/api/types';

const EXAMPLES = path.resolve(__dirname, '../../../../contract/api-examples');
const readExample = (file: string) => JSON.parse(fs.readFileSync(path.join(EXAMPLES, file), 'utf8'));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('history-summary.json', () => {
  const s: HistorySummary = readExample('history-summary.json');
  const alerts = s.events.filter((e) => e.decision !== 'Stay');
  const days = (Date.parse(s.range.to) - Date.parse(s.range.from)) / 86_400_000 + 1;

  it('uses the contract words', () => {
    expect(SUMMARY_PERIODS).toContain(s.period);
    expect(Object.keys(s.counts)).toEqual([...DECISIONS]);
    expect(Object.keys(s.time_of_day)).toEqual([...TIMES_OF_DAY]);
    s.events.forEach((e) => {
      expect(DECISIONS).toContain(e.decision);
      expect(POLLUTION_CLASSES).toContain(e.type);
    });
  });

  it('lists the Careful and Leave events of a week, newest first', () => {
    expect(s.events).toEqual(alerts);
    expect(s.events.map((e) => e.started_at)).toEqual([...s.events.map((e) => e.started_at)].sort().reverse());
    expect(alerts.filter((e) => e.decision === 'Careful')).toHaveLength(s.counts.Careful);
    expect(alerts.filter((e) => e.decision === 'Leave')).toHaveLength(s.counts.Leave);
  });

  it('adds up', () => {
    expect(days).toBe(7);
    expect(sum(Object.values(s.hours))).toBeCloseTo(days * 24);
    expect(sum(Object.values(s.time_of_day))).toBe(alerts.length);
    expect(sum(s.top_types.map((x) => x.count))).toBe(alerts.length);
    expect(s.buckets.items).toHaveLength(days);
    expect(sum(s.buckets.items.map((b) => b.Careful))).toBe(s.counts.Careful);
    expect(sum(s.buckets.items.map((b) => b.Leave))).toBe(s.counts.Leave);
  });

  it('ranks the worst days by Leave, then Careful, newer first', () => {
    expect(s.worst_days.map((d) => d.date)).toEqual(['2026-12-07', '2026-12-03', '2026-12-05']);
    s.worst_days.forEach((d) => expect(d.event.started_at.slice(0, 10)).toBe(d.date));
  });
});

it('me.json profile uses the contract words', () => {
  const { profile } = readExample('me.json');
  expect(PROFILE_FOR).toContain(profile.for);
  expect(SEVERITIES).toContain(profile.severity);
  profile.triggers.forEach((t: string) => expect(TRIGGERS).toContain(t));
  expect(typeof profile.has_reliever).toBe('boolean');
});

it('contacts use the relation words', () => {
  readExample('contacts.json').contacts.forEach((c: { relation: string; relation_label: string | null }) => {
    expect(RELATIONS).toContain(c.relation);
    expect(c.relation_label).toBeNull();
  });
});
