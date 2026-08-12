// Script to add a test user to Firebase
const admin = require('firebase-admin');
const serviceAccount = require('./firebase_credentials.json');

// Initialize Firebase Admin
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://imsi-crowd-data-default-rtdb.firebaseio.com'
});

const auth = admin.auth();
const db = admin.database();

const testUsers = [
  {
    email: 'test@crowdsense.com',
    password: 'Test@123!',
    displayName: 'Test User'
  },
  {
    email: 'admin@crowdsense.com',
    password: 'Admin@123!',
    displayName: 'Admin User'
  }
];

async function createTestUsers() {
  try {
    console.log('Creating test users...');
    
    for (const user of testUsers) {
      try {
        // Create Firebase Auth user
        const userRecord = await auth.createUser({
          email: user.email,
          password: user.password,
          displayName: user.displayName
        });
        
        console.log(`✅ Created auth user: ${user.email}`);
        
        // Add user data to Realtime Database
        const now = new Date().toISOString();
        await db.ref(`users/${userRecord.uid}`).set({
          uid: userRecord.uid,
          email: user.email,
          displayName: user.displayName,
          createdAt: now,
          lastLogin: now,
          isGuest: false
        });
        
        console.log(`✅ Added user data to database for ${user.email}`);
        console.log(`   UID: ${userRecord.uid}`);
        
      } catch (error) {
        if (error.code === 'auth/email-already-exists') {
          console.log(`⏭️  User ${user.email} already exists, skipping...`);
        } else {
          console.error(`❌ Error creating user ${user.email}:`, error.message);
        }
      }
    }
    
    console.log('\n✅ Test user creation complete!');
    console.log('\nTest Credentials:');
    testUsers.forEach(user => {
      console.log(`  Email: ${user.email}`);
      console.log(`  Password: ${user.password}`);
      console.log('');
    });
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    process.exit(0);
  }
}

createTestUsers();
