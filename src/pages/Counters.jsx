
import React, { useEffect, useState } from "react";

import { getFloors } from "../services/floorService";

import {
  createCounter,
  getCounters,
  updateCounter,
  toggleCounterStatus,
  removeCounter,
} from "../services/counterService";

import "../styles/Counters.css";

export default function Counters() {
  const [floors, setFloors] = useState([]);
  const [counters, setCounters] = useState([]);

  const [counterName, setCounterName] = useState("");
  const [floorId, setFloorId] = useState("");
  const [location, setLocation] = useState("");

  const [editingId, setEditingId] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Load active floors
  const loadFloors = async () => {
    try {
      const data = await getFloors();
      const activeFloors = data.filter((floor) => floor.isActive);

      setFloors(activeFloors);

      if (activeFloors.length > 0 && !floorId) {
        setFloorId(activeFloors[0].id);
      }
    } catch (err) {
      console.error("Floor loading error:", err);
      setError("Failed to load floors.");
    }
  };

  // Load counters
  const loadCounters = async (selectedFloorId = floorId) => {
    try {
      setLoading(true);

      const data = await getCounters(
        selectedFloorId || null
      );

      setCounters(data);
    } catch (err) {
      console.error("Counter loading error:", err);
      setError(err.message || "Failed to load counters.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFloors();
  }, []);

  useEffect(() => {
    if (floorId) {
      loadCounters(floorId);
    } else {
      setCounters([]);
    }
  }, [floorId]);

  const resetForm = () => {
    setCounterName("");
    setLocation("");
    setEditingId(null);
  };

  // Create / Update counter
  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!counterName.trim() || !floorId) {
      setError("Please enter counter name and select a floor.");
      return;
    }

    try {
      setLoading(true);

      if (editingId) {
        await updateCounter(
          editingId,
          counterName,
          floorId,
          location
        );

        setSuccess("Counter updated successfully.");
      } else {
        await createCounter(
          counterName,
          floorId,
          location
        );

        setSuccess("Counter created successfully.");
      }

      resetForm();

      await loadCounters(floorId);
    } catch (err) {
      console.error("Counter submit error:", err);
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // Edit counter
  const handleEdit = (counter) => {
    setEditingId(counter.id);
    setCounterName(counter.counterName);
    setFloorId(counter.floorId);
    setLocation(counter.location || "");

    setError("");
    setSuccess("");
  };

  // Activate / Deactivate counter
  const handleToggleStatus = async (counter) => {
    try {
      setError("");
      setSuccess("");

      await toggleCounterStatus(
        counter.id,
        counter.isActive
      );

      setSuccess("Counter status updated.");

      await loadCounters(floorId);
    } catch (err) {
      console.error("Counter status error:", err);
      setError(err.message || "Failed to update status.");
    }
  };

  // Delete counter
  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this counter?"
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await removeCounter(id);

      setSuccess("Counter deleted successfully.");

      await loadCounters(floorId);
    } catch (err) {
      console.error("Counter delete error:", err);
      setError(err.message || "Unable to delete counter.");
    }
  };

  return (
    <div className="counters-page">

      <div className="counters-header">
        <div>
          <h1>Counter Management</h1>
          <p>Create and manage counters under each floor.</p>
        </div>

        <span className="counter-count">
          Total Counters: {counters.length}
        </span>
      </div>

      {/* Counter Form */}
      <div className="counter-form-card">

        <h2>
          {editingId ? "Edit Counter" : "Add New Counter"}
        </h2>

        <form onSubmit={handleSubmit}>

          <div className="counter-form-grid">

            <div className="form-group">
              <label>Select Floor</label>

              <select
                value={floorId}
                onChange={(e) => setFloorId(e.target.value)}
                required
              >
                <option value="">Select Floor</option>

                {floors.map((floor) => (
                  <option key={floor.id} value={floor.id}>
                    {floor.towerName} - {floor.floorName} ({floor.floorNumber})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Counter Name</label>

              <input
                type="text"
                placeholder="Example: Counter 1"
                value={counterName}
                onChange={(e) => setCounterName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>Counter Location (Optional)</label>

              <input
                type="text"
                placeholder="Example: Near Reception"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>

          </div>

          <div className="counter-form-actions">

            <button
              type="submit"
              disabled={loading || floors.length === 0}
            >
              {loading
                ? "Please wait..."
                : editingId
                ? "Update Counter"
                : "Create Counter"}
            </button>

            {editingId && (
              <button
                type="button"
                className="cancel-btn"
                onClick={resetForm}
              >
                Cancel
              </button>
            )}

          </div>
        </form>
      </div>

      {error && (
        <div className="counter-message error">
          {error}
        </div>
      )}

      {success && (
        <div className="counter-message success">
          {success}
        </div>
      )}

      {/* Counter List */}
      <div className="counter-table-card">

        <div className="counter-list-header">
          <h2>Counter List</h2>

          <select
            value={floorId}
            onChange={(e) => setFloorId(e.target.value)}
          >
            <option value="">Select Floor</option>

            {floors.map((floor) => (
              <option key={floor.id} value={floor.id}>
                {floor.towerName} - {floor.floorName} ({floor.floorNumber})
              </option>
            ))}
          </select>
        </div>

        {floors.length === 0 ? (
          <p>Please create an active floor before adding counters.</p>
        ) : loading && counters.length === 0 ? (
          <p>Loading counters...</p>
        ) : counters.length === 0 ? (
          <p>No counters found under this floor.</p>
        ) : (

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Counter Name</th>
                  <th>Tower</th>
                  <th>Floor</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {counters.map((counter) => (
                  <tr key={counter.id}>

                    <td>{counter.counterName}</td>

                    <td>
                      {counter.towerName ||
                        floors.find((floor) => floor.id === counter.floorId)
                          ?.towerName ||
                        "Tower A"}
                    </td>

                    <td>{counter.floorName}</td>

                    <td>{counter.location || "-"}</td>

                    <td>
                      <span
                        className={
                          counter.isActive
                            ? "counter-status active"
                            : "counter-status inactive"
                        }
                      >
                        {counter.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td className="counter-actions">

                      <button
                        type="button"
                        onClick={() => handleEdit(counter)}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleStatus(counter)}
                      >
                        {counter.isActive
                          ? "Deactivate"
                          : "Activate"}
                      </button>

                      <button
                        type="button"
                        className="delete-btn"
                        onClick={() => handleDelete(counter.id)}
                      >
                        Delete
                      </button>

                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      </div>
    </div>
  );
}
