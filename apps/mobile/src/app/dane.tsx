import type { MeResponse } from '@hulajnogi/shared';
import { router, useNavigation, usePreventRemove, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../components/text';
import { BottomSheet } from '../components/sheet';
import { Body, Button, Checkbox, ErrorBox, Field, Lead, Screen, Title, TopBar, useTheme } from '../components/ui';
import { t } from '../i18n';
import { api, errorMessage, formatPhone } from '../lib/api';
import { homeFor, useSession, useSessionGate } from '../lib/session';

/**
 * Dokończenie rejestracji (makieta konto-dane): imię, e-mail, wiek z obowiązującego cennika i zgoda
 * marketingowa. Regulamin i politykę klient zaakceptował na ekranie numeru; przy pierwszym logowaniu
 * nowego numeru akceptuje je tutaj.
 *
 * „Wstecz”, gest cofania iOS i przycisk wstecz Androida pytają „Przerwać rejestrację?” (ICK U5, makieta
 * `35-poprawki-jakosci/mobile-dane-przerwac`): przerwanie wylogowuje, a powrót wymaga nowego kodu SMS, więc arkusz
 * pokazuje się zawsze, także przy pustych polach.
 */
export default function ProfileScreen() {
  const { setMe, termsAccepted, signOut } = useSession();
  const { me, gate } = useSessionGate();
  const [name, setName] = useState(me?.name ?? '');
  const [email, setEmail] = useState(me?.email ?? '');
  const [age, setAge] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [terms, setTerms] = useState(termsAccepted);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  /**
   * Wyjście po zapisie albo przerwaniu. Strażnik `usePreventRemove` wyłącza się dopiero po kolejnym renderze, więc
   * przejście od razu po zmianie stanu zatrzymałby jak każde inne; dlatego zgoda na wyjście jest w refie, a
   * zatrzymana akcja jest powtarzana. Po zapisie `nextStep` przestaje być `PROFILE`, a dostawcy przejazdu i portfela
   * (klucz z `nextStep`) montują stos od nowa: nowa instancja ekranu ma pusty ref, więc strażnik działa tylko
   * w kroku `PROFILE`.
   */
  const leaveAllowed = useRef(false);
  const navigation = useNavigation();
  const theme = useTheme();

  // Bez sesji (przekierowanie strażnika na `/witaj`) i po zapisie arkusz nie ma czego chronić.
  usePreventRemove(me?.nextStep === 'PROFILE', ({ data }) => {
    if (leaveAllowed.current) navigation.dispatch(data.action);
    else setConfirmLeave(true);
  });
  const leaveTo = (href: Href) => {
    leaveAllowed.current = true;
    router.replace(href);
  };

  if (gate || !me) return gate;

  function abandon() {
    setConfirmLeave(false);
    leaveAllowed.current = true;
    void signOut().then(() => router.replace('/witaj'));
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const updated = await api<MeResponse>('/me/registration', {
        method: 'POST',
        json: {
          name: name.trim(),
          email: email.trim() || null,
          ageConfirmed: age,
          marketing,
          acceptedVersionIds: me!.pendingDocuments.map((d) => d.versionId),
        },
      });
      leaveTo(updated.nextStep === 'READY' ? '/zasady' : homeFor(updated));
      setMe(updated);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={t('profile.submit')} onPress={() => void submit()} busy={busy} disabled={!name.trim() || !age || !terms} />}>
      <TopBar onBack={() => setConfirmLeave(true)} step={{ current: 3, total: 3 }} />
      <Title>{t('profile.title')}</Title>
      <Lead>{t('profile.lead')}</Lead>
      <View style={{ gap: 12, marginTop: 28 }}>
        <Field label={t('profile.name')} value={name} onChangeText={setName} textContentType="givenName" autoComplete="name" autoFocus />
        <Field
          label={t('profile.email')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          textContentType="emailAddress"
          autoComplete="email"
        />
      </View>
      <View style={{ gap: 16, marginTop: 24 }}>
        <Checkbox checked={age} onToggle={() => setAge(!age)} label={t('profile.age', { age: me.minUserAge ?? 18 })}>
          <Body>{t('profile.age', { age: me.minUserAge ?? 18 })}</Body>
        </Checkbox>
        {!termsAccepted && (
          <Checkbox checked={terms} onToggle={() => setTerms(!terms)} label={t('phone.acceptLabel')}>
            <Body>{t('profile.terms')}</Body>
          </Checkbox>
        )}
        <Checkbox checked={marketing} onToggle={() => setMarketing(!marketing)} label={t('profile.marketing')}>
          <Body>{t('profile.marketing')}</Body>
        </Checkbox>
      </View>
      {error && <ErrorBox message={error} />}
      <BottomSheet visible={confirmLeave} onClose={() => setConfirmLeave(false)}>
        <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: '600', letterSpacing: -0.4, color: theme.ink }}>
          {t('profile.leave.title')}
        </Text>
        <Text style={{ marginTop: 10, fontSize: 16, lineHeight: 24, color: theme.muted }}>
          {t('profile.leave.body')}
          <Text style={{ fontWeight: '500', color: theme.ink }}>{formatPhone(me.phone)}</Text>
          {t('profile.leave.bodyEnd')}
        </Text>
        <View style={{ marginTop: 20, gap: 10 }}>
          <Button kind="dark" label={t('profile.leave.abandon')} onPress={abandon} />
          <Button kind="secondary" label={t('profile.leave.stay')} onPress={() => setConfirmLeave(false)} />
        </View>
      </BottomSheet>
    </Screen>
  );
}
