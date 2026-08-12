import React, { useState, useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet";
import L from 'leaflet';
import 'leaflet.heat';
import "leaflet/dist/leaflet.css";
import "./dash.css";
import { FaTimes } from "react-icons/fa";
import { useAreas } from "../../hooks/useFirebase";

// This helper function allows the buttons to move the map
function RecenterMap({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
}

function Dash() {
  const MONITORED_AREA_ID = 'home_test';
  const { areas, loading } = useAreas();
  const [mapConfig, setMapConfig] = useState({ center: [33.57389658282095, 73.06567336042858], zoom: 13 });
  const [locations, setLocations] = useState([]);
  const [isPrivileged, setIsPrivileged] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  const analyticsLocations = locations.some((loc) => loc.id === MONITORED_AREA_ID)
    ? locations.filter((loc) => loc.id === MONITORED_AREA_ID)
    : locations;

  const activeNodes = analyticsLocations.filter((loc) => {
    const timestamp = Number(loc.lastUpdated) || 0;
    const hasLiveData = (loc.currentUserCount || loc.observedDevices || loc.estimatedUnseenDevices) > 0;
    const isRecent = timestamp >= Date.now() - 5 * 60 * 1000; // 5 minutes
    return hasLiveData && isRecent;
  }).length;

  const activeNodesLabel = activeNodes > 0 ? `${activeNodes} active` : 'No live data';

  // Check if user is logged in as privileged user
  useEffect(() => {
    const currentUser = sessionStorage.getItem('currentUser');
    if (currentUser) {
      const userData = JSON.parse(currentUser);
      // Check if it's NOT a guest user
      const isGuest = userData.username?.includes('guest_') || userData.userType === 'guest';
      setIsPrivileged(!isGuest);
    }
  }, []);

  // Update locations from Firebase areas
  useEffect(() => {
    if (!areas || areas.length === 0) {
      setLocations([]);
      return;
    }

    console.log(`📌 Dash updating ${areas.length} areas at ${new Date().toLocaleTimeString()}`);

    const formattedLocations = areas
      .map((area) => {
        const currentUserCount = Number(area.currentUserCount) || 0;
        const observedDevices = Number(area.observedDevices) || 0;
        const estimatedUnseenDevices = Number(area.estimatedUnseenDevices) || 0;
        const lat = Number(area.lat);
        const lng = Number(area.lng);
        const denominator = observedDevices + estimatedUnseenDevices;
        const density = denominator > 0
          ? Math.min((currentUserCount / denominator) * 100, 100)
          : Math.min(currentUserCount, 100);

        return {
          id: area.id,
          name: area.name || area.id || 'Unknown Area',
          lat,
          lng,
          info: area.name || 'Crowd Sensing Area',
          currentUserCount,
          observedDevices,
          estimatedUnseenDevices,
          density,
          lastUpdated: Number(area.lastUpdated) || Date.now(),
          operatorBreakdown: area.operatorBreakdown || {},
          unseenByOperator: area.unseenByOperator || {}
        };
      })
      .filter((area) => Number.isFinite(area.lat) && Number.isFinite(area.lng));

    setLocations(formattedLocations);
  }, [areas]);

  // Handle window resize and map initialization
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 100);
    };

    window.addEventListener('resize', handleResize);
    
    if (window.innerWidth <= 768) {
      setTimeout(() => {
        const mapElement = document.querySelector('.Leaflet-container');
        if (mapElement) {
          mapElement.style.height = 'calc(100vh - 200px)';
        }
      }, 500);
    }

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const getColor = (d) => {
    if (d > 70) return "#ef4444"; // Red
    if (d > 40) return "#f59e0b"; // Orange
    return "#22c55e"; // Green
  };

  // Heatmap layer child component
  function HeatmapLayer({ points }) {
    const map = useMap();

    useEffect(() => {
      if (!map || !points || points.length === 0) return;

      const heatPoints = points
        .map(p => [p.lat, p.lng, Math.max(0.05, Math.min(1, (p.density || 0) / 100))])
        .filter(([lat, lng, intensity]) => Number.isFinite(lat) && Number.isFinite(lng) && intensity > 0);

      if (heatPoints.length === 0) return;

      let heat;
      let active = true;

      const createHeatLayer = () => {
        const mapSize = map.getSize?.();
        if (!mapSize || mapSize.x === 0 || mapSize.y === 0) {
          map.invalidateSize?.();
          setTimeout(() => {
            if (active) createHeatLayer();
          }, 100);
          return;
        }

        heat = L.heatLayer(heatPoints, {
          radius: 25,
          blur: 18,
          maxZoom: 17,
          gradient: { 0.2: '#22c55e', 0.5: '#f59e0b', 0.8: '#ef4444' }
        }).addTo(map);
      };

      createHeatLayer();

      return () => {
        active = false;
        if (heat) {
          try {
            map.removeLayer(heat);
          } catch (e) {}
        }
      };
    }, [map, points]);

    return null;
  }

  const handleExportSubmit = (e) => {
    e.preventDefault();
    const exportData = {
      ...exportForm,
      timestamp: new Date().toLocaleString(),
      locations: exportForm.location === "All Locations" 
        ? locations.map(loc => ({ name: loc.name, density: loc.density }))
        : locations.filter(loc => loc.name === exportForm.location)
    };
    
    console.log("Export Data:", exportData);
    
    // Create downloadable content based on format
    let content = "";
    let filename = "";
    let mimeType = "";
    
    if (exportForm.fileFormat === "CSV") {
      content = "Location,Density%,Status,Timestamp\n";
      exportData.locations.forEach(loc => {
        content += `${loc.name},${loc.density},${getStatus(loc.density)},${new Date().toLocaleString()}\n`;
      });
      filename = `crowd_data_${new Date().getTime()}.csv`;
      mimeType = "text/csv";
    } else if (exportForm.fileFormat === "JSON") {
      content = JSON.stringify(exportData, null, 2);
      filename = `crowd_data_${new Date().getTime()}.json`;
      mimeType = "application/json";
    }
    
    // Create and trigger download
    const blob = new Blob([content], { type: mimeType });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    
    alert(`✅ Data exported successfully as ${exportForm.fileFormat}!\n\nFile: ${filename}`);
    setShowExportPanel(false);
  };

  const getStatus = (density) => {
    if (density > 70) return "Critical";
    if (density > 40) return "High";
    return "Normal";
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setExportForm(prev => ({
      ...prev,
      [name]: value
    }));
  };

  return (
    <div className="Dash-container">

      <aside className="Dash-sidebar">
        <div className="Sidebar-header">
          <p> Live Feed</p>
        </div>

        <div className="Button-Section">
          <h3>Locations</h3>
          {locations.map(loc => (
            <button 
              key={loc.id} 
              className="map-nav-btn"
              onClick={() => setMapConfig({ center: [loc.lat, loc.lng], zoom: 15 })}
            >
              📍 {loc.name} <span style={{color: getColor(loc.density)}}>●</span>
            </button>
          ))}
        </div>

        <div className="Data-Summary">
          <div className="Stat-Box">
            <small>Active Nodes</small>
            <p className={activeNodes === 0 ? 'no-live-data' : ''}>{activeNodesLabel}</p>
          </div>
        </div>
      </aside>

      <main className="Dash-main">
        <div className="Map-wrapper">
          <MapContainer 
            center={mapConfig.center} 
            zoom={mapConfig.zoom} 
            className="Leaflet-container"
            style={{ height: isMobile ? '400px' : '100%' }}
          >
            <RecenterMap center={mapConfig.center} zoom={mapConfig.zoom} />
            
            {/* LIGHT MODE WHITE TILES */}
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; OpenStreetMap'
            />

            {/* Heatmap overlay (keeps in sync with Firebase-driven locations) */}
            <HeatmapLayer points={locations} />

            {locations.map((loc) => (
              <CircleMarker
                key={`${loc.id}-${loc.density}-${loc.lastUpdated}`}
                center={[loc.lat, loc.lng]}
                // make marker smaller and let heatmap convey intensity visually
                radius={8 + (loc.density / 20)}
                pathOptions={{
                  fillColor: getColor(loc.density),
                  color: "#fff",
                  weight: 1,
                  fillOpacity: 0.9
                }}
              >
                <Popup>
                  <strong>{loc.name}</strong><br/>
                  <div style={{fontSize: '12px', lineHeight: '1.6'}}>
                    <strong>Crowd Density:</strong> {loc.density.toFixed(1)}%<br/>
                    <strong>Current Users:</strong> {loc.currentUserCount}<br/>
                    <strong>Observed Devices:</strong> {loc.observedDevices}<br/>
                    <strong>Unseen Devices:</strong> {loc.estimatedUnseenDevices}<br/>
                    <strong>Status:</strong> {getStatus(loc.density)}<br/>
                    <strong>Location:</strong> {loc.lat.toFixed(4)}, {loc.lng.toFixed(4)}<br/>
                    <small>Updated: {new Date(loc.lastUpdated).toLocaleString()}</small>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </div>

      </main>
    </div>
  );
}

export default Dash;