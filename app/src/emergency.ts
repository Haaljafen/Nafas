/** Emergency call. Nafas never dials by itself (AGENTS.md): only call this from a button the user taps. */
import { Linking } from 'react-native';

export const EMERGENCY_NUMBER = '999';

export async function callEmergency(): Promise<void> {
  try {
    await Linking.openURL(`tel:${EMERGENCY_NUMBER}`);
  } catch {
    // No phone app (e.g. the iOS simulator): nothing else to do; the number is on the button.
  }
}
