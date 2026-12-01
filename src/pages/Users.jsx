
import React, { useEffect, useMemo, useState } from "react";

import { getFloors } from "../services/floorService";
import { getCounters } from "../services/counterService";

import {
  getSalesUsers,
  assignUserLocations,
  removeUserAssignment,
} from "../services/userService";

import "../styles/Users.css";

export default function Users() {
  const [users, setUsers] = useState([]);
  const [floors, setFloors] = useState([]);
  const [countersByFloor, setCountersByFloor] = useState({});

  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedLocations, setSelectedLocations] = useState({});

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [userData, floorData] = await Promise.all([
        getSalesUsers(),
        getFloors(),
      ]);

      const activeFloors = floorData.filter(
        (floor) => floor.isActive === true
      );

      setUsers(userData);
      setFloors(activeFloors);

      // Load counters for every active floor
      const counterResults = await Promise.all(
        activeFloors.map(async (floor) => {
          const data = await getCounters(floor.id);

          return [
            floor.id,
            data.filter((counter) => counter.isActive === true),
          ];
        })
      );

      setCountersByFloor(
        Object.fromEntries(counterResults)
      );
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

  const filteredUsers = useMemo(() => {
    const value = search.trim().toLowerCase();

    if (!value) return users;

    return users.filter((user) =>
      [user.name, user.email, user.phone].some((field) =>
        String(field || "").toLowerCase().includes(value)
      )
    );
  }, [users, search]);

  const getUserAssignments = (user) => {
    // New assignment structure
    if (Array.isArray(user.assignedLocations)) {
      return user.assignedLocations;
    }

    // Support old users until they are migrated
    if (user.floorId && user.counterId) {
      return [
        {
          floorId: user.floorId,
          floorName: user.floorName || "",
          counterIds: [user.counterId],
          counters: [
            {
              id: user.counterId,
              name: user.counterName || "",
            },
          ],
        },
      ];
    }

    return [];
  };

  const handleAssignClick = (user) => {
    setSelectedUser(user);
    setError("");
    setSuccess("");

    const existingAssignments = getUserAssignments(user);

    const selection = {};

    existingAssignments.forEach((assignment) => {
      selection[assignment.floorId] = [
        ...(assignment.counterIds || []),
      ];
    });

    setSelectedLocations(selection);
  };

  const toggleFloorCounter = (floorId, counterId) => {
    setSelectedLocations((previous) => {
      const current = previous[floorId] || [];

      const updated = current.includes(counterId)
        ? current.filter((id) => id !== counterId)
        : [...current, counterId];

      return {
        ...previous,
        [floorId]: updated,
      };
    });
  };

  const handleAssign = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedUser) {
      setError("Please select a sales user.");
      return;
    }

    const assignments = Object.entries(selectedLocations)
      .filter(([, counterIds]) => counterIds.length > 0)
      .map(([floorId, counterIds]) => ({
        floorId,
        counterIds,
      }));

    if (assignments.length === 0) {
      setError("Please select at least one floor and counter.");
      return;
    }

    try {
      setLoading(true);

      await assignUserLocations(
        selectedUser.id,
        assignments
      );

      setSuccess(
        `${selectedUser.name || "User"} assigned successfully.`
      );

      setSelectedUser(null);
      setSelectedLocations({});

      await loadData();
    } catch (err) {
      console.error("User assignment error:", err);
      setError(err.message || "Failed to assign user.");
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveAssignment = async (user) => {
    const confirmed = window.confirm(
      `Remove all floor and counter assignments for ${user.name || "this user"}?`
    );

    if (!confirmed) return;

    try {
      setLoading(true);
      setError("");
      setSuccess("");

      await removeUserAssignment(user.id);

      setSuccess("User assignments removed successfully.");

      if (selectedUser?.id === user.id) {
        setSelectedUser(null);
        setSelectedLocations({});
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
    setSelectedLocations({});
    setError("");
  };

  const hasAssignments = (user) =>
    getUserAssignments(user).some(
      (assignment) => (assignment.counterIds || []).length > 0
    );

  const formatAssignments = (user) => {
    const assignments = getUserAssignments(user);

    if (!assignments.length) {
      return (
        <span className="not-assigned">Not Assigned</span>
      );
    }

    return assignments.map((assignment) => (
      <div
        key={assignment.floorId}
        style={{ marginBottom: "8px" }}
      >
        <strong>{assignment.floorName || assignment.floorId}</strong>

        <div style={{ marginTop: "4px" }}>
          {(assignment.counters || []).length > 0
            ? assignment.counters
                .map((counter) => counter.name || counter.id)
                .join(", ")
            : (assignment.counterIds || []).join(", ")}
        </div>
      </div>
    ));
  };

  return (
    <div className="users-page">
      <div className="users-header">
        <div>
          <h1>User Management</h1>
          <p>
            Manage sales employees and assign multiple floors
            and counters.
          </p>
        </div>

        <div className="users-total">
          Total Users: {users.length}
        </div>
      </div>

      {error && (
        <div className="user-message error">{error}</div>
      )}

      {success && (
        <div className="user-message success">{success}</div>
      )}

      {selectedUser && (
        <div className="user-assignment-card">
          <div className="assignment-heading">
            <div>
              <h2>Assign Floors and Counters</h2>
              <p>
                Employee:{" "}
                <strong>
                  {selectedUser.name || selectedUser.email}
                </strong>
              </p>
              <small>
                Select multiple floors and counters for this
                salesperson.
              </small>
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
            {floors.length === 0 ? (
              <p>No active floors available.</p>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(240px, 1fr))",
                  gap: "16px",
                }}
              >
                {floors.map((floor) => {
                  const floorCounters =
                    countersByFloor[floor.id] || [];

                  const selectedCounterIds =
                    selectedLocations[floor.id] || [];

                  return (
                    <div
                      key={floor.id}
                      style={{
                        border: "1px solid #ddd",
                        borderRadius: "8px",
                        padding: "14px",
                      }}
                    >
                      <h3>{floor.floorName}</h3>

                      {floorCounters.length === 0 ? (
                        <small>
                          No active counters available.
                        </small>
                      ) : (
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px",
                          }}
                        >
                          {floorCounters.map((counter) => (
                            <label
                              key={counter.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                cursor: "pointer",
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={selectedCounterIds.includes(
                                  counter.id
                                )}
                                onChange={() =>
                                  toggleFloorCounter(
                                    floor.id,
                                    counter.id
                                  )
                                }
                              />

                              {counter.counterName}
                            </label>
                          ))}
                        </div>
                      )}

                      <small>
                        {selectedCounterIds.length} counter(s)
                        selected
                      </small>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="assignment-actions">
              <button
                type="submit"
                disabled={
                  loading ||
                  !Object.values(selectedLocations).some(
                    (ids) => ids.length > 0
                  )
                }
              >
                {loading ? "Saving..." : "Save Assignments"}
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
                  <th>Assigned Floors and Counters</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name || "-"}</td>
                    <td>{user.email || "-"}</td>
                    <td>{user.phone || "-"}</td>

                    <td>{formatAssignments(user)}</td>

                    <td className="user-actions">
                      <button
                        type="button"
                        onClick={() => handleAssignClick(user)}
                      >
                        {hasAssignments(user)
                          ? "Edit Assignments"
                          : "Assign"}
                      </button>

                      {hasAssignments(user) && (
                        <button
                          type="button"
                          className="remove-btn"
                          onClick={() =>
                            handleRemoveAssignment(user)
                          }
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
