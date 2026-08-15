"use client";

import { useMemo, useState } from "react";

type Cycle = {
  id: string;
  start: string;
  observed: boolean;
  sequence: number;
};

type AppState = {
  cycleLength: number;
  periodLength: number;
  showOvulation: boolean;
  cycles: Cycle[];
};

type ViewMode = "year" | "month";

const MONTHS = [
  "Leden", "Únor", "Březen", "Duben", "Květen", "Červen",
  "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec",
];
const WEEKDAYS = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];
const TODAY = new Date();

function dateKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function addDays(value: string | Date, amount: number) {
  const date = typeof value === "string" ? parseDate(value) : new Date(value);
  date.setDate(date.getDate() + amount);
  return date;
}

function diffDays(a: string | Date, b: string | Date) {
  const first = typeof a === "string" ? parseDate(a) : a;
  const second = typeof b === "string" ? parseDate(b) : b;
  return Math.round((second.getTime() - first.getTime()) / 86400000);
}

function formatDate(value: string, includeYear = false) {
  return new Intl.DateTimeFormat("cs-CZ", {
    day: "numeric",
    month: "long",
    ...(includeYear ? { year: "numeric" } : {}),
  }).format(parseDate(value));
}

function formatRange(startKey: string, endKey: string) {
  const start = parseDate(startKey);
  const end = parseDate(endKey);
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (sameMonth) {
    const startDay = new Intl.DateTimeFormat("cs-CZ", { day: "numeric" }).format(start);
    return `${startDay}.–${formatDate(endKey)}`;
  }
  return `${formatDate(startKey)} – ${formatDate(endKey)}`;
}

// Fertile window: the days an egg and sperm can realistically meet, not a
// single instant. Sperm survive up to ~5 days and the egg ~1 day, so we
// mark the 5 days before the estimated ovulation day plus the day itself.
const FERTILE_WINDOW_DAYS = 5;

function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1, 12)),
  ];
}

function cycleForDay(state: AppState, day: Date) {
  const key = dateKey(day);
  for (const cycle of state.cycles) {
    const periodEnd = dateKey(addDays(cycle.start, state.periodLength - 1));
    if (key >= cycle.start && key <= periodEnd) return { cycle, kind: "period" as const, peak: false };
    if (state.showOvulation) {
      const peak = dateKey(addDays(cycle.start, state.cycleLength - 14));
      const fertileStart = dateKey(addDays(peak, -FERTILE_WINDOW_DAYS));
      if (key >= fertileStart && key <= peak) {
        return { cycle, kind: "ovulation" as const, peak: key === peak };
      }
    }
  }
  return null;
}

function createFallbackState(): AppState {
  const cycles: Cycle[] = [];
  let cursor = new Date(TODAY.getFullYear() - 1, TODAY.getMonth(), TODAY.getDate(), 12);
  cursor.setDate(cursor.getDate() - 2);
  for (let i = 0; i < 28; i += 1) {
    cycles.push({
      id: `cycle-${i + 1}`,
      start: dateKey(cursor),
      observed: cursor <= TODAY,
      sequence: 0,
    });
    cursor = addDays(cursor, 29);
  }
  return { cycleLength: 29, periodLength: 5, showOvulation: true, cycles };
}

function loadLocalState(): AppState {
  try {
    const stored = window.localStorage.getItem("luna-calendar-state");
    if (stored) return JSON.parse(stored) as AppState;
  } catch {
    // Use a fresh calendar if browser storage is unavailable or malformed.
  }
  return createFallbackState();
}

function CalendarMonth({
  year,
  month,
  state,
  large = false,
  onSelect,
}: {
  year: number;
  month: number;
  state: AppState;
  large?: boolean;
  onSelect: (day: Date) => void;
}) {
  const cells = monthGrid(year, month);
  return (
    <section className={`month-card ${large ? "month-card-large" : ""}`} aria-label={`${MONTHS[month]} ${year}`}>
      {!large && <h3>{MONTHS[month]}</h3>}
      <div className="weekday-row" aria-hidden="true">
        {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="days-grid">
        {cells.map((day, index) => {
          if (!day) return <span className="day empty" key={`empty-${index}`} />;
          const event = cycleForDay(state, day);
          const today = dateKey(day) === dateKey(TODAY);
          const ovulationLabel = event?.peak ? "vrchol ovulace" : "plodný den";
          return (
            <button
              className={`day ${event ? `day-${event.kind}` : ""} ${today ? "today" : ""}`}
              key={dateKey(day)}
              onClick={() => onSelect(day)}
              title={event?.kind === "period" ? "Menstruace" : event?.kind === "ovulation" ? (event.peak ? "Vrchol ovulace (odhad)" : "Plodný den (odhad)") : "Zapsat začátek menstruace"}
              aria-label={`${day.getDate()}. ${MONTHS[month]}${event ? `, ${event.kind === "period" ? "menstruace" : ovulationLabel}` : ""}`}
            >
              <span>{day.getDate()}</span>
              {event?.peak && <i aria-hidden="true">✦</i>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function Home() {
  const [data, setData] = useState<AppState>(loadLocalState);
  const [view, setView] = useState<ViewMode>("year");
  const [year, setYear] = useState(TODAY.getFullYear());
  const [month, setMonth] = useState(TODAY.getMonth());
  const [editorOpen, setEditorOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editDate, setEditDate] = useState(dateKey(TODAY));
  const [editingCycleId, setEditingCycleId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const saveState = (next: AppState) => {
    setData(next);
    setSaved(false);
    try {
      window.localStorage.setItem("luna-calendar-state", JSON.stringify(next));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch {
      setSaved(false);
    }
  };

  const selectedCycle = useMemo(() => {
    if (!data) return null;
    if (editingCycleId) return data.cycles.find((cycle) => cycle.id === editingCycleId) ?? null;
    return data.cycles.reduce<Cycle | null>((closest, cycle) => {
      const distance = Math.abs(diffDays(cycle.start, editDate));
      return !closest || distance < Math.abs(diffDays(closest.start, editDate)) ? cycle : closest;
    }, null);
  }, [data, editDate, editingCycleId]);

  const nextCycle = useMemo(() => {
    if (!data) return null;
    return data.cycles.find((cycle) => parseDate(cycle.start) >= new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate(), 0)) ?? data.cycles.at(-1) ?? null;
  }, [data]);

  const lastCycle = useMemo(() => {
    if (!data) return null;
    return [...data.cycles].reverse().find((cycle) => parseDate(cycle.start) <= TODAY) ?? data.cycles[0];
  }, [data]);

  const cycleDay = lastCycle ? Math.max(1, diffDays(lastCycle.start, TODAY) + 1) : 1;
  const moonPhase = Math.min(1, cycleDay / data.cycleLength);
  const nextIn = nextCycle ? Math.max(0, diffDays(TODAY, nextCycle.start)) : 0;

  const openEditor = (date?: Date, cycleId?: string) => {
    const nextDate = date ? dateKey(date) : nextCycle?.start ?? dateKey(TODAY);
    setEditDate(nextDate);
    setEditingCycleId(cycleId ?? null);
    setEditorOpen(true);
  };

  const updateCycle = () => {
    if (!data || !selectedCycle) return;
    const index = data.cycles.findIndex((cycle) => cycle.id === selectedCycle.id);
    const cycles = data.cycles.map((cycle, current) => {
      if (current < index) return cycle;
      const start = current === index
        ? editDate
        : dateKey(addDays(editDate, data.cycleLength * (current - index)));
      return {
        ...cycle,
        start,
        observed: current === index ? parseDate(start) <= TODAY : false,
        sequence: cycle.sequence + 1,
      };
    });
    saveState({ ...data, cycles });
    setEditorOpen(false);
  };

  const updateSettings = (patch: Partial<AppState>) => {
    if (!data) return;
    const next = { ...data, ...patch };
    if (patch.cycleLength) {
      const anchorIndex = Math.max(0, data.cycles.findLastIndex((cycle) => cycle.observed));
      const anchor = data.cycles[anchorIndex];
      next.cycles = data.cycles.map((cycle, index) => index <= anchorIndex ? cycle : {
        ...cycle,
        start: dateKey(addDays(anchor.start, patch.cycleLength! * (index - anchorIndex))),
        sequence: cycle.sequence + 1,
      });
    }
    saveState(next);
  };

  const downloadCalendar = () => {
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    const compact = (value: string) => value.replaceAll("-", "");
    const escape = (value: string) => value.replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,");
    const events: string[] = [];

    for (const cycle of data.cycles) {
      events.push([
        "BEGIN:VEVENT",
        `UID:period-${escape(cycle.id)}@luna-calendar`,
        `SEQUENCE:${cycle.sequence}`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${compact(cycle.start)}`,
        `DTEND;VALUE=DATE:${compact(dateKey(addDays(cycle.start, data.periodLength)))}`,
        `SUMMARY:${cycle.observed ? "Menstruace" : "Odhad menstruace"}`,
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      ].join("\r\n"));
      if (data.showOvulation) {
        const peak = dateKey(addDays(cycle.start, data.cycleLength - 14));
        const fertileStart = dateKey(addDays(peak, -FERTILE_WINDOW_DAYS));
        events.push([
          "BEGIN:VEVENT",
          `UID:ovulation-${escape(cycle.id)}@luna-calendar`,
          `SEQUENCE:${cycle.sequence}`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${compact(fertileStart)}`,
          `DTEND;VALUE=DATE:${compact(dateKey(addDays(peak, 1)))}`,
          "SUMMARY:Plodné dny (odhad ovulace)",
          `DESCRIPTION:Vrchol ovulace přibližně ${escape(formatDate(peak, true))}.`,
          "TRANSP:TRANSPARENT",
          "STATUS:TENTATIVE",
          "END:VEVENT",
        ].join("\r\n"));
      }
    }
    const content = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Luna//Menstruacni kalendar//CS", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Luna – cyklus", ...events, "END:VCALENDAR", ""].join("\r\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "luna-menstruacni-kalendar.ics";
    link.click();
    URL.revokeObjectURL(url);
  };

  const movePeriod = (direction: number) => {
    if (view === "year") setYear((value) => value + direction);
    else {
      const date = new Date(year, month + direction, 1);
      setYear(date.getFullYear());
      setMonth(date.getMonth());
    }
  };

  const history = data.cycles.filter((cycle) => parseDate(cycle.start) <= TODAY).slice(-5).reverse();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">L</span><span>Luna</span></div>
        <nav aria-label="Hlavní navigace">
          <button className="active"><span>▦</span> Kalendář</button>
          <button onClick={() => document.getElementById("history")?.scrollIntoView({ behavior: "smooth" })}><span>↺</span> Historie</button>
          <button onClick={() => setSettingsOpen(true)}><span>⚙</span> Nastavení</button>
        </nav>
        <div className="sidebar-card">
          <span className="moon-icon">☾</span>
          <p><strong>Tvůj cyklus,</strong><br />tvůj rytmus.</p>
          <small>Soukromě a s respektem.</small>
        </div>
        <p className="privacy-note">● Data zůstávají v tomto zařízení</p>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">PŘEHLED CYKLU</p>
            <h1>Hezký den <span aria-hidden="true">✦</span></h1>
          </div>
          <div className="top-actions">
            {saved && <span className="saved-toast">Uloženo</span>}
            <button className="icon-button" onClick={() => setSettingsOpen(true)} aria-label="Otevřít nastavení">⚙</button>
            <button className="avatar" aria-label="Osobní profil">L</button>
          </div>
        </header>

        <section className="summary-grid">
          <article className="cycle-hero">
            <div className="moon-stage">
              <div className="moon-ring" style={{ "--phase": moonPhase } as React.CSSProperties}>
                <div className="moon-lit" />
              </div>
              <div className="moon-caption"><strong>{cycleDay}</strong><span>DEN CYKLU</span></div>
            </div>
            <div className="cycle-copy">
              <span className="status-pill">Luteální fáze</span>
              <h2>Naslouchej svému tělu</h2>
              <p>Další menstruace přibližně za <strong>{nextIn} {nextIn === 1 ? "den" : nextIn < 5 ? "dny" : "dní"}</strong>.</p>
              <button className="primary-button" onClick={() => openEditor()}>+ Zapsat začátek menstruace</button>
            </div>
          </article>

          <article className="stat-card">
            <span className="stat-icon drop">●</span>
            <div><small>POSLEDNÍ MENSTRUACE</small><strong>{lastCycle ? formatDate(lastCycle.start) : "—"}</strong><p>{lastCycle ? `${diffDays(lastCycle.start, TODAY) + 1}. den cyklu` : ""}</p></div>
          </article>
          <article className="stat-card">
            <span className="stat-icon calendar-icon">□</span>
            <div><small>DALŠÍ ODHAD</small><strong>{nextCycle ? formatDate(nextCycle.start) : "—"}</strong><p>na {data.periodLength} dní</p></div>
          </article>
          <article className="stat-card">
            <span className="stat-icon sparkle">✦</span>
            <div>
              <small>PLODNÉ DNY</small>
              <strong>{nextCycle ? formatRange(dateKey(addDays(nextCycle.start, data.cycleLength - 14 - FERTILE_WINDOW_DAYS)), dateKey(addDays(nextCycle.start, data.cycleLength - 14))) : "—"}</strong>
              <p>{nextCycle ? `vrchol ${formatDate(dateKey(addDays(nextCycle.start, data.cycleLength - 14)))}` : "plodné období"}</p>
            </div>
          </article>
        </section>

        <section className="calendar-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">TVŮJ ROK V ROVNOVÁZE</p>
              <h2>{view === "year" ? year : `${MONTHS[month]} ${year}`}</h2>
            </div>
            <div className="calendar-controls">
              <div className="view-switch" aria-label="Zobrazení kalendáře">
                <button className={view === "year" ? "active" : ""} onClick={() => setView("year")}>Rok</button>
                <button className={view === "month" ? "active" : ""} onClick={() => setView("month")}>Měsíc</button>
              </div>
              <button className="arrow-button" onClick={() => movePeriod(-1)} aria-label="Předchozí období">‹</button>
              <button className="arrow-button" onClick={() => movePeriod(1)} aria-label="Další období">›</button>
            </div>
          </div>

          <div className="legend">
            <span><i className="legend-dot period" /> Menstruace</span>
            <span><i className="legend-dot ovulation" /> Plodné dny</span>
            <span><i className="legend-dot ovulation-peak">✦</i> Vrchol ovulace</span>
            <span><i className="legend-dot today-dot" /> Dnes</span>
            <em>Odhady jsou orientační, nejedná se o antikoncepční metodu.</em>
          </div>

          {view === "year" ? (
            <div className="year-grid">
              {MONTHS.map((_, monthIndex) => (
                <CalendarMonth key={monthIndex} year={year} month={monthIndex} state={data} onSelect={(day) => openEditor(day)} />
              ))}
            </div>
          ) : (
            <div className="single-month-wrap">
              <CalendarMonth year={year} month={month} state={data} large onSelect={(day) => openEditor(day)} />
            </div>
          )}
        </section>

        <section className="bottom-grid">
          <article className="history-card" id="history">
            <div className="card-title-row"><div><p className="eyebrow">MINULÉ CYKLY</p><h2>Historie</h2></div><button onClick={() => setView("year")}>Zobrazit rok →</button></div>
            <div className="history-list">
              {history.map((cycle) => {
                const originalIndex = data.cycles.findIndex((item) => item.id === cycle.id);
                const next = data.cycles[originalIndex + 1];
                return (
                  <button key={cycle.id} onClick={() => openEditor(undefined, cycle.id)}>
                    <span className="history-date"><i>{parseDate(cycle.start).getDate()}</i><small>{MONTHS[parseDate(cycle.start).getMonth()].slice(0, 3).toUpperCase()}</small></span>
                    <span><strong>{formatDate(cycle.start, true)}</strong><small>{data.periodLength} dní menstruace</small></span>
                    <em>{next ? `${diffDays(cycle.start, next.start)} dní` : `${data.cycleLength} dní`}</em>
                    <b>›</b>
                  </button>
                );
              })}
            </div>
          </article>

          <article className="export-card">
            <span className="export-art" aria-hidden="true">✦<i>□</i></span>
            <p className="eyebrow">MĚJ PŘEHLED KDEKOLI</p>
            <h2>Propoj si svůj kalendář</h2>
            <p>Stáhni aktuální menstruace a ovulace do Apple, Google nebo Outlook kalendáře. Při změně zachováme vazbu událostí na konkrétní cyklus.</p>
            <button className="secondary-button" onClick={downloadCalendar}>↓ Stáhnout kalendář (.ics)</button>
            <small>Po úpravě cyklu stáhni soubor znovu. Stabilní ID událostí umožní podporovaným kalendářům aktualizovat původní záznamy.</small>
          </article>
        </section>

        <footer>Luna · Menstruační kalendář <span>•</span> Tvoje data, tvoje soukromí</footer>
      </main>

      <nav className="mobile-nav" aria-label="Mobilní navigace">
        <button className="active"><span>▦</span>Kalendář</button>
        <button onClick={() => document.getElementById("history")?.scrollIntoView({ behavior: "smooth" })}><span>↺</span>Historie</button>
        <button onClick={() => setSettingsOpen(true)}><span>⚙</span>Nastavení</button>
      </nav>

      {editorOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setEditorOpen(false)}>
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="edit-title">
            <button className="modal-close" onClick={() => setEditorOpen(false)} aria-label="Zavřít">×</button>
            <span className="modal-symbol">●</span>
            <p className="eyebrow">UPRAVIT CYKLUS</p>
            <h2 id="edit-title">Kdy začala menstruace?</h2>
            <p>Posuneme tento cyklus a automaticky přepočítáme všechny následující odhady i události v exportu.</p>
            <label>První den menstruace<input type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} /></label>
            <div className="modal-actions"><button className="ghost-button" onClick={() => setEditorOpen(false)}>Zrušit</button><button className="primary-button" onClick={updateCycle}>Uložit a přepočítat</button></div>
          </section>
        </div>
      )}

      {settingsOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSettingsOpen(false)}>
          <section className="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <button className="modal-close" onClick={() => setSettingsOpen(false)} aria-label="Zavřít">×</button>
            <p className="eyebrow">PŘIZPŮSOBENÍ</p>
            <h2 id="settings-title">Nastavení cyklu</h2>
            <label>Délka cyklu <span>{data.cycleLength} dní</span><input type="range" min="20" max="45" value={data.cycleLength} onChange={(event) => updateSettings({ cycleLength: Number(event.target.value) })} /></label>
            <label>Délka menstruace <span>{data.periodLength} dní</span><input type="range" min="2" max="10" value={data.periodLength} onChange={(event) => updateSettings({ periodLength: Number(event.target.value) })} /></label>
            <label className="toggle-row">Zobrazovat odhad ovulace<input type="checkbox" checked={data.showOvulation} onChange={(event) => updateSettings({ showOvulation: event.target.checked })} /><i /></label>
            <button className="primary-button full-button" onClick={() => setSettingsOpen(false)}>Hotovo</button>
          </section>
        </div>
      )}
    </div>
  );
}
