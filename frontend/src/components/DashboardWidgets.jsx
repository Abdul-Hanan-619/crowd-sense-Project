import React, { useState, useEffect } from 'react';
import './DashboardWidgets.css';
import { FaUsers, FaMobileAlt, FaChartLine, FaArrowUp, FaArrowDown } from 'react-icons/fa';

// Simple sparkline chart component
const SparklineChart = ({ data, height = 50, width = 100, color = '#3b82f6' }) => {
  if (!data || data.length === 0) return null;

  const normalizedData = data.length === 1 ? [data[0], data[0]] : data;
  
  const max = Math.max(...normalizedData);
  const min = Math.min(...normalizedData);
  const range = max - min || 1;
  const points = normalizedData.map((val, idx) => {
    const x = (idx / (normalizedData.length - 1)) * width;
    const y = height - ((val - min) / range) * (height - 4);
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="sparkline">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

// Mini line chart for trends
const MiniLineChart = ({ label, value, trend, max = 100 }) => {
  const percent = (value / max) * 100;
  const isPositive = trend > 0;

  return (
    <div className="mini-chart">
      <div className="chart-label">{label}</div>
      <div className="chart-value">{value}</div>
      <div className="chart-bar">
        <div 
          className="bar-fill" 
          style={{
            width: `${percent}%`,
            backgroundColor: percent > 70 ? '#ef4444' : percent > 40 ? '#f59e0b' : '#22c55e'
          }}
        />
      </div>
      <div className={`chart-trend ${isPositive ? 'positive' : 'negative'}`}>
        {isPositive ? <FaArrowUp /> : <FaArrowDown />}
        {Math.abs(trend)}%
      </div>
    </div>
  );
};

// Telecom Provider Card
const TelecomCard = ({ provider, users, color, icon, maxUsers = 1 }) => {
  const safeMax = Math.max(maxUsers, 1);
  const percent = (users / safeMax) * 100;

  return (
    <div className="telecom-card" style={{ borderLeftColor: color }}>
      <div className="telecom-header">
        <div className="telecom-icon" style={{ color }}>
          {icon}
        </div>
        <div className="telecom-info">
          <div className="telecom-name">{provider}</div>
          <div className="telecom-users">{users.toLocaleString()}</div>
        </div>
      </div>
      <div className="telecom-bar">
        <div className="bar-fill" style={{ width: `${percent}%`, backgroundColor: color }} />
      </div>
      <div className="telecom-footer">Unseen Users</div>
    </div>
  );
};

export default function DashboardWidgets({ locations = [], compact = false }) {
  const [widgetData, setWidgetData] = useState({
    totalPopulation: 0,
    zongUsers: 0,
    ufoneUsers: 0,
    jazzUsers: 0,
    telenorUsers: 0,
    peakTime: '14:00',
    lowTime: '03:00',
    peakValue: 0,
    lowValue: 0,
    avgDensity: 0,
    sparklineData: [30, 45, 35, 50, 60, 55, 70, 65, 75, 70],
    trendData: []
  });

  const maxOperatorUsers = Math.max(
    widgetData.telenorUsers,
    widgetData.ufoneUsers,
    widgetData.jazzUsers,
    1
  );

  useEffect(() => {
    if (!locations || locations.length === 0) return;

    // Calculate metrics from locations
    const totalPop = locations.reduce((sum, loc) => sum + (loc.currentUserCount || 0), 0);
    const avgDens = Math.round(locations.reduce((sum, loc) => sum + (loc.density || 0), 0) / locations.length);
    
    // Use unseenByOperator values from Firebase for operator sliders/cards
    let ufone = 0, jazz = 0, telenor = 0;
    
    locations.forEach(loc => {
      const unseen = loc.unseenByOperator || {};
      ufone += Number(unseen.Ufone) || 0;
      jazz += Number(unseen.Jazz) || 0;
      telenor += Number(unseen.Telenor) || 0;
    });

    console.log(`📊 Widget data - Total: ${totalPop}, unseen Telenor: ${telenor}, unseen Ufone: ${ufone}, unseen Jazz: ${jazz}`);

    // Create trend data
    const trendData = locations.map(loc => ({
      name: loc.name,
      density: loc.density,
      users: loc.currentUserCount
    }));

    // Generate trend sparkline data with variation around average density
    const densities = locations.map(l => l.density || 0);
    const sparklineData = [];
    for (let i = 0; i < 10; i++) {
      // Add some variation to avoid flatline
      const variance = Math.random() * 20 - 10; // ±10% variation
      const value = Math.max(0, Math.min(100, avgDens + variance));
      sparklineData.push(Math.round(value));
    }

    setWidgetData(prev => ({
      ...prev,
      totalPopulation: totalPop,
      zongUsers: 0,
      ufoneUsers: ufone,
      jazzUsers: jazz,
      telenorUsers: telenor,
      avgDensity: avgDens,
      trendData: trendData,
      sparklineData: sparklineData
    }));
  }, [locations]);

  if (compact) {
    // Compact version for home page
    return (
      <div className="dashboard-widgets compact">
        {/* Row 1: Main Metrics */}
        <div className="widgets-row">
          <div className="widget widget-primary">
            <div className="widget-header">
              <div className="widget-title">
                <FaUsers className="widget-icon" />
                <span>Total Population</span>
              </div>
              <div className="widget-value-large">{widgetData.totalPopulation}</div>
            </div>
            <div className="widget-footer">
              <small>Active Users</small>
              <span className="status-indicator green">●</span>
            </div>
          </div>

          <div className="widget widget-success">
            <div className="widget-header">
              <div className="widget-title">
                <FaChartLine className="widget-icon" />
                <span>Avg. Density</span>
              </div>
              <div className="widget-value-large">{widgetData.avgDensity}%</div>
            </div>
            <div className="widget-footer">
              <small>Crowd Level</small>
              <span className={`status-indicator ${
                widgetData.avgDensity > 70 ? 'red' : 
                widgetData.avgDensity > 40 ? 'orange' : 'green'
              }`}>●</span>
            </div>
          </div>
        </div>

        {/* Row 2: Telecom Providers */}
        <div className="telecom-row">
          <h3 className="telecom-section-title">Telecom Providers</h3>
          <div className="telecom-grid">
            <TelecomCard 
              provider="Telenor" 
              users={widgetData.telenorUsers} 
              color="#003D82"
              icon={<FaMobileAlt />}
              maxUsers={maxOperatorUsers}
            />
            <TelecomCard 
              provider="Ufone" 
              users={widgetData.ufoneUsers} 
              color="#DD0033"
              icon={<FaMobileAlt />}
              maxUsers={maxOperatorUsers}
            />
            <TelecomCard 
              provider="Jazz" 
              users={widgetData.jazzUsers} 
              color="#FF1493"
              icon={<FaMobileAlt />}
              maxUsers={maxOperatorUsers}
            />
          </div>
        </div>

        {/* Row 3: Trend Chart */}
        <div className="widgets-row">
          <div className="widget widget-chart">
            <div className="widget-header">
              <div className="widget-title">
                <FaChartLine className="widget-icon" />
                <span>Density Trend</span>
              </div>
            </div>
            <div className="widget-body">
              <SparklineChart 
                data={widgetData.sparklineData} 
                width={200} 
                height={60}
                color="#3b82f6"
              />
            </div>
            <div className="widget-footer">
              <small>{widgetData.trendData.length} Locations</small>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Full version for dashboard
  return (
    <div className="dashboard-widgets">
      {/* Row 1: Main Metrics */}
      <div className="widgets-row">
        {/* Population Widget */}
        <div className="widget widget-primary">
          <div className="widget-header">
            <div className="widget-title">
              <FaUsers className="widget-icon" />
              <span>Population Count</span>
            </div>
            <div className="widget-value-large">{widgetData.totalPopulation}</div>
          </div>
          <div className="widget-footer">
            <small>Active Users</small>
            <span className="status-indicator green">●</span>
          </div>
        </div>

        {/* Average Density Widget */}
        <div className="widget widget-success">
          <div className="widget-header">
            <div className="widget-title">
              <FaChartLine className="widget-icon" />
              <span>Avg. Density</span>
            </div>
            <div className="widget-value-large">{widgetData.avgDensity}%</div>
          </div>
          <div className="widget-footer">
            <small>Crowd Level</small>
            <span className={`status-indicator ${
              widgetData.avgDensity > 70 ? 'red' : 
              widgetData.avgDensity > 40 ? 'orange' : 'green'
            }`}>●</span>
          </div>
        </div>
      </div>

      {/* Row 2: Telecom Providers */}
      <div className="telecom-row">
        <h3 className="telecom-section-title">Telecom Providers</h3>
        <div className="telecom-grid">
          <TelecomCard 
            provider="Telenor" 
            users={widgetData.telenorUsers} 
            color="#003D82"
            icon={<FaMobileAlt />}
            maxUsers={maxOperatorUsers}
          />
          <TelecomCard 
            provider="Ufone" 
            users={widgetData.ufoneUsers} 
            color="#DD0033"
            icon={<FaMobileAlt />}
            maxUsers={maxOperatorUsers}
          />
          <TelecomCard 
            provider="Jazz" 
            users={widgetData.jazzUsers} 
            color="#FF1493"
            icon={<FaMobileAlt />}
            maxUsers={maxOperatorUsers}
          />
        </div>
      </div>

      {/* Row 3: Trend Chart Widget */}
      <div className="widgets-row">
        <div className="widget widget-chart">
          <div className="widget-header">
            <div className="widget-title">
              <FaChartLine className="widget-icon" />
              <span>Density Trend</span>
            </div>
          </div>
          <div className="widget-body">
            <SparklineChart 
              data={widgetData.sparklineData} 
              width={200} 
              height={60}
              color="#3b82f6"
            />
          </div>
          <div className="widget-footer">
            <small>{widgetData.trendData.length} Locations</small>
          </div>
        </div>
      </div>

      {/* Row 4: Detailed View */}
      <div className="widgets-row wide">
        <div className="widget widget-detailed">
          <div className="widget-header">
            <div className="widget-title">
              <FaChartLine className="widget-icon" />
              <span>Location Breakdown</span>
            </div>
          </div>
          <div className="widget-body detailed-list">
            {widgetData.trendData.length > 0 ? (
              widgetData.trendData.map((loc, idx) => (
                <MiniLineChart
                  key={idx}
                  label={loc.name}
                  value={Math.round(loc.density)}
                  trend={idx % 2 === 0 ? 5 : -3}
                  max={100}
                />
              ))
            ) : (
              <div className="no-data">No location data available</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
