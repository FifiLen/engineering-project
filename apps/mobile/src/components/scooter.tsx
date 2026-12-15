/**
 * Hulajnoga na ekranach: render według wariantu z biblioteki mediów (ADR 0064), suwak odblokowania (makieta
 * produkt-hulajnoga) i układ ekranu oczekiwania na hulajnogę (odblokowywanie, wznawianie, kończenie).
 */
import type { ScooterVariant, SystemMediaKey } from '@hulajnogi/shared';
import { Image } from 'expo-image';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, View, type ImageStyle } from 'react-native';
import { Text } from './text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { mediaUrl, useContent } from '../lib/content';
import { useReducedMotion } from '../lib/motion';
import { Icon } from './icons';
import { useTheme } from './ui';

/**
 * Kopie renderów w paczce (wyjątek z ADR 0064): tylko gdy aplikacja nie ma jeszcze treści w pamięci (pierwsze
 * uruchomienie bez sieci) albo grafika z biblioteki nie wczytała się (brak sieci i brak pliku w pamięci dyskowej).
 * Przy zmianie renderu w bibliotece kopie aktualizuje się ręcznie z `docs/projekt/rendery`.
 */
const BUNDLED = {
  'scooter.grafit.trzy': require('../../assets/images/rendery/hulajnoga-grafit-trzy.png'),
  'scooter.beton.trzy': require('../../assets/images/rendery/hulajnoga-beton-trzy.png'),
  'scooter.kobalt.trzy': require('../../assets/images/rendery/hulajnoga-kobalt-trzy.png'),
  'scooter.grafit.bok': require('../../assets/images/rendery/hulajnoga-grafit-bok.png'),
} as const satisfies Record<SystemMediaKey, number>;

/** Klucz grafiki systemowej: widok trzy czwarte według wariantu, z boku tylko Grafit (jedyny render z boku). */
const renderKey = (variant: ScooterVariant, side?: boolean): SystemMediaKey =>
  side && variant === 'GRAFIT' ? 'scooter.grafit.bok' : (`scooter.${variant.toLowerCase()}.trzy` as SystemMediaKey);

/**
 * Render hulajnogi z biblioteki mediów (`systemMedia` z `GET /content/mobile`, ADR 0064). Adres zawiera sumę
 * SHA-256, więc `expo-image` trzyma plik w pamięci dyskowej i pokazuje go także bez sieci.
 */
export function ScooterRender({
  variant,
  side,
  style,
  dimmed,
  label,
}: {
  variant: ScooterVariant;
  side?: boolean;
  style: ImageStyle;
  dimmed?: boolean;
  label: string;
}) {
  const key = renderKey(variant, side);
  const media = useContent().content?.systemMedia[key];
  const uri = media ? mediaUrl(media) : null;
  const [failed, setFailed] = useState<string | null>(null);
  const source = uri && failed !== uri ? { uri } : BUNDLED[key];
  return (
    <Image
      source={source}
      style={[style, dimmed ? { opacity: 0.45 } : null]}
      contentFit="contain"
      cachePolicy="memory-disk"
      onError={() => uri && setFailed(uri)}
      accessibilityLabel={label}
      // Pusta etykieta: obraz dekoracyjny w wierszu z własną etykietą (lista „W pobliżu”).
      accessible={label !== ''}
    />
  );
}

const KNOB = 56;
/** Strzałka w prawo w wersji web przesuwa gałkę o czwartą część toru; czwarte naciśnięcie odblokowuje. */
const KEY_STEPS = 4;

/**
 * Suwak „Przesuń, aby odblokować”: zabezpieczenie przed przypadkowym startem płatnego przejazdu.
 * Czytnik ekranu dostaje zwykły przycisk (akcja `activate`). W wersji web suwak ma fokus, strzałki
 * przesuwają gałkę, a Enter i spacja odblokowują (ICK U3, WCAG 2.1.1); gestu nie wymaga też przycisk
 * „Odblokuj bez przesuwania” pod suwakiem (WCAG 2.5.7).
 */
export function UnlockSlider({
  label,
  onUnlock,
  disabled,
}: {
  label: string;
  onUnlock: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  const step = useRef(0);
  // Ograniczenie ruchu (ICK U18): gałka wraca bez sprężyny.
  const reduced = useReducedMotion();
  // Gest powstaje od nowa po zmianie szerokości albo blokady; w trakcie przeciągania ekran się nie zmienia.
  const responder = useMemo(() => {
    const max = Math.max(0, width - KNOB - 8);
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !disabled,
      onMoveShouldSetPanResponder: () => !disabled,
      onPanResponderMove: (_, g) => x.setValue(Math.min(max, Math.max(0, g.dx))),
      onPanResponderRelease: (_, g) => {
        if (g.dx >= max * 0.85) {
          Animated.timing(x, { toValue: max, duration: reduced ? 0 : 120, useNativeDriver: false }).start(() => {
            onUnlock();
            x.setValue(0);
          });
        } else if (reduced) x.setValue(0);
        else Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
      },
    });
  }, [width, disabled, onUnlock, x, reduced]);

  const max = Math.max(0, width - KNOB - 8);
  const moveTo = (next: number) => {
    step.current = Math.min(KEY_STEPS, Math.max(0, next));
    Animated.timing(x, {
      toValue: (max * step.current) / KEY_STEPS,
      duration: reduced ? 0 : 120,
      useNativeDriver: false,
    }).start(() => {
      if (step.current < KEY_STEPS) return;
      onUnlock();
      step.current = 0;
      x.setValue(0);
    });
  };
  // Klawiatura tylko w wersji web (react-native-web przekazuje `onKeyDown` do elementu DOM).
  const keyboard =
    Platform.OS === 'web'
      ? {
          focusable: true,
          onKeyDown: (e: { nativeEvent: { key: string }; preventDefault: () => void }) => {
            if (disabled) return;
            const key = e.nativeEvent.key;
            if (key === 'ArrowRight') moveTo(step.current + 1);
            else if (key === 'ArrowLeft') moveTo(step.current - 1);
            else if (key === 'Enter' || key === ' ') moveTo(KEY_STEPS);
            else return;
            e.preventDefault();
          },
        }
      : {};

  return (
    <View
      {...keyboard}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => !disabled && onUnlock()}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        height: 64,
        borderRadius: 32,
        backgroundColor: theme.line,
        justifyContent: 'center',
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {/* Tor ma stałą wysokość (gałka 56 pt): etykieta rośnie najwyżej 1,5 raza i zostaje w jednym wierszu. */}
      <Text
        maxFontSizeMultiplier={1.5}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={{
          position: 'absolute',
          left: KNOB + 24,
          right: 16,
          fontSize: 16,
          fontWeight: '500',
          color: theme.muted,
        }}
      >
        {label}
      </Text>
      <Animated.View
        {...responder.panHandlers}
        style={{
          position: 'absolute',
          left: 4,
          width: KNOB,
          height: KNOB,
          borderRadius: KNOB / 2,
          backgroundColor: theme.accent,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ translateX: x }],
        }}
      >
        <Icon name="arrow" color="#FFFFFF" size={22} strokeWidth={2.2} />
      </Animated.View>
    </View>
  );
}

/** Ekran oczekiwania: nagłówek, render, tytuł, opis, kroki i przypis albo przyciski na dole. */
export function WaitScreen({
  header,
  variant,
  dimmed,
  title,
  lead,
  children,
  footer,
}: {
  header: ReactNode;
  variant: ScooterVariant;
  dimmed?: boolean;
  title: string;
  lead: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  const theme = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 16 }}>
        <View style={{ minHeight: 44, justifyContent: 'center' }}>{header}</View>
        <ScooterRender
          variant={variant}
          dimmed={dimmed}
          style={{ height: dimmed ? 260 : 320, width: '100%', marginTop: 8 }}
          label={title}
        />
        <Text
          accessibilityRole="header"
          style={{
            fontSize: 32,
            fontWeight: '600',
            letterSpacing: -1,
            lineHeight: 36,
            color: theme.ink,
            marginTop: 16,
          }}
        >
          {title}
        </Text>
        <Text style={{ fontSize: 16, lineHeight: 24, color: theme.muted, marginTop: 10 }}>{lead}</Text>
        {children}
        <View style={{ flex: 1 }} />
        {footer}
      </View>
    </SafeAreaView>
  );
}

/** Przypis pod ekranem oczekiwania (np. „Opłata zacznie się naliczać dopiero po odblokowaniu”). */
export function FootNote({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text style={{ fontSize: 14, lineHeight: 21, color: theme.muted, textAlign: 'center', paddingHorizontal: 8 }}>
      {children}
    </Text>
  );
}
