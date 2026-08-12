// src/hooks/useFirebase.js
import { useState, useEffect, useCallback } from 'react';
import { 
  listenToAreas,
  listenToArea,
  listenToUser, 
  listenToMessages,
  addArea,
  saveUser,
  sendMessage,
  updateArea,
  deleteArea
} from '../services/firebaseService';

// Hook for areas data
export const useAreas = () => {
  const [areas, setAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    let unsubscribe = () => {};
    
    try {
      unsubscribe = listenToAreas((data) => {
        console.log(`🎯 useAreas hook received ${data.length} areas, updating state...`);
        setAreas(data);
        setLoading(false);
      }) || (() => {});
    } catch (err) {
      setError(err);
      setLoading(false);
    }

    // Cleanup: unsubscribe from Firebase listener when component unmounts
    return () => {
      console.log('🧹 Cleaning up areas listener');
      unsubscribe();
    };
  }, []);

  const addData = useCallback(async (data) => {
    const result = await addArea(data);
    return result;
  }, []);

  const updateData = useCallback(async (areaId, updates) => {
    const result = await updateArea(areaId, updates);
    return result;
  }, []);

  const deleteData = useCallback(async (areaId) => {
    const result = await deleteArea(areaId);
    return result;
  }, []);

  return { areas, loading, error, addData, updateData, deleteData };
};

// Hook for single area data
export const useAreaData = (areaId) => {
  const [area, setArea] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!areaId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    let unsubscribe = () => {};

    try {
      unsubscribe = listenToArea(areaId, (areaData) => {
        setArea(areaData);
        setLoading(false);
      }) || (() => {});
    } catch (err) {
      setError(err);
      setLoading(false);
    }

    // Cleanup: unsubscribe from Firebase listener when component unmounts or areaId changes
    return () => {
      console.log(`🧹 Cleaning up area listener for: ${areaId}`);
      unsubscribe();
    };
  }, [areaId]);

  const updateAreaData = useCallback(async (updates) => {
    const result = await updateArea(areaId, updates);
    return result;
  }, [areaId]);

  return { area, loading, error, updateAreaData };
};

// Hook for user data
export const useUserData = (userId) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    let unsubscribe = () => {};

    try {
      unsubscribe = listenToUser(userId, (userData) => {
        setUser(userData);
        setLoading(false);
      }) || (() => {});
    } catch (err) {
      setError(err);
      setLoading(false);
    }

    // Cleanup: unsubscribe from Firebase listener when component unmounts or userId changes
    return () => {
      console.log(`🧹 Cleaning up user listener for: ${userId}`);
      unsubscribe();
    };
  }, [userId]);

  const saveUserData = useCallback(async (userData) => {
    const result = await saveUser(userId, userData);
    return result;
  }, [userId]);

  return { user, loading, error, saveUserData };
};

// Hook for chat messages
export const useMessages = (chatId) => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!chatId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    let unsubscribe = () => {};

    try {
      unsubscribe = listenToMessages(chatId, (msgData) => {
        setMessages(msgData);
        setLoading(false);
      }) || (() => {});
    } catch (err) {
      setError(err);
      setLoading(false);
    }

    // Cleanup: unsubscribe from Firebase listener when component unmounts or chatId changes
    return () => {
      console.log(`🧹 Cleaning up messages listener for: ${chatId}`);
      unsubscribe();
    };
  }, [chatId]);

  const addMessage = useCallback(async (userId, message) => {
    const result = await sendMessage(chatId, userId, message);
    return result;
  }, [chatId]);

  return { messages, loading, error, addMessage };
};
