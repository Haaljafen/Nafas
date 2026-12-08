/**
 * History (design: History – Day / Week / Month / All): pick a period, see its statistics and events.
 * Statistics come from GET /history/summary; the screen only lays them out.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Decision, getHistorySummary, type HistoryEvent, type HistorySummary, type TimeOfDay } from '@/api';
import { DECISION_ICON, DecisionPill, Icon, type IconName, PollutionIcon, SegmentedControl, SimulatedBadge, Text } from '@/components';
import { addDays, clockTime, dayMonth, dayOfMonth, dayTitle, dayTitleShort, localDate, monthIndex, rangeTitle, weekday, weekdayShort } from '@/i18n/time';
import { colors, decisionColors, radius, spacing } from '@/theme';

export const HISTORY_PERIODS = ['day', 'week', 'month', 'year', 'all'] as const;
export type HistoryPeriod = (typeof HISTORY_PERIODS)[number];

const DAYS_SHOWN = 7;
const ICON_SIZE = 44;
/** How far the ‹ › arrows move a range. */
const STEP_DAYS = { day: 1, week: 7, month: 30, year: 365, all: 0 } as const;
const TIME_ICON: Record<TimeOfDay, IconName> = { morning: 'sun', afternoon: 'sun', evening: 'moon', night: 'moon' };
const purple = { bg: colors.simulatedBg, fg: colors.simulatedFg };

export default function HistoryScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const today = localDate();
  const [period, setPeriod] = useState<HistoryPeriod>('day');
  const [end, setEnd] = useState(today);
  const [summary, setSummary] = useState<HistorySummary | null>(null);
  const [week, setWeek] = useState<HistorySummary | null>(null); // dots on the day strip
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [next, strip] = await Promise.all([getHistorySummary(period, period === 'all' ? undefined : end), period === 'day' ? getHistorySummary('week') : null]);
      setSummary(next);
      if (strip) setWeek(strip);
    } catch {
      setFailed(true);
    }
  }, [period, end]);

  // Reload on focus: an answer or correction may have changed the numbers.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const pickPeriod = (next: HistoryPeriod) => {
    if (next === period) return;
    setPeriod(next);
    setEnd(today);
  };

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const shown = summary && summary.period === period && (period === 'all' || summary.range.to === end) ? summary : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: spacing.screenX, paddingBottom: spacing.x5l * 2, gap: spacing.xl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, height: 48 }}>
        <Text variant="screenTitle" accessibilityRole="header" style={{ flex: 1 }}>
          {t('screens.history')}
        </Text>
        {shown?.simulated ? <SimulatedBadge /> : null}
      </View>

      <SegmentedControl
        role="tab"
        accessibilityLabel={t('history.periodTabs')}
        value={period}
        onChange={pickPeriod}
        options={HISTORY_PERIODS.map((p) => ({ value: p, label: t(`history.period.${p}`) }))}
      />

      {period === 'day' ? (
        <DayStrip today={today} selected={end} week={week} onPick={setEnd} />
      ) : (
        <RangeHeader period={period} summary={shown} end={end} today={today} onMove={(days) => setEnd((e) => addDays(e, days))} />
      )}

      {shown ? (
        period === 'day' ? (
          <DayView summary={shown} />
        ) : (
          <PeriodView summary={shown} period={period} />
        )
      ) : failed ? (
        <Text variant="body" color={colors.ink2}>
          {period === 'day' ? t('history.failed') : t('history.failedPeriod')}
        </Text>
      ) : (
        <ActivityIndicator color={colors.teal} style={{ marginTop: spacing.x5l * 2 }} />
      )}
    </ScrollView>
  );
}

const deviceNames = (summary: HistorySummary) => summary.devices.map((d) => d.name).join(' + ');
const alertTotal = (s: HistorySummary) => s.counts.Careful + s.counts.Leave;

/** Worst decision of a day from the week's buckets: a dot under the day. */
function worstOn(week: HistorySummary | null, day: string): Decision | null {
  const bucket = week?.buckets.items.find((b) => b.start === day);
  return !bucket ? null : bucket.Leave > 0 ? 'Leave' : bucket.Careful > 0 ? 'Careful' : null;
}

function DayStrip({ today, selected, week, onPick }: { today: string; selected: string; week: HistorySummary | null; onPick: (day: string) => void }) {
  const { t } = useTranslation();
  const days = Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i - DAYS_SHOWN + 1));
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t('history.dayStrip')} style={{ flexDirection: 'row', gap: 5 }}>
      {days.map((day) => {
        const on = day === selected;
        const label = day === today ? t('date.today') : weekdayShort(t, day);
        const worst = worstOn(week, day);
        return (
          <Pressable
            key={day}
            onPress={() => onPick(day)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={[dayTitle(t, day), worst ? t(`decision.${worst}`) : null].filter(Boolean).join(', ')}
            style={{
              flex: 1,
              minWidth: 0,
              height: 66,
              borderRadius: radius.field,
              borderWidth: on ? 0 : 1,
              borderColor: colors.line,
              backgroundColor: on ? colors.teal : colors.card,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1,
            }}
          >
            <Text weight="semibold" color={on ? colors.white : colors.ink} numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 11, lineHeight: 15, opacity: on ? 1 : 0.8 }}>
              {label}
            </Text>
            <Text weight="bold" color={on ? colors.white : colors.ink} style={{ fontSize: 18, lineHeight: 22 }}>
              {dayOfMonth(day)}
            </Text>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: worst ? (on ? colors.white : decisionColors[worst].accent) : 'transparent' }} />
          </Pressable>
        );
      })}
    </View>
  );
}

function RangeHeader({ period, summary, end, today, onMove }: { period: Exclude<HistoryPeriod, 'day'>; summary: HistorySummary | null; end: string; today: string; onMove: (days: number) => void }) {
  const { t } = useTranslation();
  const step = STEP_DAYS[period];
  const current = end === today;
  const title = !summary ? ' ' : period === 'all' ? t('date.since', { date: dayMonth(t, summary.range.from, true) }) : rangeTitle(t, summary.range.from, summary.range.to);
  const sub = !summary ? ' ' : period === 'all' ? t('history.current.all') : [current ? t(`history.current.${period}`) : null, deviceNames(summary)].filter(Boolean).join(' · ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      {period === 'all' ? null : <ArrowButton icon="chevronBack" label={t('history.earlier')} onPress={() => onMove(-step)} />}
      <View accessible accessibilityRole="header" style={{ flex: 1, alignItems: 'center' }}>
        <Text variant="reason" weight="bold" style={{ textAlign: 'center' }}>
          {title}
        </Text>
        <Text variant="label" weight="regular" color={colors.ink2} style={{ textAlign: 'center' }}>
          {sub}
        </Text>
      </View>
      {period === 'all' ? null : <ArrowButton icon="chevronForward" label={t('history.later')} disabled={current} onPress={() => onMove(step)} />}
    </View>
  );
}

function ArrowButton({ icon, label, disabled = false, onPress }: { icon: IconName; label: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: radius.small,
        borderWidth: 1,
        borderColor: colors.line,
        backgroundColor: colors.card,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} size={20} color={colors.ink} flipRTL />
    </Pressable>
  );
}

// ─── Day ─────────────────────────────────────────────────────────────────────
function DayView({ summary }: { summary: HistorySummary }) {
  const { t } = useTranslation();
  const day = summary.range.to;
  const events = [...summary.events].reverse(); // the day reads from morning to night
  return (
    <>
      <Text variant="reason" weight="bold" accessibilityRole="header">
        {`${dayTitle(t, day)} · ${deviceNames(summary)}`}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <DayStat decision="Leave" value={String(summary.counts.Leave)} label={t('decision.Leave')} />
        <DayStat decision="Careful" value={String(summary.counts.Careful)} label={t('decision.Careful')} />
        <DayStat decision="Stay" value={`${percentText(t, summary.hours, 'Stay')}%`} label={t('history.timeInStay')} />
      </View>

      {events.length === 0 ? (
        <Text variant="body" color={colors.ink2}>
          {t('history.empty')}
        </Text>
      ) : (
        <>
          <View style={{ gap: spacing.xl }}>
            {events.map((e, i) => (
              <TimelineRow key={e.id} event={e} last={i === events.length - 1} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon name="sparkle" size={16} color={colors.teal} />
            <Text variant="label" weight="regular" color={colors.ink2} style={{ flex: 1 }}>
              {t('history.tapHint')}
            </Text>
          </View>
        </>
      )}
      <ReportCard period="day" />
    </>
  );
}

function DayStat({ decision, value, label }: { decision: Decision; value: string; label: string }) {
  const c = decisionColors[decision];
  return (
    <View
      accessible
      accessibilityLabel={`${value} ${label}`}
      style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.chip, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card }}
    >
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={DECISION_ICON[decision]} size={17} strokeWidth={2.4} color={c.text} flipRTL={decision === 'Leave'} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 20, lineHeight: 25 }}>
          {value}
        </Text>
        <Text variant="caption" weight="regular" color={colors.ink2} numberOfLines={2}>
          {label}
        </Text>
      </View>
    </View>
  );
}

function answerText(t: TFunction, event: HistoryEvent, short = false): string {
  if (event.answer && short) return t('history.youSaid', { answer: event.answer.note ?? t(`answer.${event.answer.label}`) });
  if (event.answer) return [t('history.youSaid', { answer: t(`answer.${event.answer.label}`) }), event.answer.note].filter(Boolean).join(' · ');
  return event.decision === 'Stay' ? t('history.noAnswerNeeded') : t('history.notAnswered');
}

function TimelineRow({ event, last }: { event: HistoryEvent; last: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const c = decisionColors[event.decision];
  const time = clockTime(event.started_at);
  const answer = answerText(t, event);

  return (
    <View style={{ flexDirection: 'row', gap: spacing.lg }}>
      {last ? null : <View style={{ position: 'absolute', top: ICON_SIZE + 2, bottom: -spacing.xl, start: ICON_SIZE / 2 - 1, width: 2, backgroundColor: colors.line }} />}
      <View style={{ width: ICON_SIZE, height: ICON_SIZE, borderRadius: ICON_SIZE / 2, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>
        <PollutionIcon type={event.type} size={22} color={c.text} />
      </View>
      <Pressable
        onPress={() => router.push(`/event/${event.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`${t('history.eventA11y', { time, type: t(`pollution.${event.type}`), decision: t(`decision.${event.decision}`) })}. ${answer}`}
        style={({ pressed }) => ({
          flex: 1,
          minWidth: 0,
          gap: spacing.sm,
          paddingVertical: spacing.lg,
          paddingHorizontal: spacing.xl,
          borderRadius: radius.chip,
          backgroundColor: colors.card,
          borderWidth: event.decision === 'Leave' ? 2 : 1,
          borderColor: event.decision === 'Leave' ? c.accent : colors.line,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Text variant="section" weight="bold" style={{ writingDirection: 'ltr' }}>
            {time}
          </Text>
          <Text variant="body" weight="semibold" numberOfLines={1} style={{ flex: 1 }}>
            {t(`pollution.${event.type}`)}
          </Text>
          <DecisionPill decision={event.decision} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
          <View style={{ marginTop: 2 }}>
            <Icon name="message" size={16} color={colors.ink2} />
          </View>
          <Text variant="small" weight="regular" color={colors.ink2} style={{ flex: 1 }}>
            {answer}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

/** The doctor report's period for a History period (it offers a week, 30 days or 3 months). */
const REPORT_PERIOD = { day: 'week', week: 'week', month: 'month', year: 'quarter', all: 'quarter' } as const;

function ReportCard({ period }: { period: HistoryPeriod }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/report', params: { period: REPORT_PERIOD[period] } })}
      accessibilityRole="button"
      accessibilityLabel={`${t('report.cardTitle')}. ${t('report.cardSub')}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.lg,
        padding: spacing.xl,
        borderRadius: radius.large,
        borderWidth: 1.5,
        borderColor: colors.teal,
        backgroundColor: colors.card,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View style={{ width: 44, height: 44, borderRadius: radius.small, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="document" size={22} color={colors.white} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="body" weight="bold">
          {t('report.cardTitle')}
        </Text>
        <Text variant="label" weight="regular" color={colors.ink2}>
          {t('report.cardSub')}
        </Text>
      </View>
      <Icon name="chevronForward" size={20} color={colors.teal} flipRTL />
    </Pressable>
  );
}

// ─── Week / Month / Year / All ───────────────────────────────────────────────
/** Percent of the time in one decision, "<1" for a little above zero. */
export function percentText(t: TFunction, hours: Record<Decision, number>, decision: Decision): string {
  const total = hours.Stay + hours.Careful + hours.Leave;
  const value = total > 0 ? (hours[decision] / total) * 100 : 0;
  return value > 0 && value < 1 ? t('history.lessThan1') : String(Math.round(value));
}

function PeriodView({ summary, period }: { summary: HistorySummary; period: Exclude<HistoryPeriod, 'day'> }) {
  const { t } = useTranslation();
  const total = alertTotal(summary);
  const byMonth = summary.buckets.unit === 'month';
  return (
    <>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <CountCard summary={summary} period={period} decision="Leave" />
        <CountCard summary={summary} period={period} decision="Careful" />
      </View>

      {total === 0 ? (
        <Note text={t('history.calm')} />
      ) : (
        <>
          <TopTrigger summary={summary} />
          <TopTime summary={summary} />
        </>
      )}

      <TimeInDecision hours={summary.hours} />

      {total === 0 ? null : (
        <>
          <EventsChart summary={summary} title={byMonth ? t('history.eventsPerMonth') : t('history.eventsPerDay')} />
          <WorstDays summary={summary} withYear={byMonth} />
        </>
      )}
      <ReportCard period={period} />
      {total === 0 ? null : <EventList summary={summary} withYear={byMonth} />}
    </>
  );
}

function Card({ children, gap = spacing.md }: { children: ReactNode; gap?: number }) {
  return <View style={{ gap, padding: spacing.xl, borderRadius: radius.large, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card }}>{children}</View>;
}

function Note({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.ml, padding: spacing.xl, borderRadius: radius.field, backgroundColor: decisionColors.Stay.tint }}>
      <Icon name="stay" size={20} color={decisionColors.Stay.text} />
      <Text variant="small" color={decisionColors.Stay.text} style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

function CountCard({ summary, period, decision }: { summary: HistorySummary; period: Exclude<HistoryPeriod, 'day'>; decision: 'Careful' | 'Leave' }) {
  const { t } = useTranslation();
  const c = decisionColors[decision];
  const count = summary.counts[decision];
  const label = decision === 'Leave' ? t('history.leaveEvents') : t('history.carefulEvents');
  const footer = footerFor(t, summary, period, decision);
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${count}. ${footer.text}`}
      style={{ flex: 1, minWidth: 0, gap: spacing.sm, padding: spacing.xl, borderRadius: radius.large, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={DECISION_ICON[decision]} size={15} strokeWidth={2.4} color={c.text} flipRTL={decision === 'Leave'} />
        </View>
        <Text variant="label" weight="semibold" color={colors.ink2} numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </Text>
      </View>
      <Text weight="bold" style={{ fontSize: 34, lineHeight: 40 }}>
        {count}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, alignSelf: 'flex-start', paddingVertical: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radius.swatch / 2 + 2, backgroundColor: footer.bg }}>
        {footer.icon ? (
          <View style={{ marginTop: 2 }}>
            <Icon name={footer.icon} size={12} strokeWidth={2.6} color={footer.fg} />
          </View>
        ) : null}
        <Text variant="caption" weight="semibold" color={footer.fg} style={{ flexShrink: 1 }}>
          {footer.text}
        </Text>
      </View>
    </View>
  );
}

/** "3 more than last week" (red if more, green if fewer) or, for All, "About 1 a week". */
function footerFor(t: TFunction, s: HistorySummary, period: Exclude<HistoryPeriod, 'day'>, decision: 'Careful' | 'Leave'): { text: string; icon: IconName | null; bg: string; fg: string } {
  const grey = { bg: colors.surface, fg: colors.ink2 };
  if (!s.previous || period === 'all') {
    const days = (Date.parse(s.range.to) - Date.parse(s.range.from)) / 86_400_000 + 1;
    const perWeek = (s.counts[decision] / days) * 7;
    const perMonth = (s.counts[decision] / days) * 30;
    const text = perWeek >= 0.75 ? t('history.perWeek', { count: Math.round(perWeek) }) : perMonth >= 0.75 ? t('history.perMonth', { count: Math.round(perMonth) }) : t('history.lessThanMonthly');
    return { text, icon: 'calendar', ...grey };
  }
  const diff = s.counts[decision] - s.previous.counts[decision];
  if (diff === 0) return { text: t(`history.same.${period}`), icon: null, ...grey };
  const worse = diff > 0;
  return {
    text: t(worse ? `history.more.${period}` : `history.fewer.${period}`, { count: Math.abs(diff) }),
    icon: worse ? 'arrowUp' : 'arrowDown',
    bg: worse ? decisionColors.Leave.tint : decisionColors.Stay.tint,
    fg: worse ? decisionColors.Leave.text : decisionColors.Stay.text,
  };
}

function InsightCard({ icon, tone, label, value, sub }: { icon: ReactNode; tone: { bg: string; fg: string }; label: string; value: string; sub: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}. ${sub}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xl, padding: spacing.xl, borderRadius: radius.large, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card }}
    >
      <View style={{ width: 52, height: 52, borderRadius: radius.chip, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text variant="label" weight="semibold" color={colors.ink2}>
          {label}
        </Text>
        <Text variant="reason" weight="bold">
          {value}
        </Text>
        <Text variant="label" weight="regular" color={colors.ink2}>
          {sub}
        </Text>
      </View>
    </View>
  );
}

function TopTrigger({ summary }: { summary: HistorySummary }) {
  const { t } = useTranslation();
  const top = summary.top_types[0];
  if (!top) return null;
  const of = t('history.ofEvents', { count: top.count, total: alertTotal(summary) });
  const sub = top.likely_source ? `${of} · ${t('history.mostly', { source: t(`source.${top.likely_source}`) })}` : of;
  return (
    <InsightCard
      icon={<PollutionIcon type={top.type} size={26} color={colors.teal} />}
      tone={{ bg: colors.tealTint, fg: colors.teal }}
      label={t('history.topTrigger')}
      value={t(`pollution.${top.type}`)}
      sub={sub}
    />
  );
}

/** The time of day with the most Careful + Leave events (first one on a tie). */
export function topTimeOfDay(summary: HistorySummary): TimeOfDay {
  const entries = Object.entries(summary.time_of_day) as [TimeOfDay, number][];
  return entries.reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0];
}

function TopTime({ summary }: { summary: HistorySummary }) {
  const { t } = useTranslation();
  const top = topTimeOfDay(summary);
  return (
    <InsightCard
      icon={<Icon name={TIME_ICON[top]} size={26} color={purple.fg} />}
      tone={purple}
      label={t('history.topTime')}
      value={t(`history.timeOfDay.${top}`)}
      sub={t('history.ofEvents', { count: summary.time_of_day[top], total: alertTotal(summary) })}
    />
  );
}

function TimeInDecision({ hours }: { hours: Record<Decision, number> }) {
  const { t } = useTranslation();
  const order: Decision[] = ['Stay', 'Careful', 'Leave'];
  const parts = order.map((d) => ({ d, text: t('history.share', { decision: t(`decision.${d}`), percent: percentText(t, hours, d) }) }));
  return (
    <View accessible accessibilityLabel={`${t('history.timeInDecision')}: ${parts.map((p) => p.text).join(', ')}`}>
      <Card gap={spacing.lg}>
        <Text variant="section" weight="bold">
          {t('history.timeInDecision')}
        </Text>
        <View style={{ flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 2, backgroundColor: colors.card }}>
          {order.map((d) => (hours[d] > 0 ? <View key={d} style={{ flex: hours[d], minWidth: 4, backgroundColor: decisionColors[d].bg }} /> : null))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xl, rowGap: spacing.xs }}>
          {parts.map(({ d, text }) => (
            <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <Icon name={DECISION_ICON[d]} size={14} strokeWidth={2.4} color={decisionColors[d].text} flipRTL={d === 'Leave'} />
              <Text variant="label" weight="bold" color={decisionColors[d].text}>
                {text}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

const CHART_HEIGHT = 110;

function EventsChart({ summary, title }: { summary: HistorySummary; title: string }) {
  const { t } = useTranslation();
  const items = summary.buckets.items;
  const byMonth = summary.buckets.unit === 'month';
  const max = Math.max(1, ...items.map((b) => b.Careful + b.Leave));
  const label = (start: string) => (byMonth ? t(`date.monthShort.${monthIndex(start)}`) : items.length <= 7 ? `${t(`date.weekdayLetter.${weekday(start)}`)} ${dayOfMonth(start)}` : dayMonth(t, start));
  const labelled = items.length <= 13 ? items : [items[0], items[Math.floor(items.length / 2)], items[items.length - 1]];
  const a11y = t('history.chartA11y', { title, careful: summary.counts.Careful, leave: summary.counts.Leave, max });

  return (
    <View accessible accessibilityLabel={a11y}>
      <Card gap={spacing.md}>
        <Text variant="section" weight="bold">
          {title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
          {(['Careful', 'Leave'] as const).map((d) => (
            <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <Icon name={DECISION_ICON[d]} size={13} strokeWidth={2.4} color={decisionColors[d].text} flipRTL={d === 'Leave'} />
              <Text variant="caption" weight="semibold" color={decisionColors[d].text}>
                {t(`decision.${d}`)}
              </Text>
            </View>
          ))}
          <Text variant="caption" weight="semibold" color={colors.ink2} style={{ marginStart: 'auto' }}>
            {t('history.max', { count: max })}
          </Text>
        </View>
        <View style={{ height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: items.length > 13 ? 2 : spacing.sm, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line }}>
          <View style={{ position: 'absolute', start: 0, end: 0, top: CHART_HEIGHT / 2, height: 1, backgroundColor: colors.line }} />
          {items.map((b) => (
            <View key={b.start} style={{ flex: 1, minWidth: 0, height: '100%', justifyContent: 'flex-end' }}>
              {b.Leave > 0 ? <View style={{ height: ((CHART_HEIGHT - 2) * b.Leave) / max, backgroundColor: decisionColors.Leave.bg, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} /> : null}
              {b.Careful > 0 ? <View style={{ height: ((CHART_HEIGHT - 2) * b.Careful) / max, backgroundColor: decisionColors.Careful.bg, borderTopLeftRadius: b.Leave ? 0 : 2, borderTopRightRadius: b.Leave ? 0 : 2, borderTopWidth: b.Leave ? 1 : 0, borderTopColor: colors.white }} /> : null}
              {b.Careful + b.Leave === 0 ? <View style={{ height: 2, backgroundColor: colors.line }} /> : null}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: labelled === items ? undefined : 'space-between', gap: items.length > 13 ? 0 : spacing.sm }}>
          {labelled.map((b) => (
            <Text key={b.start} variant="caption" weight="regular" color={colors.ink2} numberOfLines={1} adjustsFontSizeToFit style={labelled === items ? { flex: 1, minWidth: 0, textAlign: 'center', fontSize: 11 } : { fontSize: 11 }}>
              {label(b.start)}
            </Text>
          ))}
        </View>
      </Card>
    </View>
  );
}

function worstLine(t: TFunction, day: HistorySummary['worst_days'][number]): string {
  const e = day.event;
  const what = e.answer?.note ?? t(`pollution.${e.type}`);
  const extras = [e.answer?.label === 'unsure' ? t('history.notSure') : null, day.counts.Leave > 1 ? t('history.leaveAlerts', { count: day.counts.Leave }) : null].filter(Boolean);
  return [t('history.whatWhen', { what, time: clockTime(e.started_at) }), ...extras].join(' · ');
}

function WorstDays({ summary, withYear }: { summary: HistorySummary; withYear: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  if (summary.worst_days.length === 0) return null;
  return (
    <Card gap={0}>
      <Text variant="section" weight="bold" accessibilityRole="header" style={{ marginBottom: spacing.xs }}>
        {t('history.worstDays')}
      </Text>
      {summary.worst_days.map((d, i) => {
        const title = dayTitleShort(t, d.date, withYear);
        const line = worstLine(t, d);
        return (
          <Pressable
            key={d.date}
            onPress={() => router.push(`/event/${d.event.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`${i + 1}. ${title}. ${line}. ${t(`decision.${d.event.decision}`)}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.line, opacity: pressed ? 0.7 : 1 })}
          >
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="caption" weight="bold">
                {i + 1}
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="body" weight="bold">
                {title}
              </Text>
              <Text variant="label" weight="regular" color={colors.ink2}>
                {line}
              </Text>
            </View>
            <DecisionPill decision={d.event.decision} />
          </Pressable>
        );
      })}
    </Card>
  );
}

function EventList({ summary, withYear }: { summary: HistorySummary; withYear: boolean }) {
  const { t } = useTranslation();
  const leaveOnly = summary.buckets.unit === 'month';
  const count = leaveOnly ? summary.counts.Leave : alertTotal(summary);
  const days = [...new Set(summary.events.map((e) => e.started_at.slice(0, 10)))];
  return (
    <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
      <Text variant="reason" weight="bold" accessibilityRole="header">
        {leaveOnly ? t('history.leaveList', { count }) : t('history.alertList', { count })}
      </Text>
      {days.map((day) => (
        <View key={day} style={{ gap: spacing.sm }}>
          <Text variant="label" weight="semibold" color={colors.ink2} style={{ marginTop: spacing.sm }}>
            {dayTitleShort(t, day, withYear)}
          </Text>
          {summary.events
            .filter((e) => e.started_at.startsWith(day))
            .map((e) => (
              <CompactEventRow key={e.id} event={e} />
            ))}
        </View>
      ))}
      {summary.events.length < count ? (
        <Text variant="label" weight="regular" color={colors.ink2}>
          {t('history.showingLatest', { count: summary.events.length })}
        </Text>
      ) : null}
    </View>
  );
}

function CompactEventRow({ event }: { event: HistoryEvent }) {
  const { t } = useTranslation();
  const router = useRouter();
  const c = decisionColors[event.decision];
  const time = clockTime(event.started_at);
  const answer = answerText(t, event, true);
  return (
    <Pressable
      onPress={() => router.push(`/event/${event.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${t('history.eventA11y', { time, type: t(`pollution.${event.type}`), decision: t(`decision.${event.decision}`) })}. ${answer}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.lg,
        paddingVertical: spacing.lg,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.chip,
        borderWidth: 1,
        borderColor: colors.line,
        backgroundColor: colors.card,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>
        <PollutionIcon type={event.type} size={19} color={c.text} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="body" weight="bold" numberOfLines={1}>
          {`${time} · ${t(`pollution.${event.type}`)}`}
        </Text>
        <Text variant="label" weight="regular" color={colors.ink2} numberOfLines={1}>
          {answer}
        </Text>
      </View>
      <DecisionPill decision={event.decision} />
    </Pressable>
  );
}
