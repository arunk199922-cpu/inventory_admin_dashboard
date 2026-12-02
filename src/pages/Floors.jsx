
import React, { useEffect, useState } from "react";

import {
  createFloor,
  getFloors,
  updateFloor,
  toggleFloorStatus,
  removeFloor,
} from "../services/floorService";

import "../styles/Floors.css";

export default function Floors() {
  const [floors, setFloors] = useState([]);
  const [towerName, setTowerName] = useState("Tower A");
  const [floorName, setFloorName] = useState("");
  const [floorNumber, setFloorNumber] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadFloors = async () => {
    try {
      setLoading(true);
      const data = await getFloors();
      setFloors(data);
    } catch (err) {
      setError(err.message || "Failed to load floors.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFloors();
  }, []);

  const resetForm = () => {
    setTowerName("Tower A");
    setFloorName("");
    setFloorNumber("");
    setEditingId(null);
  };

  
const handleSubmit = async (e) => {
  e.preventDefault();

  setError("");
  setSuccess("");

  if (!towerName.trim() || !floorName.trim() || floorNumber === "") {
    setError("Please enter tower name, floor name, and floor number.");
    return;
  }

  try {
    setLoading(true);

    console.log("Creating floor...");
    if (editingId) {
      await updateFloor(editingId, floorName, floorNumber, towerName);
      setSuccess("Floor updated successfully.");
    } else {
      await createFloor(floorName, floorNumber, towerName);
      setSuccess("Floor created successfully.");
    }

    resetForm();
    await loadFloors();

  } catch (err) {
    console.error("Floor save error:", err);
    setError(err.message || "Failed to save floor.");
  } finally {
    setLoading(false);
  }
};


  const handleEdit = (floor) => {
    setEditingId(floor.id);
    setTowerName(floor.towerName || "Tower A");
    setFloorName(floor.floorName);
    setFloorNumber(String(floor.floorNumber));
    setError("");
    setSuccess("");
  };

  const handleToggleStatus = async (floor) => {
    try {
      setError("");
      await toggleFloorStatus(floor.id, floor.isActive);
      setSuccess("Floor status updated.");
      await loadFloors();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this floor?"
    );

    if (!confirmed) return;

    try {
      setError("");
      await removeFloor(id);
      setSuccess("Floor deleted successfully.");
      await loadFloors();
    } catch (err) {
      setError(err.message || "Unable to delete floor.");
    }
  };

  return (
    <div className="floors-page">
      <div className="floors-header">
        <div>
          <h1>Floor Management</h1>
          <p>Create and manage floors for each tower.</p>
        </div>
        <span className="floor-count">
          Total Floors: {floors.length}
        </span>
      </div>

      <div className="floor-form-card">
        <h2>{editingId ? "Edit Floor" : "Add New Floor"}</h2>

        <form onSubmit={handleSubmit}>
          <div className="floor-form-grid">
            <div className="form-group">
              <label>Tower Name</label>
              <input
                type="text"
                placeholder="Example: Tower A"
                value={towerName}
                onChange={(e) => setTowerName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Floor Name</label>
              <input
                type="text"
                placeholder="Example: First Floor"
                value={floorName}
                onChange={(e) => setFloorName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Floor Number</label>
              <input
                type="number"
                min="0"
                step="1"
                placeholder="Example: 1"
                value={floorNumber}
                onChange={(e) => setFloorNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" disabled={loading}>
              {loading
                ? "Please wait..."
                : editingId
                ? "Update Floor"
                : "Create Floor"}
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

      {error && <div className="message error">{error}</div>}
      {success && <div className="message success">{success}</div>}

      <div className="floor-table-card">
        <h2>Floor List</h2>

        {loading && floors.length === 0 ? (
          <p>Loading floors...</p>
        ) : floors.length === 0 ? (
          <p>No floors found. Create your first floor.</p>
        ) : (
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Tower</th>
                  <th>Floor Number</th>
                  <th>Floor Name</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {floors.map((floor) => (
                  <tr key={floor.id}>
                    <td>{floor.towerName || "Tower A"}</td>
                    <td>{floor.floorNumber}</td>
                    <td>{floor.floorName}</td>
                    <td>
                      <span
                        className={
                          floor.isActive
                            ? "status active"
                            : "status inactive"
                        }
                      >
                        {floor.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td className="action-buttons">
                      <button
                        type="button"
                        onClick={() => handleEdit(floor)}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleStatus(floor)}
                      >
                        {floor.isActive ? "Deactivate" : "Activate"}
                      </button>

                      <button
                        type="button"
                        className="delete-btn"
                        onClick={() => handleDelete(floor.id)}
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
