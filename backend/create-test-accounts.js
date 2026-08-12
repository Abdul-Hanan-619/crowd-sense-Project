// Simple script to create test users using Firebase REST API
// Run this from: node create-test-accounts.js

const testUsers = [
  {
    email: 'test@crowdsense.com',
    password: 'Test@123!',
    displayName: 'Test User'
  },
  {
    email: 'user@crowdsense.com',
    password: 'User@123!',
    displayName: 'Demo User'
  },
  {
    email: 'subhanxtwitter@gmail.com',
    password: 'Subhan@123!',
    displayName: 'Subhan'
  },
  {
    email: 'subhanxtwittr@gmail.com',
    password: 'Subhan@123!',
    displayName: 'Subhan'
  }
];

const firebaseConfig = {
  apiKey: 'AIzaSyDS-EfWuRPjjWp-TWh1qJMsh2vx3b5Kz3o',
  projectId: 'imsi-crowd-data',
  databaseURL: 'https://imsi-crowd-data-default-rtdb.firebaseio.com'
};

async function createTestAccounts() {
  console.log('🔐 Creating test accounts...\n');

  for (const user of testUsers) {
    try {
      // Sign up user using Firebase REST API
      const signUpUrl = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${firebaseConfig.apiKey}`;
      
      const signUpResponse = await fetch(signUpUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: user.email,
          password: user.password,
          returnSecureToken: true
        })
      });

      if (!signUpResponse.ok) {
        const errorData = await signUpResponse.json();
        if (errorData.error?.message === 'EMAIL_EXISTS') {
          console.log(`⏭️  ${user.email} already exists\n`);
          continue;
        }
        throw new Error(errorData.error?.message || 'Sign up failed');
      }

      const signUpData = await signUpResponse.json();
      const uid = signUpData.localId;
      const idToken = signUpData.idToken;

      console.log(`✅ Created: ${user.email}`);
      console.log(`   UID: ${uid}`);

      // Save user profile to Realtime Database
      const now = new Date().toISOString();
      const dbUrl = `${firebaseConfig.databaseURL}/users/${uid}.json?auth=${idToken}`;

      const dbResponse = await fetch(dbUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          uid: uid,
          email: user.email,
          displayName: user.displayName,
          createdAt: now,
          lastLogin: now,
          isGuest: false
        })
      });

      if (dbResponse.ok) {
        console.log(`✅ Saved to database\n`);
      }

    } catch (error) {
      console.error(`❌ Error creating ${user.email}:`, error.message, '\n');
    }
  }

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📝 Test Credentials:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  testUsers.forEach(user => {
    console.log(`Email:    ${user.email}`);
    console.log(`Password: ${user.password}`);
    console.log(`Name:     ${user.displayName}\n`);
  });

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('✅ Done! Go to http://localhost:3000/login to test\n');
}

createTestAccounts();
