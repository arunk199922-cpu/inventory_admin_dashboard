
import React, { useEffect, useState } from "react";

import {
  getDispatchRequests,
  dispatchOrderStock,
} from "../services/dispatchService";

import "../styles/DispatchStock.css";

export default function DispatchStock() {
  const [requests, setRequests] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [remarks, setRemarks] = useState({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  const loadRequests = async () => {
    try {
      setLoading(true);

      const data = await getDispatchRequests();
      setRequests(data);

      const initial = {};

      data.forEach((request) => {
        (request.items || []).forEach((item, index) => {
          const approved = Number(item.approvedQuantity || 0);
          const dispatched = Number(item.dispatchedQuantity || 0);
          const remaining = Math.max(0, approved - dispatched);

          initial[`${request.id}_${index}`] = String(remaining);
        });
      });

      setQuantities(initial);
    } catch (error) {
      console.error("Load dispatch requests error:", error);
      alert(error.message || "Unable to load dispatch requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleQuantityChange = (requestId, index, value) => {
    if (value !== "" && !/^\d*\.?\d*$/.test(value)) {
      return;
    }

    setQuantities((previous) => ({
      ...previous,
      [`${requestId}_${index}`]: value,
    }));
  };

  const handleDispatch = async (request) => {
    try {
      const dispatchItems = (request.items || []).map((item, index) => ({
        productId: item.productId,
        dispatchQuantity: Number(
          quantities[`${request.id}_${index}`] ?? 0
        ),
      }));

      if (
        dispatchItems.some(
          (item) =>
            !Number.isFinite(item.dispatchQuantity) ||
            item.dispatchQuantity < 0
        )
      ) {
        alert("Enter valid dispatch quantities.");
        return;
      }

      if (!dispatchItems.some((item) => item.dispatchQuantity > 0)) {
        alert("Enter at least one dispatch quantity.");
        return;
      }

      const confirmed = window.confirm(
        "Are you sure you want to dispatch the selected stock?"
      );

      if (!confirmed) return;

      setProcessingId(request.id);

      const dispatchId = await dispatchOrderStock(
        request.id,
        dispatchItems,
        remarks[request.id] || ""
      );

      alert(`Stock dispatched successfully.\nBatch ID: ${dispatchId}`);

      setRemarks((previous) => ({
        ...previous,
        [request.id]: "",
      }));

      await loadRequests();
    } catch (error) {
      console.error("Dispatch stock error:", error);
      alert(error.message || "Unable to dispatch stock.");
    } finally {
      setProcessingId(null);
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp?.toDate) return "Processing";
    return timestamp.toDate().toLocaleString("en-IN");
  };

  if (loading) {
    return (
      <div className="dispatch-loading">
        Loading approved stock requests...
      </div>
    );
  }

  return (
    <div className="dispatch-page">

      <div className="dispatch-header">
        <div>
          <h1>Dispatch Stock</h1>
          <p>
            Dispatch approved warehouse stock to assigned counters.
          </p>
        </div>

        <button
          className="dispatch-refresh"
          onClick={loadRequests}
        >
          Refresh
        </button>
      </div>

      <div className="dispatch-summary">
        <div className="dispatch-summary-card">
          <span>Ready for Dispatch</span>
          <h2>{requests.length}</h2>
        </div>
      </div>

      {requests.length === 0 ? (
        <div className="dispatch-empty">
          <h3>No approved requests available</h3>
          <p>
            Requests approved by the admin will appear here.
          </p>
        </div>
      ) : (
        <div className="dispatch-list">

          {requests.map((request) => (
            <div className="dispatch-card" key={request.id}>

              <div className="dispatch-card-header">
                <div>
                  <h3>
                    Request #{request.id.slice(0, 8)}
                  </h3>

                  <p>
                    Approved: {formatDate(request.approvedAt)}
                  </p>
                </div>

                <span className={`dispatch-status ${request.status}`}>
                  {request.status}
                </span>
              </div>

              <div className="dispatch-employee-details">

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

              <h4>Products to Dispatch</h4>

              <div className="dispatch-table-wrapper">
                <table className="dispatch-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Requested</th>
                      <th>Approved</th>
                      <th>Already Dispatched</th>
                      <th>Remaining</th>
                      <th>Dispatch Now</th>
                    </tr>
                  </thead>

                  <tbody>
                    {(request.items || []).map((item, index) => {
                      const approved = Number(item.approvedQuantity || 0);
                      const dispatched = Number(item.dispatchedQuantity || 0);
                      const remaining = Math.max(0, approved - dispatched);

                      return (
                        <tr key={`${request.id}_${item.productId}`}>
                          <td>{item.productName}</td>

                          <td>
                            {item.requestedQuantity} {item.unit}
                          </td>

                          <td>
                            {approved} {item.unit}
                          </td>

                          <td>
                            {dispatched} {item.unit}
                          </td>

                          <td>
                            {remaining} {item.unit}
                          </td>

                          <td>
                            {remaining > 0 ? (
                              <input
                                type="number"
                                min="0"
                                max={remaining}
                                step="any"
                                className="dispatch-quantity"
                                value={
                                  quantities[
                                    `${request.id}_${index}`
                                  ] ?? String(remaining)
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
                              <span className="dispatch-complete">
                                Completed
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="dispatch-remarks">
                <label>Dispatch Remarks</label>

                <textarea
                  rows={2}
                  value={remarks[request.id] || ""}
                  onChange={(e) =>
                    setRemarks((previous) => ({
                      ...previous,
                      [request.id]: e.target.value,
                    }))
                  }
                  placeholder="Enter dispatch details..."
                />
              </div>

              <div className="dispatch-actions">
                <button
                  disabled={processingId === request.id}
                  onClick={() => handleDispatch(request)}
                >
                  {processingId === request.id
                    ? "Dispatching..."
                    : "Dispatch Selected Stock"}
                </button>
              </div>

            </div>
          ))}

        </div>
      )}

    </div>
  );
}
