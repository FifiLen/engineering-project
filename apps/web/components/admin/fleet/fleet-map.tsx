'use client';

/**
 * Mapa floty na żywo (makieta admin-mapa): stan początkowy z `GET /admin/fleet/map`, zmiany przez
 * Socket.IO w pokoju `fleet` (ADR 0012), mapa MapLibre z kafelkami OpenFreeMap (ADR 0017).
 */
import {
  COMMAND_ACK_TIMEOUT_MS,
  scootersResource,
  type ClientToServerEvents,
  type CommandView,
  type FleetMapScooter,
  type FleetStatus,
  type PanelCommand,
  type RentalAdminDetails,
  type ScooterDetails,
  type ServerToClientEvents,
} from '@hulajnogi/shared';
import type { FeatureCollection } from 'geojson';
import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { api, API_URL, ApiRequestError, errorMessage, getAccessToken } from '../../../lib/api';
import { followServerDisconnects } from '../../../lib/realtime';
import { useSession } from '../../../lib/session';
import { formatKm, formatRelative, formatTime, t } from '../../../lib/i18n';
import { ConfirmDialog } from '../confirm-dialog';
import { BellIcon, CloseIcon, DocumentIcon, InfoIcon, LockIcon, StopIcon, WrenchIcon } from '../icons';
import { valueLabel } from '../labels';
import {
  addZoneLayers,
  boundsOf,
  MAP_STYLE,
  MAP_WORKER_URL,
  serviceAreaBounds,
  type ZoneCollection,
} from '../map-layers';
import { RemoteEndDialog } from '../rentals/remote-end-dialog';
import { Battery, RentalLink, scooterNumber, STATUS_COLOR, StatusPill } from './fleet-format';

const QUICK: FleetStatus[] = ['AVAILABLE', 'IN_USE', 'LOW_BATTERY', 'MAINTENANCE', 'OFFLINE'];
const LEGEND: FleetStatus[] = ['AVAILABLE', 'IN_USE', 'LOW_BATTERY', 'MAINTENANCE', 'OFFLINE'];
const DETAILS_REFRESH_MS = 5000;
/**
 * Przycisk komendy jest zajęty do wyniku z pokoju `fleet` (potwierdzenie, odrzucenie albo brak odpowiedzi po limicie);
 * zapas na wypadek zgubionego zdarzenia Socket.IO (ICK U4, U19).
 */
const COMMAND_WAIT_MS = COMMAND_ACK_TIMEOUT_MS + 5000;
const STATUS_COLOR_EXPRESSION = [
  'match',
  ['get', 'status'],
  ...Object.entries(STATUS_COLOR).flat(),
  '#16181D',
] as unknown as ExpressionSpecification;

function toGeoJson(scooters: FleetMapScooter[], selected: string | null): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: scooters
      .filter((s) => s.lat !== null && s.lon !== null)
      .map((s) => ({
        type: 'Feature',
        id: s.number,
        geometry: { type: 'Point', coordinates: [s.lon!, s.lat!] },
        properties: { id: s.id, status: s.fleetStatus, selected: s.id === selected },
      })),
  };
}

/**
 * Pierwszy widok: zasięg floty, a gdy hulajnogi nie mają jeszcze pozycji, obszar działania. Mapa nie ma
 * wpisanych na sztywno współrzędnych miasta.
 */
function bounds(zones: ZoneCollection, scooters: FleetMapScooter[]): [[number, number], [number, number]] {
  const located = scooters
    .filter((s) => s.lat !== null && s.lon !== null)
    .map((s): [number, number] => [s.lon!, s.lat!]);
  if (located.length >= 2) return boundsOf(located);
  return serviceAreaBounds(zones) ?? boundsOf(located.length ? located : [[0, 0]]);
}

export function FleetMap() {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const [scooters, setScooters] = useState<Map<string, FleetMapScooter>>(new Map());
  const [zones, setZones] = useState<ZoneCollection | null>(null);
  const [filter, setFilter] = useState<FleetStatus | null>(null);
  // `?hulajnoga=<id>` z innych ekranów (np. „Pokaż na mapie floty” w szczegółach przejazdu) otwiera kartę hulajnogi.
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('hulajnoga'),
  );
  const [zonesVisible, setZonesVisible] = useState(true);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCommand, setLastCommand] = useState<CommandView | null>(null);

  // Stan początkowy i aktualizacje na żywo; po ponownym połączeniu stan źródłowy pobieramy od nowa.
  useEffect(() => {
    const loadSnapshot = () =>
      api<FleetMapScooter[]>('/admin/fleet/map')
        .then((list) => setScooters(new Map(list.map((s) => [s.id, s]))))
        .catch((e: unknown) => setError(errorMessage(e)));
    const loadZones = () =>
      api<ZoneCollection>('/zones')
        .then(setZones)
        .catch((e: unknown) => setError(errorMessage(e)));
    void loadZones();
    // Token dostępowy przy każdym połączeniu (także ponownym); serwer rozłącza klienta bez tokenu (ADR 0035).
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(API_URL, {
      transports: ['websocket'],
      auth: (cb) => cb({ token: getAccessToken() }),
    });
    socket.on('connect', () => {
      void loadSnapshot();
      socket.emit('fleet.subscribe', (ack) => {
        setLive(ack.ok);
        if (!ack.ok) setError(t.dynamic(`error.${ack.code}`));
      });
    });
    // Wygasły token: odświeżenie i ponowne połączenie; koniec sesji: logowanie z komunikatem (ADR 0080).
    followServerDisconnects(socket, () => setLive(false));
    socket.on('fleet.updates', (updates) =>
      setScooters((current) => {
        const next = new Map(current);
        for (const u of updates) {
          const previous = next.get(u.id);
          // Zdarzenie zmiany łączności nie niesie prędkości ani blokady; zostają ostatnie znane wartości.
          next.set(
            u.id,
            previous
              ? { ...previous, ...u, speedKmh: u.speedKmh ?? previous.speedKmh, locked: u.locked ?? previous.locked }
              : u,
          );
        }
        return next;
      }),
    );
    socket.on('fleet.command', setLastCommand);
    // Zmiana stref w edytorze (ADR 0047): warstwa stref od razu u wszystkich operatorów.
    socket.on('zones.changed', () => void loadZones());
    void loadSnapshot();
    return () => {
      socket.disconnect();
    };
  }, []);

  // Pierwszy widok liczymy raz, gdy są strefy i flota; mapa powstaje od razu we właściwym miejscu.
  const [initialBounds, setInitialBounds] = useState<[[number, number], [number, number]] | null>(null);
  useEffect(() => {
    if (!initialBounds && zones && scooters.size) setInitialBounds(bounds(zones, [...scooters.values()]));
  }, [initialBounds, zones, scooters]);

  // Mapa MapLibre ładowana dynamicznie (tylko w przeglądarce).
  useEffect(() => {
    if (!initialBounds) return;
    let disposed = false;
    void import('maplibre-gl').then(({ Map: MapLibre, NavigationControl, setWorkerUrl }) => {
      if (disposed || !container.current) return;
      setWorkerUrl(MAP_WORKER_URL);
      const map = new MapLibre({
        container: container.current,
        style: MAP_STYLE,
        bounds: initialBounds,
        fitBoundsOptions: { padding: { top: 120, bottom: 90, left: 60, right: 440 }, maxZoom: 16 },
        attributionControl: { compact: true },
      });
      map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
      // Warstwy po wczytaniu stylu, bez czekania na pełny render kafelków.
      map.once('style.load', () => {
        addZoneLayers(map);
        map.addSource('scooters', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        map.addLayer({
          id: 'scooters-halo',
          type: 'circle',
          source: 'scooters',
          filter: ['==', ['get', 'selected'], true],
          paint: { 'circle-radius': 16, 'circle-color': STATUS_COLOR_EXPRESSION, 'circle-opacity': 0.18 },
        });
        map.addLayer({
          id: 'scooters',
          type: 'circle',
          source: 'scooters',
          paint: {
            'circle-radius': ['case', ['==', ['get', 'selected'], true], 8, 5.5],
            'circle-color': STATUS_COLOR_EXPRESSION,
            'circle-stroke-color': '#FFFFFF',
            'circle-stroke-width': 2,
          },
        });
        map.on('click', 'scooters', (e) =>
          setSelectedId((e.features?.[0]?.properties?.id as string | undefined) ?? null),
        );
        map.on('mouseenter', 'scooters', () => (map.getCanvas().style.cursor = 'pointer'));
        map.on('mouseleave', 'scooters', () => (map.getCanvas().style.cursor = ''));
        mapRef.current = map;
        setReady(true);
      });
    });
    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [initialBounds]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !zones) return;
    (map.getSource('zones') as GeoJSONSource).setData(zones);
  }, [ready, zones]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const id of ['zones-fill', 'zones-line'])
      map.setLayoutProperty(id, 'visibility', zonesVisible ? 'visible' : 'none');
  }, [ready, zonesVisible]);

  const all = useMemo(() => [...scooters.values()], [scooters]);
  const visible = useMemo(() => (filter ? all.filter((s) => s.fleetStatus === filter) : all), [all, filter]);
  useEffect(() => {
    if (ready)
      (mapRef.current?.getSource('scooters') as GeoJSONSource | undefined)?.setData(toGeoJson(visible, selectedId));
  }, [ready, visible, selectedId]);

  const counts = useMemo(() => {
    const c: Partial<Record<FleetStatus, number>> = {};
    for (const s of all) c[s.fleetStatus] = (c[s.fleetStatus] ?? 0) + 1;
    return c;
  }, [all]);

  const selected = selectedId ? (scooters.get(selectedId) ?? null) : null;

  return (
    <div className="map-page">
      <div ref={container} className="map-canvas" role="region" aria-label={t('map.title')} />
      <div className="map-top">
        <div className="map-title">
          {t('map.title')}
          <span className={live ? 'live-dot' : 'live-dot off'} title={live ? t('map.live') : t('map.reconnecting')} />
          <span className="visually-hidden">{live ? t('map.live') : t('map.reconnecting')}</span>
        </div>
        <button type="button" className="chip" aria-pressed={filter === null} onClick={() => setFilter(null)}>
          {t('common.all')}
          <span className="n num">{all.length}</span>
        </button>
        {QUICK.map((status) => (
          <button
            key={status}
            type="button"
            className="chip"
            aria-pressed={filter === status}
            onClick={() => setFilter(filter === status ? null : status)}
          >
            {t.dynamic(`fleetStatusPlural.${status}`)}
            <span className="n num">{counts[status] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="legend" aria-label={t('map.legend')}>
        {LEGEND.map((status) => (
          <span key={status}>
            <i className="dot" style={{ background: STATUS_COLOR[status] }} />
            {t.dynamic(`fleetStatus.${status}`)}
          </span>
        ))}
        <span className="sep" />
        <label className="switch">
          <input type="checkbox" checked={zonesVisible} onChange={(e) => setZonesVisible(e.target.checked)} />
          {t('map.zones')}
        </label>
      </div>

      {error && (
        <div className="banner danger map-error" role="alert">
          {t('map.loadError')}
          {': '}
          {error}
        </div>
      )}

      {selected && (
        <ScooterPanel
          key={selected.id}
          scooter={selected}
          lastCommand={lastCommand}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}

/** Karta hulajnogi na mapie: dane na żywo, szczegóły z API, komendy i ostatnie komunikaty. */
function ScooterPanel({
  scooter,
  lastCommand,
  onClose,
}: {
  scooter: FleetMapScooter;
  lastCommand: CommandView | null;
  onClose: () => void;
}) {
  const { can } = useSession();
  const [details, setDetails] = useState<ScooterDetails | null>(null);
  const [commands, setCommands] = useState<CommandView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState<{ type: PanelCommand; id: string | null } | null>(null);
  const [confirmLock, setConfirmLock] = useState(false);
  const [remoteEnd, setRemoteEnd] = useState<RentalAdminDetails | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fetchedAt = useRef(0);

  const refresh = () => {
    fetchedAt.current = Date.now();
    api<ScooterDetails>(`/admin/scooters/${scooter.id}`)
      .then(setDetails)
      .catch((e: unknown) => setError(errorMessage(e)));
  };

  useEffect(() => {
    refresh();
    api<CommandView[]>(`/admin/scooters/${scooter.id}/commands`)
      .then(setCommands)
      .catch(() => setCommands([]));
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
    // Karta jest tworzona osobno dla każdej hulajnogi (klucz), więc wczytujemy ją raz.
  }, []);

  // Przebieg i strefa zmieniają się z telemetrią; szczegóły odświeżamy nie częściej niż co 5 s.
  useEffect(() => {
    if (Date.now() - fetchedAt.current > DETAILS_REFRESH_MS) refresh();
  }, [scooter.lastSeenAt, scooter.fleetStatus]);

  useEffect(() => {
    if (lastCommand?.scooterId !== scooter.id) return;
    setCommands((list) => [lastCommand, ...list.filter((c) => c.id !== lastCommand.id)].slice(0, 10));
  }, [lastCommand, scooter.id]);

  // Wynik komendy w toku przychodzi z pokoju `fleet` (lista `commands`); do tego czasu przycisk jest zajęty.
  useEffect(() => {
    if (!pending?.id) return;
    const result = commands.find((c) => c.id === pending.id);
    if (!result || result.status === 'SENT') return;
    setPending(null);
    if (result.status === 'TIMEOUT') setNotice(t('map.commandTimeout'));
    if (result.status === 'REJECTED') setNotice(t('map.commandRejected'));
  }, [commands, pending]);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setPending(null), COMMAND_WAIT_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  const send = (type: PanelCommand) => {
    if (pending) return;
    setError(null);
    setNotice(null);
    setPending({ type, id: null });
    api<CommandView>(`/admin/scooters/${scooter.id}/commands`, { method: 'POST', json: { type } })
      .then((command) => {
        setCommands((list) => [command, ...list.filter((c) => c.id !== command.id)].slice(0, 10));
        setPending(command.status === 'SENT' ? { type, id: command.id } : null);
      })
      .catch((e: unknown) => {
        setPending(null);
        setError(errorMessage(e));
        // Przejazd mógł się zacząć po otwarciu okna blokady: karta pokaże wtedy powód i zdalne zakończenie.
        if (e instanceof ApiRequestError && e.code === 'SCOOTER_HAS_OPEN_RENTAL') refresh();
      });
  };

  const openRemoteEnd = () => {
    if (!details?.rentalId) return;
    setError(null);
    api<RentalAdminDetails>(`/admin/rentals/${details.rentalId}`)
      .then(setRemoteEnd)
      .catch((e: unknown) => setError(errorMessage(e)));
  };

  const setStatus = (status: 'MAINTENANCE' | 'AVAILABLE') => {
    if (!details) return;
    setError(null);
    api<ScooterDetails>(`/admin/scooters/${scooter.id}`, {
      method: 'PATCH',
      json: { version: details.version, status },
    })
      .then(setDetails)
      .catch((e: unknown) => setError(errorMessage(e)));
  };

  const zone = details?.parkingZoneCode
    ? t('resource.scooters.zoneLabel', { code: details.parkingZoneCode, name: details.parkingZoneName ?? '' })
    : details?.status === 'IN_USE'
      ? t('resource.scooters.inTransit')
      : t('map.outsideZone');
  // Blokada z panelu przy otwartym przejeździe albo rezerwacji jest odrzucana w core (ICK U4).
  const lockBlocked = details?.rentalId ? (details.status === 'RESERVED' ? 'reserved' : 'ride') : null;
  const canEnd = lockBlocked === 'ride' && can('rentals.manage');
  const busyLabel = (type: PanelCommand) => (pending?.type === type ? t('map.sending') : t.dynamic(`command.${type}`));
  const range = details?.rangeKm ?? null;

  return (
    <aside className="scooter-panel" aria-label={scooterNumber(scooter.number)}>
      <div className="head">
        <div>
          <h2>{scooterNumber(scooter.number)}</h2>
          <StatusPill status={scooter.fleetStatus} />
        </div>
        <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>

      <div className="stats">
        <div>
          <div className="value">
            <Battery pct={scooter.batteryPct} low={scooter.fleetStatus === 'LOW_BATTERY'} bar={false} />
          </div>
          <div className="caption">{t('map.battery')}</div>
        </div>
        <div>
          <div className="value num">{range === null ? t('common.none') : t('common.km', { value: range })}</div>
          <div className="caption">{t('map.range')}</div>
        </div>
        <div>
          <div className="value">
            {details ? valueLabel(scootersResource, 'variant', details.variant) : t('common.none')}
          </div>
          <div className="caption">{t('map.variant')}</div>
        </div>
      </div>

      <dl style={{ margin: 0 }}>
        <div className="kv">
          <dt>{t('map.lastSignal')}</dt>
          <dd className="num">{formatRelative(scooter.lastSeenAt, now)}</dd>
        </div>
        <div className="kv">
          <dt>{t('map.zone')}</dt>
          <dd>{zone}</dd>
        </div>
        <div className="kv">
          <dt>{t('map.currentRental')}</dt>
          <dd className="num">
            <RentalLink id={details?.rentalId ?? null} number={details?.rentalNumber ?? null} />
          </dd>
        </div>
        <div className="kv">
          <dt>{t('map.odometer')}</dt>
          <dd className="num">{details ? formatKm(details.odometerM) : t('common.none')}</dd>
        </div>
        <div className="kv">
          <dt>{t('map.firmware')}</dt>
          <dd>{details?.firmware ?? t('common.none')}</dd>
        </div>
      </dl>

      {error && (
        <div className="banner danger" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="banner warn" role="status">
          {notice}
        </div>
      )}

      <div className="panel-actions">
        {can('scooters.command') && (
          <>
            <button
              type="button"
              className="btn block"
              aria-disabled={lockBlocked || pending ? 'true' : undefined}
              aria-busy={pending?.type === 'LOCK' ? 'true' : undefined}
              aria-describedby={lockBlocked ? 'lock-blocked' : undefined}
              onClick={() => {
                if (!lockBlocked && !pending) setConfirmLock(true);
              }}
            >
              <LockIcon />
              {busyLabel('LOCK')}
            </button>
            <button
              type="button"
              className="btn block"
              aria-disabled={pending ? 'true' : undefined}
              aria-busy={pending?.type === 'RING' ? 'true' : undefined}
              onClick={() => send('RING')}
            >
              <BellIcon />
              {busyLabel('RING')}
            </button>
            {lockBlocked && (
              <div className="lock-blocked">
                <p id="lock-blocked">
                  <InfoIcon size={16} />
                  <span>
                    {t(lockBlocked === 'reserved' ? 'map.lockBlocked.reserved' : 'map.lockBlocked.ride')}
                    {lockBlocked === 'ride' && !canEnd && ` ${t('map.lockBlocked.askDispatcher')}`}
                  </span>
                </p>
                {canEnd && (
                  <button type="button" className="btn danger" onClick={openRemoteEnd}>
                    <StopIcon size={15} />
                    {t('map.remoteEnd')}
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {!can('scooters.write') ? null : details?.status === 'MAINTENANCE' ? (
          <button type="button" className="btn dark block" onClick={() => setStatus('AVAILABLE')}>
            <WrenchIcon />
            {t('map.backToFleet')}
          </button>
        ) : (
          <button
            type="button"
            className="btn dark block"
            disabled={!details || details.status !== 'AVAILABLE'}
            onClick={() => setStatus('MAINTENANCE')}
          >
            <WrenchIcon />
            {t('map.toService')}
          </button>
        )}
        <Link className="btn primary block" href={`/admin/flota/${scooter.id}`}>
          {t('map.details')}
        </Link>
      </div>

      <div className="messages">
        <h3>{t('map.recent')}</h3>
        <ul aria-live="polite">
          {scooter.lastSeenAt && (
            <li>
              <span className="num">
                {formatTime(scooter.lastSeenAt)} {t('map.telemetryLine')}
              </span>
              <span className="num">
                {t('map.telemetryValue', { battery: scooter.batteryPct ?? 0, speed: scooter.speedKmh ?? 0 })}
              </span>
            </li>
          )}
          {commands.map((c) => (
            <li key={c.id}>
              <span className="num">
                {formatTime(c.sentAt)} {t.dynamic(`command.${c.type}`).toLowerCase()}
              </span>
              <span className="num">
                {c.status === 'ACKED' && c.ackedAt
                  ? t('command.ackedIn', {
                      ms: Math.max(0, new Date(c.ackedAt).getTime() - new Date(c.sentAt).getTime()),
                    })
                  : t.dynamic(`command.status.${c.status}`)}
              </span>
            </li>
          ))}
          {!scooter.lastSeenAt && commands.length === 0 && <li>{t('map.noMessages')}</li>}
        </ul>
      </div>

      <ConfirmDialog
        open={confirmLock}
        title={t('map.lockConfirm.title', { scooter: scooterNumber(scooter.number) })}
        body={details?.parkingZoneCode ? t('map.lockConfirm.body', { zone }) : t('map.lockConfirm.bodyOutside')}
        action={t('command.LOCK')}
        onConfirm={() => {
          setConfirmLock(false);
          send('LOCK');
        }}
        onClose={() => setConfirmLock(false)}
      >
        <div className="end-conseq">
          <span className="label">{t('map.lockConfirm.consequences')}</span>
          <div>
            <span className="ci">
              <LockIcon size={15} />
            </span>
            <span>
              {t('map.lockConfirm.command', {
                scooter: scooterNumber(scooter.number),
                seconds: COMMAND_ACK_TIMEOUT_MS / 1000,
              })}
            </span>
          </div>
          <div>
            <span className="ci">
              <InfoIcon size={15} />
            </span>
            <span>{t('map.lockConfirm.status')}</span>
          </div>
          <div>
            <span className="ci">
              <DocumentIcon size={15} />
            </span>
            <span>{t('map.lockConfirm.audit')}</span>
          </div>
        </div>
      </ConfirmDialog>
      {remoteEnd && (
        <RemoteEndDialog
          rental={remoteEnd}
          onClose={() => setRemoteEnd(null)}
          onEnded={() => {
            setRemoteEnd(null);
            refresh();
          }}
        />
      )}
    </aside>
  );
}
