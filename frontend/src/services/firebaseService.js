// src/services/firebaseService.js
import { 
  database, 
  ref, 
  push, 
  set, 
  get, 
  update, 
  remove, 
  onValue 
} from '../config/firebaseConfig';

const AREA_PATHS = ['areas', 'crowdSense/areas'];

const normalizeAreasObject = (raw) => {
  if (!raw || typeof raw !== 'object') {
    return [];
  }

  return Object.entries(raw)
    .filter(([, value]) => value && typeof value === 'object')
    .map(([key, value]) => ({
      id: key,
      ...value
    }));
};

const mergeAreasByLatest = (areasList) => {
  const byId = new Map();

  areasList.forEach((area) => {
    const current = byId.get(area.id);
    const currentTs = Number(current?.lastUpdated) || 0;
    const nextTs = Number(area?.lastUpdated) || 0;

    if (!current || nextTs >= currentTs) {
      byId.set(area.id, area);
    }
  });

  return Array.from(byId.values()).sort((a, b) => {
    const ta = Number(a.lastUpdated) || 0;
    const tb = Number(b.lastUpdated) || 0;
    return tb - ta;
  });
};

// ===== USER MANAGEMENT =====
export const saveUser = async (userId, userData) => {
  try {
    await set(ref(database, `users/${userId}`), {
      ...userData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    console.log('User saved successfully');
    return { success: true };
  } catch (error) {
    console.error('Error saving user:', error);
    return { success: false, error };
  }
};

export const getUser = async (userId) => {
  try {
    const snapshot = await get(ref(database, `users/${userId}`));
    if (snapshot.exists()) {
      return snapshot.val();
    } else {
      return null;
    }
  } catch (error) {
    console.error('Error fetching user:', error);
    return null;
  }
};

export const updateUser = async (userId, updates) => {
  try {
    await update(ref(database, `users/${userId}`), {
      ...updates,
      updatedAt: new Date().toISOString()
    });
    console.log('User updated successfully');
    return { success: true };
  } catch (error) {
    console.error('Error updating user:', error);
    return { success: false, error };
  }
};

export const deleteUser = async (userId) => {
  try {
    await remove(ref(database, `users/${userId}`));
    console.log('User deleted successfully');
    return { success: true };
  } catch (error) {
    console.error('Error deleting user:', error);
    return { success: false, error };
  }
};

// ===== CROWD SENSE AREAS (for crowd sensing) =====
export const addArea = async (areaData) => {
  try {
    const areaName = areaData.name || 'area_' + Date.now();
    const payload = {
      ...areaData,
      lastUpdated: Date.now(),
      id: areaName
    };

    await Promise.all(
      AREA_PATHS.map((path) => set(ref(database, `${path}/${areaName}`), payload))
    );

    console.log('Area added:', areaName);
    return { success: true, id: areaName };
  } catch (error) {
    console.error('Error adding area:', error);
    return { success: false, error };
  }
};

export const getAreas = async () => {
  try {
    const snapshots = await Promise.all(
      AREA_PATHS.map((path) => get(ref(database, path)))
    );

    const allAreas = snapshots.flatMap((snapshot) =>
      snapshot.exists() ? normalizeAreasObject(snapshot.val()) : []
    );

    return mergeAreasByLatest(allAreas);
  } catch (error) {
    console.error('Error fetching areas:', error);
    return [];
  }
};

export const getArea = async (areaId) => {
  try {
    const snapshots = await Promise.all(
      AREA_PATHS.map((path) => get(ref(database, `${path}/${areaId}`)))
    );

    const matches = snapshots
      .filter((snapshot) => snapshot.exists())
      .map((snapshot) => snapshot.val());

    if (matches.length === 0) {
      return null;
    }

    return mergeAreasByLatest(matches.map((value) => ({ id: areaId, ...value })))[0];
  } catch (error) {
    console.error('Error fetching area:', error);
    return null;
  }
};

export const updateArea = async (areaId, updates) => {
  try {
    const payload = {
      ...updates,
      lastUpdated: Date.now()
    };

    await Promise.all(
      AREA_PATHS.map((path) => update(ref(database, `${path}/${areaId}`), payload))
    );

    console.log('Area updated');
    return { success: true };
  } catch (error) {
    console.error('Error updating area:', error);
    return { success: false, error };
  }
};

export const deleteArea = async (areaId) => {
  try {
    await Promise.all(
      AREA_PATHS.map((path) => remove(ref(database, `${path}/${areaId}`)))
    );

    console.log('Area deleted');
    return { success: true };
  } catch (error) {
    console.error('Error deleting area:', error);
    return { success: false, error };
  }
};

// ===== REAL-TIME LISTENERS =====
export const listenToUser = (userId, callback) => {
  try {
    const unsubscribe = onValue(ref(database, `users/${userId}`), (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.val());
      } else {
        callback(null);
      }
    }, (error) => {
      console.error('Error listening to user:', error);
      callback(null);
    });
    console.log(`✅ Real-time listener set for user: ${userId}`);
    return unsubscribe;
  } catch (error) {
    console.error('Error setting up listener:', error);
    return () => {}; // Return empty function if listener setup fails
  }
};

export const listenToAllUsers = (callback) => {
  try {
    const unsubscribe = onValue(ref(database, 'users'), (snapshot) => {
      if (snapshot.exists()) {
        callback(Object.values(snapshot.val()));
      } else {
        callback([]);
      }
    }, (error) => {
      console.error('Error listening to users:', error);
      callback([]);
    });
    console.log('✅ Real-time listener set for all users');
    return unsubscribe;
  } catch (error) {
    console.error('Error setting up listener:', error);
    return () => {};
  }
};

export const listenToAreas = (callback) => {
  try {
    let callCount = 0;
    const snapshotsByPath = new Map();

    const publishMerged = () => {
      const merged = mergeAreasByLatest(
        Array.from(snapshotsByPath.values()).flatMap((raw) => normalizeAreasObject(raw))
      );

      console.log(`📍 Firebase listener (call #${callCount}) received ${merged.length} merged areas at ${new Date().toLocaleTimeString()}`);
      callback(merged);
    };

    const unsubscribers = AREA_PATHS.map((path) =>
      onValue(
        ref(database, path),
        (snapshot) => {
          callCount++;
          snapshotsByPath.set(path, snapshot.exists() ? snapshot.val() : null);
          publishMerged();
        },
        (error) => {
          console.error(`Error listening to areas at ${path}:`, error);
        }
      )
    );

    console.log('✅ Real-time listener set for areas (areas + crowdSense/areas)');
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  } catch (error) {
    console.error('Error setting up listener:', error);
    callback([]);
    return () => {};
  }
};

export const listenToArea = (areaId, callback) => {
  try {
    const snapshotsByPath = new Map();

    const publishMerged = () => {
      const candidates = Array.from(snapshotsByPath.values())
        .filter((value) => value && typeof value === 'object')
        .map((value) => ({ id: areaId, ...value }));

      if (candidates.length === 0) {
        callback(null);
        return;
      }

      callback(mergeAreasByLatest(candidates)[0]);
    };

    const unsubscribers = AREA_PATHS.map((path) =>
      onValue(ref(database, `${path}/${areaId}`), (snapshot) => {
        snapshotsByPath.set(path, snapshot.exists() ? snapshot.val() : null);
        publishMerged();
      })
    );

    console.log(`✅ Real-time listener set for area: ${areaId}`);
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  } catch (error) {
    console.error('Error listening to area:', error);
    return () => {};
  }
};

// ===== CHAT/MESSAGE MANAGEMENT =====
export const sendMessage = async (chatId, userId, message) => {
  try {
    const newRef = push(ref(database, `chats/${chatId}/messages`));
    await set(newRef, {
      userId,
      message,
      timestamp: new Date().toISOString(),
      id: newRef.key
    });
    console.log('Message sent');
    return { success: true, id: newRef.key };
  } catch (error) {
    console.error('Error sending message:', error);
    return { success: false, error };
  }
};

export const listenToMessages = (chatId, callback) => {
  try {
    const unsubscribe = onValue(ref(database, `chats/${chatId}/messages`), (snapshot) => {
      if (snapshot.exists()) {
        const messages = Object.values(snapshot.val()).sort((a, b) => 
          new Date(a.timestamp) - new Date(b.timestamp)
        );
        console.log(`💬 Firebase listener received ${messages.length} messages for chat: ${chatId}`);
        callback(messages);
      } else {
        callback([]);
      }
    });
    console.log(`✅ Real-time listener set for messages in chat: ${chatId}`);
    return unsubscribe;
  } catch (error) {
    console.error('Error listening to messages:', error);
    return () => {};
  }
};

// ===== GENERIC OPERATIONS =====
export const addData = async (path, data) => {
  try {
    const newRef = push(ref(database, path));
    await set(newRef, {
      ...data,
      timestamp: new Date().toISOString(),
      id: newRef.key
    });
    return { success: true, id: newRef.key };
  } catch (error) {
    console.error('Error adding data:', error);
    return { success: false, error };
  }
};

export const getData = async (path) => {
  try {
    const snapshot = await get(ref(database, path));
    if (snapshot.exists()) {
      return snapshot.val();
    } else {
      return null;
    }
  } catch (error) {
    console.error('Error fetching data:', error);
    return null;
  }
};

export const updateData = async (path, updates) => {
  try {
    await update(ref(database, path), updates);
    return { success: true };
  } catch (error) {
    console.error('Error updating data:', error);
    return { success: false, error };
  }
};

export const deleteData = async (path) => {
  try {
    await remove(ref(database, path));
    return { success: true };
  } catch (error) {
    console.error('Error deleting data:', error);
    return { success: false, error };
  }
};

export const listenToData = (path, callback) => {
  try {
    onValue(ref(database, path), (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.val());
      } else {
        callback(null);
      }
    });
  } catch (error) {
    console.error('Error listening to data:', error);
  }
};
