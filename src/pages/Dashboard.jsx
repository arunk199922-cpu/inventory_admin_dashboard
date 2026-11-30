import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  FiActivity,
  FiAlertTriangle,
  FiArrowRight,
  FiBox,
  FiCheckCircle,
  FiClipboard,
  FiLayers,
  FiPackage,
  FiRefreshCw,
  FiTruck,
  FiUsers,
} from "react-icons/fi";

import { subscribeToAdminDashboard } from "../services/dashboardService";
import "../styles/Dashboard.css";
import ReceivedAnalytics from "../pages/ReceivedAnalytics";

const numberFormat = (value) =>
  Number(value || 0).toLocaleString("en-IN");

const formatDate = (timestamp) => {
  if (!timestamp) return "Date not available";

  const date = timestamp?.toDate
    ? timestamp.toDate()
    : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "Date not available";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const STATUS_LABELS = {
  pending: "Pending",
  underReview: "Under review",
  approved: "Approved",
  partiallyApproved: "Partially approved",
  rejected: "Rejected",
  dispatched: "Dispatched",
  partiallyDispatched: "Partially dispatched",
  partiallyReceived: "Partially received",
  received: "Received",
};

function StatCard({ title, value, caption, icon: Icon, tone, to }) {
  const content = (
    <>
      <div className={`admin-stat-icon ${tone}`}>
        <Icon size={21} />
      </div>
      <div className="admin-stat-copy">
        <span className="admin-stat-title">{title}</span>
        <strong>{numberFormat(value)}</strong>
        <small>{caption}</small>
      </div>
      <FiArrowRight className="admin-stat-arrow" />
    </>
  );

  return to ? (
    <Link className="admin-stat-card" to={to}>
      {content}
    </Link>
  ) : (
    <div className="admin-stat-card">{content}</div>
  );
}

export default function Dashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");

    const unsubscribe = subscribeToAdminDashboard(
      (data) => {
        setDashboard(data);
        if (data.collectionsLoaded >= data.collectionsExpected) {
          setLoading(false);
        }
      },
      (listenerError) => {
        setError(
          listenerError?.message ||
            "Could not load dashboard data. Check your Firestore permissions."
        );
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const summary = dashboard?.summary || {};
  const pendingRequests = dashboard?.pendingRequests || [];
  const lowStockItems = dashboard?.lowStockItems || [];
  const recentRequests = dashboard?.recentRequests || [];

  const requestCountText = useMemo(
    () => `${numberFormat(summary.pendingRequests)} pending`,
    [summary.pendingRequests]
  );

  if (loading && !dashboard) {
    return (
      <div className="admin-dashboard">
        <div className="admin-dashboard-loading">
          <div className="admin-spinner" />
          <h2>Loading dashboard</h2>
          <p>Fetching your latest inventory information...</p>
        </div>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="admin-dashboard">
        <div className="admin-dashboard-error">
          <FiAlertTriangle size={30} />
          <h2>Dashboard could not load</h2>
          <p>{error}</p>
          <button onClick={() => window.location.reload()}>
            <FiRefreshCw size={16} /> Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard">
      <div className="admin-dashboard-heading">
        <div>
          <span className="admin-eyebrow">OVERVIEW</span>
          <h1>Dashboard</h1>
          <p>Monitor your inventory, stock requests and operations.</p>
        </div>

        <div className="admin-live-indicator">
          <span />
          Live data
        </div>
      </div>

      {error && (
        <div className="admin-inline-error">
          <FiAlertTriangle /> {error}
        </div>
      )}

      <section className="admin-request-banner">
        <div className="admin-request-banner-icon">
          <FiClipboard size={23} />
          {Number(summary.pendingRequests) > 0 && (
            <span>{summary.pendingRequests > 99 ? "99+" : summary.pendingRequests}</span>
          )}
        </div>
        <div className="admin-request-banner-copy">
          <span>STOCK REQUESTS NEEDING ATTENTION</span>
          <strong>{requestCountText}</strong>
          <p>
            New requests appear here automatically when Sales Users submit them.
          </p>
        </div>
        <Link to="/dashboard/order-requests" className="admin-primary-link">
          Review requests <FiArrowRight />
        </Link>
      </section>

      <section className="admin-stats-grid">
        <StatCard
          title="Total Products"
          value={summary.products}
          caption="Active products"
          icon={FiPackage}
          tone="blue"
          to="/dashboard/products"
        />
        <StatCard
          title="Warehouse Stock"
          value={summary.warehouseQuantity}
          caption="Available units"
          icon={FiBox}
          tone="purple"
          to="/dashboard/warehouse-inventory"
        />
        <StatCard
          title="Pending Requests"
          value={summary.pendingRequests}
          caption="Awaiting review"
          icon={FiClipboard}
          tone="orange"
          to="/dashboard/order-requests"
        />
        <StatCard
          title="Awaiting Dispatch"
          value={summary.awaitingDispatch}
          caption="Approved requests"
          icon={FiTruck}
          tone="green"
          to="/dashboard/dispatch-stock"
        />
        <StatCard
          title="Floors"
          value={summary.floors}
          caption="Active floors"
          icon={FiLayers}
          tone="cyan"
          to="/dashboard/floors"
        />
        <StatCard
          title="Counters"
          value={summary.counters}
          caption="Active counters"
          icon={FiActivity}
          tone="pink"
          to="/dashboard/counters"
        />
        <StatCard
          title="Sales Users"
          value={summary.salesUsers}
          caption="Active sales accounts"
          icon={FiUsers}
          tone="indigo"
          to="/dashboard/users"
        />
        <StatCard
          title="Low Stock Items"
          value={summary.lowStock}
          caption="At or below reorder limit"
          icon={FiAlertTriangle}
          tone="red"
          to="/dashboard/warehouse-inventory"
        />
      </section>

      <section className="admin-dashboard-columns">
        <div className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <h2>Pending Stock Requests</h2>
              <p>Requests waiting for admin review</p>
            </div>
            <Link to="/dashboard/order-requests">View all</Link>
          </div>

          {pendingRequests.length === 0 ? (
            <div className="admin-empty-state">
              <FiCheckCircle size={30} />
              <strong>You're all caught up</strong>
              <span>There are no pending stock requests.</span>
            </div>
          ) : (
            <div className="admin-request-list">
              {pendingRequests.slice(0, 5).map((request) => {
                const totalUnits = (request.items || []).reduce(
                  (total, item) =>
                    total + Number(item.requestedQuantity || 0),
                  0
                );

                return (
                  <Link
                    to="/dashboard/order-requests"
                    className="admin-request-row"
                    key={request.id}
                  >
                    <div className="admin-row-icon">
                      <FiPackage />
                    </div>
                    <div className="admin-row-main">
                      <strong>
                        {request.requestedByName || "Sales User"}
                      </strong>
                      <span>
                        {request.floorName || "Floor"} ·{" "}
                        {request.counterName || "Counter"}
                      </span>
                      <small>
                        {request.orderNumber || request.id.slice(-8).toUpperCase()}
                        {" · "}
                        {formatDate(request.createdAt)}
                      </small>
                    </div>
                    <div className="admin-row-end">
                      <strong>{numberFormat(totalUnits)} units</strong>
                      <span className="admin-status pending">Pending</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <h2>Warehouse Low Stock</h2>
              <p>Products that need replenishment</p>
            </div>
            <Link to="/dashboard/warehouse-inventory">View inventory</Link>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="admin-empty-state">
              <FiCheckCircle size={30} />
              <strong>Stock levels look good</strong>
              <span>No warehouse products are at or below their low-stock limit.</span>
            </div>
          ) : (
            <div className="admin-low-stock-list">
              {lowStockItems.map((item) => (
                <div className="admin-low-stock-row" key={item.id}>
                  <div className="admin-row-icon warning">
                    <FiAlertTriangle />
                  </div>
                  <div className="admin-row-main">
                    <strong>{item.productName || "Unnamed product"}</strong>
                    <span>CSN: {item.csnNumber || "N/A"}</span>
                  </div>
                  <div className="admin-stock-quantity">
                    <strong>{numberFormat(item.availableQuantity)}</strong>
                    <small>
                      Limit: {numberFormat(item.lowStockLimit)}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="admin-panel admin-recent-panel">
        <div className="admin-panel-heading">
          <div>
            <h2>Recent Stock Requests</h2>
            <p>Latest activity across all counters</p>
          </div>
          <Link to="/dashboard/order-requests">Open requests</Link>
        </div>

        {recentRequests.length === 0 ? (
          <div className="admin-empty-state compact">
            <span>No stock requests have been submitted yet.</span>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-dashboard-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Requested by</th>
                  <th>Location</th>
                  <th>Items</th>
                  <th>Status</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {recentRequests.map((request) => (
                  <tr key={request.id}>
                    <td>
                      <strong>
                        {request.orderNumber || request.id.slice(-8).toUpperCase()}
                      </strong>
                    </td>
                    <td>{request.requestedByName || "Sales User"}</td>
                    <td>
                      {(request.floorName || "Floor") +
                        " · " +
                        (request.counterName || "Counter")}
                    </td>
                    <td>{(request.items || []).length} products</td>
                    <td>
                      <span
                        className={`admin-status ${request.status || "unknown"}`}
                      >
                        {STATUS_LABELS[request.status] || request.status || "Unknown"}
                      </span>
                    </td>
                    <td>{formatDate(request.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <ReceivedAnalytics />
    </div>
  );
}
