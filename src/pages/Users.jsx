
import React, { useEffect, useMemo, useState } from "react";

import { getFloors } from "../services/floorService";
import { getCounters } from "../services/counterService";

import {
  getSalesUsers,
  assignUserLocation,
  removeUserAssignment,
} from "../services/userService";

import "../styles/Users.css";

export default function Users() {
  const [users, setUsers] = useState([]);
  const [floors, setFloors] = useState([]);
  const [counters, setCounters] = useState([]);

  const [selectedUser, setSelectedUser] = useState(null);
  const [floorId, setFloorId] = useState("");
  const [counterId, setCounterId] = useState("");

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Load users and floors
  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [userData, floorData] = await Promise.all([
        getSalesUsers(),
        getFloors(),
      ]);

      setUsers(userData);
      setFloors(floorData.filter((floor) => floor.isActive));
    } catch (err) {
      console.error("User management loading error:", err);
      setError(err.message || "Failed to load data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Load counters whenever floor changes
  useEffect(() => {
    const loadFloorCounters = async () => {
      if (!floorId) {
        setCounters([]);
        setCounterId("");
        return;
      }

      try {
        const data = await getCounters(floorId);
        const activeCounters = data.filter(
          (counter) => counter.isActive
        );

        setCounters(activeCounters);
        setCounterId("");
      } catch (err) {
        console.error("Counter loading error:", err);
        setError(err.message || "Failed to load counters.");
      }
    };

    loadFloorCounters();
  }, [floorId]);

  // Search users
  const filteredUsers = useMemo(() => {
    const value = search.trim().toLowerCase();

    if (!value) return users;

    return users.filter((user) =>
      [user.name, user.email, user.phone]
        .some((field) =>
          String(field || "").toLowerCase().includes(value)
        )
    );
  }, [users, search]);

  // Open assignment form
  const handleAssignClick = async (user) => {
    setSelectedUser(user);
    setFloorId(user.floorId || "");
    setCounterId(user.counterId || "");
    setError("");
    setSuccess("");

    // Load the current floor's counters when editing
    if (user.floorId) {
      try {
        const data = await getCounters(user.floorId);
        setCounters(data.filter((counter) => counter.isActive));
      } catch (err) {
        setError(err.message || "Failed to load counters.");
      }
    } else {
      setCounters([]);
    }
  };

  // Save assignment
  const handleAssign = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedUser || !floorId || !counterId) {
      setError("Please select a floor and counter.");
      return;
    }

    try {
      setLoading(true);

      await assignUserLocation(
        selectedUser.id,
        floorId,
        counterId
      );

      setSuccess(
        `${selectedUser.name || "User"} assigned successfully.`
      );

      setSelectedUser(null);
      setFloorId("");
      setCounterId("");

      await loadData();
    } catch (err) {
      console.error("User assignment error:", err);
      setError(err.message || "Failed to assign user.");
    } finally {
      setLoading(false);
    }
  };

  // Remove assignment
  const handleRemoveAssignment = async (user) => {
    const confirmed = window.confirm(
      `Remove the floor and counter assignment for ${user.name || "this user"}?`
    );

    if (!confirmed) return;

    try {
      setLoading(true);
      setError("");
      setSuccess("");

      await removeUserAssignment(user.id);

      setSuccess("User assignment removed successfully.");

      if (selectedUser?.id === user.id) {
        setSelectedUser(null);
      }

      await loadData();
    } catch (err) {
      console.error("Remove assignment error:", err);
      setError(err.message || "Failed to remove assignment.");
    } finally {
      setLoading(false);
    }
  };

  const closeForm = () => {
    setSelectedUser(null);
    setFloorId("");
    setCounterId("");
    setError("");
  };

  return (
    <div className="users-page">

      {/* Header */}
      <div className="users-header">
        <div>
          <h1>User Management</h1>
          <p>Manage sales employees and assign their counters.</p>
        </div>

        <div className="users-total">
          Total Users: {users.length}
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="user-message error">
          {error}
        </div>
      )}

      {success && (
        <div className="user-message success">
          {success}
        </div>
      )}

      {/* Assignment Form */}
      {selectedUser && (
        <div className="user-assignment-card">

          <div className="assignment-heading">
            <div>
              <h2>Assign Floor and Counter</h2>
              <p>
                Employee: <strong>{selectedUser.name || selectedUser.email}</strong>
              </p>
            </div>

            <button
              type="button"
              className="close-btn"
              onClick={closeForm}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleAssign}>

            <div className="assignment-grid">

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
                      {floor.floorName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Select Counter</label>

                <select
                  value={counterId}
                  onChange={(e) => setCounterId(e.target.value)}
                  disabled={!floorId || counters.length === 0}
                  required
                >
                  <option value="">Select Counter</option>

                  {counters.map((counter) => (
                    <option key={counter.id} value={counter.id}>
                      {counter.counterName}
                    </option>
                  ))}
                </select>

                {floorId && counters.length === 0 && (
                  <small>No active counters available under this floor.</small>
                )}
              </div>

            </div>

            <div className="assignment-actions">
              <button
                type="submit"
                disabled={loading || !floorId || !counterId}
              >
                {loading ? "Saving..." : "Save Assignment"}
              </button>

              <button
                type="button"
                className="cancel-btn"
                onClick={closeForm}
              >
                Cancel
              </button>
            </div>

          </form>
        </div>
      )}

      {/* User List */}
      <div className="users-table-card">

        <div className="users-list-heading">
          <h2>Sales Employees</h2>

          <input
            type="text"
            placeholder="Search name, email or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {loading && users.length === 0 ? (
          <p>Loading users...</p>
        ) : filteredUsers.length === 0 ? (
          <p>No sales users found.</p>
        ) : (

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Assigned Floor</th>
                  <th>Assigned Counter</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((user) => (
                  <tr key={user.id}>

                    <td>{user.name || "-"}</td>

                    <td>{user.email || "-"}</td>

                    <td>{user.phone || "-"}</td>

                    <td>
                      {user.floorName || (
                        <span className="not-assigned">
                          Not Assigned
                        </span>
                      )}
                    </td>

                    <td>
                      {user.counterName || (
                        <span className="not-assigned">
                          Not Assigned
                        </span>
                      )}
                    </td>

                    <td className="user-actions">

                      <button
                        type="button"
                        onClick={() => handleAssignClick(user)}
                      >
                        {user.floorId ? "Change Assignment" : "Assign"}
                      </button>

                      {user.floorId && (
                        <button
                          type="button"
                          className="remove-btn"
                          onClick={() => handleRemoveAssignment(user)}
                        >
                          Remove
                        </button>
                      )}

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
