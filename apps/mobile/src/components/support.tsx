import { router } from 'expo-router';
import { Linking, Pressable, View, type TextStyle, type ViewStyle } from 'react-native';
import { Text } from './text';
import { t } from '../i18n';
import { telHref, useCompany } from '../lib/content';
import { Icon } from './icons';
import { useTheme } from './ui';

/**
 * „Nadal nie działa? Zadzwoń: …” pod ekranami awarii (przejazd bez łączności, nieudana blokada, zdjęcie parkowania):
 * numer pomocy z danych firmy (ADR 0062), dotknięcie otwiera `tel:`. Bez treści w pamięci przypisu nie ma.
 */
export function SupportCallNote({ style }: { style?: TextStyle }) {
  const theme = useTheme();
  const company = useCompany();
  if (!company) return null;
  const phone = company.supportPhone;
  return (
    <Text
      accessibilityRole="link"
      onPress={() => void Linking.openURL(telHref(phone)).catch(() => undefined)}
      style={[{ fontSize: 14, color: theme.muted, textAlign: 'center' }, style]}
    >
      {t('ride.helpPrefix')}
      <Text style={{ fontWeight: '500', color: theme.accentText }}>{phone}</Text>
    </Text>
  );
}

/**
 * „Pomoc i zgłoszenie” w arkuszu jazdy i pauzy (ICK U2, makieta mobile-przejazd-pomoc): stałe wejście do Pomocy
 * w wariancie przejazdu, także gdy komunikat u góry ekranu zasłania pigułki. Pod tytułem numer pomocy z danych
 * firmy, jeśli aplikacja ma treści w pamięci.
 */
export function RideHelpRow({ rentalId, style }: { rentalId: string; style?: ViewStyle }) {
  const theme = useTheme();
  const company = useCompany();
  const subtitle = company ? t('ride.help.subtitle', { phone: company.supportPhone }) : t('ride.help.subtitleShort');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('ride.help.title')}, ${subtitle}`}
      onPress={() => router.push({ pathname: '/pomoc', params: { rental: rentalId } })}
      style={({ pressed }) => [
        {
          minHeight: 64,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          paddingVertical: 10,
          paddingLeft: 12,
          paddingRight: 16,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: theme.line,
          backgroundColor: theme.surface,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: theme.line,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="help" color={theme.ink} size={20} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 16, fontWeight: '500', color: theme.ink }}>{t('ride.help.title')}</Text>
        <Text style={{ fontSize: 14, color: theme.muted }} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Icon name="chevron" color={theme.muted} size={18} />
    </Pressable>
  );
}
