// Example custom hook for combined map and chatbot data
// src/hooks/useCrowdSensingIntegration.js

import { useState, useEffect } from 'react';
import { useAreas } from './useFirebase';

export const useCrowdSensingIntegration = () => {
  const { areas, loading, error, addData, updateData, deleteData } = useAreas();
  const [selectedArea, setSelectedArea] = useState(null);
  const [areaStats, setAreaStats] = useState(null);

  // Calculate aggregated statistics
  useEffect(() => {
    if (areas && areas.length > 0) {
      const stats = {
        totalUsers: areas.reduce((sum, area) => sum + (area.currentUserCount || 0), 0),
        totalDevices: areas.reduce((sum, area) => sum + (area.observedDevices || 0), 0),
        averageDensity: areas.reduce((sum, area) => sum + (area.currentUserCount || 0), 0) / areas.length,
        highestCrowdArea: areas.reduce((max, area) => 
          (area.currentUserCount > max.currentUserCount) ? area : max
        ),
        areas: areas
      };
      setAreaStats(stats);
    }
  }, [areas]);

  // Get area details by ID
  const getAreaById = (areaId) => {
    return areas.find(area => area.id === areaId);
  };

  // Get areas by crowd level
  const getAreasByDensity = (minDensity = 0, maxDensity = 100) => {
    return areas.filter(area => {
      const density = (area.currentUserCount / 100) * 100;
      return density >= minDensity && density <= maxDensity;
    });
  };

  // Get nearby areas
  const getNearbyAreas = (lat, lng, radiusKm = 5) => {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371; // Earth radius in km
    
    return areas.filter(area => {
      const dLat = toRad(area.lat - lat);
      const dLng = toRad(area.lng - lng);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat)) * Math.cos(toRad(area.lat)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const distance = R * c;
      return distance <= radiusKm;
    });
  };

  // Search areas by name
  const searchAreas = (query) => {
    const lowerQuery = query.toLowerCase();
    return areas.filter(area =>
      area.name.toLowerCase().includes(lowerQuery)
    );
  };

  return {
    areas,
    loading,
    error,
    selectedArea,
    setSelectedArea,
    areaStats,
    addData,
    updateData,
    deleteData,
    getAreaById,
    getAreasByDensity,
    getNearbyAreas,
    searchAreas
  };
};
