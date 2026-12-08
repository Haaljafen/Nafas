/** Event detail (design frame 10): what Nafas decided, the readings, the user's answer and "Was this right?". */
import { useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type AnswerLabel, type EventDetail, getEvent, LEVELED_READINGS, type ReadingKey, type ReadingLevel, sendFeedback } from '@/api';
import { AnswerOptions, Button, DECISION_ICON, Icon, PollutionIcon, ScreenHeader, SimulatedBadge, Text } from '@/components';
import { adviceText, reasonText } from '@/i18n/codes';
import { hasReliever } from '@/profile';
import { getSession } from '@/session';
import { eventWhen } from '@/i18n/time';
import { colors, decisionColors, radius, spacing } from '@/theme';

const TILE_READINGS: ReadingKey[] = ['pm25', 'pm10', 'voc', 'nox', 'co2'];
const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

// Same tones as the reading chips on Home; readings without a level (PM10, NOx) stay neutral.
const LEVEL_TONE: Record<ReadingLevel | 'none', { dot: string; text: string }> = {
  good: { dot: decisionColors.Stay.accent, text: decisionColors.Stay.text },
  moderate: { dot: decisionColors.Careful.accent, text: decisionColors.Careful.text },
  high: { dot: decisionColors.Leave.accent, text: decisionColors.Leave.text },
  none: { dot: colors.muted, text: colors.ink },
};

export default function EventScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [event, setEvent] = useState<EventDetail | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getEvent(id)
      .then((e) => live && setEvent(e))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [id]);

  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: spacing.screenX, paddingBottom: insets.bottom + 30, gap: spacing.xl }}
    >
      <ScreenHeader title={t('event.title')} fallback="/history" right={event?.simulated ? <SimulatedBadge /> : null} />
      {event ? (
        <EventBody event={event} onCorrecting={() => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50)} />
      ) : failed ? (
        <Text variant="body" color={colors.ink2}>
          {t('event.failed')}
        </Text>
      ) : (
        <ActivityIndicator color={colors.teal} style={{ marginTop: spacing.x5l }} />
      )}
    </ScrollView>
  );
}

function EventBody({ event, onCorrecting }: { event: EventDetail; onCorrecting: () => void }) {
  const { t } = useTranslation();
  const c = decisionColors[event.decision];
  const typeLine = [t(`pollution.${event.type}`), event.likely_source ? t(`source.${event.likely_source}`) : null].filter(Boolean).join(' · ');

  return (
    <>
      <View accessible style={{ backgroundColor: c.bg, borderRadius: radius.xl, paddingVertical: spacing.xxl, paddingHorizontal: spacing.x3l, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Icon name="clock" size={16} color={c.fg} />
          <Text variant="small" weight="semibold" color={c.fg} style={{ flex: 1 }}>
            {`${eventWhen(t, event.started_at)} · ${event.device.name}`}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.iconBg, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={DECISION_ICON[event.decision]} size={24} strokeWidth={2.4} color={c.fg} flipRTL={event.decision === 'Leave'} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="eventDecision" color={c.fg}>
              {t(`decision.${event.decision}`)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <PollutionIcon type={event.type} size={18} color={c.fg} />
              <Text variant="body" weight="semibold" color={c.fg} style={{ flexShrink: 1 }}>
                {typeLine}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.large, paddingVertical: spacing.xl, paddingHorizontal: spacing.xxl, gap: spacing.ml }}>
        <View style={{ gap: spacing.xxs }}>
          <Text variant="label" weight="semibold" color={colors.ink2}>
            {t('home.why')}
          </Text>
          <Text variant="body" weight="semibold">
            {reasonText(t, event)}
          </Text>
        </View>
        <View style={{ gap: spacing.xxs }}>
          <Text variant="label" weight="semibold" color={colors.ink2}>
            {t('home.whatToDo')}
          </Text>
          <Text variant="body">{adviceText(t, event, hasReliever(getSession().user?.profile))}</Text>
        </View>
      </View>

      <View style={{ gap: spacing.md }}>
        <Text variant="body" weight="bold" accessibilityRole="header">
          {t('event.readings')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          {TILE_READINGS.map((key) => {
            const level = (LEVELED_READINGS as readonly string[]).includes(key) ? event.levels[key as (typeof LEVELED_READINGS)[number]] : null;
            return (
              <Tile
                key={key}
                label={key === 'voc' ? t('event.vocLabel') : t(`reading.${key}.label`)}
                value={numberFormat.format(event.readings[key])}
                unit={key === 'voc' ? t('event.indexUnit') : t(`reading.${key}.unit`)}
                tone={LEVEL_TONE[level ?? 'none']}
                levelWord={level ? t(`reading.level.${level}`) : null}
              />
            );
          })}
          <Tile label={t('event.confidence')} value={String(Math.round(event.confidence * 100))} unit="%" tone={{ dot: colors.teal, text: colors.teal }} levelWord={null} />
        </View>
      </View>

      {event.answer ? (
        <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.ml, paddingVertical: spacing.lg, paddingHorizontal: spacing.xl, borderRadius: radius.chip, backgroundColor: colors.tealTint }}>
          <Icon name="message" size={22} color={colors.teal} />
          <View style={{ flex: 1 }}>
            <Text variant="label" weight="semibold" color={colors.tealDark}>
              {t('event.yourAnswer')}
            </Text>
            <Text variant="body" weight="semibold">
              {[t(`answer.${event.answer.label}`), event.answer.note ? t('event.quoted', { note: event.answer.note }) : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
      ) : null}

      <WasThisRight event={event} onCorrecting={onCorrecting} />
    </>
  );
}

function Tile({ label, value, unit, tone, levelWord }: { label: string; value: string; unit: string; tone: { dot: string; text: string }; levelWord: string | null }) {
  return (
    <View
      accessible
      accessibilityLabel={[label, `${value} ${unit}`, levelWord].filter(Boolean).join(', ')}
      style={{
        flexBasis: '30%',
        flexGrow: 1,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: radius.field,
        paddingVertical: spacing.ml,
        paddingHorizontal: spacing.lg,
        gap: spacing.xxs,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tone.dot }} />
        <Text variant="label" color={colors.ink2} numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
        <Text weight="bold" color={tone.text} style={{ fontSize: 20, lineHeight: 26 }}>
          {value}
        </Text>
        <Text color={colors.ink2} numberOfLines={1} style={{ fontSize: 11.5, lineHeight: 16, flexShrink: 1 }}>
          {unit}
        </Text>
      </View>
    </View>
  );
}

type Verdict = { correct: boolean; label: AnswerLabel | null } | null;

function WasThisRight({ event, onCorrecting }: { event: EventDetail; onCorrecting: () => void }) {
  const { t } = useTranslation();
  const [verdict, setVerdict] = useState<Verdict>(event.user_confirmed === null ? null : { correct: event.user_confirmed, label: null });
  const [correcting, setCorrecting] = useState(false);
  const [label, setLabel] = useState<AnswerLabel | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const send = async (correct: boolean, correction: AnswerLabel | null) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const saved = await sendFeedback(event.id, { correct, label: correction });
      setVerdict({ correct: saved.correct, label: saved.label });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.large, paddingVertical: spacing.xl, paddingHorizontal: spacing.xxl, gap: spacing.ml }}>
      <Text variant="reason" weight="bold" accessibilityRole="header" style={{ fontSize: 17 }}>
        {t('event.wasRight')}
      </Text>

      {verdict ? (
        <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Icon name="check" size={20} color={decisionColors.Stay.text} />
          <Text variant="body" weight="medium" color={decisionColors.Stay.text} style={{ flex: 1 }}>
            {verdict.correct
              ? t('event.thanksYes')
              : verdict.label
                ? t('event.thanksCorrected', { label: t(`answer.${verdict.label}`) })
                : t('event.corrected')}
          </Text>
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: spacing.ml }}>
            <Choice icon="check" label={t('event.yes')} positive onPress={() => send(true, null)} disabled={busy} />
            <Choice icon="close" label={t('event.correctIt')} selected={correcting} onPress={() => {
                setCorrecting(true);
                onCorrecting();
              }} disabled={busy} />
          </View>
          {correcting ? (
            <View style={{ gap: spacing.ml, paddingTop: spacing.xs }}>
              <Text variant="section">{t('event.whatWasIt')}</Text>
              <AnswerOptions value={label} onChange={setLabel} tileHeight={72} />
              <Button label={t('event.sendCorrection')} disabled={!label} loading={busy} onPress={() => label && send(false, label)} />
            </View>
          ) : null}
        </>
      )}

      {failed ? (
        <Text variant="small" color={decisionColors.Leave.text} accessibilityLiveRegion="polite">
          {t('event.feedbackFailed')}
        </Text>
      ) : null}
    </View>
  );
}

function Choice({
  icon,
  label,
  positive = false,
  selected = false,
  disabled,
  onPress,
}: {
  icon: 'check' | 'close';
  label: string;
  positive?: boolean;
  selected?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const tone = positive
    ? { bg: decisionColors.Stay.tint, fg: decisionColors.Stay.text, border: decisionColors.Stay.accent, width: 2 }
    : { bg: colors.card, fg: colors.ink, border: selected ? colors.ink : colors.line, width: selected ? 2 : 1.5 };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, expanded: positive ? undefined : selected }}
      style={({ pressed }) => ({
        flex: 1,
        height: 52,
        borderRadius: radius.field,
        borderWidth: tone.width,
        borderColor: tone.border,
        backgroundColor: tone.bg,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.md,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Icon name={icon} size={20} strokeWidth={2.4} color={tone.fg} />
      <Text variant="body" weight={positive ? 'bold' : 'semibold'} color={tone.fg} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}
