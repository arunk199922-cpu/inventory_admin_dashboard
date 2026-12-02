
import React, { useEffect, useState } from "react";
import {
  BrowserRouter,
  NavLink,
  useNavigate,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import { auth, db } from "./firebase";
import Login from "./pages/Login";
import Counters from "./pages/Counters";
import Products from "./pages/Products";
import Floors from "./pages/Floors";
import Users from "./pages/Users";
import WarehouseInventory from "./pages/WarehouseInventory";
import CounterInventory from "./pages/CounterInventory";
import OrderRequests from "./pages/OrderRequests";
import DispatchStock from "./pages/DispatchStock";
import Dashboard from "./pages/Dashboard";
import CounterSessionHistory from "./pages/CounterSessionHistory";

// --------------------------------------
// SIDEBAR STYLES
// --------------------------------------

const menuStyle = ({ isActive }) => ({
  display: "flex",
  alignItems: "center",
  padding: "12px 15px",
  borderRadius: "8px",
  color: isActive ? "#ffffff" : "#cbd5e1",
  background: isActive ? "#2563eb" : "transparent",
  textDecoration: "none",
  fontSize: "14px",
  fontWeight: isActive ? "600" : "400",
  transition: "all 0.2s ease",
});

// --------------------------------------
// SIDEBAR LINK
// --------------------------------------

function SidebarLink({ to, children }) {
  return (
    <NavLink to={to} end style={menuStyle}>
      {children}
    </NavLink>
  );
}

// --------------------------------------
// SIDEBAR SECTION
// --------------------------------------

function SidebarSection({ title, children }) {
  return (
    <div style={{ marginBottom: 22 }}>
      <p
        style={{
          fontSize: "11px",
          fontWeight: "700",
          color: "#94a3b8",
          letterSpacing: "1px",
          paddingLeft: 12,
          marginBottom: 10,
        }}
      >
        {title}
      </p>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 5,
        }}
      >
        {children}
      </div>
    </div>
  );
}

// --------------------------------------
// ADMIN LAYOUT
// --------------------------------------

function AdminLayout() {
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    try {
      setLoggingOut(true);
      await signOut(auth);
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
      alert("Logout failed. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: "#F4F7FB",
      }}
    >
      {/* SIDEBAR */}

      <aside
        style={{
          width: 250,
          minWidth: 250,
          display: "flex",
          flexDirection: "column",
          background: "#172554",
          color: "#ffffff",
          padding: "25px 15px",
          boxSizing: "border-box",
        }}
      >
        {/* LOGO */}

        <div
          style={{
            padding: "5px 10px 25px",
            borderBottom: "1px solid #334155",
            marginBottom: 25,
          }}
        >
          <h2
            style={{
              fontSize: 21,
              margin: 0,
              fontWeight: 700,
            }}
          >
            Inventory Admin
          </h2>

          <p
            style={{
              color: "#94a3b8",
              fontSize: 12,
              marginTop: 7,
              marginBottom: 0,
            }}
          >
            Stock Management System
          </p>
        </div>

        {/* NAVIGATION */}

        <nav>
          <SidebarLink to="/dashboard">
            Dashboard
          </SidebarLink>

          <SidebarSection title="MASTER MANAGEMENT">
            <SidebarLink to="/dashboard/users">
              User Management
            </SidebarLink>

            <SidebarLink to="/dashboard/floors">
              Floor Management
            </SidebarLink>

            <SidebarLink to="/dashboard/counters">
              Counter Management
            </SidebarLink>

            <SidebarLink to="/dashboard/products">
              Product Management
            </SidebarLink>
          </SidebarSection>

          <SidebarSection title="INVENTORY MANAGEMENT">
            <SidebarLink to="/dashboard/warehouse-inventory">
              Warehouse Inventory
            </SidebarLink>

            <SidebarLink to="/dashboard/counter-inventory">
              Counter Inventory
            </SidebarLink>
          </SidebarSection>

          <SidebarSection title="ORDER MANAGEMENT">
            <SidebarLink to="/dashboard/order-requests">
              Order Requests
            </SidebarLink>

            <SidebarLink to="/dashboard/dispatch-stock">
              Dispatch Stock
            </SidebarLink>
          </SidebarSection>

          <SidebarSection title="SESSION MANAGEMENT">
            <SidebarLink to="/dashboard/counter-session-history">
              Counter Session History
            </SidebarLink>
          </SidebarSection>

          {/* LOGOUT BUTTON */}

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              width: "100%",
              marginTop: "auto",
              padding: "12px 15px",
              border: "1px solid #334155",
              borderRadius: 8,
              color: "#e2e8f0",
              background: "transparent",
              fontSize: 14,
              textAlign: "left",
              cursor: loggingOut ? "wait" : "pointer",
              opacity: loggingOut ? 0.65 : 1,
            }}
          >
            <span aria-hidden="true">↪</span>
            {loggingOut ? "Logging out..." : "Logout"}
          </button>
        </nav>


      </aside>

      {/* MAIN CONTENT */}

      <main
        style={{
          flex: 1,
          minWidth: 0,
          background: "#F4F7FB",
          overflowY: "auto",
        }}
      >
        <Routes>
          {/* DASHBOARD HOME */}

          <Route index element={<Dashboard />} />

          {/* MASTER MANAGEMENT */}

          <Route path="users" element={<Users />} />

          <Route path="floors" element={<Floors />} />

          <Route path="counters" element={<Counters />} />

          <Route path="products" element={<Products />} />

          {/* INVENTORY MANAGEMENT */}

          <Route
            path="warehouse-inventory"
            element={<WarehouseInventory />}
          />

          <Route
            path="counter-inventory"
            element={<CounterInventory />}
          />

          {/* ORDER MANAGEMENT */}

          <Route
            path="order-requests"
            element={<OrderRequests />}
          />

          <Route
            path="dispatch-stock"
            element={<DispatchStock />}
          />

          <Route
            path="counter-session-history"
            element={<CounterSessionHistory />}
          />

          {/* INVALID ROUTE */}

          <Route
            path="*"
            element={<Navigate to="/dashboard" replace />}
          />
        </Routes>
      </main>
    </div>
  );
}

// --------------------------------------
// APP ROUTER
// --------------------------------------

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    let authCheck = 0;
    const unsubscribe = onAuthStateChanged(auth, async (authenticatedUser) => {
      const currentCheck = ++authCheck;
      setAuthReady(false);
      setAuthError(false);

      if (!authenticatedUser) {
        setUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const userSnapshot = await getDoc(doc(db, "users", authenticatedUser.uid));
        if (currentCheck === authCheck) {
          setUser(
            userSnapshot.exists() && userSnapshot.data().role === "superAdmin"
              ? authenticatedUser
              : null,
          );
        }
      } catch (error) {
        console.error("Failed to verify user access:", error);
        if (currentCheck === authCheck) {
          setUser(null);
          setAuthError(true);
        }
      } finally {
        if (currentCheck === authCheck) {
          setAuthReady(true);
        }
      }
    });

    return () => {
      authCheck += 1;
      unsubscribe();
    };
  }, []);

  if (!authReady) {
    return <div role="status">Loading...</div>;
  }

  if (authError) {
    return (
      <div role="alert">
        Unable to verify your account. Please refresh the page and try again.
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            user ? <Navigate to="/dashboard" replace /> : <Login />
          }
        />

        <Route
          path="/dashboard/*"
          element={
            user ? <AdminLayout /> : <Navigate to="/login" replace />
          }
        />

        <Route
          path="*"
          element={
            <Navigate to={user ? "/dashboard" : "/login"} replace />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
