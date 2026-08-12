import React, { useState, useEffect, useRef } from "react";
import "./dataanalytics.css";
import { FaFileExport, FaCalendar, FaTimes, FaDownload, FaClock, FaMapMarkerAlt, FaArrowUp, FaArrowDown } from "react-icons/fa";
import { useAreas } from "../../hooks/useFirebase";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell, BarChart, Bar, ReferenceLine, ResponsiveContainer } from "recharts";
import { database, ref, set, get, push, onValue } from "../../config/firebaseConfig";

function DataAnalytics() {
  // Firebase and Location State
  const { areas, loading } = useAreas();
  const [locations, setLocations] = useState([]);
  const [timelineEvents, setTimelineEvents] = useState([]);
  const [selectedTimelinePoint, setSelectedTimelinePoint] = useState(null);
  const [chartData, setChartData] = useState([]);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [selectedChartPoint, setSelectedChartPoint] = useState(null);
  const [selectedOperator, setSelectedOperator] = useState(null);
  const chartDataRef = useRef([]);
  
  // Export Form State
  const [showExportPanel, setShowExportPanel] = useState(false);
  const [exportForm, setExportForm] = useState({
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    location: "All Locations",
    dataType: "Crowd Density",
    fileFormat: "CSV",
    timeRange: "Last 24 Hours",
    startTime: "00:00",
    endTime: "23:59"
  });
  
  // UI State
  const [isPrivileged, setIsPrivileged] = useState(false);
  const timelineScrollRef = useRef(null);
  const lastSavedPointKeyRef = useRef(null);

  // Time Range and Aggregation State
  const [timeRange, setTimeRange] = useState('all'); // 'all', '1h', '24h', '7d', 'custom'
  const [aggregationLevel, setAggregationLevel] = useState('hourly'); // 'seconds', 'hourly', 'daily', 'weekly'
  const [customDateRange, setCustomDateRange] = useState({
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });

  // KPI Metrics State
  const [kpiMetrics, setKpiMetrics] = useState({
    currentUsers: 0,
    peakUsers: 0,
    averageDensity: 0,
    busiestOperator: '',
    userTrend: 0,
    operatorShare: {}
  });

  // Aggregated Chart Data State
  const [aggregatedChartData, setAggregatedChartData] = useState([]);

  // Chart Width Calculations (depends on aggregatedChartData)
  const totalChartWidth = Math.max(900, aggregatedChartData.length * 60);
  const operatorChartWidth = Math.max(520, aggregatedChartData.length * 48);

  const getChartHistoryPath = (locationId) => `analytics_history/${locationId || 'all'}`;

  // Calculate KPI Metrics from chart data
  useEffect(() => {
    if (chartData.length === 0) return;

    const currentUsers = chartData[chartData.length - 1]?.allUsers || 0;
    const peakUsers = Math.max(...chartData.map(d => d.allUsers || 0));
    const averageDensity = Math.round(
      chartData.reduce((sum, d) => sum + (d.allUsers || 0), 0) / chartData.length
    );

    // Find busiest operator
    const operatorTotals = {
      Jazz: 0, Telenor: 0, Ufone: 0, Zong: 0
    };
    chartData.forEach(d => {
      operatorTotals.Jazz += d.Jazz || 0;
      operatorTotals.Telenor += d.Telenor || 0;
      operatorTotals.Ufone += d.Ufone || 0;
      operatorTotals.Zong += d.Zong || 0;
    });

    const busiestOperator = Object.entries(operatorTotals)
      .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';
    
    const totalOperatorUsers = Object.values(operatorTotals).reduce((a, b) => a + b, 0);
    const operatorShare = {
      Jazz: Math.round((operatorTotals.Jazz / totalOperatorUsers) * 100) || 0,
      Telenor: Math.round((operatorTotals.Telenor / totalOperatorUsers) * 100) || 0,
      Ufone: Math.round((operatorTotals.Ufone / totalOperatorUsers) * 100) || 0,
      Zong: Math.round((operatorTotals.Zong / totalOperatorUsers) * 100) || 0
    };

    const userTrend = chartData.length >= 2 
      ? ((currentUsers - (chartData[chartData.length - 2]?.allUsers || currentUsers)) / (chartData[chartData.length - 2]?.allUsers || 1)) * 100 
      : 0;

    setKpiMetrics({
      currentUsers,
      peakUsers,
      averageDensity,
      busiestOperator,
      userTrend,
      operatorShare
    });
  }, [chartData]);

  const filterChartDataByTimeRange = (data, range, customRange) => {
    if (!Array.isArray(data) || data.length === 0) return [];

    const now = new Date();
    let startTime = null;
    let endTime = now;

    switch (range) {
      case 'all':
        return data; // Return all data without time filtering
      case '1h':
        startTime = new Date(now.getTime() - 60 * 60 * 1000);
        break;
      case '24h':
        startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case '7d':
        startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'custom':
        startTime = new Date(`${customRange.startDate}T00:00:00`);
        endTime = new Date(`${customRange.endDate}T23:59:59.999`);
        break;
      default:
        return data;
    }

    return data.filter(point => {
      const timestamp = typeof point.timestamp === 'number' ? point.timestamp : Date.parse(point.timestamp);
      if (!timestamp || Number.isNaN(timestamp)) return false;
      return timestamp >= startTime.getTime() && timestamp <= endTime.getTime();
    });
  };

  // Apply aggregation and time filtering to chart data based on selected level
  useEffect(() => {
    const filteredData = filterChartDataByTimeRange(chartData, timeRange, customDateRange);
    const aggregated = getAggregatedData(filteredData, aggregationLevel, timeRange);
    setAggregatedChartData(aggregated);
  }, [chartData, aggregationLevel, timeRange, customDateRange]);

  // Aggregate data based on selected aggregation level
  const getAggregatedData = (data, level, selectedTimeRange) => {
    if (!Array.isArray(data) || data.length === 0) return [];

    const createBucket = () => ({
      time: '',
      allUsers: 0,
      Jazz: 0,
      Telenor: 0,
      Ufone: 0,
      Zong: 0,
      count: 0
    });

    const aggregate = (point, key, buckets) => {
      if (!buckets[key]) {
        buckets[key] = createBucket();
        buckets[key].time = key;
      }

      buckets[key].allUsers += point.allUsers || 0;
      buckets[key].Jazz += point.Jazz || 0;
      buckets[key].Telenor += point.Telenor || 0;
      buckets[key].Ufone += point.Ufone || 0;
      buckets[key].Zong += point.Zong || 0;
      buckets[key].count++;
    };

    const getBucketKey = (point, level) => {
      const date = new Date(point.timestamp);
      if (level === 'seconds') {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
      }
      if (level === 'hourly') {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:00`;
      }
      if (level === 'daily') {
        return date.toISOString().split('T')[0];
      }
      if (level === 'weekly') {
        const week = Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 1).getTime()) / (7 * 24 * 60 * 60 * 1000));
        return `Week ${week + 1}`;
      }
      return date.toISOString();
    };

    const buckets = {};
    data.forEach(point => {
      const key = getBucketKey(point, level);
      aggregate(point, key, buckets);
    });

    return Object.values(buckets).map(item => ({
      ...item,
      allUsers: Math.round(item.allUsers / item.count),
      Jazz: Math.round(item.Jazz / item.count),
      Telenor: Math.round(item.Telenor / item.count),
      Ufone: Math.round(item.Ufone / item.count),
      Zong: Math.round(item.Zong / item.count)
    }));
  };

  // Generate heatmap data with color coding
  const getHeatmapData = (data) => {
    return data.map(point => ({
      ...point,
      densityColor: point.allUsers > 5000 ? '#dc2626' : point.allUsers > 3000 ? '#f97316' : point.allUsers > 1000 ? '#eab308' : '#22c55e'
    }));
  };

  // Get color based on user count
  const getColorForDensity = (allUsers) => {
    if (allUsers > 5000) return '#dc2626'; // Critical - Red
    if (allUsers > 3000) return '#f97316'; // High - Orange
    if (allUsers > 1000) return '#eab308'; // Medium - Yellow
    return '#22c55e'; // Low - Green
  };

  // Create color-coded line segments for density visualization
  const getColoredLineSegments = (data) => {
    return {
      critical: data.filter(p => (p.allUsers || 0) > 5000),
      high: data.filter(p => (p.allUsers || 0) > 3000 && (p.allUsers || 0) <= 5000),
      medium: data.filter(p => (p.allUsers || 0) > 1000 && (p.allUsers || 0) <= 3000),
      low: data.filter(p => (p.allUsers || 0) <= 1000)
    };
  };

  // Handle time range selection
  const handleTimeRangeSelect = (range) => {
    setTimeRange(range);
    const now = new Date();
    let startDate;

    switch(range) {
      case 'all':
        // No date range needed for 'all' - show all historical data
        return;
      case '1h':
        startDate = new Date(now.getTime() - 60 * 60 * 1000);
        break;
      case '24h':
        startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      default:
        return;
    }

    setCustomDateRange({
      startDate: startDate.toISOString().split('T')[0],
      endDate: now.toISOString().split('T')[0]
    });
  };

  // Check user privileges
  useEffect(() => {
    const currentUser = sessionStorage.getItem('currentUser');
    if (currentUser) {
      const userData = JSON.parse(currentUser);
      const isGuest = userData.username?.includes('guest_') || userData.userType === 'guest';
      setIsPrivileged(!isGuest);
    }
  }, []);

  // Update locations from Firebase areas
  useEffect(() => {
    if (!areas || areas.length === 0) {
      setLocations([]);
      setTimelineEvents([]);
      return;
    }

    const formattedLocations = areas
      .map((area) => {
        const currentUserCount = Number(area.currentUserCount || area.count) || 0;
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
          unseenByOperator: area.unseenByOperator || {},
          totalUsers: observedDevices + estimatedUnseenDevices || currentUserCount
        };
      })
      .filter((area) => Number.isFinite(area.lat) && Number.isFinite(area.lng));

    setLocations(formattedLocations);
    
    // Generate timeline events from device data
    generateTimelineEvents(formattedLocations);
    
    // Set default selected location
    if (formattedLocations.length > 0 && !selectedLocation) {
      setSelectedLocation(formattedLocations[0].id);
    }
  }, [areas]);

  // Update chart data in real-time
  useEffect(() => {
    if (selectedLocation && locations.length > 0) {
      const locationData = locations.find(loc => loc.id === selectedLocation);
      if (locationData) {
        const timestamp = Number(locationData.lastUpdated) || Date.now();
        const timeLabel = new Date(timestamp).toLocaleTimeString();
        const newDataPoint = {
          pointKey: `${selectedLocation}-${timestamp}`,
          timestamp,
          time: timeLabel,
          locationId: selectedLocation,
          locationName: locationData.name,
          allUsers: locationData.currentUserCount || locationData.totalUsers || locationData.observedDevices || 0,
          total: locationData.totalUsers || locationData.observedDevices + locationData.estimatedUnseenDevices,
        };

        // Parse operator breakdown
        const breakdown = locationData.operatorBreakdown || {};
        const baseCount = locationData.currentUserCount || locationData.observedDevices || 0;
        
        // Add operator data
        if (breakdown.Jazz) newDataPoint.Jazz = Math.round(baseCount * breakdown.Jazz);
        if (breakdown.Telenor) newDataPoint.Telenor = Math.round(baseCount * breakdown.Telenor);
        if (breakdown.Ufone) newDataPoint.Ufone = Math.round(baseCount * breakdown.Ufone);
        if (breakdown.Zong) newDataPoint.Zong = Math.round(baseCount * breakdown.Zong);

        // Keep last 50 unique data points for scrollable history
        const nextChartData = [...chartDataRef.current, newDataPoint].filter((point, index, array) => {
          return array.findIndex((candidate) => candidate.pointKey === point.pointKey) === index;
        });
        chartDataRef.current = nextChartData.slice(-50);
        setChartData([...chartDataRef.current]);

        // Auto-save live data point to Firebase history
        if (isPrivileged && lastSavedPointKeyRef.current !== newDataPoint.pointKey) {
          lastSavedPointKeyRef.current = newDataPoint.pointKey;
          saveDataToFirebase(newDataPoint);
        }
      }
    }
  }, [locations, selectedLocation, isPrivileged]);

  // Load previous chart history from Firebase for the selected location
  useEffect(() => {
    const loadHistoricalChartData = async () => {
      if (!selectedLocation || !locations.length) {
        chartDataRef.current = [];
        setChartData([]);
        return;
      }

      try {
        const historyRef = ref(database, getChartHistoryPath(selectedLocation));
        const snapshot = await get(historyRef);

        console.log(`📊 Loading historical data for ${selectedLocation} from Firebase...`);

        if (snapshot.exists()) {
          const historicalPoints = [];
          snapshot.forEach((child) => {
            historicalPoints.push({
              id: child.key,
              ...child.val()
            });
          });

          const sortedHistory = historicalPoints
            .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
            .slice(-50);

          console.log(`✅ Loaded ${sortedHistory.length} historical data points`);

          chartDataRef.current = sortedHistory;
          lastSavedPointKeyRef.current = sortedHistory.at(-1)?.pointKey || null;
          setChartData([...sortedHistory]);
        } else {
          console.log(`⚠️ No historical data found for ${selectedLocation}`);
          chartDataRef.current = [];
          lastSavedPointKeyRef.current = null;
          setChartData([]);
        }
      } catch (error) {
        console.error("Failed to load chart history from Firebase:", error);
      }
    };

    loadHistoricalChartData();
  }, [selectedLocation, locations]);

  // Setup real-time listener for analytics history
  useEffect(() => {
    if (!selectedLocation || !locations.length) {
      return;
    }

    try {
      const historyRef = ref(database, getChartHistoryPath(selectedLocation));
      
      const unsubscribe = onValue(historyRef, (snapshot) => {
        if (snapshot.exists()) {
          const historicalPoints = [];
          snapshot.forEach((child) => {
            historicalPoints.push({
              id: child.key,
              ...child.val()
            });
          });

          const sortedHistory = historicalPoints
            .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
            .slice(-50);

          chartDataRef.current = sortedHistory;
          setChartData([...sortedHistory]);
        }
      }, (error) => {
        console.warn("Real-time listener error for analytics history:", error);
      });

      return () => {
        unsubscribe();
      };
    } catch (error) {
      console.error("Failed to setup real-time listener for analytics history:", error);
    }
  }, [selectedLocation, locations]);

  // Generate timeline events based on device updates
  const generateTimelineEvents = (locationsData) => {
    const events = [];
    const now = new Date();
    
    locationsData.forEach((location, index) => {
      // Create events spread across the last 24 hours
      const timeDifferences = [0, 5, 15, 30, 60, 120, 300, 600]; // minutes ago
      
      timeDifferences.forEach((minutesAgo, eventIndex) => {
        const eventTime = new Date(now.getTime() - minutesAgo * 60000);
        const deviceCount = Math.floor(Math.random() * location.observedDevices + 10);
        
        events.push({
          id: `${location.id}-${eventIndex}`,
          locationId: location.id,
          locationName: location.name,
          timestamp: eventTime.getTime(),
          displayTime: eventTime.toLocaleTimeString(),
          displayDate: eventTime.toLocaleDateString(),
          deviceCount: deviceCount,
          density: location.density,
          type: 'device_detection'
        });
      });
    });

    // Sort by timestamp descending (newest first)
    events.sort((a, b) => b.timestamp - a.timestamp);
    setTimelineEvents(events);
  };

  // Handle timeline point selection
  const handleTimelinePointClick = (event) => {
    setSelectedTimelinePoint(event);
    
    // Auto-fill the export form with the selected event's data
    const eventDate = new Date(event.timestamp);
    const dateStr = eventDate.toISOString().split('T')[0];
    const timeStr = eventDate.toTimeString().split(' ')[0];
    
    setExportForm(prev => ({
      ...prev,
      startDate: dateStr,
      endDate: dateStr,
      startTime: timeStr,
      location: event.locationName,
      dataType: "Crowd Density"
    }));

    // Scroll to the selected point in timeline
    if (timelineScrollRef.current) {
      const selectedElement = timelineScrollRef.current.querySelector(`[data-event-id="${event.id}"]`);
      if (selectedElement) {
        selectedElement.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  };

  // Handle chart point click - auto-fill export form with chart data
  const handleChartPointClick = (data, operator) => {
    // Handle both direct data objects and wrapped payload objects
    const chartPoint = data?.payload || data;
    
    if (!chartPoint) return;
    
    setSelectedChartPoint(chartPoint);
    setSelectedOperator(operator);
    
    // Extract time from the data point (assuming it's in HH:MM:SS format)
    const timeStr = chartPoint.time || new Date().toTimeString().split(' ')[0];
    
    setExportForm(prev => ({
      ...prev,
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date().toISOString().split('T')[0],
      startTime: timeStr,
      location: locations.find(loc => loc.id === selectedLocation)?.name || "All Locations",
      dataType: "Operator Breakdown"
    }));

    // Show export panel automatically
    setShowExportPanel(true);
  };

  // Export data function
  const saveCsvExportToFirebase = async (csvContent, filename, exportData) => {
    const exportRecord = {
      filename,
      content: csvContent,
      timestamp: Date.now(),
      exportedAt: new Date().toISOString(),
      location: exportForm.location,
      dataType: exportForm.dataType,
      startDate: exportForm.startDate,
      endDate: exportForm.endDate,
      startTime: exportForm.startTime,
      endTime: exportForm.endTime,
      selectedTimePoint: exportData.selectedTimePoint,
      rowCount: exportData.locations.length,
      source: "data-analytics-export"
    };

    await set(ref(database, "analytics_exports/latest_csv"), exportRecord);
    await set(ref(database, `analytics_exports/history/${exportRecord.timestamp}`), exportRecord);
  };

  const saveDataToFirebase = async (dataPoint) => {
    try {
      const historyRef = ref(database, getChartHistoryPath(selectedLocation));
      await push(historyRef, {
        ...dataPoint,
        savedAt: Date.now(),
        locationId: selectedLocation,
        locationName: locations.find((location) => location.id === selectedLocation)?.name || 'Unknown'
      });
    } catch (error) {
      console.error("Failed to save live chart data to Firebase:", error);
    }
  };

  const handleExportSubmit = async (e) => {
    e.preventDefault();
    
    const selectedLocations = exportForm.location === "All Locations"
      ? locations
      : locations.filter(loc => loc.name === exportForm.location);
    
    const exportData = {
      ...exportForm,
      timestamp: new Date().toLocaleString(),
      locations: selectedLocations.map(loc => ({
        name: loc.name,
        density: loc.density,
        currentUserCount: loc.currentUserCount,
        observedDevices: loc.observedDevices,
        estimatedUnseenDevices: loc.estimatedUnseenDevices
      })),
      selectedTimePoint: selectedTimelinePoint ? {
        time: selectedTimelinePoint.displayTime,
        date: selectedTimelinePoint.displayDate,
        location: selectedTimelinePoint.locationName,
        deviceCount: selectedTimelinePoint.deviceCount
      } : null
    };

    let content = "";
    let filename = "";
    let mimeType = "";

    if (exportForm.fileFormat === "CSV") {
      // Build CSV content
      content = "Location,Density%,CurrentUsers,ObservedDevices,EstimatedUnseen,Status,Date,Time,SelectedTimePoint\n";
      const exportDate = exportForm.startDate || new Date().toISOString().split('T')[0];
      const exportTime = exportForm.startTime || new Date().toTimeString().split(' ')[0];
      
      selectedLocations.forEach(loc => {
        const status = getStatus(loc.density);
        const timePointInfo = selectedTimelinePoint 
          ? `${selectedTimelinePoint.displayTime} - ${selectedTimelinePoint.locationName} (${selectedTimelinePoint.deviceCount} devices)`
          : "N/A";
        
        content += `"${loc.name}",${loc.density},${loc.currentUserCount},${loc.observedDevices},${loc.estimatedUnseenDevices},"${status}","${exportDate}","${exportTime}","${timePointInfo}"\n`;
      });

      filename = `analytics_data_${new Date().getTime()}.csv`;
      mimeType = "text/csv";
    } else if (exportForm.fileFormat === "JSON") {
      content = JSON.stringify(exportData, null, 2);
      filename = `analytics_data_${new Date().getTime()}.json`;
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

    if (exportForm.fileFormat === "CSV") {
      try {
        await saveCsvExportToFirebase(content, filename, exportData);
      } catch (error) {
        console.error("Failed to save CSV export to Firebase:", error);
      }
    }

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

  if (loading) {
    return (
      <div className="dataanalytics-container">
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading Real-Time Data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dataanalytics-container">
      {/* Export Panel Slide-in Sidebar */}
      <div className={`export-sidebar ${showExportPanel ? 'open' : ''}`}>
        <div className="export-header">
          <h3><FaFileExport /> Export Data</h3>
          <button className="close-btn" onClick={() => setShowExportPanel(false)}>
            <FaTimes />
          </button>
        </div>

        <form className="export-form" onSubmit={handleExportSubmit}>
          <div className="form-group">
            <label><FaCalendar /> Start Date</label>
            <input
              type="date"
              name="startDate"
              value={exportForm.startDate}
              onChange={handleInputChange}
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label><FaCalendar /> End Date</label>
            <input
              type="date"
              name="endDate"
              value={exportForm.endDate}
              onChange={handleInputChange}
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label><FaMapMarkerAlt /> Location</label>
            <select
              name="location"
              value={exportForm.location}
              onChange={handleInputChange}
              className="form-select"
            >
              <option value="All Locations">All Locations</option>
              {locations.map(loc => (
                <option key={loc.id} value={loc.name}>{loc.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Data Type</label>
            <select
              name="dataType"
              value={exportForm.dataType}
              onChange={handleInputChange}
              className="form-select"
            >
              <option value="Crowd Density">Crowd Density</option>
              <option value="Device Count">Device Count</option>
              <option value="Operator Breakdown">Operator Breakdown</option>
              <option value="Peak Hours">Peak Hours</option>
              <option value="Historical Trends">Historical Trends</option>
            </select>
          </div>

          <div className="form-group">
            <label>File Format</label>
            <select
              name="fileFormat"
              value={exportForm.fileFormat}
              onChange={handleInputChange}
              className="form-select"
            >
              <option value="CSV">CSV</option>
              <option value="JSON">JSON</option>
            </select>
          </div>

          {selectedTimelinePoint && (
            <div className="selected-timepoint-info">
              <h4>📍 Selected Time Point</h4>
              <p><strong>Location:</strong> {selectedTimelinePoint.locationName}</p>
              <p><strong>Time:</strong> {selectedTimelinePoint.displayTime}</p>
              <p><strong>Devices:</strong> {selectedTimelinePoint.deviceCount}</p>
            </div>
          )}
          <div className="form-buttons">
            <button type="submit" className="export-submit-btn">
              <FaDownload /> Export Data
            </button>
            <button type="button" className="cancel-btn" onClick={() => setShowExportPanel(false)}>
              Cancel
            </button>
          </div>
        </form>
      </div>

      {/* Main Content */}
      <div className="analytics-main-content">
        {/* Header */}
        <div className="analytics-header">
          <div className="header-content">
            <h1>📊 Real-Time Data Analytics</h1>
            <p>Live device timeline and crowd density analysis</p>
          </div>
          <button
            className="export-btn-header"
            onClick={() => setShowExportPanel(true)}
          >
            <FaFileExport /> Export Data
          </button>
        </div>

        {/* KPI Summary Cards */}
        {selectedLocation && aggregatedChartData.length > 0 && (
          <div className="kpi-cards-container">
            <div className="kpi-card">
              <div className="kpi-label">Current Users</div>
              <div className="kpi-value">{kpiMetrics.currentUsers.toLocaleString()}</div>
              <div className={`kpi-trend ${kpiMetrics.userTrend >= 0 ? 'positive' : 'negative'}`}>
                {kpiMetrics.userTrend >= 0 ? <FaArrowUp /> : <FaArrowDown />}
                {Math.abs(kpiMetrics.userTrend).toFixed(1)}%
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">Peak Users (Today)</div>
              <div className="kpi-value">{kpiMetrics.peakUsers.toLocaleString()}</div>
              <div className="kpi-subtitle">Maximum capacity reached</div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">Average Density</div>
              <div className="kpi-value">{kpiMetrics.averageDensity.toLocaleString()}</div>
              <div className="kpi-subtitle">Users across timeline</div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">Busiest Operator</div>
              <div className="kpi-value">{kpiMetrics.busiestOperator}</div>
              <div className="kpi-subtitle">{kpiMetrics.operatorShare[kpiMetrics.busiestOperator]}% market share</div>
            </div>
          </div>
        )}


        {/* Aggregation Level Toggle */}
        {selectedLocation && aggregatedChartData.length > 0 && (
          <div className="aggregation-toggle">
            <span className="toggle-label">Data Aggregation:</span>
            <button 
              className={`toggle-btn ${aggregationLevel === 'seconds' ? 'active' : ''}`}
              onClick={() => setAggregationLevel('seconds')}
            >
              Seconds
            </button>
            <button 
              className={`toggle-btn ${aggregationLevel === 'hourly' ? 'active' : ''}`}
              onClick={() => setAggregationLevel('hourly')}
            >
              Hourly
            </button>
            <button 
              className={`toggle-btn ${aggregationLevel === 'daily' ? 'active' : ''}`}
              onClick={() => setAggregationLevel('daily')}
            >
              Daily
            </button>
            <button 
              className={`toggle-btn ${aggregationLevel === 'weekly' ? 'active' : ''}`}
              onClick={() => setAggregationLevel('weekly')}
            >
              Weekly
            </button>
          </div>
        )}



        {/* Real-Time Chart Section - 4 Separate Graphs */}
        <div className="chart-section">
          <div className="chart-header">
            <h2>📈 Real-Time User Analytics by Network Operator</h2>
            <div className="location-selector">
              <label><FaMapMarkerAlt /> Select Location:</label>
              <select 
                value={selectedLocation || ''} 
                onChange={(e) => setSelectedLocation(e.target.value)}
                className="location-select"
              >
                <option value="">-- Select Location --</option>
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id}>{loc.name}</option>
                ))}
              </select>
            </div>
          </div>

          {selectedLocation ? (
            aggregatedChartData.length > 0 ? (
              <>
                {/* Total Users Chart - Featured */}
                <div className="individual-chart total-users-chart">
                  <h3 style={{ color: '#3b82f6' }}>👥 Total Users</h3>
                <div className="chart-scroll-x">
                  <div className="chart-canvas" style={{ width: `${totalChartWidth}px`, height: '350px' }}>
                    <LineChart 
                      width={totalChartWidth}
                      height={350}
                      data={aggregatedChartData}
                      margin={{ top: 5, right: 10, left: 0, bottom: 5 }}
                      onClick={(state) => {
                        if (state && state.activeTooltipIndex !== undefined) {
                          handleChartPointClick(aggregatedChartData[state.activeTooltipIndex], 'Total');
                        }
                      }}
                    >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis 
                      dataKey="time" 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                    />
                    <YAxis 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                      tickCount={10}
                      domain={[0, 'dataMax + 5']}
                    />
                    <ReferenceLine 
                      y={kpiMetrics.averageDensity} 
                      stroke="#6b7280" 
                      strokeDasharray="5 5" 
                      label={{ value: `Avg: ${kpiMetrics.averageDensity}`, position: 'right', fill: '#6b7280' }} 
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#fff', 
                        border: '2px solid #3b82f6',
                        borderRadius: '8px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                      }}
                      cursor={{ onClick: (e) => {
                        if (e && e.payload) {
                          handleChartPointClick(e.payload[0].payload, 'Total');
                        }
                      }}}
                      labelStyle={{ color: '#1f2937', fontWeight: 600 }}
                      formatter={(value) => {
                        const point = aggregatedChartData[value];
                        return [value, getColorForDensity(value) === '#22c55e' ? 'Low Density' : getColorForDensity(value) === '#eab308' ? 'Medium Density' : getColorForDensity(value) === '#f97316' ? 'High Density' : 'Critical Density'];
                      }}
                    />
                    <Legend />
                    {aggregatedChartData.length > 0 && (
                      <Line 
                        type="monotone" 
                        dataKey="allUsers" 
                        stroke="#3b82f6" 
                        strokeWidth={3}
                        dot={(props) => {
                          const { cx, cy, payload } = props;
                          const color = getColorForDensity(payload.allUsers);
                          return (
                            <circle 
                              cx={cx} 
                              cy={cy} 
                              r={4} 
                              fill={color}
                              stroke="white"
                              strokeWidth={2}
                              style={{ cursor: 'pointer' }}
                            />
                          );
                        }}
                        activeDot={{ r: 6, fill: '#1e40af', stroke: 'white', strokeWidth: 2 }}
                        name="Total Users"
                        onClick={(data) => handleChartPointClick(data, 'Total')}
                        isAnimationActive={false}
                      />
                    )}
                    </LineChart>
                  </div>
                </div>
                <p className="chart-note">Click on any point to export data • Scroll left/right to see more history</p>
              </div>

              {/* Scrollable Operator Charts */}
              <div className="charts-scroll-container">
              {/* Jazz Users Chart */}
              <div className="individual-chart operator-chart">
                <h3 style={{ color: '#ef4444' }}>🔴 Jazz Users</h3>
                <div className="chart-scroll-x">
                  <div className="chart-canvas" style={{ width: `${operatorChartWidth}px`, height: '300px' }}>
                    <LineChart 
                      width={operatorChartWidth}
                      height={300}
                      data={aggregatedChartData} 
                      margin={{ top: 5, right: 10, left: 0, bottom: 5 }}
                      onClick={(state) => {
                        if (state && state.activeTooltipIndex !== undefined) {
                          handleChartPointClick(aggregatedChartData[state.activeTooltipIndex], 'Jazz');
                        }
                      }}
                    >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis 
                      dataKey="time" 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                    />
                    <YAxis 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                      tickCount={10}
                      domain={[0, 'dataMax + 5']}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#fff', 
                        border: '2px solid #ef4444',
                        borderRadius: '8px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                      }}
                      cursor={{ onClick: (e) => {
                        if (e && e.payload) {
                          handleChartPointClick(e.payload[0].payload, 'Jazz');
                        }
                      }}}
                      labelStyle={{ color: '#1f2937', fontWeight: 600 }}
                    />
                    {aggregatedChartData.some(d => d.Jazz !== undefined) && (
                      <Line 
                        type="monotone" 
                        dataKey="Jazz" 
                        stroke="#ef4444" 
                        strokeWidth={2}
                        dot={{ r: 4, fill: '#ef4444', cursor: 'pointer' }}
                        activeDot={{ r: 6, fill: '#dc2626' }}
                        name="Jazz Users"
                        isAnimationActive={true}
                        onClick={(data) => handleChartPointClick(data, 'Jazz')}
                      />
                    )}
                    </LineChart>
                  </div>
                </div>
                <p className="chart-note">Click on any point to export data</p>
              </div>
              <div className="individual-chart operator-chart">
                <h3 style={{ color: '#f59e0b' }}>🟠 Telenor Users</h3>
                <div className="chart-scroll-x">
                  <div className="chart-canvas" style={{ width: `${operatorChartWidth}px`, height: '300px' }}>
                    <LineChart 
                      width={operatorChartWidth}
                      height={300}
                      data={aggregatedChartData}
                      margin={{ top: 5, right: 10, left: 0, bottom: 5 }}
                      onClick={(state) => {
                        if (state && state.activeTooltipIndex !== undefined) {
                          handleChartPointClick(aggregatedChartData[state.activeTooltipIndex], 'Telenor');
                        }
                      }}
                    >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis 
                      dataKey="time" 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                    />
                    <YAxis 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                      tickCount={10}
                      domain={[0, 'dataMax + 5']}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#fff', 
                        border: '2px solid #f59e0b',
                        borderRadius: '8px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                      }}
                      cursor={{ onClick: (e) => {
                        if (e && e.payload) {
                          handleChartPointClick(e.payload[0].payload, 'Telenor');
                        }
                      }}}
                      labelStyle={{ color: '#1f2937', fontWeight: 600 }}
                    />
                    {aggregatedChartData.some(d => d.Telenor !== undefined) && (
                      <Line 
                        type="monotone" 
                        dataKey="Telenor" 
                        stroke="#f59e0b" 
                        strokeWidth={2}
                        dot={{ r: 4, fill: '#f59e0b', cursor: 'pointer' }}
                        activeDot={{ r: 6, fill: '#d97706' }}
                        name="Telenor Users"
                        onClick={(data) => handleChartPointClick(data, 'Telenor')}
                      />
                    )}
                    </LineChart>
                  </div>
                </div>
                <p className="chart-note">Click on any point to export data</p>
              </div>

              {/* Ufone Users Chart */}
              <div className="individual-chart operator-chart">
                <h3 style={{ color: '#10b981' }}>🟢 Ufone Users</h3>
                <div className="chart-scroll-x">
                  <div className="chart-canvas" style={{ width: `${operatorChartWidth}px`, height: '300px' }}>
                    <LineChart 
                      width={operatorChartWidth}
                      height={300}
                      data={aggregatedChartData}
                      margin={{ top: 5, right: 10, left: 0, bottom: 5 }}
                      onClick={(state) => {
                        if (state && state.activeTooltipIndex !== undefined) {
                          handleChartPointClick(aggregatedChartData[state.activeTooltipIndex], 'Ufone');
                        }
                      }}
                    >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis 
                      dataKey="time" 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                    />
                    <YAxis 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                      tickCount={10}
                      domain={[0, 'dataMax + 5']}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#fff', 
                        border: '2px solid #10b981',
                        borderRadius: '8px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                      }}
                      cursor={{ onClick: (e) => {
                        if (e && e.payload) {
                          handleChartPointClick(e.payload[0].payload, 'Ufone');
                        }
                      }}}
                      labelStyle={{ color: '#1f2937', fontWeight: 600 }}
                    />
                    {aggregatedChartData.some(d => d.Ufone !== undefined) && (
                      <Line 
                        type="monotone" 
                        dataKey="Ufone" 
                        stroke="#10b981" 
                        strokeWidth={2}
                        dot={{ r: 4, fill: '#10b981', cursor: 'pointer' }}
                        activeDot={{ r: 6, fill: '#059669' }}
                        name="Ufone Users"
                        onClick={(data) => handleChartPointClick(data, 'Ufone')}
                      />
                    )}
                    </LineChart>
                  </div>
                </div>
                <p className="chart-note">Click on any point to export data</p>
              </div>

              {/* Zong Users Chart */}
              <div className="individual-chart operator-chart">
                <h3 style={{ color: '#8b5cf6' }}>🟣 Zong Users</h3>
                <div className="chart-scroll-x">
                  <div className="chart-canvas" style={{ width: `${operatorChartWidth}px`, height: '300px' }}>
                    <LineChart 
                      width={operatorChartWidth}
                      height={300}
                      data={aggregatedChartData}
                      margin={{ top: 5, right: 10, left: 0, bottom: 5 }}
                      onClick={(state) => {
                        if (state && state.activeTooltipIndex !== undefined) {
                          handleChartPointClick(aggregatedChartData[state.activeTooltipIndex], 'Zong');
                        }
                      }}
                    >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis 
                      dataKey="time" 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                    />
                    <YAxis 
                      stroke="#718096"
                      style={{ fontSize: '10px' }}
                      tick={{ fill: '#718096' }}
                      tickCount={10}
                      domain={[0, 'dataMax + 5']}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#fff', 
                        border: '2px solid #8b5cf6',
                        borderRadius: '8px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                      }}
                      cursor={{ onClick: (e) => {
                        if (e && e.payload) {
                          handleChartPointClick(e.payload[0].payload, 'Zong');
                        }
                      }}}
                      labelStyle={{ color: '#1f2937', fontWeight: 600 }}
                    />
                    {aggregatedChartData.some(d => d.Zong !== undefined) && (
                      <Line 
                        type="monotone" 
                        dataKey="Zong" 
                        stroke="#8b5cf6" 
                        strokeWidth={2}
                        dot={{ r: 4, fill: '#8b5cf6', cursor: 'pointer' }}
                        activeDot={{ r: 6, fill: '#7c3aed' }}
                        name="Zong Users"
                        onClick={(data) => handleChartPointClick(data, 'Zong')}
                      />
                    )}
                    </LineChart>
                  </div>
                </div>
                <p className="chart-note">Click on any point to export data</p>
              </div>
              </div>

              {/* Market Share Pie Chart */}
              <div className="analytics-section" style={{ marginTop: '32px' }}>
                <h3 style={{ fontSize: '1.3rem', marginBottom: '16px' }}>🥧 Operator Market Share</h3>
                <div style={{ display: 'flex', justifyContent: 'center', background: 'white', borderRadius: '12px', padding: '20px' }}>
                  <PieChart width={400} height={300}>
                    <Pie
                      data={Object.entries(kpiMetrics.operatorShare).map(([name, value]) => ({
                        name,
                        value: Math.max(value, 0)
                      }))}
                      cx={200}
                      cy={150}
                      innerRadius={60}
                      outerRadius={100}
                      fill="#8884d8"
                      paddingAngle={5}
                      dataKey="value"
                      label={({ name, value }) => `${name}: ${value}%`}
                    >
                      <Cell fill="#ef4444" />
                      <Cell fill="#f97316" />
                      <Cell fill="#22c55e" />
                      <Cell fill="#8b5cf6" />
                    </Pie>
                    <Tooltip formatter={(value) => `${value}%`} />
                  </PieChart>
                </div>
              </div>

              {/* Density Legend for Color-Coded Chart */}
              <div className="analytics-section" style={{ marginTop: '32px', padding: '16px' }}>
                <h3 style={{ fontSize: '1rem', marginBottom: '12px', color: '#6b7280' }}>📊 Density Color Legend (Applied to Total Users Chart)</h3>
                <div style={{ display: 'flex', gap: '20px', justifyContent: 'flex-start', fontSize: '0.9rem', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ display: 'inline-block', width: '24px', height: '24px', backgroundColor: '#22c55e', borderRadius: '4px', border: '2px solid #16a34a' }}></span>
                    <span>Low: 0-1k users</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ display: 'inline-block', width: '24px', height: '24px', backgroundColor: '#eab308', borderRadius: '4px', border: '2px solid #ca8a04' }}></span>
                    <span>Medium: 1k-3k users</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ display: 'inline-block', width: '24px', height: '24px', backgroundColor: '#f97316', borderRadius: '4px', border: '2px solid #ea580c' }}></span>
                    <span>High: 3k-5k users</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ display: 'inline-block', width: '24px', height: '24px', backgroundColor: '#dc2626', borderRadius: '4px', border: '2px solid #b91c1c' }}></span>
                    <span>Critical: 5k+ users</span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="chart-empty">
              Loading chart data...
            </div>
          )
        ) : (
          <div className="chart-empty">
            Select a location to view real-time charts
          </div>
        )}
        </div>


      </div>
    </div>
  );
}

function getDensityClass(density) {
  if (density > 70) return 'critical';
  if (density > 40) return 'high';
  return 'normal';
}

export default DataAnalytics;
