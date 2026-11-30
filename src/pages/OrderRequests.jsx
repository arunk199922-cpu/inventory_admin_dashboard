
import React, { useEffect, useMemo, useState } from "react";

import {
  getOrderRequests,
  approveOrderRequest,
  rejectOrderRequest,
} from "../services/orderRequestService";

import "../styles/OrderRequests.css";

export default function OrderRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [filter, setFilter] = useState("all");

  const [approvedQuantities, setApprovedQuantities] = useState({});
  const [remarks, setRemarks] = useState({});

  const loadRequests = async () => {
    try {
      setLoading(true);

      const data = await getOrderRequests();
      setRequests(data);

      const initialQuantities = {};

      data.forEach((request) => {
        (request.items || []).forEach((item, index) => {
          initialQuantities[`${request.id}_${index}`] =
            String(item.requestedQuantity);
        });
      });

      setApprovedQuantities(initialQuantities);
    } catch (error) {
      console.error("Load order requests error:", error);
      alert(error.message || "Unable to load requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const filteredRequests = useMemo(() => {
    if (filter === "all") return requests;

    return requests.filter(
      (request) => request.status === filter
    );
  }, [requests, filter]);

  const counts = useMemo(() => ({
    all: requests.length,
    pending: requests.filter((r) => r.status === "pending").length,
    approved: requests.filter(
      (r) => r.status === "approved"
    ).length,
    partial: requests.filter(
      (r) => r.status === "partiallyApproved"
    ).length,
    rejected: requests.filter(
      (r) => r.status === "rejected"
    ).length,
  }), [requests]);

  const handleQuantityChange = (requestId, index, value) => {
    if (value !== "" && !/^\d*\.?\d*$/.test(value)) return;

    setApprovedQuantities((previous) => ({
      ...previous,
      [`${requestId}_${index}`]: value,
    }));
  };

  const handleApprove = async (request) => {
    try {
      const items = (request.items || []).map((item, index) => ({
        productId: item.productId,
        approvedQuantity: Number(
          approvedQuantities[`${request.id}_${index}`] ?? 0
        ),
      }));

      if (
        items.some(
          (item) =>
            !Number.isFinite(item.approvedQuantity) ||
            item.approvedQuantity < 0
        )
      ) {
        alert("Please enter valid approved quantities.");
        return;
      }

      const totalApproved = items.reduce(
        (sum, item) => sum + item.approvedQuantity,
        0
      );

      if (totalApproved <= 0) {
        alert("Approve at least one product quantity.");
        return;
      }

      const confirmed = window.confirm(
        "Approve this request and reserve the selected warehouse stock?"
      );

      if (!confirmed) return;

      setProcessingId(request.id);

      await approveOrderRequest(
        request.id,
        items,
        remarks[request.id] || ""
      );

      alert("Stock request approved successfully.");

      await loadRequests();
    } catch (error) {
      console.error("Approve request error:", error);
      alert(error.message || "Unable to approve request.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (request) => {
    const confirmed = window.confirm(
      "Are you sure you want to reject this request?"
    );

    if (!confirmed) return;

    try {
      setProcessingId(request.id);

      await rejectOrderRequest(
        request.id,
        remarks[request.id] || ""
      );

      alert("Stock request rejected.");

      await loadRequests();
    } catch (error) {
      console.error("Reject request error:", error);
      alert(error.message || "Unable to reject request.");
    } finally {
      setProcessingId(null);
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp?.toDate) return "Processing";

    return timestamp.toDate().toLocaleString("en-IN");
  };

  const getStatusClass = (status) => {
    switch (status) {
      case "approved":
        return "or-status-approved";
      case "partiallyApproved":
        return "or-status-partial";
      case "rejected":
        return "or-status-rejected";
      case "dispatched":
        return "or-status-dispatched";
      case "received":
        return "or-status-received";
      default:
        return "or-status-pending";
    }
  };

  if (loading) {
    return (
      <div className="or-loading">
        Loading stock requests...
      </div>
    );
  }

  return (
    <div className="order-requests-page">

      <div className="or-page-header">
        <div>
          <h1>Order Requests</h1>
          <p>
            Review and manage stock requests from sales employees.
          </p>
        </div>

        <button
          className="or-refresh-button"
          onClick={loadRequests}
        >
          Refresh
        </button>
      </div>

      {/* SUMMARY CARDS */}
      <div className="or-summary-grid">

        <div className="or-summary-card">
          <span>Total Requests</span>
          <h2>{counts.all}</h2>
        </div>

        <div className="or-summary-card pending-card">
          <span>Pending</span>
          <h2>{counts.pending}</h2>
        </div>

        <div className="or-summary-card approved-card">
          <span>Approved</span>
          <h2>{counts.approved}</h2>
        </div>

        <div className="or-summary-card partial-card">
          <span>Partially Approved</span>
          <h2>{counts.partial}</h2>
        </div>

        <div className="or-summary-card rejected-card">
          <span>Rejected</span>
          <h2>{counts.rejected}</h2>
        </div>

      </div>

      {/* FILTERS */}
      <div className="or-filter-container">
        {[
          ["all", "All"],
          ["pending", "Pending"],
          ["approved", "Approved"],
          ["partiallyApproved", "Partially Approved"],
          ["rejected", "Rejected"],
        ].map(([value, label]) => (
          <button
            key={value}
            className={
              filter === value
                ? "or-filter active"
                : "or-filter"
            }
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* REQUEST LIST */}
      {filteredRequests.length === 0 ? (
        <div className="or-empty">
          <h3>No stock requests found</h3>
          <p>New sales employee requests will appear here.</p>
        </div>
      ) : (
        <div className="or-request-list">

          {filteredRequests.map((request) => (
            <div className="or-request-card" key={request.id}>

              <div className="or-request-header">
                <div>
                  <h3>
                    Request #{request.id.slice(0, 8)}
                  </h3>

                  <p>
                    Submitted: {formatDate(request.createdAt)}
                  </p>
                </div>

                <span className={`or-status ${getStatusClass(request.status)}`}>
                  {request.status}
                </span>
              </div>

              {/* EMPLOYEE DETAILS */}
              <div className="or-employee-details">

                <div>
                  <span>Employee</span>
                  <strong>{request.requestedByName || "-"}</strong>
                </div>

                <div>
                  <span>Floor</span>
                  <strong>{request.floorName || "-"}</strong>
                </div>

                <div>
                  <span>Counter</span>
                  <strong>{request.counterName || "-"}</strong>
                </div>

              </div>

              {/* PRODUCTS */}
              <div className="or-products-section">
                <h4>Requested Products</h4>

                <div className="or-table-wrapper">
                  <table className="or-products-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>CSN</th>
                        <th>Requested Qty</th>
                        <th>Approved Qty</th>
                      </tr>
                    </thead>

                    <tbody>
                      {(request.items || []).map((item, index) => (
                        <tr key={`${request.id}_${item.productId}`}>
                          <td>{item.productName}</td>
                          <td>{item.csnNumber || "-"}</td>
                          <td>
                            {item.requestedQuantity} {item.unit}
                          </td>
                          <td>
                            {request.status === "pending" ? (
                              <input
                                className="or-quantity-input"
                                type="number"
                                min="0"
                                max={item.requestedQuantity}
                                step="any"
                                value={
                                  approvedQuantities[
                                    `${request.id}_${index}`
                                  ] ?? String(item.requestedQuantity)
                                }
                                onChange={(e) =>
                                  handleQuantityChange(
                                    request.id,
                                    index,
                                    e.target.value
                                  )
                                }
                              />
                            ) : (
                              `${item.approvedQuantity ?? 0} ${item.unit}`
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* REMARKS */}
              {request.status === "pending" && (
                <div className="or-remarks-section">
                  <label>Admin Remarks</label>

                  <textarea
                    value={remarks[request.id] || ""}
                    onChange={(e) =>
                      setRemarks((previous) => ({
                        ...previous,
                        [request.id]: e.target.value,
                      }))
                    }
                    placeholder="Enter approval or rejection remarks..."
                    rows={2}
                  />
                </div>
              )}

              {request.adminRemarks && (
                <div className="or-admin-remarks">
                  <strong>Admin Remarks:</strong>
                  <p>{request.adminRemarks}</p>
                </div>
              )}

              {/* ACTIONS */}
              {request.status === "pending" && (
                <div className="or-actions">

                  <button
                    className="or-approve-button"
                    disabled={processingId === request.id}
                    onClick={() => handleApprove(request)}
                  >
                    {processingId === request.id
                      ? "Processing..."
                      : "Approve Request"}
                  </button>

                  <button
                    className="or-reject-button"
                    disabled={processingId === request.id}
                    onClick={() => handleReject(request)}
                  >
                    Reject
                  </button>

                </div>
              )}

              {request.status !== "pending" && (
                <div className="or-processed-info">
                  This request has been processed.
                </div>
              )}

            </div>
          ))}

        </div>
      )}

    </div>
  );
}
