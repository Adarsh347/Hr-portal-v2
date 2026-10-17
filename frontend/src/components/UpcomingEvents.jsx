import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Clock, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import "./UpcomingEvents.css";

function eventDate(event) {
  const options = event.all_day
    ? { weekday: "short", month: "short", day: "numeric", timeZone: event.timezone }
    : {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: event.timezone,
      };
  return new Intl.DateTimeFormat(undefined, options).format(new Date(event.start_at));
}

function UpcomingEvents() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.get("events/upcoming/")
      .then((response) => {
        if (active) setEvents(response.data);
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.detail || "Upcoming events are unavailable.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const calendarPath = user?.role === "CLIENT" ? "/client-calendar" : "/calendar";

  return (
    <section className="upcoming-events dashboard-card" aria-labelledby="upcoming-events-title">
      <div className="upcoming-events-heading">
        <div>
          <span className="upcoming-events-kicker">YOUR SCHEDULE</span>
          <h2 id="upcoming-events-title">Upcoming events</h2>
        </div>
        <Link to={calendarPath} aria-label="Open event calendar" title="Open event calendar">
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <p className="upcoming-events-state">Loading events...</p>
      ) : error ? (
        <p className="upcoming-events-state upcoming-events-error">{error}</p>
      ) : events.length === 0 ? (
        <div className="upcoming-events-empty">
          <CalendarDays size={20} aria-hidden="true" />
          <p>Your schedule is clear. Add an event to get started.</p>
          <Link to={calendarPath}>Open calendar</Link>
        </div>
      ) : (
        <div className="upcoming-events-list">
          {events.map((event) => (
            <Link
              className={`upcoming-event upcoming-event-${event.visibility.toLowerCase()}`}
              key={event.id}
              to={calendarPath}
            >
              <span className="upcoming-event-marker" aria-hidden="true" />
              <span className="upcoming-event-main">
                <strong>{event.title}</strong>
                <span><Clock size={14} aria-hidden="true" />{eventDate(event)}</span>
                {event.location && <span><MapPin size={14} aria-hidden="true" />{event.location}</span>}
              </span>
              <span className="upcoming-event-category">{event.category.toLowerCase()}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export default UpcomingEvents;