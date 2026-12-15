import { useEffect } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { Text } from './text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { announce } from '../lib/announce';
import { retryConnection, useConnection } from '../lib/connection';
import { hourMinute } from '../lib/format';
import { Icon } from './icons';
import { Button, useTheme } from './ui';

/**
 * Brak internetu (makieta stan-offline): mapa bez sieci i ekrany z treściami z bazy, gdy pamięć telefonu jest pusta
 * (pierwsze uruchomienie bez sieci, ADR 0062). Przy błędzie serwera ten sam układ z innym tytułem.
 */
export function OfflineState({
  onRetry,
  title = t('map.offline.title'),
  lead,
  icon = 'wifiOff',
}: {
  onRetry: () => void;
  title?: string;
  lead: string;
  icon?: 'wifiOff' | 'cloudAlert';
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.bg,
        paddingHorizontal: 24,
        paddingTop: insets.top + 20,
        paddingBottom: insets.bottom + 16,
      }}
    >
      <View style={{ flex: 1 }} />
      <View style={{ alignItems: 'center' }}>
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: theme.line,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} color={theme.ink} size={32} strokeWidth={2} />
        </View>
        <Text
          accessibilityRole="header"
          style={{
            marginTop: 24,
            fontSize: 26,
            fontWeight: '600',
            letterSpacing: -0.8,
            color: theme.ink,
            textAlign: 'center',
          }}
        >
          {title}
        </Text>
        <Text style={{ marginTop: 10, fontSize: 16, lineHeight: 24, color: theme.muted, textAlign: 'center' }}>
          {lead}
        </Text>
      </View>
      <View style={{ flex: 1 }} />
      <Button label={t('map.offline.retry')} kind="dark" onPress={onRetry} />
    </View>
  );
}

/** Treści aplikacji niedostępne: bez sieci albo przy błędzie serwera (pamięć telefonu pusta). */
export function ContentUnavailable({
  failure,
  onRetry,
}: {
  failure: 'network' | 'server' | null;
  onRetry: () => void;
}) {
  return failure === 'server' ? (
    <OfflineState
      icon="cloudAlert"
      title={t('content.serverError.title')}
      lead={t('content.serverError.lead')}
      onRetry={onRetry}
    />
  ) : (
    <OfflineState lead={t('content.offline.lead')} onRetry={onRetry} />
  );
}

/**
 * Pasek „Brak połączenia” nad mapą i ekranem przejazdu (makiety `35-poprawki-jakosci/mobile-brak-polaczenia`
 * i `mobile-przejazd-brak-polaczenia`, ICK U15): godzina ostatnich świeżych danych i „Ponów”. Pojawienie się paska
 * jest ogłaszane czytnikowi ekranu.
 */
export function ConnectionBar({ style }: { style?: ViewStyle }) {
  const theme = useTheme();
  const { offline, lastOkAt } = useConnection();
  const since = lastOkAt !== null ? t('connection.since', { time: hourMinute(lastOkAt) }) : null;
  useEffect(() => {
    if (offline) announce([t('connection.title'), since].filter(Boolean).join('. '));
    // Ogłoszenie tylko przy utracie połączenia, nie przy każdej zmianie godziny.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline]);
  if (!offline) return null;
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          minHeight: 52,
          borderRadius: 26,
          paddingLeft: 16,
          paddingRight: 4,
          paddingVertical: 4,
          backgroundColor: theme.dark,
          shadowColor: '#16181D',
          shadowOpacity: 0.2,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 6,
        },
        style,
      ]}
    >
      <Icon name="wifiOff" color={theme.onDark} size={18} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: theme.onDark }}>{t('connection.title')}</Text>
        {since && <Text style={{ fontSize: 13, color: theme.onDarkMuted }}>{since}</Text>}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('connection.retryLabel')}
        onPress={retryConnection}
        style={({ pressed }) => ({
          minHeight: 44,
          paddingHorizontal: 16,
          borderRadius: 22,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          backgroundColor: theme.onDarkTint,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="retry" color={theme.onDark} size={16} />
        <Text style={{ fontSize: 15, fontWeight: '600', color: theme.onDark }}>{t('connection.retry')}</Text>
      </Pressable>
    </View>
  );
}
