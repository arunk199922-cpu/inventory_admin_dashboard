
import React, { useEffect, useMemo, useState } from "react";
import {
  FiActivity,
  FiCalendar,
  FiChevronDown,
  FiClock,
  FiEye,
  FiFilter,
  FiPackage,
  FiRefreshCw,
  FiSearch,
  FiX,
} from "react-icons/fi";

import {
  subscribeToCounterSessionHistory,
} from "../services/counterSessionHistoryService";

import "../styles/CounterSessionHistory.css";

const formatDate = (timestamp) => {
  if (!timestamp) return "Not available";

  const date = timestamp?.toDate
    ? timestamp.toDate()
    : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getDateValue = (timestamp) => {
  if (!timestamp) return "";

  const date = timestamp?.toDate
    ? timestamp.toDate()
    : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const numberFormat = (value) =>
  Number(value || 0).toLocaleString("en-IN");

const getStockDifference = (session) => {
  const closingStock = Array.isArray(session.closingStock)
    ? session.closingStock
    : [];

  return closingStock.reduce(
    (total, item) => total + Number(item.difference || 0),
    0
  );
};

const getDifferenceCount = (session) => {
  const closingStock = Array.isArray(session.closingStock)
    ? session.closingStock
    : [];

  return closingStock.filter(
    (item) => Number(item.difference || 0) !== 0
  ).length;
};

function StatusBadge({ status }) {
  const isClosed = status === "closed";

  return (
    <span className={`session-status ${isClosed ? "closed" : "active"}`}>
      <span />
      {isClosed ? "Closed" : "Active"}
    </span>
  );
}

function StockTable({ items, type }) {
  if (!items || items.length === 0) {
    return (
      <div className="session-empty-stock">
        No {type.toLowerCase()} stock information available.
      </div>
    );
  }

  return (
    <div className="session-stock-table-wrap">
      <table className="session-stock-table">
        <thead>
          <tr>
            <th>Product</th>
            <th>CSN Number</th>
            {type === "Opening" ? (
              <th>Opening Quantity</th>
            ) : (
              <>
                <th>System Quantity</th>
                <th>Physical Quantity</th>
                <th>Difference</th>
              </>
            )}
            <th>Unit</th>
          </tr>
        </thead>

        <tbody>
          {items.map((item, index) => {
            const difference = Number(item.difference || 0);

            return (
              <tr key={item.inventoryId || item.productId || index}>
                <td>
                  <strong>{item.productName || "Unnamed product"}</strong>
                </td>

                <td>{item.csnNumber || "N/A"}</td>

                {type === "Opening" ? (
                  <td className="session-quantity">
                    {numberFormat(item.quantity)}
                  </td>
                ) : (
                  <>
                    <td>{numberFormat(item.systemQuantity)}</td>

                    <td className="session-quantity">
                      {numberFormat(item.physicalQuantity)}
                    </td>

                    <td>
                      <span
                        className={`session-difference ${
                          difference > 0
                            ? "positive"
                            : difference < 0
                            ? "negative"
                            : "neutral"
                        }`}
                      >
                        {difference > 0 ? "+" : ""}
                        {numberFormat(difference)}
                      </span>
                    </td>
                  </>
                )}

                <td>{item.unit || "Piece"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SessionDetails({ session, onClose }) {
  if (!session) return null;

  const openingStock = Array.isArray(session.openingStock)
    ? session.openingStock
    : [];

  const closingStock = Array.isArray(session.closingStock)
    ? session.closingStock
    : [];

  const differences = closingStock.filter(
    (item) => Number(item.difference || 0) !== 0
  );

  return (
    <div
      className="session-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="session-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-modal-title"
      >
        <div className="session-modal-header">
          <div>
            <span className="session-eyebrow">SESSION DETAILS</span>
            <h2 id="session-modal-title">Counter handover details</h2>
            <p>
              {session.floorName || "Floor"} ·{" "}
              {session.counterName || "Counter"}
            </p>
          </div>

          <button
            type="button"
            className="session-icon-button"
            onClick={onClose}
            aria-label="Close details"
          >
            <FiX />
          </button>
        </div>

        <div className="session-detail-grid">
          <div>
            <span>Salesperson</span>
            <strong>{session.activeUserName || "Unknown"}</strong>
          </div>

          <div>
            <span>Session status</span>
            <StatusBadge status={session.status} />
          </div>

          <div>
            <span>Started at</span>
            <strong>{formatDate(session.startedAt)}</strong>
          </div>

          <div>
            <span>Closed at</span>
            <strong>
              {session.status === "closed"
                ? formatDate(session.closedAt)
                : "Session ongoing"}
            </strong>
          </div>

          <div>
            <span>Session ID</span>
            <strong className="session-id">{session.sessionId || session.id}</strong>
          </div>

          <div>
            <span>Closing confirmed by</span>
            <strong>{session.closedByName || "Not closed yet"}</strong>
          </div>
        </div>

        <section className="session-detail-section">
          <div className="session-section-heading">
            <div>
              <h3>Opening stock</h3>
              <p>Stock available when the session started</p>
            </div>
            <span>{openingStock.length} products</span>
          </div>

          <StockTable items={openingStock} type="Opening" />
        </section>

        <section className="session-detail-section">
          <div className="session-section-heading">
            <div>
              <h3>Closing stock</h3>
              <p>Physical stock confirmed during handover</p>
            </div>
            <span>{closingStock.length} products</span>
          </div>

          {session.status === "active" ? (
            <div className="session-active-notice">
              This session is still active. Closing stock will appear after
              the salesperson confirms the handover.
            </div>
          ) : (
            <StockTable items={closingStock} type="Closing" />
          )}
        </section>

        {session.status === "closed" && (
          <section className="session-summary">
            <div>
              <span>Products with differences</span>
              <strong>{differences.length}</strong>
            </div>

            <div>
              <span>Net quantity difference</span>
              <strong
                className={
                  getStockDifference(session) < 0
                    ? "negative-text"
                    : getStockDifference(session) > 0
                    ? "positive-text"
                    : ""
                }
              >
                {getStockDifference(session) > 0 ? "+" : ""}
                {numberFormat(getStockDifference(session))}
              </strong>
            </div>
          </section>
        )}

        {session.closingRemarks && (
          <section className="session-remarks">
            <strong>Closing remarks</strong>
            <p>{session.closingRemarks}</p>
          </section>
        )}

        <div className="session-modal-footer">
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CounterSessionHistory() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSession, setSelectedSession] = useState(null);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [floor, setFloor] = useState("all");
  const [counter, setCounter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");

    const unsubscribe = subscribeToCounterSessionHistory(
      (data) => {
        setSessions(data);
        setLoading(false);
      },
      (listenerError) => {
        setError(
          listenerError?.message ||
            "Unable to load counter session history."
        );
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const floors = useMemo(() => {
    return [...new Set(
      sessions.map((item) => item.floorName).filter(Boolean)
    )].sort();
  }, [sessions]);

  const counters = useMemo(() => {
    return [...new Set(
      sessions
        .filter((item) => floor === "all" || item.floorName === floor)
        .map((item) => item.counterName)
        .filter(Boolean)
    )].sort();
  }, [sessions, floor]);

  const filteredSessions = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    return sessions.filter((session) => {
      const matchesSearch =
        !searchText ||
        [
          session.activeUserName,
          session.counterName,
          session.floorName,
          session.sessionId,
          session.id,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(searchText)
          );

      const matchesStatus =
        status === "all" || session.status === status;

      const matchesFloor =
        floor === "all" || session.floorName === floor;

      const matchesCounter =
        counter === "all" || session.counterName === counter;

      const sessionDate = getDateValue(session.startedAt);

      const matchesFromDate =
        !fromDate || (sessionDate && sessionDate >= fromDate);

      const matchesToDate =
        !toDate || (sessionDate && sessionDate <= toDate);

      return (
        matchesSearch &&
        matchesStatus &&
        matchesFloor &&
        matchesCounter &&
        matchesFromDate &&
        matchesToDate
      );
    });
  }, [
    sessions,
    search,
    status,
    floor,
    counter,
    fromDate,
    toDate,
  ]);

  const activeCount = sessions.filter(
    (item) => item.status === "active"
  ).length;

  const closedCount = sessions.filter(
    (item) => item.status === "closed"
  ).length;

  const resetFilters = () => {
    setSearch("");
    setStatus("all");
    setFloor("all");
    setCounter("all");
    setFromDate("");
    setToDate("");
  };

  const handleFloorChange = (value) => {
    setFloor(value);
    setCounter("all");
  };

  return (
    <div className="counter-session-page">
      <div className="session-page-heading">
        <div>
          <span className="session-eyebrow">OPERATIONS MANAGEMENT</span>
          <h1>Counter Session History</h1>
          <p>
            Review salesperson sessions, opening stock and confirmed
            counter handovers.
          </p>
        </div>

        <div className="session-live-label">
          <span />
          Live updates
        </div>
      </div>

      <div className="session-stats-grid">
        <div className="session-stat-card">
          <div className="session-stat-icon total">
            <FiActivity />
          </div>
          <div>
            <span>Total sessions</span>
            <strong>{sessions.length}</strong>
          </div>
        </div>

        <div className="session-stat-card">
          <div className="session-stat-icon active">
            <FiClock />
          </div>
          <div>
            <span>Active sessions</span>
            <strong>{activeCount}</strong>
          </div>
        </div>

        <div className="session-stat-card">
          <div className="session-stat-icon closed">
            <FiPackage />
          </div>
          <div>
            <span>Closed sessions</span>
            <strong>{closedCount}</strong>
          </div>
        </div>
      </div>

      <section className="session-content-card">
        <div className="session-content-heading">
          <div>
            <h2>Session records</h2>
            <p>
              {filteredSessions.length} of {sessions.length} sessions
            </p>
          </div>

          <button
            type="button"
            className="session-reset-button"
            onClick={resetFilters}
          >
            <FiRefreshCw />
            Reset filters
          </button>
        </div>

        <div className="session-filters">
          <div className="session-search">
            <FiSearch />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search salesperson, counter or session ID..."
            />
          </div>

          <div className="session-filter-field">
            <FiFilter />
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="closed">Closed</option>
            </select>
            <FiChevronDown className="session-select-arrow" />
          </div>

          <div className="session-filter-field">
            <select
              value={floor}
              onChange={(event) => handleFloorChange(event.target.value)}
            >
              <option value="all">All floors</option>
              {floors.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <FiChevronDown className="session-select-arrow" />
          </div>

          <div className="session-filter-field">
            <select
              value={counter}
              onChange={(event) => setCounter(event.target.value)}
            >
              <option value="all">All counters</option>
              {counters.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <FiChevronDown className="session-select-arrow" />
          </div>

          <label className="session-date-field">
            <FiCalendar />
            <input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
              aria-label="From date"
            />
          </label>

          <label className="session-date-field">
            <FiCalendar />
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(event) => setToDate(event.target.value)}
              aria-label="To date"
            />
          </label>
        </div>

        {error && (
          <div className="session-error">
            <strong>Could not load session history</strong>
            <p>{error}</p>
          </div>
        )}

        {loading ? (
          <div className="session-loading">
            <div className="session-spinner" />
            <strong>Loading session history...</strong>
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="session-empty">
            <FiPackage size={34} />
            <h3>No sessions found</h3>
            <p>
              No counter sessions match your current search or filters.
            </p>
            <button type="button" onClick={resetFilters}>
              Clear filters
            </button>
          </div>
        ) : (
          <div className="session-table-wrap">
            <table className="session-history-table">
              <thead>
                <tr>
                  <th>Salesperson</th>
                  <th>Floor / Counter</th>
                  <th>Started at</th>
                  <th>Closed at</th>
                  <th>Stock differences</th>
                  <th>Status</th>
                  <th>Details</th>
                </tr>
              </thead>

              <tbody>
                {filteredSessions.map((session) => (
                  <tr key={session.id}>
                    <td>
                      <div className="session-person-cell">
                        <div className="session-avatar">
                          {(session.activeUserName || "S")
                            .charAt(0)
                            .toUpperCase()}
                        </div>
                        <div>
                          <strong>
                            {session.activeUserName || "Unknown"}
                          </strong>
                          <small>
                            {session.sessionId || session.id}
                          </small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <strong>{session.floorName || "Floor"}</strong>
                      <small className="session-subtext">
                        {session.counterName || "Counter"}
                      </small>
                    </td>

                    <td>{formatDate(session.startedAt)}</td>

                    <td>
                      {session.status === "closed"
                        ? formatDate(session.closedAt)
                        : "—"}
                    </td>

                    <td>
                      {session.status === "closed" ? (
                        <div className="session-difference-summary">
                          <strong>
                            {getDifferenceCount(session)} products
                          </strong>
                          <small>
                            Net: {getStockDifference(session) > 0 ? "+" : ""}
                            {numberFormat(getStockDifference(session))}
                          </small>
                        </div>
                      ) : (
                        "Pending handover"
                      )}
                    </td>

                    <td>
                      <StatusBadge status={session.status} />
                    </td>

                    <td>
                      <button
                        type="button"
                        className="session-view-button"
                        onClick={() => setSelectedSession(session)}
                      >
                        <FiEye />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedSession && (
        <SessionDetails
          session={selectedSession}
          onClose={() => setSelectedSession(null)}
        />
      )}
    </div>
  );
}
