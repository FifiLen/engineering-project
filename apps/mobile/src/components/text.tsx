import type { ComponentProps } from 'react';
import { Text as NativeText, TextInput as NativeTextInput, StyleSheet, useWindowDimensions } from 'react-native';

/**
 * Granica powiększenia tekstu systemowym rozmiarem (makieta `35-poprawki-jakosci/mobile-duzy-tekst`, ADR 0087):
 * tekst rośnie najwyżej 2 razy (200% z WCAG 1.4.4), a tekst od `LARGE_DISPLAY_SIZE` nie rośnie wcale, bo już jest
 * większy niż powiększony tekst podstawowy (17 × 2 = 34). Bez granicy iOS przy największym rozmiarze (AX5) mnoży
 * tekst około 3,1 raza i karta nad mapą traci kolumnę tekstu.
 *
 * Przy dużym tekście (`useLargeText`) tekst ucięty do jednego wiersza pokazuje się w całości (bez utraty treści,
 * WCAG 1.4.4); jeden wiersz zostaje tylko z `adjustsFontSizeToFit` (element o stałym kształcie, np. suwak).
 *
 * Komponenty z `react-native` są w aplikacji zabronione regułą lintera; własny `maxFontSizeMultiplier` w propsach
 * wygrywa (pigułki nad mapą mają 1,5).
 */
export const MAX_FONT_SCALE = 2;
export const LARGE_DISPLAY_SIZE = 36;

/**
 * Duży tekst systemowy (ICK U13, makieta `35-poprawki-jakosci/mobile-duzy-tekst`): od tej skali układy w rzędzie
 * (statystyki, dwa przyciski, wiersze kart) przechodzą w kolumnę, żeby liczby i etykiety się nie obcinały.
 */
export const LARGE_TEXT_SCALE = 1.35;
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}

function fontMultiplier(style: ComponentProps<typeof NativeText>['style']): number {
  const size = StyleSheet.flatten(style)?.fontSize;
  return size !== undefined && size >= LARGE_DISPLAY_SIZE ? 1 : MAX_FONT_SCALE;
}

export function Text(props: ComponentProps<typeof NativeText>) {
  const large = useLargeText();
  const unclipped = large && props.numberOfLines === 1 && !props.adjustsFontSizeToFit;
  return (
    <NativeText
      maxFontSizeMultiplier={fontMultiplier(props.style)}
      {...props}
      numberOfLines={unclipped ? undefined : props.numberOfLines}
    />
  );
}

export function TextInput(props: ComponentProps<typeof NativeTextInput>) {
  return <NativeTextInput maxFontSizeMultiplier={fontMultiplier(props.style)} {...props} />;
}
