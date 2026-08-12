// Example Integration: src/SCREEN/7-DASH/dashWithFirebase.js
// Use this as a reference to integrate Firebase into your dashboard

import React, { useState } from 'react';
import { useSensorData } from '../../hooks/useFirebase';
import './dash.css';

function DashboardWithFirebase() {
  const { sensorData, loading, error, addData, updateData, deleteData } = useSensorData();
  const [newData, setNewData] = useState({
    latitude: '',
    longitude: '',
    temperature: '',
    humidity: '',
    location: ''
  });

  const handleAddData = async (e) => {
    e.preventDefault();
    const result = await addData(newData);
    if (result.success) {
      alert('Data added successfully!');
      setNewData({
        latitude: '',
        longitude: '',
        temperature: '',
        humidity: '',
        location: ''
      });
    } else {
      alert('Error adding data: ' + result.error.message);
    }
  };

  const handleDeleteData = async (id) => {
    if (window.confirm('Are you sure you want to delete this data?')) {
      const result = await deleteData(id);
      if (result.success) {
        alert('Data deleted successfully!');
      }
    }
  };

  if (loading) return <div>Loading data...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div className="dashboard">
      <h1>Dashboard - Firebase Integration</h1>

      {/* Add New Data Form */}
      <div className="form-section">
        <h2>Add New Sensor Data</h2>
        <form onSubmit={handleAddData}>
          <input
            type="number"
            placeholder="Latitude"
            step="0.0001"
            value={newData.latitude}
            onChange={(e) => setNewData({ ...newData, latitude: parseFloat(e.target.value) })}
            required
          />
          <input
            type="number"
            placeholder="Longitude"
            step="0.0001"
            value={newData.longitude}
            onChange={(e) => setNewData({ ...newData, longitude: parseFloat(e.target.value) })}
            required
          />
          <input
            type="number"
            placeholder="Temperature (°C)"
            step="0.1"
            value={newData.temperature}
            onChange={(e) => setNewData({ ...newData, temperature: parseFloat(e.target.value) })}
            required
          />
          <input
            type="number"
            placeholder="Humidity (%)"
            step="0.1"
            value={newData.humidity}
            onChange={(e) => setNewData({ ...newData, humidity: parseFloat(e.target.value) })}
            required
          />
          <input
            type="text"
            placeholder="Location Name"
            value={newData.location}
            onChange={(e) => setNewData({ ...newData, location: e.target.value })}
            required
          />
          <button type="submit">Add Data</button>
        </form>
      </div>

      {/* Display Sensor Data */}
      <div className="data-section">
        <h2>Sensor Data ({sensorData.length})</h2>
        {sensorData.length === 0 ? (
          <p>No data available</p>
        ) : (
          <div className="data-grid">
            {sensorData.map((item) => (
              <div key={item.id} className="data-card">
                <h3>{item.location}</h3>
                <p><strong>Temperature:</strong> {item.temperature}°C</p>
                <p><strong>Humidity:</strong> {item.humidity}%</p>
                <p><strong>Latitude:</strong> {item.latitude}</p>
                <p><strong>Longitude:</strong> {item.longitude}</p>
                <p><strong>Time:</strong> {new Date(item.timestamp).toLocaleString()}</p>
                <button 
                  className="delete-btn"
                  onClick={() => handleDeleteData(item.id)}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default DashboardWithFirebase;
