import { isShellEnvironment } from './shell-detect';
import { loadPushCloudScheduled } from './cloud-deploy-status';

// Device-local preference. Never turn uploads back on merely because a cloud was redeployed.
const preference = 'float_device_offline_upload_v1';
export function deviceUploadsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const value = window.localStorage.getItem(preference);
    if (value === 'on' || value === 'off') return value === 'on';
  } catch { return false; }
  return !isShellEnvironment();
}

export function setDeviceUploadsEnabled(enabled: boolean): boolean {
  try {
    const value = enabled ? 'on' : 'off';
    window.localStorage.setItem(preference, value);
    return window.localStorage.getItem(preference) === value;
  } catch { return false; }
}

// Use the last schedule setting known on this device. Manual changes in Supabase
// aren't visible here. Reading/cancelling old jobs must remain possible.
export function canScheduleOffline(): boolean {
  if (!deviceUploadsEnabled()) return false;
  try { return loadPushCloudScheduled(); } catch { return false; }
}
