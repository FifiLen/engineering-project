import { Stack, router, usePathname, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { NotificationBanner } from '../components/notification-banner';
import { useTheme } from '../components/ui';
import { t } from '../i18n';
import { ContentProvider } from '../lib/content';
import { LocationProvider } from '../lib/location';
import { MapIntentProvider } from '../lib/map-intent';
import { NotificationsProvider } from '../lib/notifications';
import { PaymentsProvider } from '../lib/payments';
import { PreferencesProvider } from '../lib/preferences';
import { holdsRideScreen, RentalProvider, useRental } from '../lib/rental';
import { SessionProvider } from '../lib/session';
import { WalletProvider } from '../lib/wallet';

/**
 * Ekrany dostępne w trakcie przejazdu; z każdego innego aplikacja wraca na ekran przejazdu. Pomoc, zgłoszenie
 * i zasady są osiągalne z jazdy (ICK U2, ADR 0087); „Moje zgłoszenia” (`/zgloszenia`) już nie.
 */
const RIDE_PATHS = ['/przejazd', '/dokument', '/zdjecie', '/pomoc', '/zglos', '/zasady'];
const onRidePath = (pathname: string) => RIDE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/**
 * Otwarty przejazd przejmuje aplikację (także po ponownym uruchomieniu, bo stan pochodzi z
 * `GET /rentals/current`); rezerwacja zostaje na mapie, która jest ekranem głównym. Zakończenie bez
 * łączności trzyma ekran przejazdu tylko do wysłania zdjęcia (ADR 0056).
 */
function RideTakeover() {
  const { rental, photoSent, photoDue, clearPhotoDue } = useRental();
  const pathname = usePathname();
  const view = rental?.view;
  const riding = holdsRideScreen(view, !!view && photoSent(view.id));
  useEffect(() => {
    if (riding && !onRidePath(pathname)) router.replace('/przejazd');
  }, [riding, pathname]);
  // Zakończony przejazd bez wymaganego zdjęcia (np. aplikacja zamknięta na ekranie zdjęcia): raz po starcie.
  useEffect(() => {
    if (!photoDue || riding || pathname === '/') return;
    clearPhotoDue();
    if (!pathname.startsWith('/zdjecie'))
      router.push({ pathname: '/zdjecie/[id]', params: { id: photoDue.id, then: 'map' } });
  }, [photoDue, riding, pathname, clearPhotoDue]);
  return null;
}

/**
 * Tytuł karty w wersji web z nazwy ekranu (ICK U7, WCAG 2.4.2): `screenTitles.<segmenty trasy>`, np.
 * `hulajnoga_number`. Kompletność listy sprawdza test panelu (`apps/web/test/quality.test.ts`).
 */
function useDocumentTitle() {
  const segments = useSegments() as string[];
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const key = segments.map((s) => s.replace(/[[\]]/g, '').replace(/-/g, '_')).join('_') || 'index';
    const name = `screenTitles.${key}`;
    document.title = t.has(name) ? t('screenTitleTemplate', { title: t.dynamic(name), brand: t('brand') }) : t('brand');
  }, [segments]);
}

function Shell() {
  const theme = useTheme();
  useDocumentTitle();
  return (
    <>
      {/* Android i web; na iOS pasek stanu ustawia stos ekranów (`statusBarStyle`), bo Info.plist ma UIViewControllerBasedStatusBarAppearance. */}
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      <RideTakeover />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
          statusBarStyle: theme.scheme === 'dark' ? 'light' : 'dark',
        }}
      />
      <NotificationBanner />
    </>
  );
}

export default function RootLayout() {
  return (
    <PreferencesProvider>
      <ContentProvider>
        <SessionProvider>
          <NotificationsProvider>
            <PaymentsProvider>
              <WalletProvider>
                <LocationProvider>
                  <RentalProvider>
                    <MapIntentProvider>
                      <Shell />
                    </MapIntentProvider>
                  </RentalProvider>
                </LocationProvider>
              </WalletProvider>
            </PaymentsProvider>
          </NotificationsProvider>
        </SessionProvider>
      </ContentProvider>
    </PreferencesProvider>
  );
}
