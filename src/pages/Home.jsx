
import React from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/Home.css';

function Home() {
  const navigate = useNavigate();

  const handleLogout = () => {
    navigate('/login');
  };

  return (
    <div className="home-container">

      <nav className="navbar">
        <h2>Inventory Dashboard</h2>

        <button onClick={handleLogout}>
          Logout
        </button>
      </nav>

      <div className="dashboard-content">
        <h1>Welcome to Inventory Management!</h1>
        <p>You have successfully navigated to the home page.</p>

        <div className="dashboard-cards">
          <div className="dashboard-card">
            <h3>Total Products</h3>
            <h2>120</h2>
          </div>

          <div className="dashboard-card">
            <h3>Total Orders</h3>
            <h2>85</h2>
          </div>

          <div className="dashboard-card">
            <h3>Low Stock</h3>
            <h2>12</h2>
          </div>
        </div>
      </div>

    </div>
  );
}

export default Home;
