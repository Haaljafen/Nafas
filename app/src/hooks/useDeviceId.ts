import { apiConfig } from '@/api/config';
import { useSession } from '@/session';

/** The device added on this phone; the configured default until one is added. */
export function useDeviceId(): string {
  return useSession().device?.id ?? apiConfig().deviceId;
}
