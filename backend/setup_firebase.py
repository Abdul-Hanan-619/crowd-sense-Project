#!/usr/bin/env python3
"""
Firebase Admin Setup Helper for CrowdSense
Guides you through Firebase credential setup and validates connection
"""

import os
import json
import sys

def print_header(text):
    print(f"\n{'='*60}")
    print(f"  {text}")
    print(f"{'='*60}\n")

def check_firebase_admin():
    """Check if Firebase Admin SDK is installed"""
    try:
        import firebase_admin
        print("✅ Firebase Admin SDK is installed")
        return True
    except ImportError:
        print("❌ Firebase Admin SDK not found")
        print("   Run: pip install firebase-admin")
        return False

def check_credentials_file():
    """Check if credentials file exists"""
    cred_file = "firebase_credentials.json"
    if os.path.exists(cred_file):
        print(f"✅ Found: {cred_file}")
        return True
    else:
        print(f"❌ Missing: {cred_file}")
        return False

def validate_credentials():
    """Validate the credentials file format"""
    cred_file = "firebase_credentials.json"
    
    if not os.path.exists(cred_file):
        return False
    
    try:
        with open(cred_file, 'r') as f:
            creds = json.load(f)
        
        required_fields = ['type', 'project_id', 'private_key', 'client_email']
        missing = [f for f in required_fields if f not in creds]
        
        if missing:
            print(f"❌ Credentials missing fields: {', '.join(missing)}")
            return False
        
        if creds.get('type') != 'service_account':
            print("❌ Invalid credentials type (must be 'service_account')")
            return False
        
        print(f"✅ Credentials are valid")
        print(f"   Project ID: {creds.get('project_id')}")
        print(f"   Email: {creds.get('client_email')}")
        return True
        
    except json.JSONDecodeError:
        print("❌ Invalid JSON format in firebase_credentials.json")
        return False
    except Exception as e:
        print(f"❌ Error reading credentials: {e}")
        return False

def test_firebase_connection():
    """Test Firebase connection"""
    try:
        import firebase_admin
        from firebase_admin import credentials, db, initialize_app
        
        if not firebase_admin._apps:
            cred = credentials.Certificate("firebase_credentials.json")
            initialize_app(cred, {
                'databaseURL': 'https://imsi-crowd-data-default-rtdb.firebaseio.com'
            })
        
        # Test read from database
        ref = db.reference('/')
        test_data = ref.get()
        
        print("✅ Successfully connected to Firebase Realtime Database")
        if test_data:
            print(f"   Data found: {len(str(test_data))} bytes")
        else:
            print("   (Database is empty or read was successful)")
        return True
        
    except Exception as e:
        print(f"❌ Firebase connection failed: {e}")
        return False

def show_instructions():
    """Show setup instructions"""
    print_header("SETUP INSTRUCTIONS")
    
    print("1. Download Firebase Service Account Key:")
    print("   • Go to: https://console.firebase.google.com")
    print("   • Select: imsi-crowd-data")
    print("   • Click: ⚙️ Settings > Project Settings")
    print("   • Tab: Service Accounts")
    print("   • Click: Generate New Private Key")
    print("")
    print("2. Save the downloaded JSON file as:")
    print("   firebase_credentials.json")
    print("")
    print("3. Place it in this directory:")
    print(f"   {os.getcwd()}")
    print("")

def main():
    print_header("Firebase Admin SDK Setup Helper")
    
    # Check Firebase Admin
    if not check_firebase_admin():
        print("\nInstall it with:")
        print("  pip install firebase-admin")
        return
    
    print("")
    
    # Check credentials
    if not check_credentials_file():
        print("\n⚠️  Credentials file not found")
        show_instructions()
        response = input("Do you want to continue setup? (y/n): ")
        if response.lower() != 'y':
            return
    
    print("")
    
    # Validate credentials
    if check_credentials_file():
        if not validate_credentials():
            print("\n❌ Please download a valid Firebase service account key")
            show_instructions()
            return
        
        print("")
        
        # Test connection
        if test_firebase_connection():
            print_header("✅ SETUP COMPLETE")
            print("Your Firebase integration is ready!")
            print("\nYour server will now:")
            print("  • Fetch real-time location data from Firebase")
            print("  • Differentiate between guest and premium users")
            print("  • Show crowd density from Firebase")
        else:
            print("\n⚠️  Connection test failed")
            print("Check your Firebase security rules and credentials")
    else:
        show_instructions()

if __name__ == "__main__":
    main()
