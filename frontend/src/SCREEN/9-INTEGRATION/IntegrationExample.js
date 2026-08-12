// Complete Integration Example Component
// src/SCREEN/9-INTEGRATION/IntegrationExample.js

import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useAreas } from '../../hooks/useFirebase';
import { useCrowdSensingIntegration } from '../../hooks/useCrowdSensingIntegration';
import './integration.css'; // Create this file

function RecenterMap({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
}

export function IntegrationExample() {
  const { areas, loading, error } = useAreas();
  const { areaStats, getAreasByDensity, searchAreas } = useCrowdSensingIntegration();
  const [selectedArea, setSelectedArea] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filteredAreas, setFilteredAreas] = useState([]);
  const [mapCenter, setMapCenter] = useState([33.6844, 73.0479]);
  const [mapZoom, setMapZoom] = useState(13);

  // Update filtered areas on search
  useEffect(() => {
    if (searchQuery.trim() === '') {
      setFilteredAreas(areas);
    } else {
      setFilteredAreas(searchAreas(searchQuery));
    }
  }, [searchQuery, areas]);

  const getColor = (density) => {
    const densityPercent = (density / 100) * 100;
    if (densityPercent > 70) return '#ef4444'; // Red
    if (densityPercent > 40) return '#f59e0b'; // Orange
    return '#22c55e'; // Green
  };

  const getStatus = (density) => {
    const densityPercent = (density / 100) * 100;
    if (densityPercent > 70) return 'Critical';
    if (densityPercent > 40) return 'High';
    return 'Normal';
  };

  const handleAreaClick = (area) => {
    setSelectedArea(area);
    setMapCenter([area.lat, area.lng]);
    setMapZoom(15);
  };

  if (loading) return <div className="loading">Loading areas from Firebase...</div>;
  if (error) return <div className="error">Error: {error.message}</div>;

  const crowdedAreas = getAreasByDensity(70, 100);
  const moderateAreas = getAreasByDensity(40, 70);

  return (
    <div className="integration-container">
      <header className="integration-header">
        <h1>🗺️ Crowd Sensing Integration Dashboard</h1>
        <p>Map + Chatbot + Firebase Real-time</p>
      </header>

      <div className="integration-content">
        {/* Left Sidebar - Statistics & Search */}
        <div className="left-panel">
          {/* Statistics Card */}
          <div className="stats-card">
            <h2>📊 Statistics</h2>
            <div className="stat-item">
              <span>Total Areas:</span>
              <strong>{areas.length}</strong>
            </div>
            <div className="stat-item">
              <span>Total Users:</span>
              <strong>{areaStats?.totalUsers || 0}</strong>
            </div>
            <div className="stat-item">
              <span>Total Devices:</span>
              <strong>{areaStats?.totalDevices || 0}</strong>
            </div>
            <div className="stat-item">
              <span>Average Density:</span>
              <strong>{areaStats?.averageDensity?.toFixed(1) || 0}%</strong>
            </div>
            <div className="stat-item">
              <span>Most Crowded:</span>
              <strong>{areaStats?.highestCrowdArea?.name || 'N/A'}</strong>
            </div>
          </div>

          {/* Search Bar */}
          <div className="search-box">
            <input
              type="text"
              placeholder="Search areas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
          </div>

          {/* Critical Areas Alert */}
          {crowdedAreas.length > 0 && (
            <div className="alert-card critical">
              <h3>🔴 Critical Areas ({crowdedAreas.length})</h3>
              <div className="area-list">
                {crowdedAreas.map((area) => (
                  <div
                    key={area.id}
                    className="area-item"
                    onClick={() => handleAreaClick(area)}
                  >
                    <strong>{area.name}</strong>
                    <p>{area.currentUserCount} users</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Moderate Areas */}
          {moderateAreas.length > 0 && (
            <div className="alert-card moderate">
              <h3>🟠 Moderate Areas ({moderateAreas.length})</h3>
              <div className="area-list">
                {moderateAreas.slice(0, 3).map((area) => (
                  <div
                    key={area.id}
                    className="area-item"
                    onClick={() => handleAreaClick(area)}
                  >
                    <strong>{area.name}</strong>
                    <p>{area.currentUserCount} users</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Center - Map */}
        <div className="map-panel">
          <MapContainer
            center={mapCenter}
            zoom={mapZoom}
            style={{ height: '100%', width: '100%' }}
          >
            <RecenterMap center={mapCenter} zoom={mapZoom} />
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; OpenStreetMap'
            />

            {filteredAreas.map((area) => (
              <CircleMarker
                key={area.id}
                center={[area.lat, area.lng]}
                radius={15 + (area.currentUserCount / 20)}
                pathOptions={{
                  fillColor: getColor(area.currentUserCount),
                  color: '#fff',
                  weight: 2,
                  fillOpacity: 0.7
                }}
                eventHandlers={{
                  click: () => handleAreaClick(area)
                }}
              >
                <Popup>
                  <div className="popup-content">
                    <strong>{area.name}</strong>
                    <hr />
                    <p>📍 Users: {area.currentUserCount}</p>
                    <p>📱 Devices: {area.observedDevices}</p>
                    <p>👻 Unseen: {area.estimatedUnseenDevices}</p>
                    <p>📊 Density: {(area.currentUserCount / 100 * 100).toFixed(1)}%</p>
                    <p>🟢 Status: {getStatus(area.currentUserCount)}</p>
                    <p>⏰ {new Date(area.lastUpdated).toLocaleTimeString()}</p>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </div>

        {/* Right Sidebar - Selected Area Details */}
        <div className="right-panel">
          {selectedArea ? (
            <div className="area-details-card">
              <h2>{selectedArea.name}</h2>
              <div className="detail-section">
                <h3>📍 Location</h3>
                <p>Latitude: {selectedArea.lat.toFixed(6)}</p>
                <p>Longitude: {selectedArea.lng.toFixed(6)}</p>
              </div>

              <div className="detail-section">
                <h3>👥 Crowd Information</h3>
                <div className="stat-row">
                  <span>Current Users:</span>
                  <strong>{selectedArea.currentUserCount}</strong>
                </div>
                <div className="stat-row">
                  <span>Observed Devices:</span>
                  <strong>{selectedArea.observedDevices}</strong>
                </div>
                <div className="stat-row">
                  <span>Unseen Devices:</span>
                  <strong>{selectedArea.estimatedUnseenDevices}</strong>
                </div>
                <div className="stat-row">
                  <span>Density:</span>
                  <strong>{(selectedArea.currentUserCount / 100 * 100).toFixed(1)}%</strong>
                </div>
              </div>

              <div className="detail-section">
                <h3>📊 Status</h3>
                <div className={`status-badge ${getStatus(selectedArea.currentUserCount).toLowerCase()}`}>
                  {getStatus(selectedArea.currentUserCount)}
                </div>
              </div>

              <div className="detail-section">
                <h3>🔍 Source Info</h3>
                <p>Source: {selectedArea.source || 'N/A'}</p>
                <p>Confidence: {selectedArea.confidence || 'N/A'}</p>
              </div>

              <div className="detail-section">
                <h3>⏰ Last Updated</h3>
                <p>{new Date(selectedArea.lastUpdated).toLocaleString()}</p>
                <p className="text-small">
                  ({Math.floor((Date.now() - selectedArea.lastUpdated) / 1000)} seconds ago)
                </p>
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <p>👈 Click on a marker or area to see details</p>
            </div>
          )}
        </div>
      </div>

      {/* Chatbot Hint */}
      <div className="chatbot-hint">
        <p>💬 Open the Chatbot tab to ask questions about areas or get recommendations!</p>
      </div>
    </div>
  );
}

export default IntegrationExample;
