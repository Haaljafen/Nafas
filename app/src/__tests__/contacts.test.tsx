import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as api from '@/api';
import { fill, locales, renderIn } from '@/test-utils';

import ContactsScreen, { normalizePhone } from '../../app/(tabs)/contacts';

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => {
  jest.restoreAllMocks();
  api.resetMockContacts();
});

describe('normalizePhone', () => {
  it.each([
    ['+973 3300 0000', '+97333000000'],
    ['+966-50-123-4567', '+966501234567'],
    ['33000000', null], // no country code
    ['+973 12', null],
  ])('%s → %s', (input, out) => expect(normalizePhone(input)).toBe(out));
});

describe.each(['en', 'ar'] as const)('Contacts (%s)', (lang) => {
  const L = locales[lang];

  it('lists contacts with Confirmed / Waiting status', async () => {
    await renderIn(lang, <ContactsScreen />);
    expect(await screen.findByLabelText(`Fatima, ${L.relation.mum}, ${L.contacts.confirmed}`)).toBeOnTheScreen();
    expect(screen.getByLabelText(`Ali, ${L.relation.sibling}, ${L.contacts.confirmed}`)).toBeOnTheScreen();
    expect(screen.getByLabelText(`Noor, ${L.relation.friend}, ${L.contacts.waiting}`)).toBeOnTheScreen();
    expect(screen.getByText(L.contacts.note)).toBeOnTheScreen();
  });

  it('shows a contact who stopped alerts as such, with no Resend', async () => {
    await renderIn(lang, <ContactsScreen />);
    expect(await screen.findByLabelText(`Hassan, ${L.relation.teacher}, ${L.contacts.optedOut}`)).toBeOnTheScreen();
    expect(screen.getByText(L.contacts.optedOutHint)).toBeOnTheScreen();
    expect(screen.queryByLabelText(fill(L.contacts.resendA11y, { name: 'Hassan' }))).toBeNull(); // the API would answer 409
    expect(screen.getAllByText(L.contacts.resendShort)).toHaveLength(1); // only Noor is waiting
  });

  it('resends the SMS from the waiting contact’s own row, once', async () => {
    const spy = jest.spyOn(api, 'resendContactSms');
    await renderIn(lang, <ContactsScreen />);
    const resend = await screen.findByLabelText(fill(L.contacts.resendA11y, { name: 'Noor' }));
    expect(screen.queryByLabelText(fill(L.contacts.resendA11y, { name: 'Fatima' }))).toBeNull(); // confirmed: nothing to resend
    await fireEvent.press(resend);
    expect(await screen.findByText(fill(L.contacts.resent, { name: 'Noor' }))).toBeOnTheScreen();
    expect(screen.getByText(L.contacts.sent)).toBeOnTheScreen();
    expect(spy).toHaveBeenCalledWith('ct-03');
    expect(resend).toBeDisabled();
  });

  it('says so on the row when resending fails', async () => {
    jest.spyOn(api, 'resendContactSms').mockRejectedValue(new Error('offline'));
    await renderIn(lang, <ContactsScreen />);
    await fireEvent.press(await screen.findByLabelText(fill(L.contacts.resendA11y, { name: 'Noor' })));
    expect(await screen.findByText(L.contacts.resendFailed)).toBeOnTheScreen();
    expect(screen.getByText(L.contacts.resendShort)).toBeOnTheScreen(); // can try again
  });

  it('picks a relation from the chips; "Other" takes the user’s own word', async () => {
    const spy = jest.spyOn(api, 'addContact');
    await renderIn(lang, <ContactsScreen />);
    await screen.findByLabelText(fill(L.contacts.resendA11y, { name: 'Noor' }));
    await fireEvent.changeText(screen.getByLabelText(L.contacts.name), 'Mariam');
    await fireEvent.changeText(screen.getByLabelText(L.contacts.phone), '+97333000004');
    expect(screen.queryByLabelText(L.contacts.otherLabel)).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: L.relation.other }));
    await fireEvent.changeText(screen.getByLabelText(L.contacts.otherLabel), ' Aunt ');
    await fireEvent.press(screen.getByText(L.contacts.add));
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ name: 'Mariam', relation: 'other', relation_label: 'Aunt', phone: '+97333000004', email: null }));
    expect(await screen.findByLabelText(`Mariam, Aunt, ${L.contacts.waiting}`)).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: L.relation.other })).not.toBeChecked(); // form cleared
  });

  it('a chosen relation shows translated; tapping it again clears it', async () => {
    const spy = jest.spyOn(api, 'addContact');
    await renderIn(lang, <ContactsScreen />);
    await screen.findByLabelText(fill(L.contacts.resendA11y, { name: 'Noor' }));
    await fireEvent.press(screen.getByRole('radio', { name: L.relation.dad }));
    await fireEvent.press(screen.getByRole('radio', { name: L.relation.teacher }));
    expect(screen.getByRole('radio', { name: L.relation.teacher })).toBeChecked();
    expect(screen.getByRole('radio', { name: L.relation.dad })).not.toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: L.relation.teacher }));
    expect(screen.getByRole('radio', { name: L.relation.teacher })).not.toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: L.relation.dad }));
    await fireEvent.changeText(screen.getByLabelText(L.contacts.name), 'Yusuf');
    await fireEvent.changeText(screen.getByLabelText(L.contacts.phone), '+97333000005');
    await fireEvent.press(screen.getByText(L.contacts.add));
    await waitFor(() => expect(spy).toHaveBeenCalledWith(expect.objectContaining({ relation: 'dad', relation_label: null })));
    expect(await screen.findByLabelText(`Yusuf, ${L.relation.dad}, ${L.contacts.waiting}`)).toBeOnTheScreen();
  });

  it('adds a contact as waiting for confirmation', async () => {
    const spy = jest.spyOn(api, 'addContact');
    await renderIn(lang, <ContactsScreen />);
    await screen.findByLabelText(fill(L.contacts.resendA11y, { name: 'Noor' }));
    await fireEvent.press(screen.getByText(L.contacts.add)); // empty form
    expect(spy).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText(L.contacts.name), ' Mariam ');
    await fireEvent.changeText(screen.getByLabelText(L.contacts.phone), '+973 3300 0004');
    await fireEvent.press(screen.getByText(L.contacts.add));
    expect(await screen.findByText(fill(L.contacts.added, { name: 'Mariam' }))).toBeOnTheScreen();
    expect(spy).toHaveBeenCalledWith({ name: 'Mariam', relation: null, relation_label: null, phone: '+97333000004', email: null });
    expect(screen.getByLabelText(`Mariam, ${L.contacts.waiting}`)).toBeOnTheScreen();
    expect(screen.getByLabelText(fill(L.contacts.resendA11y, { name: 'Mariam' }))).toBeOnTheScreen();
  });

  it('asks for the country code and a valid email', async () => {
    const spy = jest.spyOn(api, 'addContact');
    await renderIn(lang, <ContactsScreen />);
    await screen.findByLabelText(fill(L.contacts.resendA11y, { name: 'Noor' }));
    await fireEvent.changeText(screen.getByLabelText(L.contacts.name), 'Mariam');
    await fireEvent.changeText(screen.getByLabelText(L.contacts.phone), '33000004');
    expect(screen.getByText(L.contacts.phoneHint)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText(L.contacts.email), 'mariam@');
    expect(screen.getByText(L.contacts.phoneHint)).toBeOnTheScreen(); // both problems at once
    expect(screen.getByText(L.contacts.emailInvalid)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText(L.contacts.phone), '+97333000004');
    expect(screen.queryByText(L.contacts.phoneHint)).toBeNull();
    expect(screen.getByText(L.contacts.emailInvalid)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(L.contacts.add));
    expect(spy).not.toHaveBeenCalled();
  });

  it('keeps the form and says so when adding fails', async () => {
    jest.spyOn(api, 'addContact').mockRejectedValue(new Error('offline'));
    await renderIn(lang, <ContactsScreen />);
    await screen.findByLabelText(fill(L.contacts.resendA11y, { name: 'Noor' }));
    await fireEvent.changeText(screen.getByLabelText(L.contacts.name), 'Mariam');
    await fireEvent.changeText(screen.getByLabelText(L.contacts.phone), '+97333000004');
    await fireEvent.press(screen.getByText(L.contacts.add));
    expect(await screen.findByText(L.contacts.addFailed)).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByDisplayValue('Mariam')).toBeOnTheScreen());
  });
});
