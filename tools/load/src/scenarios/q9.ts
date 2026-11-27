/**
 * Q9 (bezpieczeństwo): 6 błędnych kodów SMS dla jednego numeru z zakresu niewydawanego (+48 100 …). Zaliczony,
 * gdy piąta błędna próba kończy się `OTP_ATTEMPTS_EXCEEDED`, a szósta nie przechodzi (blokada trwa).
 */
import { api } from '../http.js';
import { check, type Scenario } from '../scenario.js';

export const q9: Scenario = {
  name: 'q9',
  title: 'Q9 zgadywanie kodu SMS',
  async run({ run }) {
    const phone = `+48100${String(990_000 + run * 7 + (Date.now() % 997)).padStart(6, '0')}`;
    const otp = await api('/auth/otp', { method: 'POST', json: { phone } });
    if (otp.status !== 202) throw new Error(`/auth/otp: ${otp.status} ${JSON.stringify(otp.body)}`);
    const codes: string[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await api<{ code?: string }>('/auth/otp/verify', { method: 'POST', json: { phone, code: '000000' } });
      codes.push(`${res.status} ${res.body?.code ?? ''}`.trim());
    }
    const fifth = codes[4] ?? '';
    const sixth = codes[5] ?? '';
    return {
      params: { attempts: 6, phone: phone.replace(/\d{3}$/, '***') },
      metrics: { responses: codes },
      checks: [
        check('piąta błędna próba', fifth, 'OTP_ATTEMPTS_EXCEEDED', fifth.endsWith('OTP_ATTEMPTS_EXCEEDED')),
        check('szósta próba', sixth, 'bez sukcesu (4xx)', /^4\d\d/.test(sixth)),
      ],
    };
  },
};
