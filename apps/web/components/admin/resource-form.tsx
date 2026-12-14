'use client';

/**
 * Wspólny formularz zasobu (ADR 0031, makieta wzorzec-formularz): walidacja tym samym schematem Zod co API,
 * błędy przy polach, konflikt wersji z porównaniem i wczytaniem aktualnej wersji, operacja nieodwracalna
 * w osobnej karcie z potwierdzeniem.
 *
 * Poprawki jakości (ICK U5, U17; ADR 0087): strażnik niezapisanych zmian z listą pól „było → jest” i „Zapisz
 * i przejdź”; po nieudanym zapisie podsumowanie błędów z odnośnikami do pól nad formularzem i fokus na pierwszym
 * polu z błędem (makiety `35-poprawki-jakosci/panel-niezapisane-zmiany` i `panel-formularz-bledy`).
 */
import type { RemovalResult, ResourceDefinition } from '@hulajnogi/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { z } from 'zod';
import { api, ApiRequestError, errorMessage } from '../../lib/api';
import { t } from '../../lib/i18n';
import { useSession } from '../../lib/session';
import { ConfirmDialog } from './confirm-dialog';
import { MediaFieldInput } from './content/media-dialogs';
import { HistoryCard } from './history-card';
import { AlertIcon } from './icons';
import { fieldLabel, valueLabel } from './labels';
import { radioGroupKeyDown, radioTabIndex } from './radio-group';
import { useUnsavedChanges, type ChangedField } from './unsaved-changes';

export interface FormFieldSpec {
  name: string;
  kind: 'text' | 'integer' | 'decimal' | 'textarea' | 'chips' | 'select' | 'toggle' | 'media';
  /** Pole `media`: pole rekordu z opisem grafiki (`MediaRef`), np. `photo` przy `photoMediaId`. */
  mediaFrom?: string;
  options?: ReadonlyArray<{ value: string; label: string }>;
  /** Wartości dostępne przy tworzeniu, jeśli różnią się od wartości przy edycji. */
  createOptions?: ReadonlyArray<{ value: string; label: string }>;
  optional?: boolean;
  /** Pole ustalane przy tworzeniu (np. numer w tematach MQTT). */
  createOnly?: boolean;
  wide?: boolean;
  hint?: boolean;
}

type Values = Record<string, string | boolean>;
type Errors = Record<string, string>;

interface ResourceFormProps<T extends { id: string; version: number }> {
  resource: ResourceDefinition;
  basePath: string;
  id?: string;
  fields: FormFieldSpec[];
  defaults: Values;
  title: (record: T | null) => string;
  recordLabel: (record: T) => string;
  aside?: (record: T) => ReactNode;
  /** Karta „Historia zmian” z dziennika audytu (`GET …/{id}/history`); domyślnie włączona. */
  history?: boolean;
}

const toValue = (v: unknown): string | boolean =>
  typeof v === 'boolean' ? v : v === null || v === undefined ? '' : String(v);

function toPayload(fields: FormFieldSpec[], values: Values, names: string[]): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const spec of fields.filter((f) => names.includes(f.name))) {
    const raw = values[spec.name];
    if (spec.kind === 'toggle') payload[spec.name] = raw === true;
    else if (raw === '' || raw === undefined) payload[spec.name] = spec.optional ? null : undefined;
    else if (spec.kind === 'integer' || spec.kind === 'decimal')
      payload[spec.name] = Number(String(raw).replace(',', '.'));
    else payload[spec.name] = String(raw).trim();
  }
  return payload;
}

/** Komunikat dla błędu Zod; ten sam schemat sprawdza API, więc błąd z serwera mapujemy tak samo. */
function issueMessage(issue: {
  code: string;
  input?: unknown;
  minimum?: unknown;
  maximum?: unknown;
  origin?: string;
  divisor?: unknown;
}): string {
  if (issue.code === 'invalid_type' && (issue.input === undefined || issue.input === null))
    return t('validation.required');
  if (issue.code === 'too_small' && issue.origin === 'string')
    return t('validation.too_small_string', { minimum: Number(issue.minimum) });
  if (issue.code === 'too_big' && issue.origin === 'string')
    return t('validation.too_big_string', { maximum: Number(issue.maximum) });
  if (issue.code === 'too_small') return t('validation.too_small', { minimum: Number(issue.minimum) });
  if (issue.code === 'too_big') return t('validation.too_big', { maximum: Number(issue.maximum) });
  if (issue.code === 'not_multiple_of')
    return t('validation.not_multiple_of', { step: String(issue.divisor).replace('.', ',') });
  return t.has(`validation.${issue.code}`) ? t.dynamic(`validation.${issue.code}`) : t('validation.invalid');
}

/**
 * Fokus na polu formularza; grupa przycisków (`chips`) dostaje fokus na opcji w kolejności Tab (wybranej albo
 * pierwszej), a pole grafiki na pierwszym przycisku.
 */
function focusField(name: string): void {
  const element = document.getElementById(`field-${name}`);
  if (!element) return;
  const target =
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
      ? element
      : (element.querySelector<HTMLElement>('[role="radio"][tabindex="0"]:not([disabled])') ??
        element.querySelector<HTMLElement>('button:not([disabled]), input:not([disabled])') ??
        element);
  target.focus();
}

/** Komunikat błędu w podsumowaniu: po nazwie pola z małej litery („Kod: nieprawidłowy format”). */
const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase('pl') + text.slice(1);

function issuesToErrors(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; code: string }>): Errors {
  const errors: Errors = {};
  for (const issue of issues) {
    const field = String(issue.path[0] ?? '');
    if (field && !errors[field]) errors[field] = issueMessage(issue as Parameters<typeof issueMessage>[0]);
  }
  return errors;
}

export function ResourceForm<T extends { id: string; version: number }>(props: ResourceFormProps<T>) {
  const { resource, basePath, id, fields, defaults, title, recordLabel, aside, history = true } = props;
  const router = useRouter();
  // Bez uprawnienia do zapisu formularz jest tylko do odczytu; decyzję podejmuje API (ADR 0028).
  const { can } = useSession();
  const canWrite = can(resource.permissions.write);
  const canDelete = resource.deleteMode !== 'none' && can(resource.permissions.delete ?? resource.permissions.write);
  const [record, setRecord] = useState<T | null>(null);
  const [values, setValues] = useState<Values>(defaults);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [conflict, setConflict] = useState<T | null>(null);
  const [showDiff, setShowDiff] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  /** Kolejne nieudane zapisy: fokus przechodzi na pierwsze pole z błędem po wyrenderowaniu błędów. */
  const [focusRequest, setFocusRequest] = useState(0);
  const summaryRef = useRef<HTMLDivElement>(null);

  const load = (target: string) =>
    api<T>(`/admin/${resource.name}/${target}`).then((r) => {
      setRecord(r);
      setValues(Object.fromEntries(fields.map((f) => [f.name, toValue((r as Record<string, unknown>)[f.name])])));
      setConflict(null);
      return r;
    });

  useEffect(() => {
    // Wczytanie rekordu tylko przy zmianie identyfikatora; `load` nie zależy od innych danych.
    if (id) load(id).catch((e: unknown) => setLoadError(errorMessage(e)));
  }, [id]);

  const original = record
    ? Object.fromEntries(fields.map((f) => [f.name, toValue((record as Record<string, unknown>)[f.name])]))
    : null;
  const changed = original
    ? fields.filter((f) => !f.createOnly && values[f.name] !== original[f.name]).map((f) => f.name)
    : fields.map((f) => f.name);

  const options = (spec: FormFieldSpec) =>
    (record ? spec.options : (spec.createOptions ?? spec.options)) ??
    (resource.fields[spec.name]?.values ?? []).map((v) => ({ value: v, label: valueLabel(resource, spec.name, v) }));
  const display = (spec: FormFieldSpec, value: string | boolean | undefined): string => {
    if (spec.kind === 'toggle') return valueLabel(resource, spec.name, value === true);
    if (value === undefined || value === '') return '';
    if (spec.kind === 'media') return t('form.unsaved.media');
    if (spec.kind === 'select' || spec.kind === 'chips')
      return options(spec).find((o) => o.value === value)?.label ?? String(value);
    return String(value);
  };
  // „Brudne” pola: różne od wczytanej wersji (przy tworzeniu od wartości domyślnych), więc cofnięcie wartości zdejmuje
  // ostrzeżenie. Bez uprawnienia do zapisu formularz jest tylko do odczytu i nic nie pilnuje.
  const base = original ?? defaults;
  const unsaved: ChangedField[] = canWrite
    ? fields
        .filter((f) => !(record && f.createOnly) && (values[f.name] ?? '') !== (base[f.name] ?? ''))
        .map((f) => ({
          label: fieldLabel(resource, f.name),
          before: display(f, base[f.name]),
          after: display(f, values[f.name]),
        }))
    : [];

  /** Zapis formularza; `true`, gdy się udał (także „Zapisz i przejdź” w oknie niezapisanych zmian). */
  const save = async (redirectAfterCreate: boolean): Promise<boolean> => {
    setFormError(null);
    setNotice(null);
    const payload = record
      ? { version: record.version, ...toPayload(fields, values, changed) }
      : toPayload(fields, values, changed);
    const schema = (record ? resource.updateSchema : resource.createSchema) as z.ZodType | undefined;
    const check = schema?.safeParse(payload);
    const invalid = (next: Errors) => {
      setErrors(next);
      setFocusRequest((n) => n + 1);
      return false;
    };
    if (check && !check.success) return invalid(issuesToErrors(check.error.issues));
    setErrors({});
    setSaving(true);
    try {
      const saved = await api<T>(record ? `/admin/${resource.name}/${record.id}` : `/admin/${resource.name}`, {
        method: record ? 'PATCH' : 'POST',
        json: check?.data ?? payload,
      });
      if (!record) {
        // Po utworzeniu formularz przechodzi do rekordu; z okna niezapisanych zmian pod wybrany adres, więc wartości
        // wracają do domyślnych, żeby strażnik nie pytał drugi raz.
        if (redirectAfterCreate) router.replace(`${basePath}/${saved.id}`);
        else setValues(defaults);
        return true;
      }
      await load(saved.id);
      setNotice(t('form.saved'));
      return true;
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === 'VALIDATION_ERROR' && Array.isArray(error.details)) {
        return invalid(issuesToErrors(error.details));
      } else if (error instanceof ApiRequestError && error.code === 'ALREADY_EXISTS') {
        const field = (error.details as { field?: string } | undefined)?.field ?? '';
        // Błąd z API trafia pod pole, gdy API podało `details.field`; inaczej zostaje sam baner.
        if (fields.some((f) => f.name === field)) return invalid({ [field]: t('error.ALREADY_EXISTS') });
        setFormError(errorMessage(error));
      } else if (error instanceof ApiRequestError && error.code === 'CONFLICT' && record) {
        setConflict(await api<T>(`/admin/${resource.name}/${record.id}`));
      } else {
        setFormError(errorMessage(error));
      }
      return false;
    } finally {
      setSaving(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void save(true);
  };

  const { dialog: unsavedDialog } = useUnsavedChanges({
    changes: unsaved,
    subject: record ? recordLabel(record) : undefined,
    onSave: () => save(false),
  });

  // Fokus na pierwszym polu z błędem w kolejności pól (WCAG 3.3.1, 2.4.3); podsumowanie czyta czytnik z fokusu.
  useEffect(() => {
    if (focusRequest === 0) return;
    const first = fields.find((f) => errors[f.name]);
    if (first) focusField(first.name);
    else summaryRef.current?.focus();
    // Tylko po nowym nieudanym zapisie, nie przy każdej zmianie błędów.
  }, [focusRequest]);

  const remove = async () => {
    setConfirmRemove(false);
    if (!record) return;
    try {
      await api<RemovalResult>(`/admin/${resource.name}/${record.id}?version=${record.version}`, { method: 'DELETE' });
      router.push(basePath);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  };

  if (loadError) {
    return (
      <div className="state card" role="alert">
        <div className="icon danger">
          <AlertIcon />
        </div>
        <h2>{loadError}</h2>
        <Link className="btn" href={basePath}>
          {t('form.backToList')}
        </Link>
      </div>
    );
  }
  if (id && !record)
    return (
      <div className="card" aria-busy="true">
        <span className="skeleton" style={{ width: '40%' }} />
      </div>
    );

  const set = (name: string, value: string | boolean) => setValues((v) => ({ ...v, [name]: value }));
  const diff =
    conflict && original
      ? fields.filter((f) => toValue((conflict as Record<string, unknown>)[f.name]) !== original[f.name])
      : [];

  return (
    <form onSubmit={submit} noValidate>
      <div className="page-head">
        <div>
          <nav className="crumbs" aria-label={t('form.backToList')}>
            <Link href={basePath}>{t.dynamic(`resource.${resource.name}.title`)}</Link>
            <span aria-hidden="true">/</span>
            <span>{record ? recordLabel(record) : t.dynamic(`resource.${resource.name}.newTitle`)}</span>
          </nav>
          {/* Bez uprawnienia do zapisu to podgląd rekordu, a nie edycja. */}
          <h1>{record && !canWrite ? recordLabel(record) : title(record)}</h1>
          {record && <div className="sub">{t('form.version', { version: record.version })}</div>}
        </div>
        <div className="actions">
          <Link className="btn" href={basePath}>
            {canWrite ? t('common.cancel') : t('form.backToList')}
          </Link>
          {canWrite && (
            <button
              type="submit"
              className="btn primary"
              disabled={saving || (record !== null && changed.length === 0)}
            >
              {record ? t('common.save') : t('common.create')}
            </button>
          )}
        </div>
      </div>

      {conflict && (
        <div className="banner" role="alert" style={{ marginTop: 16 }}>
          <AlertIcon />
          <div>
            <b>{t('form.conflictTitle')}</b>
            {t('form.conflictBody', { version: conflict.version })}
            {showDiff && (
              <ul>
                {diff.map((f) => (
                  <li key={f.name}>
                    {t('form.diffRow', {
                      field: fieldLabel(resource, f.name),
                      current: toValue((conflict as Record<string, unknown>)[f.name]) || t('common.none'),
                      mine: toValue(values[f.name]) || t('common.none'),
                    })}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setShowDiff((s) => !s)}>
              {showDiff ? t('form.hideDiff') : t('form.showDiff')}
            </button>
            <button type="button" className="btn" onClick={() => void load(conflict.id)}>
              {t('form.loadCurrent')}
            </button>
          </div>
        </div>
      )}
      <ErrorSummary
        ref={summaryRef}
        errors={fields
          .filter((f) => errors[f.name])
          .map((f) => ({ name: f.name, label: fieldLabel(resource, f.name), message: errors[f.name]! }))}
      />
      {formError && (
        <div className="banner danger" role="alert" style={{ marginTop: 16 }}>
          <AlertIcon />
          <span>{formError}</span>
        </div>
      )}
      {notice && (
        <div className="banner ok" role="status" style={{ marginTop: 16 }}>
          <span>{notice}</span>
        </div>
      )}

      <div className="form-grid" style={{ marginTop: 16 }}>
        <div className="card form-card">
          <h2>{t.dynamic(`resource.${resource.name}.section`)}</h2>
          {fields.map((spec) => {
            const inputId = `field-${spec.name}`;
            const error = errors[spec.name];
            const hint = spec.hint ? t.dynamic(`resource.${resource.name}.hints.${spec.name}`) : null;
            const describedBy =
              [error && `${inputId}-error`, hint && `${inputId}-hint`].filter(Boolean).join(' ') || undefined;
            const disabled = !canWrite || (spec.createOnly && record !== null);
            const common = { id: inputId, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy, disabled };
            return (
              <div key={spec.name} className={spec.wide || spec.kind === 'textarea' ? 'field wide' : 'field'}>
                <label
                  className="label"
                  htmlFor={
                    spec.kind === 'chips' || spec.kind === 'toggle' || spec.kind === 'media' ? undefined : inputId
                  }
                  id={`${inputId}-label`}
                >
                  {fieldLabel(resource, spec.name)}{' '}
                  {spec.optional && <span className="opt">{t('common.optional')}</span>}
                </label>
                {(spec.kind === 'text' || spec.kind === 'integer' || spec.kind === 'decimal') && (
                  <input
                    {...common}
                    className="input"
                    inputMode={spec.kind === 'text' ? undefined : spec.kind === 'integer' ? 'numeric' : 'decimal'}
                    value={String(values[spec.name] ?? '')}
                    onChange={(e) => set(spec.name, e.target.value)}
                  />
                )}
                {spec.kind === 'media' && (
                  <MediaFieldInput
                    id={inputId}
                    value={String(values[spec.name] ?? '')}
                    initial={
                      record && spec.mediaFrom
                        ? ((record as Record<string, unknown>)[spec.mediaFrom] as Parameters<
                            typeof MediaFieldInput
                          >[0]['initial'])
                        : null
                    }
                    title={fieldLabel(resource, spec.name)}
                    disabled={Boolean(disabled)}
                    onChange={(next) => set(spec.name, next)}
                  />
                )}
                {spec.kind === 'textarea' && (
                  <textarea
                    {...common}
                    className="input"
                    value={String(values[spec.name] ?? '')}
                    onChange={(e) => set(spec.name, e.target.value)}
                  />
                )}
                {spec.kind === 'select' && (
                  <select
                    {...common}
                    className="input"
                    value={String(values[spec.name] ?? '')}
                    onChange={(e) => set(spec.name, e.target.value)}
                  >
                    <option value="" disabled>
                      {t('common.none')}
                    </option>
                    {options(spec).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
                {spec.kind === 'chips' && (
                  <div
                    id={inputId}
                    className="seg"
                    role="radiogroup"
                    aria-labelledby={`${inputId}-label`}
                    aria-describedby={describedBy}
                    onKeyDown={radioGroupKeyDown}
                  >
                    {options(spec).map((o, index, all) => (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        className="chip"
                        aria-checked={values[spec.name] === o.value}
                        tabIndex={radioTabIndex(
                          values[spec.name] === o.value,
                          index,
                          all.some((a) => a.value === values[spec.name]),
                        )}
                        disabled={disabled}
                        onClick={() => set(spec.name, o.value)}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}
                {spec.kind === 'toggle' && (
                  <label className="switch">
                    <input
                      {...common}
                      type="checkbox"
                      checked={values[spec.name] === true}
                      onChange={(e) => set(spec.name, e.target.checked)}
                    />
                    {valueLabel(resource, spec.name, values[spec.name] === true)}
                  </label>
                )}
                {error && (
                  <span className="err" id={`${inputId}-error`}>
                    <AlertIcon size={13} />
                    {error}
                  </span>
                )}
                {hint && (
                  <span className="hint" id={`${inputId}-hint`}>
                    {hint}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {record && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {aside?.(record)}
            {history && (
              <HistoryCard
                path={`/admin/${resource.name}/${record.id}/history`}
                resourceName={resource.name}
                revision={record.version}
              />
            )}
            {canDelete && (
              <div className="card side-card">
                <h2>{t.dynamic(`resource.${resource.name}.removeTitle`)}</h2>
                <p>{t.dynamic(`resource.${resource.name}.removeBody`)}</p>
                <button type="button" className="btn danger" onClick={() => setConfirmRemove(true)}>
                  {t.dynamic(`resource.${resource.name}.removeAction`)}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmRemove}
        danger
        title={t.dynamic(`resource.${resource.name}.removeTitle`)}
        body={t.dynamic(`resource.${resource.name}.removeBody`)}
        action={t.dynamic(`resource.${resource.name}.removeAction`)}
        onConfirm={() => void remove()}
        onClose={() => setConfirmRemove(false)}
      />
      {unsavedDialog}
    </form>
  );
}

/**
 * Podsumowanie błędów nad formularzem (ICK U17): liczba pól i odnośniki w kolejności pól; odnośnik przenosi fokus do
 * pola. Bez `role="alert"`: komunikat czyta czytnik z fokusu na polu, a podwójne ogłoszenie przeszkadza.
 */
export function ErrorSummary({
  errors,
  ref,
}: {
  errors: ReadonlyArray<{ name: string; label: string; message: string }>;
  ref?: React.Ref<HTMLDivElement>;
}) {
  if (errors.length === 0) return null;
  return (
    <div ref={ref} className="error-summary" role="group" aria-labelledby="error-summary-title" tabIndex={-1}>
      <span className="ic" aria-hidden="true">
        <AlertIcon size={16} />
      </span>
      <div>
        <b id="error-summary-title">{t('form.errorSummary', { count: errors.length })}</b>
        <ul>
          {errors.map((error) => (
            <li key={error.name}>
              <a
                href={`#field-${error.name}`}
                onClick={(e) => {
                  e.preventDefault();
                  focusField(error.name);
                }}
              >
                {error.label}
              </a>
              : {lowerFirst(error.message)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
