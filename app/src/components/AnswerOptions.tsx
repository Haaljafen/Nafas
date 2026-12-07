/** The six answers of "What do you see or smell?" as a 2-column grid (design frame 6). "Not sure" is dashed. */
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { ANSWER_LABELS, type AnswerLabel } from '@/api/types';
import { colors, radius, spacing } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const ICON: Record<AnswerLabel, IconName> = {
  dust: 'dust',
  smoke: 'smoke',
  smell: 'smell',
  stuffy: 'stuffy',
  clean: 'nothing',
  unsure: 'unsure',
};

type Props = {
  value: AnswerLabel | null;
  onChange: (label: AnswerLabel) => void;
  /** 100 in the sheet; smaller when correcting an event. */
  tileHeight?: number;
};

export function AnswerOptions({ value, onChange, tileHeight = 100 }: Props) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg }}>
      {ANSWER_LABELS.map((label) => {
        const selected = value === label;
        const unsure = label === 'unsure';
        return (
          <Pressable
            key={label}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(label)}
            style={({ pressed }) => ({
              width: '47.9%',
              flexGrow: 1,
              height: tileHeight,
              borderRadius: radius.large,
              borderWidth: selected ? 2 : 1.5,
              borderStyle: unsure && !selected ? 'dashed' : 'solid',
              borderColor: selected ? colors.teal : unsure ? colors.dashed : colors.line,
              backgroundColor: selected ? colors.tealTint : unsure ? colors.surface : colors.card,
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.md,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Icon name={ICON[label]} size={tileHeight >= 90 ? 32 : 26} color={unsure && !selected ? colors.ink2 : colors.teal} />
            <Text variant="body" weight="semibold" color={unsure && !selected ? colors.ink2 : colors.ink} numberOfLines={1}>
              {t(`answer.${label}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
