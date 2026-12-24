import { useSyncExternalStore } from 'react'
import type { SourceInfo, Status } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { useTitle } from '../lib/hooks.ts'
import { Time } from '../ui/marks.tsx'
import { Page } from '../ui/shell.tsx'
import { StateIcon } from './marks.tsx'
import { External, Gate, License, RowsLoading, Table } from './parts.tsx'

const interval = (seconds: number) =>
  seconds < 120
    ? 'jede Minute'
    : seconds < 3600
      ? `alle ${Math.round(seconds / 60)} Min.`
      : seconds < 5400
        ? 'jede Stunde'
        : seconds < 86_400
          ? `alle ${Math.round(seconds / 3600)} Std.`
          : 'jeden Tag'

export function SourcesPage() {
  useTitle('Quellen')
  const { data, error, reload } = useData<SourceInfo[]>('/data/sources')
  return (
    <Page title="Quellen" description="Woher die Daten kommen, wie oft wir sie abrufen und ob gerade alles klappt.">
      <Gate data={data} error={error} reload={reload} loading={<RowsLoading rows={12} />}>
        {(sources) => (
          <Table
            head={
              <>
                <span className="flex-1 pl-8">{sources.length} Quellen</span>
                <span className="w-64">Lizenz</span>
                <span className="w-24">Abruf</span>
                <span className="w-24 text-right">Zuletzt</span>
              </>
            }
          >
            {sources.map((source) => (
              <li key={source.id} className="flex min-h-15 items-center gap-4 border-b">
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="-mx-2 flex min-h-15 min-w-0 flex-1 items-center gap-4 rounded-md px-2 py-2 hover:bg-hover"
                >
                  <StateIcon
                    named
                    state={!source.configured || source.updatedAt === null ? 'unknown' : source.error || source.stale ? 'notice' : 'ok'}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{source.name}</span>
                    <span className="block truncate text-xs text-dim">
                      {source.configured ? (source.error ? `${source.error}.` : source.what) : 'Auf diesem Server nicht eingerichtet.'}
                    </span>
                    <span className="block truncate text-xs text-faint md:hidden">{source.license}</span>
                  </span>
                </a>
                <span className="hidden w-64 truncate text-sm text-dim md:block" title={source.license}>
                  <License license={source.license} licenseUrl={source.licenseUrl} />
                </span>
                <span className="hidden w-24 text-sm text-dim md:block">{interval(source.intervalSeconds)}</span>
                <span className="shrink-0 text-right text-xs text-faint md:w-24">
                  {source.updatedAt ? <Time value={source.updatedAt} mode="relative" /> : 'Noch nie'}
                </span>
              </li>
            ))}
          </Table>
        )}
      </Gate>
      <div className="mt-10 max-w-[75ch] border-t pt-4 text-xs text-pretty text-faint">
        <p>
          Orte und Koordinaten: <External href="https://www.geonames.org">GeoNames</External>, CC BY 4.0. Umrisse der Bundesländer:{' '}
          <External href="https://www.naturalearthdata.com">Natural Earth</External>, gemeinfrei. Wettergebiete: © GeoBasis-DE / BKG (Daten
          modifiziert).
        </p>
        <p className="mt-2">
          Wir rechnen Werte um, fassen sie zusammen und ordnen sie ein. Fehler dabei gehen auf uns, nicht auf die Quellen.
        </p>
      </div>
    </Page>
  )
}

const never = () => () => undefined

export function PrivacyPage() {
  useTitle('Datenschutz')
  const host = useSyncExternalStore(never, () => location.host)
  const { data } = useData<Status>('/data/status')
  const { imprint = null, contact = null } = data?.operator ?? {}
  const sections: [string, string][] = [
    [
      'Kurz gesagt',
      'Keine Cookies, keine Werbung, keine Statistik, kein Konto. Dein Browser spricht nur mit unserem Server, alle anderen Quellen fragt der Server selbst ab.',
    ],
    [
      'Beim Aufruf der Seite',
      'Unser Server braucht deine IP-Adresse, um zu antworten. Für das Zugriffslimit merkt er sie sich höchstens drei Minuten im Arbeitsspeicher. Die Anwendung schreibt keine Protokolle über Besucher. Rechtsgrundlage ist Art. 6 Abs. 1 Buchst. f DSGVO, unser Interesse an einem sicheren Betrieb.',
    ],
    [
      'Tankstellen und Wetter in deiner Nähe',
      'Deinen Standort liest der Browser nur, wenn du auf „Standort“ drückst und zustimmst. Er wird auf etwa einen Kilometer gerundet und an unseren Server geschickt, der daraus die Postleitzahl bestimmt. An Tankerkönig und, für die Vorhersage, an Bright Sky geht nur die ungefähre Mitte dieses Ortes, ohne Bezug zu dir. Gespeichert wird davon nichts.',
    ],
    [
      'In deinem Browser',
      'Damit du nicht jedes Mal neu suchst, bleiben der letzte Ort, das Pollengebiet, die Ebenen der Karte und der Zustand der Seitenleiste im lokalen Speicher deines Browsers. Du kannst sie dort jederzeit löschen.',
    ],
    [
      'Deine Rechte',
      'Du kannst Auskunft, Berichtigung, Löschung und Einschränkung verlangen, der Verarbeitung widersprechen und dich bei einer Datenschutzbehörde beschweren.',
    ],
  ]
  return (
    <Page narrow title="Datenschutz" description={`Gilt für ${host}.`}>
      <div className="prose max-w-[65ch]">
        {sections.map(([title, text]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{text}</p>
          </section>
        ))}
        <h2>Verantwortlich</h2>
        <p>
          {imprint ? (
            <>
              Die vollständigen Angaben stehen im{' '}
              <a href={imprint} target="_blank" rel="noreferrer">
                Impressum
              </a>
              .
            </>
          ) : (
            'Verantwortlich ist, wer diese Seite betreibt.'
          )}
          {contact && (
            <>
              {' '}
              Schreib an <a href={`mailto:${contact}`}>{contact}</a>.
            </>
          )}
        </p>
      </div>
    </Page>
  )
}
