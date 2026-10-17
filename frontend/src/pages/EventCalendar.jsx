import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import "./EventCalendar.css";

const categories = ["MEETING", "INTERVIEW", "DEADLINE", "LEAVE", "TRAINING", "PERSONAL", "OTHER"];
const visibilityOptions = ["PRIVATE", "SHARED", "PROJECT"];

function localInputValue(date) {
  const adjusted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return adjusted.toISOString().slice(0, 16);
}

function inputValueFromIso(value, timezoneName) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezoneName,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function instantForZone(value, timezoneName) {
  const [datePart, timePart] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezoneName,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(wallTime));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const representedWallTime = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
  );
  return new Date(wallTime + wallTime - representedWallTime).toISOString();
}

function formDefaults(date = new Date()) {
  const start = new Date(date);
  start.setHours(start.getHours() + 1, 0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    title: "",
    description: "",
    start_at: localInputValue(start),
    end_at: localInputValue(end),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    location: "",
    all_day: false,
    category: "PERSONAL",
    visibility: "PRIVATE",
    client_visible: false,
    reminder_minutes: "",
    project: "",
    participant_ids: [],
  };
}

function rangeFor(date, view) {
  const start = calendarStart(date, view);
  const days = view === "week" ? 7 : view === "agenda" ? new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() : 42;
  const end = new Date(start);
  end.setDate(end.getDate() + days);
  return { start: start.toISOString(), end: end.toISOString(), days };
}

function calendarStart(date, view) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  if (view === "week") start.setDate(date.getDate() - date.getDay());
  else if (view === "month") start.setDate(start.getDate() - start.getDay());
  return start;
}

function rangeDates(date, view) {
  const start = calendarStart(date, view);
  const days = view === "week" ? 7 : view === "agenda" ? new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() : 42;
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    return day;
  });
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatTime(event) {
  if (event.all_day) return "All day";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: event.timezone,
  }).format(new Date(event.start_at));
}

function formatFullDate(event) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: event.timezone,
  }).format(new Date(event.start_at));
}

function eventKind(event) {
  if (event.visibility === "PRIVATE") return "personal";
  if (event.client_visible) return "client";
  if (event.visibility === "PROJECT") return "project";
  return "team";
}

function apiError(error) {
  const data = error.response?.data;
  if (typeof data?.detail === "string") return data.detail;
  if (typeof data?.message === "string") return data.message;
  if (data && typeof data === "object") {
    const first = Object.values(data).flat()[0];
    if (typeof first === "string") return first;
  }
  return "Something went wrong. Please try again.";
}

function EventCalendar() {
  const { user } = useAuth();
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [view, setView] = useState("month");
  const [events, setEvents] = useState([]);
  const [options, setOptions] = useState({ users: [], projects: [] });
  const [loading, setLoading] = useState(true);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState({ category: "", organizer: "", participant: "", visibility: "" });
  const [activeEvent, setActiveEvent] = useState(null);
  const [formEvent, setFormEvent] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(() => formDefaults());

  const visibleRange = useMemo(() => rangeFor(anchorDate, view), [anchorDate, view]);
  const days = useMemo(() => rangeDates(anchorDate, view), [anchorDate, view]);

  useEffect(() => {
    let active = true;
    api.get("events/", {
      params: { start: visibleRange.start, end: visibleRange.end },
    })
      .then((response) => {
        if (active) {
          setEvents(response.data);
          setError("");
        }
      })
      .catch((requestError) => {
        if (active) setError(apiError(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visibleRange.start, visibleRange.end, reloadVersion]);

  useEffect(() => {
    let active = true;
    api.get("events/options/")
      .then((response) => {
        if (active) setOptions(response.data);
      })
      .catch(() => {
        if (active) setNotice("Invitation options are unavailable right now.");
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredEvents = useMemo(() => events.filter((event) => (
    (!filter.category || event.category === filter.category)
    && (!filter.organizer || String(event.organizer_id) === filter.organizer)
    && (!filter.participant || event.participants.some((participant) => String(participant.user_id) === filter.participant))
    && (!filter.visibility || event.visibility === filter.visibility)
  )), [events, filter]);

  const eventsByDay = useMemo(() => {
    const result = new Map();
    filteredEvents.forEach((event) => {
      const key = dateKey(new Date(event.start_at));
      result.set(key, [...(result.get(key) || []), event]);
    });
    return result;
  }, [filteredEvents]);

  const title = view === "week"
    ? `${new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric" }).format(days[0])} – ${new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" }).format(days[6])}`
    : new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(anchorDate);

  const movePeriod = (direction) => {
    setAnchorDate((current) => {
      const next = new Date(current);
      if (view === "week") next.setDate(next.getDate() + direction * 7);
      else next.setMonth(next.getMonth() + direction);
      return next;
    });
    setLoading(true);
  };

  const openCreate = (date = new Date()) => {
    setActiveEvent(null);
    setFormEvent(null);
    setFormOpen(true);
    setForm(formDefaults(date));
    setError("");
  };

  const openEdit = (event) => {
    setActiveEvent(null);
    setFormEvent(event);
    setFormOpen(true);
    setForm({
      title: event.title,
      description: event.description,
      start_at: inputValueFromIso(event.start_at, event.timezone),
      end_at: inputValueFromIso(event.end_at, event.timezone),
      timezone: event.timezone,
      location: event.location,
      all_day: event.all_day,
      category: event.category,
      visibility: event.visibility,
      client_visible: event.client_visible,
      reminder_minutes: event.reminder_minutes ?? "",
      project: event.project ?? "",
      participant_ids: event.participants.map((participant) => participant.user_id),
    });
    setError("");
  };

  const updateForm = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const saveEvent = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      ...form,
      start_at: instantForZone(form.start_at, form.timezone),
      end_at: instantForZone(form.end_at, form.timezone),
      project: form.project ? Number(form.project) : null,
      reminder_minutes: form.reminder_minutes === "" ? null : Number(form.reminder_minutes),
      participant_ids: form.visibility === "PRIVATE" ? [] : form.participant_ids,
    };
    try {
      if (formEvent) await api.patch(`events/${formEvent.id}/`, payload);
      else await api.post("events/", payload);
      setFormEvent(null);
      setFormOpen(false);
      setNotice(formEvent ? "Event updated." : "Event created.");
      setLoading(true);
      setReloadVersion((current) => current + 1);
    } catch (requestError) {
      setError(apiError(requestError));
    } finally {
      setSaving(false);
    }
  };

  const cancelEvent = async (event) => {
    if (!window.confirm(`Cancel “${event.title}”?`)) return;
    try {
      await api.delete(`events/${event.id}/`);
      setActiveEvent(null);
      setNotice("Event cancelled.");
      setLoading(true);
      setReloadVersion((current) => current + 1);
    } catch (requestError) {
      setError(apiError(requestError));
    }
  };

  const respondToInvite = async (event, response) => {
    try {
      const result = await api.post(`events/${event.id}/respond/`, { status: response });
      setActiveEvent(result.data);
      setLoading(true);
      setReloadVersion((current) => current + 1);
    } catch (requestError) {
      setError(apiError(requestError));
    }
  };

  const canEdit = (event) => Number(event.organizer_id) === Number(user?.auth_user_id);
  const isInvitee = (event) => event.participants.some(
    (participant) => Number(participant.user_id) === Number(user?.auth_user_id),
  );

  return (
    <main className="event-calendar-page">
      <header className="event-calendar-heading">
        <div>
          <span className="event-calendar-eyebrow">SCHEDULE</span>
          <h1>Event Calendar</h1>
          <p>Personal plans, project sessions, and shared events.</p>
        </div>
        <button className="event-primary-button" type="button" onClick={() => openCreate()}>
          <Plus size={17} aria-hidden="true" /> New event
        </button>
      </header>

      {error && <div className="event-alert event-alert-error" role="alert">{error}</div>}
      {notice && <div className="event-alert event-alert-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}

      <section className="calendar-workspace">
        <div className="calendar-toolbar">
          <div className="calendar-period-controls">
            <button type="button" className="event-icon-button" title="Previous" aria-label="Previous period" onClick={() => movePeriod(-1)}><ChevronLeft size={18} /></button>
            <button type="button" className="event-icon-button" title="Next" aria-label="Next period" onClick={() => movePeriod(1)}><ChevronRight size={18} /></button>
            <button type="button" className="event-secondary-button" onClick={() => { setAnchorDate(new Date()); setLoading(true); setReloadVersion((current) => current + 1); }}>Today</button>
            <h2>{title}</h2>
          </div>
          <div className="calendar-view-tabs" role="tablist" aria-label="Calendar view">
            {["month", "week", "agenda"].map((option) => (
              <button key={option} type="button" role="tab" aria-selected={view === option} className={view === option ? "selected" : ""} onClick={() => { if (option !== view) { setView(option); setLoading(true); } }}>
                {option === "agenda" ? "Agenda" : option[0].toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="calendar-filters" aria-label="Event filters">
          <label>Type<select value={filter.category} onChange={(event) => setFilter({ ...filter, category: event.target.value })}><option value="">All types</option>{categories.map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}</select></label>
          <label>Organizer<select value={filter.organizer} onChange={(event) => setFilter({ ...filter, organizer: event.target.value })}><option value="">Anyone</option>{[...new Map(events.map((event) => [event.organizer_id, event.organizer_name])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          <label>Participant<select value={filter.participant} onChange={(event) => setFilter({ ...filter, participant: event.target.value })}><option value="">Anyone</option>{[...new Map(events.flatMap((event) => event.participants.map((person) => [person.user_id, person.display_name]))).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          <label>Visibility<select value={filter.visibility} onChange={(event) => setFilter({ ...filter, visibility: event.target.value })}><option value="">All visibility</option>{visibilityOptions.map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}</select></label>
          <div className="calendar-legend" aria-label="Event color legend"><span className="legend-personal">Personal</span><span className="legend-team">Team</span><span className="legend-client">Client</span><span className="legend-project">Project</span></div>
        </div>

        {loading ? (
          <div className="calendar-state"><CalendarDays size={22} />Loading calendar...</div>
        ) : view === "agenda" ? (
          <div className="calendar-agenda">
            {filteredEvents.length === 0 ? <div className="calendar-state">No events in this period.</div> : filteredEvents.map((event) => (
              <button className="agenda-event" type="button" key={event.id} onClick={() => setActiveEvent(event)}>
                <span className={`agenda-date agenda-${eventKind(event)}`}><strong>{new Date(event.start_at).getDate()}</strong><small>{new Intl.DateTimeFormat(undefined, { month: "short" }).format(new Date(event.start_at))}</small></span>
                <span className="agenda-content"><strong>{event.title}</strong><small>{formatTime(event)} · {event.category.toLowerCase()}{event.location ? ` · ${event.location}` : ""}</small></span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          <div className={`calendar-grid calendar-grid-${view}`}>
            {days.slice(0, 7).map((day) => <div className="calendar-weekday" key={`weekday-${day.getDay()}`}>{new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(day)}</div>)}
            {days.map((day) => {
              const dayEvents = eventsByDay.get(dateKey(day)) || [];
              const outsideMonth = view === "month" && day.getMonth() !== anchorDate.getMonth();
              return (
                <div className={`calendar-day ${outsideMonth ? "outside-month" : ""} ${dateKey(day) === dateKey(new Date()) ? "is-today" : ""}`} key={dateKey(day)}>
                  <button className="calendar-day-number" type="button" onClick={() => openCreate(day)} aria-label={`Create event on ${day.toLocaleDateString()}`}>{day.getDate()}</button>
                  <div className="calendar-day-events">
                    {dayEvents.slice(0, view === "month" ? 3 : 8).map((event) => (
                      <button className={`calendar-event event-${eventKind(event)}`} type="button" key={event.id} onClick={() => setActiveEvent(event)} title={`${formatTime(event)} · ${event.title}`}>
                        <span className="calendar-event-time">{formatTime(event)}</span><span className="calendar-event-title">{event.title}</span>
                      </button>
                    ))}
                    {view === "month" && dayEvents.length > 3 && <button className="calendar-more-events" type="button" onClick={() => { setLoading(true); setView("agenda"); }}>+{dayEvents.length - 3} more</button>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {activeEvent && (
        <div className="event-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setActiveEvent(null)}>
          <section className="event-dialog event-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="event-detail-title">
            <div className={`event-detail-accent accent-${eventKind(activeEvent)}`} />
            <div className="event-dialog-heading">
              <div><span className="event-calendar-eyebrow">{activeEvent.category.toLowerCase()} · {eventKind(activeEvent)}</span><h2 id="event-detail-title">{activeEvent.title}</h2></div>
              <button className="event-icon-button" type="button" aria-label="Close" onClick={() => setActiveEvent(null)}><X size={18} /></button>
            </div>
            <div className="event-detail-info">
              <p><CalendarDays size={17} /><span>{formatFullDate(activeEvent)}</span></p>
              <p><Clock3 size={17} /><span>{formatTime(activeEvent)}{!activeEvent.all_day && ` · ${activeEvent.timezone}`}</span></p>
              {activeEvent.location && <p><MapPin size={17} /><span>{activeEvent.location}</span></p>}
              {activeEvent.project_name && <p><Users size={17} /><span>{activeEvent.project_name}</span></p>}
              {activeEvent.description && <p className="event-detail-description">{activeEvent.description}</p>}
              <div className="event-organizer-line">Organized by {activeEvent.organizer_name}</div>
              {activeEvent.participants.length > 0 && <div className="event-participants"><strong>Participants</strong>{activeEvent.participants.map((participant) => <div key={participant.user_id}><span>{participant.display_name}</span><small className={`invitation-${participant.status.toLowerCase()}`}>{participant.status.toLowerCase()}</small></div>)}</div>}
            </div>
            <div className="event-dialog-actions">
              {isInvitee(activeEvent) && <><button className="event-secondary-button" type="button" onClick={() => respondToInvite(activeEvent, "DECLINED")}>Decline</button><button className="event-primary-button" type="button" onClick={() => respondToInvite(activeEvent, "ACCEPTED")}><Check size={16} /> Accept</button></>}
              {canEdit(activeEvent) && <><button className="event-secondary-button" type="button" onClick={() => openEdit(activeEvent)}><Pencil size={15} /> Edit</button><button className="event-danger-button" type="button" onClick={() => cancelEvent(activeEvent)}><Trash2 size={15} /> Cancel event</button></>}
            </div>
          </section>
        </div>
      )}

      {formOpen && (
        <div className="event-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setFormOpen(false)}>
          <form className="event-dialog event-form-dialog" role="dialog" aria-modal="true" aria-labelledby="event-form-title" onSubmit={saveEvent}>
            <div className="event-dialog-heading">
              <div><span className="event-calendar-eyebrow">EVENT DETAILS</span><h2 id="event-form-title">{formEvent ? "Edit event" : "Create event"}</h2></div>
              <button className="event-icon-button" type="button" aria-label="Close" onClick={() => setFormOpen(false)}><X size={18} /></button>
            </div>
            {error && <div className="event-alert event-alert-error" role="alert">{error}</div>}
            <div className="event-form-grid">
              <label className="event-form-wide">Title<input autoFocus required maxLength={200} value={form.title} onChange={(event) => updateForm("title", event.target.value)} /></label>
              <label>Category<select value={form.category} onChange={(event) => updateForm("category", event.target.value)}>{categories.map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}</select></label>
              <label>Visibility<select value={form.visibility} onChange={(event) => {
                updateForm("visibility", event.target.value);
                if (event.target.value === "PRIVATE") {
                  updateForm("participant_ids", []);
                  updateForm("client_visible", false);
                }
              }}>{visibilityOptions.map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}</select></label>
              <label>Starts<input type="datetime-local" required value={form.start_at} onChange={(event) => updateForm("start_at", event.target.value)} /></label>
              <label>Ends<input type="datetime-local" required min={form.start_at} value={form.end_at} onChange={(event) => updateForm("end_at", event.target.value)} /></label>
              <label>Timezone<input required maxLength={64} value={form.timezone} onChange={(event) => updateForm("timezone", event.target.value)} placeholder="Europe/London" /></label>
              <label>Location<input maxLength={255} value={form.location} onChange={(event) => updateForm("location", event.target.value)} /></label>
              <label>Reminder<select value={form.reminder_minutes} onChange={(event) => updateForm("reminder_minutes", event.target.value)}><option value="">No reminder</option><option value="5">5 minutes before</option><option value="15">15 minutes before</option><option value="30">30 minutes before</option><option value="60">1 hour before</option><option value="1440">1 day before</option></select></label>
              <label>Project<select value={form.project} onChange={(event) => {
                updateForm("project", event.target.value);
                if (!options.projects.find((project) => String(project.id) === event.target.value)?.has_client) updateForm("client_visible", false);
              }}><option value="">No project</option>{options.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
              {form.visibility !== "PRIVATE" && <label className="event-form-wide">Invite participants<select multiple value={form.participant_ids.map(String)} onChange={(event) => updateForm("participant_ids", Array.from(event.target.selectedOptions, (option) => Number(option.value)))}>{options.users.filter((candidate) => Number(candidate.id) !== Number(user?.auth_user_id)).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.role.toLowerCase()}</option>)}</select></label>}
              {options.projects.find((project) => String(project.id) === String(form.project))?.has_client && <label className="event-check-row event-form-wide"><input type="checkbox" checked={form.client_visible} onChange={(event) => updateForm("client_visible", event.target.checked)} /> Visible to the project's client</label>}
              <label className="event-check-row event-form-wide"><input type="checkbox" checked={form.all_day} onChange={(event) => updateForm("all_day", event.target.checked)} /> All-day event</label>
              <label className="event-form-wide">Description<textarea rows="4" value={form.description} onChange={(event) => updateForm("description", event.target.value)} /></label>
            </div>
            <div className="event-dialog-actions">
              <button className="event-secondary-button" type="button" onClick={() => setFormOpen(false)}>Discard</button>
              <button className="event-primary-button" type="submit" disabled={saving}>{saving ? "Saving..." : formEvent ? "Save changes" : "Create event"}</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

export default EventCalendar;