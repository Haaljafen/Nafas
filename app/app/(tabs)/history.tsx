/** History (design frame 9): one day of events for the user's device, newest day on the strip is today. */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DECISIONS, getHistory, type History, type HistoryEvent } from '@/api';
import { DecisionPill, Icon, PollutionIcon, SimulatedBadge, Text } from '@/components';
import { useDeviceId } from '@/hooks/useDeviceId';
import { addDays, clockTime, dayOfMonth, dayTitle, localDate, weekdayShort } from '@/i18n/time';
import { colors, decisionColors, radius, spacing } from '@/theme';

const DAYS_SHOWN = 7;
const ICON_SIZE = 44;

export default function HistoryScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const deviceId = useDeviceId();
  const today = localDate();
  const [date, setDate] = useState(today);
  const [history, setHistory] = useState<History | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (day: string) => {
      setFailed(false);
      try {
        setHistory(await getHistory(deviceId, day));
      } catch {
        setFailed(true);
      }
    },
    [deviceId],
  );

  // Reload on focus: an answer or correction may have changed the day.
  useFocusEffect(
    useCallback(() => {
      load(date);
    }, [load, date]),
  );

  const pick = (day: string) => {
    if (day === date) return;
    setHistory(null);
    setDate(day);
  };

  const refresh = async () => {
    setRefreshing(true);
    await load(date);
    setRefreshing(false);
  };

  const shown = history?.date === date ? history : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: spacing.screenX, paddingBottom: spacing.x5l, gap: spacing.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, height: 48 }}>
        <Text variant="screenTitle" accessibilityRole="header" style={{ flex: 1 }}>
          {t('screens.history')}
        </Text>
        {shown?.simulated ? <SimulatedBadge /> : null}
      </View>

      <DayStrip today={today} selected={date} onPick={pick} />

      {shown ? (
        <DayView history={shown} />
      ) : failed ? (
        <Text variant="body" color={colors.ink2}>
          {t('history.failed')}
        </Text>
      ) : (
        <ActivityIndicator color={colors.teal} style={{ marginTop: spacing.x5l }} />
      )}
    </ScrollView>
  );
}

function DayStrip({ today, selected, onPick }: { today: string; selected: string; onPick: (day: string) => void }) {
  const { t } = useTranslation();
  const days = Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i - DAYS_SHOWN + 1));
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t('history.dayStrip')} style={{ flexDirection: 'row', gap: 5 }}>
      {days.map((day) => {
        const on = day === selected;
        const label = day === today ? t('date.today') : weekdayShort(t, day);
        return (
          <Pressable
            key={day}
            onPress={() => onPick(day)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={dayTitle(t, day)}
            style={{
              flex: 1,
              minWidth: 0,
              height: 62,
              borderRadius: radius.field,
              borderWidth: on ? 0 : 1,
              borderColor: colors.line,
              backgroundColor: on ? colors.teal : colors.card,
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.xxs,
            }}
          >
            <Text
              weight="semibold"
              color={on ? colors.white : colors.ink}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ fontSize: 11, lineHeight: 15, opacity: on ? 1 : 0.8 }}
            >
              {label}
            </Text>
            <Text weight="bold" color={on ? colors.white : colors.ink} style={{ fontSize: 18, lineHeight: 22 }}>
              {dayOfMonth(day)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function DayView({ history }: { history: History }) {
  const { t } = useTranslation();
  const { most_of_day, counts } = history.summary;
  const others = DECISIONS.filter((d) => d !== most_of_day && counts[d] > 0);

  return (
    <>
      <View style={{ gap: spacing.md }}>
        <Text variant="reason" weight="bold" accessibilityRole="header">
          {`${dayTitle(t, history.date)} · ${history.device.name}`}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md }}>
          <DecisionPill decision={most_of_day} />
          <Text variant="label" weight="regular" color={colors.ink2}>
            {t('history.mostOfDay')}
          </Text>
          {others.map((d) => (
            <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <DecisionPill decision={d} />
              <Text variant="label" weight="regular" color={colors.ink2} style={{ writingDirection: 'ltr' }}>
                {t('history.count', { count: counts[d] })}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {history.events.length === 0 ? (
        <Text variant="body" color={colors.ink2}>
          {t('history.empty')}
        </Text>
      ) : (
        <>
          <View style={{ gap: spacing.xl }}>
            {history.events.map((e, i) => (
              <EventRow key={e.id} event={e} last={i === history.events.length - 1} />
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
    </>
  );
}

function EventRow({ event, last }: { event: HistoryEvent; last: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const c = decisionColors[event.decision];
  const time = clockTime(event.started_at);
  const answer = event.answer
    ? [t('history.youSaid', { answer: t(`answer.${event.answer.label}`) }), event.answer.note].filter(Boolean).join(' · ')
    : event.decision === 'Stay'
      ? t('history.noAnswerNeeded')
      : t('history.notAnswered');

  return (
    <View style={{ flexDirection: 'row', gap: spacing.lg }}>
      {last ? null : (
        <View style={{ position: 'absolute', top: ICON_SIZE + 2, bottom: -spacing.xl, start: ICON_SIZE / 2 - 1, width: 2, backgroundColor: colors.line }} />
      )}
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
