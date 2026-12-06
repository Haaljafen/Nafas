/** Text with the design's type scale and the right font for the current language. */
import { useTranslation } from 'react-i18next';
import { Text as RNText, type TextProps } from 'react-native';

import { colors, fontFamily, type FontWeight, typography, type TypographyVariant } from '@/theme';

type Props = TextProps & {
  variant?: TypographyVariant;
  weight?: FontWeight;
  color?: string;
};

export function Text({ variant = 'body', weight, color = colors.ink, style, ...rest }: Props) {
  const { i18n } = useTranslation();
  const t = typography[variant];
  const isArabic = i18n.language === 'ar';
  return (
    <RNText
      {...rest}
      style={[
        {
          fontFamily: fontFamily(i18n.language, weight ?? t.weight),
          fontSize: t.size,
          // Arabic script needs more room above and below than Latin.
          lineHeight: isArabic ? Math.round(t.size * 1.45) : t.lineHeight,
          // Letter spacing breaks Arabic letter joins: the design sets it to 0 for Arabic.
          letterSpacing: isArabic ? 0 : ('letterSpacing' in t ? t.letterSpacing : 0),
          color,
          // Follows the layout direction, including for mixed Arabic/Latin strings.
          textAlign: 'auto',
          writingDirection: isArabic ? 'rtl' : 'ltr',
        },
        style,
      ]}
    />
  );
}
