/**
 * Emergency contacts (design frame 11): who gets alerts, whether they have confirmed by SMS, and a form to add one.
 * Contacts are only alerted after they confirm (AGENTS.md).
 */
import { useFocusEffect } from 'expo-router';
import type { TFunction } from 'i18next';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addContact, type Contact, getContacts, resendContactSms } from '@/api';
import { Avatar, Button, Icon, Text, TextField } from '@/components';
import { colors, decisionColors, radius, spacing } from '@/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_EXAMPLE = '+973 3300 0000';
/** "+973 3300 0000" → "+97333000000"; null unless it is a full international number. */
export function normalizePhone(input: string): string | null {
  const compact = input.replace(/[\s\-().]/g, '');
  return /^\+\d{8,15}$/.test(compact) ? compact : null;
}

/** The user's own word for "other", else the translated relation; null when none was given. */
export function relationText(t: TFunction, contact: Pick<Contact, 'relation' | 'relation_label'>): string | null {
  if (contact.relation_label?.trim()) return contact.relation_label.trim();
  return contact.relation && contact.relation !== 'other' ? t(`relation.${contact.relation}`) : null;
}

export default function ContactsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      setFailed(false);
      getContacts()
        .then((list) => live && setContacts(list.contacts))
        .catch(() => live && setFailed(true));
      return () => {
        live = false;
      };
    }, []),
  );

  const pending = (contacts ?? []).filter((c) => c.status === 'pending');

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: spacing.screenX, paddingBottom: spacing.x5l, gap: spacing.lg }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={{ height: 48, justifyContent: 'center' }}>
        <Text variant="screenTitle" accessibilityRole="header">
          {t('screens.contacts')}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.ml, paddingVertical: spacing.ml, paddingHorizontal: spacing.xl, borderRadius: radius.field, backgroundColor: colors.tealTint }}>
        <Icon name="message" size={20} color={colors.teal} />
        <Text variant="small" color={colors.tealDark} style={{ flex: 1 }}>
          {t('contacts.note')}
        </Text>
      </View>

      {contacts === null ? (
        failed ? (
          <Text variant="body" color={colors.ink2}>
            {t('contacts.failed')}
          </Text>
        ) : (
          <ActivityIndicator color={colors.teal} style={{ marginVertical: spacing.x5l }} />
        )
      ) : contacts.length === 0 ? (
        <Text variant="body" color={colors.ink2}>
          {t('contacts.empty')}
        </Text>
      ) : (
        <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.large, paddingVertical: spacing.xs, paddingHorizontal: spacing.xl }}>
          {contacts.map((c, i) => (
            <ContactRow key={c.id} contact={c} index={i} first={i === 0} />
          ))}
        </View>
      )}

      {pending.map((c) => (
        <ResendRow key={c.id} contact={c} />
      ))}

      <AddContactForm onAdded={(c) => setContacts((list) => [...(list ?? []), c])} />
    </ScrollView>
  );
}

function ContactRow({ contact, index, first }: { contact: Contact; index: number; first: boolean }) {
  const { t } = useTranslation();
  const confirmed = contact.status === 'confirmed';
  const tone = confirmed ? decisionColors.Stay : decisionColors.Careful;
  const status = confirmed ? t('contacts.confirmed') : t('contacts.waiting');
  const relation = relationText(t, contact);
  return (
    <View
      accessible
      accessibilityLabel={[contact.name, relation, status].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.ml, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line }}
    >
      <Avatar name={contact.name} index={index} />
      <View style={{ flex: 1, minWidth: 0, gap: 3, alignItems: 'flex-start' }}>
        <Text variant="body" weight="bold" numberOfLines={1}>
          {contact.name}
          {relation ? (
            <Text variant="small" color={colors.ink2}>
              {` · ${relation}`}
            </Text>
          ) : null}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, height: 26, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: tone.tint }}>
          <Icon name={confirmed ? 'check' : 'clock'} size={14} strokeWidth={confirmed ? 2.8 : 2.4} color={tone.text} />
          <Text variant="caption" weight="bold" color={tone.text} style={{ fontSize: 12.5 }}>
            {status}
          </Text>
        </View>
      </View>
    </View>
  );
}

function ResendRow({ contact }: { contact: Contact }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'failed'>('idle');

  const resend = async () => {
    setState('busy');
    try {
      await resendContactSms(contact.id);
      setState('sent');
    } catch {
      setState('failed');
    }
  };

  const message =
    state === 'sent'
      ? t('contacts.resent', { name: contact.name })
      : state === 'failed'
        ? t('contacts.resendFailed')
        : t('contacts.notReplied', { name: contact.name });

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: -spacing.xs }}>
      <Text variant="label" weight="regular" color={state === 'failed' ? decisionColors.Leave.text : colors.ink2} accessibilityLiveRegion="polite" style={{ flex: 1 }}>
        {message}
      </Text>
      {state === 'sent' ? null : (
        <Pressable
          onPress={resend}
          disabled={state === 'busy'}
          accessibilityRole="button"
          accessibilityHint={t('contacts.notReplied', { name: contact.name })}
          style={({ pressed }) => ({
            height: 36,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.small,
            borderWidth: 1.5,
            borderColor: colors.line,
            backgroundColor: colors.card,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed || state === 'busy' ? 0.7 : 1,
          })}
        >
          <Text variant="label" weight="semibold" color={colors.teal}>
            {t('contacts.resend')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function AddContactForm({ onAdded }: { onAdded: (contact: Contact) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const phoneE164 = normalizePhone(phone);
  const emailOk = email.trim() === '' || EMAIL.test(email.trim());
  const valid = name.trim() !== '' && phoneE164 !== null && emailOk;
  const phoneWrong = phone.trim().length >= 4 && phoneE164 === null;

  const add = async () => {
    if (!valid || busy || !phoneE164) return;
    setBusy(true);
    setMessage(null);
    try {
      const saved = await addContact({ name: name.trim(), relation: null, relation_label: null, phone: phoneE164, email: email.trim() || null });
      onAdded(saved);
      setName('');
      setPhone('');
      setEmail('');
      setMessage({ ok: true, text: t('contacts.added', { name: saved.name }) });
    } catch {
      setMessage({ ok: false, text: t('contacts.addFailed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md, marginTop: spacing.xs }}>
      <Text variant="reason" weight="bold" accessibilityRole="header" style={{ fontSize: 17 }}>
        {t('contacts.addTitle')}
      </Text>
      <View style={{ flexDirection: 'row' }}>
        <TextField size="sm" label={t('contacts.name')} placeholder={t('contacts.namePlaceholder')} value={name} onChangeText={setName} autoComplete="name" textContentType="name" returnKeyType="next" />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <TextField
          size="sm"
          label={t('contacts.phone')}
          placeholder={t('contacts.phonePlaceholder')}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
        <TextField
          size="sm"
          label={t('contacts.email')}
          placeholder={t('contacts.emailPlaceholder')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />
      </View>
      {phoneWrong ? (
        // The example number is its own left-to-right text: inside an Arabic sentence its digit groups would run backwards.
        <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xs }}>
          <Text variant="label" weight="regular" color={decisionColors.Leave.text}>
            {t('contacts.phoneHint')}
          </Text>
          <Text variant="label" weight="regular" color={decisionColors.Leave.text} style={{ writingDirection: 'ltr' }}>
            {PHONE_EXAMPLE}
          </Text>
        </View>
      ) : null}
      {emailOk ? null : (
        <Text variant="label" weight="regular" color={decisionColors.Leave.text} accessibilityLiveRegion="polite">
          {t('contacts.emailInvalid')}
        </Text>
      )}
      <Button icon="plus" label={t('contacts.add')} onPress={add} disabled={!valid} loading={busy} style={{ minHeight: 50, marginTop: spacing.xs }} />
      {message ? (
        <Text variant="small" color={message.ok ? decisionColors.Stay.text : decisionColors.Leave.text} accessibilityLiveRegion="polite">
          {message.text}
        </Text>
      ) : null}
    </View>
  );
}
