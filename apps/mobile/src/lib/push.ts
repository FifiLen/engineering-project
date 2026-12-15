/**
 * Powiadomienia systemowe w aplikacji natywnej (ADR 0058) przez `expo-notifications`: zgoda, kanał Androida
 * `default` przed tokenem, token Expo z `projectId` projektu EAS, dotknięcie powiadomienia (także po zimnym
 * starcie) i decyzja o pokazaniu powiadomienia na pierwszym planie. Wersja web ma zaślepki (`push.web.ts`).
 */
import type { PushPlatform } from '@hulajnogi/shared';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

export type PushPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

/** Wersja web nie ma powiadomień systemowych (baner z Socket.IO, D2). */
export const PUSH_SUPPORTED = true;

const status = (p: Notifications.NotificationPermissionsStatus): PushPermission =>
  p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL
    ? 'granted'
    : p.canAskAgain && p.status !== 'denied'
      ? 'undetermined'
      : 'denied';

export async function pushPermission(): Promise<PushPermission> {
  try {
    return status(await Notifications.getPermissionsAsync());
  } catch {
    return 'unsupported';
  }
}

/** Systemowe okno zgody (iOS pozwala zapytać tylko raz). */
export async function requestPushPermission(): Promise<PushPermission> {
  try {
    return status(await Notifications.requestPermissionsAsync());
  } catch {
    return 'unsupported';
  }
}

/** `projectId` projektu EAS z konfiguracji aplikacji; bez niego Expo nie wyda tokenu. */
function projectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

const TOKEN_TIMEOUT_MS = 15_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/**
 * Token Expo do `POST /me/push-tokens`. `null` bez zgody, na symulatorze Androida, bez `projectId`
 * (projekt EAS zakłada autor, ADR 0058) albo gdy APNs i serwer Expo nie odpowiedzą w 15 s: aplikacja działa wtedy dalej
 * bez powiadomień, a klient nie widzi błędu.
 */
export async function obtainPushToken(): Promise<{ token: string; platform: PushPlatform } | null> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  if (Platform.OS === 'android' && !Device.isDevice) return null;
  const id = projectId();
  if (!id) return null;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: AndroidImportance.HIGH,
      });
    }
    if ((await pushPermission()) !== 'granted') return null;
    // Bez uprawnienia `aps-environment` (np. build bez podpisu zespołu Apple) iOS nie odpowiada na rejestrację
    // i obietnica nigdy się nie kończy, więc limit czasu.
    const { data } = await withTimeout(Notifications.getExpoPushTokenAsync({ projectId: id }), TOKEN_TIMEOUT_MS);
    return { token: data, platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' };
  } catch {
    return null;
  }
}

/**
 * Powiadomienie na pierwszym planie: `hide` decyduje (ekran jazdy ma własne komunikaty, np. niskiej baterii),
 * w pozostałych przypadkach baner i lista jak w tle.
 */
export function configureForeground(hide: () => boolean): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => {
      const show = !hide();
      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
    },
  });
}

/** Dotknięte powiadomienie: ekran z `data.path` i identyfikator do odczytu (`data.notificationId`). */
export interface OpenedNotification {
  path: string | null;
  notificationId: number | null;
}

const openedOf = (response: Notifications.NotificationResponse | null): OpenedNotification | null => {
  const data = response?.notification.request.content.data;
  if (!data) return null;
  const path = typeof data.path === 'string' && data.path.startsWith('/') ? data.path : null;
  const id =
    typeof data.notificationId === 'number' && Number.isSafeInteger(data.notificationId) ? data.notificationId : null;
  return path || id ? { path, notificationId: id } : null;
};

/**
 * Dotknięcie powiadomienia otwiera ekran z `data.path` (Expo Router); po zimnym starcie ostatnia
 * odpowiedź jest obsłużona raz i czyszczona.
 */
export function onNotificationOpened(open: (opened: OpenedNotification) => void): () => void {
  const last = openedOf(Notifications.getLastNotificationResponse());
  if (last) {
    Notifications.clearLastNotificationResponse();
    open(last);
  }
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const opened = openedOf(response);
    if (opened) open(opened);
  });
  return () => subscription.remove();
}
