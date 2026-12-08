/**
 * The doctor report as one A4 HTML page: the same HTML is the on-screen preview (WebView) and the PDF (expo-print).
 * Made on the phone from GET /history/summary; nothing is sent anywhere until the user taps Share or Save.
 * Always says it is not a medical diagnosis (AGENTS.md).
 */
import type { TFunction } from 'i18next';

import { DECISIONS, type Decision, type HistorySummary, TIMES_OF_DAY, type User } from '@/api/types';
import { iconSvg } from '@/components/Icon';
import { DECISION_ICON } from '@/components/DecisionPill';
import { clockTime, dayMonth, dayTitleShort, rangeTitle } from '@/i18n/time';
import { colors, decisionColors } from '@/theme';

export const REPORT_PERIODS = ['week', 'month', 'quarter'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

/** Leave events in the table; more are counted below it so the report stays one page. */
export const MAX_ROWS = 12;

export interface ReportInput {
  summary: HistorySummary;
  user: User | null;
  /** t fixed to the report's language (it may differ from the app's). */
  t: TFunction;
  lang: 'en' | 'ar';
  /** YYYY-MM-DD */
  today: string;
}

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const POLLUTION_ICON = { clean: 'clean', dust: 'dust', smoke: 'smoke', smell: 'smell', stuffy: 'stuffy' } as const;

function percent(hours: Record<Decision, number>, d: Decision): string {
  const total = hours.Stay + hours.Careful + hours.Leave;
  const v = total > 0 ? (hours[d] / total) * 100 : 0;
  return v > 0 && v < 1 ? '<1' : String(Math.round(v));
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

/** The Leave events of the period, oldest first, as in the design. */
export function seriousEvents(summary: HistorySummary) {
  return summary.events.filter((e) => e.decision === 'Leave').reverse();
}

export function reportHtml({ summary, user, t, lang, today }: ReportInput): string {
  const period = summary.period as ReportPeriod;
  const alerts = summary.counts.Careful + summary.counts.Leave;
  const serious = seriousEvents(summary);
  const profile = user?.profile ?? null;

  const info: [string, string][] = [
    [t('report.doc.condition'), user?.condition ? t(`condition.${user.condition}.label`) : '—'],
    [t('report.doc.period'), t(`report.doc.periodName.${period}`)],
    [t('report.doc.dates'), rangeTitle(t, summary.range.from, summary.range.to)],
  ];
  const details: [string, string][] = [];
  if (profile?.for) details.push([t('report.doc.for'), t(`details.for.${profile.for}`)]);
  if (profile?.severity) details.push([t('report.doc.severity'), t(`details.severity.${profile.severity}`)]);
  if (profile?.triggers?.length) details.push([t('report.doc.triggers'), profile.triggers.map((x) => t(`details.trigger.${x}`)).join(lang === 'ar' ? '، ' : ', ')]);
  if (profile?.has_reliever !== undefined) details.push([t('report.doc.reliever'), profile.has_reliever ? t('details.yes') : t('details.no')]);
  if (profile?.notes?.trim()) details.push([t('report.doc.notes'), profile.notes.trim()]);

  const sensors = summary.devices.map((d) => t('report.doc.sensor', { name: d.name, mode: t(`mode.${d.mode}.label`) })).join(lang === 'ar' ? '، ' : ', ');

  const countCard = (d: 'Leave' | 'Careful') => {
    const c = decisionColors[d];
    const label = d === 'Leave' ? t('history.leaveEvents') : t('history.carefulEvents');
    const prev = summary.previous ? t(`report.doc.vs.${period}`, { diff: signed(summary.counts[d] - summary.previous.counts[d]), count: summary.previous.counts[d] }) : '';
    return `<div class="card"><div class="cardhead"><span class="dot" style="background:${c.tint}">${iconSvg(DECISION_ICON[d], c.text, 11, 2.4)}</span>${esc(label)}</div><div class="big">${summary.counts[d]}</div><div class="sub">${esc(prev)}</div></div>`;
  };

  const top = summary.top_types[0];
  const topCard = top
    ? `<div class="card"><div class="cardhead"><span class="dot" style="background:${colors.tealTint}">${iconSvg(POLLUTION_ICON[top.type], colors.teal, 11)}</span>${esc(t('history.topTrigger'))}</div><div class="mid">${esc(t(`pollution.${top.type}`))}</div><div class="sub">${esc(
        [t('history.ofEvents', { count: top.count, total: alerts }), top.likely_source ? t('history.mostly', { source: t(`source.${top.likely_source}`) }) : null].filter(Boolean).join(' · '),
      )}</div></div>`
    : '';
  const topTime = TIMES_OF_DAY.reduce((best, cur) => (summary.time_of_day[cur] > summary.time_of_day[best] ? cur : best));
  const timeCard = alerts
    ? `<div class="card"><div class="cardhead"><span class="dot" style="background:${colors.simulatedBg}">${iconSvg(topTime === 'evening' || topTime === 'night' ? 'moon' : 'sun', colors.simulatedFg, 11)}</span>${esc(t('history.topTime'))}</div><div class="mid">${esc(t(`history.timeOfDay.${topTime}`))}</div><div class="sub">${esc(t('history.ofEvents', { count: summary.time_of_day[topTime], total: alerts }))}</div></div>`
    : '';

  const bar = DECISIONS.filter((d) => summary.hours[d] > 0)
    .map((d) => `<span style="flex:${summary.hours[d]};background:${decisionColors[d].bg}"></span>`)
    .join('');
  const legend = DECISIONS.map((d) => `<span style="color:${decisionColors[d].text}">${iconSvg(DECISION_ICON[d], decisionColors[d].text, 10, 2.4)} ${esc(t(`decision.${d}`))} ${percent(summary.hours, d)}%</span>`).join('');

  const maxType = Math.max(1, ...summary.top_types.map((x) => x.count));
  const triggers = summary.top_types
    .map(
      (x) =>
        `<div class="trig"><div class="trigrow"><span>${iconSvg(POLLUTION_ICON[x.type], colors.ink, 11)} <b>${esc(t(`pollution.${x.type}`))}</b></span><b>${x.count}</b></div><div class="track"><span style="width:${(x.count / maxType) * 100}%"></span></div>${
          x.likely_source ? `<div class="sub">${esc(t('history.mostly', { source: t(`source.${x.likely_source}`) }))}</div>` : ''
        }</div>`,
    )
    .join('');

  const maxTime = Math.max(1, ...TIMES_OF_DAY.map((k) => summary.time_of_day[k]));
  const pattern = TIMES_OF_DAY.map((k) => {
    const n = summary.time_of_day[k];
    return `<div class="col"><div class="n">${n}</div><div class="colbar" style="height:${Math.max(2, (n / maxTime) * 70)}px;background:${k === topTime && n > 0 ? colors.simulatedFg : '#C9C6EE'}"></div><div class="lbl">${esc(t(`report.doc.bucket.${k}`))}</div></div>`;
  }).join('');

  const rows = serious
    .slice(-MAX_ROWS)
    .map(
      (e) =>
        `<tr><td><b>${esc(dayTitleShort(t, e.started_at.slice(0, 10)))}</b></td><td class="num">${clockTime(e.started_at)}</td><td>${iconSvg(POLLUTION_ICON[e.type], colors.ink2, 10)} ${esc(t(`pollution.${e.type}`))}</td><td class="leave">${iconSvg('leave', decisionColors.Leave.text, 10, 2.4)} ${esc(t('decision.Leave'))}</td><td class="ans">${esc(e.answer?.note ?? (e.answer ? t(`answer.${e.answer.label}`) : '—'))}</td></tr>`,
    )
    .join('');
  const more = serious.length > MAX_ROWS ? `<p class="sub">${esc(t('report.doc.moreRows', { count: serious.length - MAX_ROWS }))}</p>` : '';
  const table = serious.length
    ? `<table><thead><tr><th>${esc(t('report.doc.col.date'))}</th><th>${esc(t('report.doc.col.time'))}</th><th>${esc(t('report.doc.col.type'))}</th><th>${esc(t('report.doc.col.decision'))}</th><th>${esc(t('report.doc.col.answer'))}</th></tr></thead><tbody>${rows}</tbody></table>${more}`
    : `<p class="sub">${esc(t('report.doc.noSerious'))}</p>`;

  const worst = summary.worst_days.length
    ? `<p class="small">${esc(
        t('report.doc.worstDays', {
          list: summary.worst_days.map((d) => (d.counts.Leave > 1 ? `${dayTitleShort(t, d.date)} (${t('history.leaveAlerts', { count: d.counts.Leave })})` : dayTitleShort(t, d.date))).join(' · '),
        }),
      )}</p>`
    : '';

  const leaveHours = Math.round(summary.hours.Leave);

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=595">
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { width: 595px; min-height: 842px; padding: 30px 32px 24px; font-family: ${lang === 'ar' ? '"Geeza Pro", ' : ''}-apple-system, "Helvetica Neue", Arial, sans-serif; color: ${colors.ink}; font-size: 9px; line-height: 1.35; background: #fff; }
  b { font-weight: 700; }
  .head { display: flex; align-items: center; gap: 10px; padding-bottom: 10px; border-bottom: 2px solid ${colors.teal}; }
  .logo { width: 30px; height: 30px; border-radius: 8px; background: ${colors.teal}; display: flex; align-items: center; justify-content: center; }
  .brand { color: ${colors.teal}; font-weight: 700; font-size: 8px; }
  h1 { font-size: 18px; line-height: 1.2; }
  .badge { margin-inline-start: auto; align-self: flex-start; display: flex; gap: 3px; align-items: center; padding: 3px 8px; border-radius: 99px; border: 1px solid ${colors.simulatedFg}; color: ${colors.simulatedFg}; font-weight: 700; font-size: 7.5px; }
  .info { display: flex; gap: 16px; flex-wrap: wrap; margin-top: 10px; padding: 8px 10px; border-radius: 6px; background: ${colors.surface}; }
  .info div { min-width: 90px; }
  .k { color: ${colors.ink2}; font-size: 7.5px; }
  .v { font-weight: 700; font-size: 9.5px; }
  .small { margin-top: 5px; color: ${colors.ink2}; font-size: 8px; }
  h2 { font-size: 11px; margin: 14px 0 6px; }
  .cards { display: flex; gap: 6px; }
  .card { flex: 1; min-width: 0; padding: 7px 8px; border: 1px solid ${colors.line}; border-radius: 6px; }
  .cardhead { display: flex; align-items: center; gap: 4px; font-size: 7.5px; color: ${colors.ink2}; font-weight: 600; }
  .dot { width: 16px; height: 16px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; flex: none; }
  .big { font-size: 20px; font-weight: 700; margin-top: 2px; }
  .mid { font-size: 11px; font-weight: 700; margin-top: 4px; }
  .sub { color: ${colors.ink2}; font-size: 7.5px; margin-top: 2px; }
  .bar { display: flex; gap: 1px; height: 8px; border-radius: 4px; overflow: hidden; margin: 4px 0; }
  .legend { display: flex; gap: 12px; font-weight: 700; font-size: 8px; }
  .legend span, td { white-space: nowrap; }
  .two { display: flex; gap: 22px; }
  .two > div { flex: 1; min-width: 0; }
  .trig { margin-bottom: 6px; }
  .trigrow { display: flex; justify-content: space-between; font-size: 9px; }
  .track { height: 5px; border-radius: 3px; background: ${colors.segment}; margin-top: 2px; }
  .track span { display: block; height: 100%; border-radius: 3px; background: ${colors.teal}; }
  .pattern { display: flex; align-items: flex-end; gap: 8px; height: 110px; border-bottom: 1px solid ${colors.line}; }
  .col { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; }
  .colbar { width: 60%; border-radius: 3px 3px 0 0; }
  .n { font-weight: 700; font-size: 8px; margin-bottom: 2px; }
  .lbl { font-size: 7px; color: ${colors.ink2}; margin-top: 3px; text-align: center; white-space: nowrap; }
  table { width: 100%; border-collapse: collapse; font-size: 8px; }
  th { text-align: start; color: ${colors.ink2}; font-weight: 600; padding: 4px 4px; border-bottom: 1.5px solid ${colors.ink}; }
  td { padding: 4px 4px; border-bottom: 1px solid ${colors.line}; }
  td.ans { white-space: normal; color: ${colors.teal}; }
  td.leave { color: ${decisionColors.Leave.text}; font-weight: 700; }
  td.num { direction: ltr; text-align: start; unicode-bidi: isolate; }
  svg { vertical-align: -1.5px; }
  .foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 14px; padding-top: 6px; border-top: 1px solid ${colors.line}; color: ${colors.ink2}; font-size: 7.5px; }
</style>
</head>
<body>
  <div class="head">
    <div class="logo">${iconSvg('logo', '#fff', 18)}</div>
    <div><div class="brand">${esc(t('report.doc.brand'))}</div><h1>${esc(t('report.doc.title'))}</h1></div>
    ${summary.simulated ? `<div class="badge">${iconSvg('flask', colors.simulatedFg, 9)} ${esc(t('report.doc.simulated'))}</div>` : ''}
  </div>
  <div class="info">${[...info, ...details].map(([k, v]) => `<div><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`).join('')}</div>
  <p class="small">${esc(t('report.doc.sensors', { list: sensors }))}</p>

  <h2>${esc(t('report.doc.summary'))}</h2>
  <div class="cards">${countCard('Leave')}${countCard('Careful')}${topCard}${timeCard}</div>
  <div style="display:flex;justify-content:space-between;margin-top:10px" class="cardhead"><span>${esc(t('history.timeInDecision'))}</span><span>${esc(t('report.doc.leaveHours', { hours: leaveHours }))}</span></div>
  <div class="bar">${bar}</div>
  <div class="legend">${legend}</div>

  ${
    alerts
      ? `<div class="two"><div><h2>${esc(t('report.doc.topTriggers'))}</h2>${triggers}</div><div><h2>${esc(t('report.doc.timePattern'))}</h2><div class="pattern">${pattern}</div></div></div>`
      : ''
  }

  <h2>${esc(t('report.doc.serious'))}</h2>
  ${table}
  ${worst}

  <div class="foot"><span>${esc(t('report.doc.footer'))}</span><span>${esc(t('report.doc.generated', { date: dayMonth(t, today, true) }))}</span></div>
</body>
</html>`;
}
