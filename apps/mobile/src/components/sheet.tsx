/**
 * Elementy ekranów mapy i przejazdu według plansz 01-kierunek-produktowy, 04–08 i 20-mobile-wypozyczenie:
 * karta „glass” nad mapą, nagłówek komunikatu z odznaką, okrągłe przyciski, pigułki, komunikat u góry,
 * arkusz potwierdzenia z przyciemnieniem, lista kroków i trzy liczniki w wierszu.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { useReducedMotion } from '../lib/motion';
import { radius, type Theme } from '../theme/tokens';
import { Icon, type IconName } from './icons';
import { Text } from './text';
import { useLargeText, useTheme } from './ui';

/** Szkło z makiet: półprzezroczyste tło, rozmycie (tylko web), jasna krawędź i cień. */
export function glass(theme: Theme): ViewStyle {
  return {
    backgroundColor: theme.glass,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    shadowColor: '#16181D',
    shadowOpacity: theme.scheme === 'dark' ? 0.35 : 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(28px) saturate(180%)' } as object) : {}),
  };
}

/** Najwyższa karta nad mapą (lista „W pobliżu”, karta przy dużym tekście): zostawia u góry wyszukiwanie i pigułki. */
export const MAP_SHEET_MAX = 0.62;

/**
 * Karta nad mapą (12 px od krawędzi, promień 32, odstęp 16). Nad ciemnym podglądem aparatu (`onCamera`) tło jest
 * pełne: szkło przyciemnione aparatem daje opisowi `muted` około 3,4:1 (ICK U9). Przy dużym tekście karta ma
 * najwyżej `MAP_SHEET_MAX` wysokości ekranu i przewija treść; karta z własną listą przewijaną (`scroll={false}`)
 * pilnuje wysokości sama.
 */
export function FloatingSheet({
  children,
  style,
  onCamera,
  scroll = true,
}: {
  children: ReactNode;
  style?: ViewStyle;
  onCamera?: boolean;
  scroll?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scrolls = useLargeText() && scroll;
  return (
    <View
      style={[
        styles.sheet,
        glass(theme),
        onCamera && { backgroundColor: theme.bg },
        { bottom: 12 + insets.bottom },
        style,
        scrolls && { maxHeight: height * MAP_SHEET_MAX, padding: 0 },
      ]}
    >
      {scrolls ? (
        <ScrollView
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ padding: 24, gap: StyleSheet.flatten(style)?.gap ?? styles.sheet.gap }}
          showsVerticalScrollIndicator
        >
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );
}

export type BadgeTone = 'neutral' | 'danger' | 'warning' | 'accent';

export function IconBadge({
  icon,
  tone,
  size = 48,
  iconSize = 21,
}: {
  icon: IconName;
  tone: BadgeTone;
  size?: number;
  iconSize?: number;
}) {
  const theme = useTheme();
  const bg = { neutral: theme.line, danger: theme.dangerTint, warning: theme.warningTint, accent: theme.accentTint }[
    tone
  ];
  const fg = { neutral: theme.ink, danger: theme.danger, warning: theme.warning, accent: theme.accentText }[tone];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} color={fg} size={iconSize} strokeWidth={2} />
    </View>
  );
}

/** Odznaka, tytuł 19/600 i podtytuł (makiety rezerwacja-wygasla, stan-niedostepna, przejazd-poza-strefa). */
export function AlertHeader({
  icon,
  tone,
  title,
  subtitle,
}: {
  icon: IconName;
  tone: BadgeTone;
  title: string;
  subtitle?: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.alertHeader}>
      <IconBadge icon={icon} tone={tone} />
      <View style={styles.flex}>
        <Text accessibilityRole="header" style={[styles.alertTitle, { color: theme.ink }]}>
          {title}
        </Text>
        {subtitle ? <Text style={[styles.alertSubtitle, { color: theme.muted }]}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

export function SheetText({ children, style }: { children: ReactNode; style?: object }) {
  const theme = useTheme();
  return <Text style={[styles.sheetText, { color: theme.muted }, style]}>{children}</Text>;
}

/**
 * Dwa przyciski obok siebie; `split` to proporcja 1 : 1,6 z makiety karty hulajnogi. Przy dużym tekście jeden pod
 * drugim (makieta mobile-duzy-tekst).
 */
export function ButtonRow({ children, split }: { children: [ReactNode, ReactNode]; split?: boolean }) {
  const large = useLargeText();
  if (large) return <View style={{ gap: 10 }}>{children}</View>;
  return (
    <View style={styles.row}>
      <View style={{ flex: split ? 1 : 1 }}>{children[0]}</View>
      <View style={{ flex: split ? 1.6 : 1 }}>{children[1]}</View>
    </View>
  );
}

/** Okrągły przycisk 44 px: szary, szklany nad mapą, grafitowy (awatar) albo ciemny nad aparatem. */
export function RoundButton({
  label,
  onPress,
  kind = 'line',
  children,
}: {
  label: string;
  onPress: () => void;
  kind?: 'line' | 'glass' | 'dark' | 'camera';
  children: ReactNode;
}) {
  const theme = useTheme();
  const style: ViewStyle =
    kind === 'glass'
      ? glass(theme)
      : kind === 'dark'
        ? { backgroundColor: theme.dark }
        : kind === 'camera'
          ? { backgroundColor: 'rgba(31,34,41,0.6)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }
          : { backgroundColor: theme.line };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.round, style, { opacity: pressed ? 0.8 : 1 }]}
    >
      {children}
    </Pressable>
  );
}

/** Pigułka nad mapą (stan jazdy, bateria, licznik). */
/** Pigułka nad mapą; `active` grafitowa (otwarty widok, makieta mobile-w-poblizu). */
export function Pill({
  children,
  icon,
  dot,
  active,
}: {
  children: ReactNode;
  icon?: IconName;
  dot?: boolean;
  active?: boolean;
}) {
  const theme = useTheme();
  const ink = active ? theme.onDark : theme.ink;
  return (
    <View style={[styles.pill, active ? { backgroundColor: theme.dark } : glass(theme)]}>
      {dot && <View style={[styles.pillDot, { backgroundColor: theme.accentText }]} />}
      {icon && <Icon name={icon} color={ink} size={16} />}
      {/* Pigułka nad mapą ma stały kształt: tekst rośnie najwyżej 1,5 raza (ADR 0087). */}
      <Text maxFontSizeMultiplier={1.5} style={[styles.pillText, { color: ink }]}>
        {children}
      </Text>
    </View>
  );
}

/** Komunikat u góry mapy (makieta rezerwacja-anulowana). */
export function Toast({ title, subtitle, icon = 'check' }: { title: string; subtitle?: string; icon?: IconName }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityRole="alert" style={[styles.toast, glass(theme), { top: insets.top + 76 }]}>
      <IconBadge icon={icon} tone="accent" size={32} iconSize={16} />
      <View style={styles.flex}>
        <Text style={[styles.toastTitle, { color: theme.ink }]}>{title}</Text>
        {subtitle ? <Text style={[styles.toastSubtitle, { color: theme.muted }]}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

/**
 * `Modal` w aplikacji natywnej to osobne okno nad całym stosem, więc arkusz ekranu, z którego przejście
 * nastąpiło bez zamknięcia (link do aplikacji, dotknięcie powiadomienia), zasłaniałby nowy ekran.
 * Arkusz jest widoczny tylko na ekranie z fokusem i wraca po powrocie na ten ekran.
 */
export function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused;
}

/** Arkusz od dołu z uchwytem i przyciemnieniem (makieta rezerwacja-anuluj). */
export function BottomSheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const focused = useScreenFocused();
  const reduced = useReducedMotion();
  const large = useLargeText();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible && focused} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.scrim')}
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }]}
        onPress={onClose}
      />
      <View
        style={[
          styles.bottomSheet,
          { backgroundColor: theme.bg, paddingBottom: 32 + insets.bottom },
          // Duży tekst: arkusz do 85% wysokości ekranu i przewijana treść (makieta mobile-duzy-tekst).
          large && { maxHeight: height * 0.85 },
        ]}
      >
        <View style={[styles.grabber, { backgroundColor: theme.lineStrong }]} />
        {large ? (
          <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator>
            {children}
          </ScrollView>
        ) : (
          children
        )}
      </View>
    </Modal>
  );
}

/** `next`: krok czekający na klienta (grafitowy pierścień, pogrubiony; makieta koniec-offline). */
export type StepState = 'done' | 'spin' | 'todo' | 'fail' | 'next';

/**
 * Kroki oczekiwania na hulajnogę (makiety przejazd-odblokowywanie, przejazd-konczenie, odblokowanie-nieudane)
 * i kroki z podpisem pod etykietą (koniec-offline, zgloszenie-wyslane).
 */
export function Steps({
  steps,
  style,
}: {
  steps: { label: string; state: StepState; detail?: string }[];
  style?: ViewStyle;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.steps, style]}>
      {steps.map((s) => (
        <View
          key={s.label}
          style={[styles.step, s.detail ? { alignItems: 'flex-start' } : null]}
          accessible
          accessibilityLabel={s.detail ? `${s.label}. ${s.detail}` : s.label}
        >
          {s.state === 'done' || s.state === 'fail' ? (
            <View style={[styles.stepDot, { backgroundColor: s.state === 'done' ? theme.accent : theme.danger }]}>
              <Icon name={s.state === 'done' ? 'check' : 'close'} color="#FFFFFF" size={14} strokeWidth={2.6} />
            </View>
          ) : s.state === 'spin' ? (
            <View style={styles.stepDot}>
              <ActivityIndicator accessibilityLabel={t('common.loading')} color={theme.accentText} />
            </View>
          ) : s.state === 'next' ? (
            <View style={[styles.stepDot, { borderWidth: 2, borderColor: theme.ink }]} />
          ) : (
            <View style={[styles.stepDot, { borderWidth: 1.5, borderColor: theme.lineStrong }]} />
          )}
          <View style={[styles.flex, s.detail ? { gap: 2, paddingTop: 2 } : null]}>
            <Text
              style={[
                styles.stepText,
                {
                  color: s.state === 'fail' ? theme.danger : s.state === 'todo' && !s.detail ? theme.muted : theme.ink,
                  fontWeight: s.state === 'spin' || s.state === 'fail' || s.state === 'next' ? '600' : '400',
                },
                s.detail && s.state === 'spin' ? { fontWeight: '400' } : null,
              ]}
            >
              {s.label}
            </Text>
            {s.detail ? <Text style={[styles.stepDetail, { color: theme.muted }]}>{s.detail}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Trzy wartości w wierszu z pionowymi liniami (ekran jazdy, szczegóły hulajnogi, profil). `inCard`: wartości są
 * w karcie z obramowaniem (profil), więc wiersze dużego tekstu mają margines i linie tylko między sobą.
 */
export function Stats({
  items,
  size = 20,
  align = 'center',
  inCard,
}: {
  items: { value: string; label: string; color?: string }[];
  size?: number;
  align?: 'center' | 'left';
  inCard?: boolean;
}) {
  const theme = useTheme();
  const large = useLargeText();
  if (large) {
    // Duży tekst (makieta mobile-duzy-tekst): wiersze „etykieta — wartość” zamiast trzech kolumn.
    return (
      <View
        style={inCard ? { marginVertical: -16, paddingHorizontal: 20 } : { borderTopWidth: 1, borderColor: theme.line }}
      >
        {items.map((item, i) => (
          <View
            key={item.label}
            accessible
            accessibilityLabel={`${item.value} ${item.label}`}
            style={[
              styles.statRow,
              { borderColor: theme.line },
              inCard && { borderBottomWidth: i < items.length - 1 ? 1 : 0, paddingVertical: 16 },
            ]}
          >
            <Text style={[styles.statRowLabel, { color: theme.muted }]}>{item.label}</Text>
            <Text style={[styles.statRowValue, { color: item.color ?? theme.ink }]}>{item.value}</Text>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.stats}>
      {items.map((item, i) => (
        <View
          key={item.label}
          accessible
          accessibilityLabel={`${item.value} ${item.label}`}
          style={[
            styles.stat,
            align === 'left' ? { alignItems: 'flex-start', paddingLeft: i ? 16 : 0 } : { alignItems: 'center' },
            i ? { borderLeftWidth: 1, borderColor: theme.line } : null,
          ]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.statValue, { color: item.color ?? theme.ink, fontSize: size }]}
          >
            {item.value}
          </Text>
          <Text style={[styles.statLabel, { color: theme.muted }]}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

export const sheetStyles = StyleSheet.create({
  bigNumber: { fontSize: 50, fontWeight: '500', letterSpacing: -1.5, lineHeight: 52 },
  caption: { fontSize: 13, fontWeight: '500' },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheet: { position: 'absolute', left: 12, right: 12, borderRadius: radius.sheet, padding: 24, gap: 16 },
  alertHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  alertTitle: { fontSize: 19, fontWeight: '600', letterSpacing: -0.2 },
  alertSubtitle: { fontSize: 15, marginTop: 2 },
  sheetText: { fontSize: 15, lineHeight: 22 },
  row: { flexDirection: 'row', gap: 10 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pill: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8 },
  pillDot: { width: 8, height: 8, borderRadius: 4 },
  pillText: { fontSize: 14, fontWeight: '500' },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toastTitle: { fontSize: 15, fontWeight: '600' },
  toastSubtitle: { fontSize: 14, marginTop: 1 },
  bottomSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 12,
    paddingHorizontal: 24,
  },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 24 },
  steps: { gap: 18, marginTop: 28 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 16 },
  stepDetail: { fontSize: 14, lineHeight: 19 },
  stats: { flexDirection: 'row' },
  stat: { flex: 1, gap: 2 },
  statValue: { fontWeight: '500', letterSpacing: -0.3 },
  statLabel: { fontSize: 13 },
  statRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  statRowLabel: { fontSize: 15 },
  statRowValue: { fontSize: 20, fontWeight: '500', letterSpacing: -0.3 },
});
