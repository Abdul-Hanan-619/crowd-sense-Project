#!/usr/bin/env python3
"""
Z.ai API Connection Diagnostic Tool
Tests your Z.ai API key and connection
"""

import requests
import json
import sys
import os

def print_header(text):
    print(f"\n{'='*60}")
    print(f"  {text}")
    print(f"{'='*60}\n")

def test_zai_connection():
    """Test Z.ai API connection"""
    
    # Configuration
    api_key = "7898b6d85e99415baf6dfe84094442618.u5xipfmIZBUBk34u"
    base_url = "https://api.z.ai"
    endpoint = "/chat/completions"
    
    print_header("Z.AI API Connection Test")
    
    print("Configuration:")
    print(f"  API Key: {api_key[:20]}...{api_key[-10:]}")
    print(f"  Base URL: {base_url}")
    print(f"  Endpoint: {endpoint}")
    print(f"  Full URL: {base_url}{endpoint}")
    print("")
    
    # Test 1: Simple connectivity
    print("Test 1: Checking basic connectivity...")
    try:
        response = requests.get(base_url, timeout=5)
        print(f"  ✅ Base URL reachable (Status: {response.status_code})")
    except requests.exceptions.ConnectionError:
        print(f"  ❌ Cannot reach {base_url}")
        print("     Check your internet connection")
        return False
    except Exception as e:
        print(f"  ⚠️  {type(e).__name__}: {e}")
    
    print("")
    
    # Test 2: API Authentication
    print("Test 2: Testing API authentication...")
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    
    payload = {
        "model": "gpt-4",
        "messages": [
            {"role": "system", "content": "You are a helpful assistant."},
            {"role": "user", "content": "Say 'Z.ai is working!' if you receive this message."}
        ],
        "temperature": 0.7,
        "max_tokens": 100
    }
    
    try:
        print(f"  Making request to: {base_url}{endpoint}")
        response = requests.post(
            f"{base_url}{endpoint}",
            json=payload,
            headers=headers,
            timeout=30
        )
        
        print(f"  Status Code: {response.status_code}")
        
        if response.status_code == 200:
            print(f"  ✅ API responded successfully!")
            try:
                result = response.json()
                if "choices" in result:
                    message = result["choices"][0]["message"]["content"]
                    print(f"  Response: {message}")
                    return True
                else:
                    print(f"  ⚠️  Unexpected response format: {result.keys()}")
                    print(f"     Full response: {json.dumps(result, indent=2)}")
            except json.JSONDecodeError:
                print(f"  ❌ Response is not valid JSON")
                print(f"     Response text: {response.text[:200]}")
        
        elif response.status_code == 401:
            print(f"  ❌ Authentication failed (401 Unauthorized)")
            print(f"     Check your API key")
            print(f"     Response: {response.text[:200]}")
        
        elif response.status_code == 404:
            print(f"  ❌ Endpoint not found (404)")
            print(f"     The API endpoint may be incorrect")
            print(f"     Tried: {base_url}{endpoint}")
            print(f"     Try alternative endpoints:")
            print(f"       - https://api.z.ai/v1/chat/completions")
            print(f"       - https://z.ai/api/chat/completions")
            print(f"     Response: {response.text[:200]}")
        
        else:
            print(f"  ❌ API error: {response.status_code}")
            print(f"     Response: {response.text[:300]}")
        
        return False
        
    except requests.exceptions.Timeout:
        print(f"  ❌ Request timeout (30 seconds)")
        print(f"     The Z.ai service may be slow or unreachable")
        return False
    
    except requests.exceptions.ConnectionError as e:
        print(f"  ❌ Connection error: {e}")
        return False
    
    except Exception as e:
        print(f"  ❌ Unexpected error: {type(e).__name__}: {e}")
        return False

def suggest_endpoints():
    """Suggest alternative endpoints to try"""
    print_header("Alternative Z.ai Endpoints to Try")
    
    endpoints = [
        ("Standard", "https://api.z.ai/chat/completions"),
        ("V1 Path", "https://api.z.ai/v1/chat/completions"),
        ("Alternative 1", "https://z.ai/api/chat/completions"),
        ("Alternative 2", "https://z.ai/api/v1/chat/completions"),
    ]
    
    print("If the test fails, try updating ZAI_BASE_URL in server.py:\n")
    for name, endpoint in endpoints:
        print(f"  [{name}]")
        print(f"    {endpoint}\n")

def main():
    print_header("Z.AI API Diagnostic")
    
    success = test_zai_connection()
    
    if not success:
        suggest_endpoints()
        
        print_header("Next Steps")
        print("1. Verify your Z.ai API key is correct")
        print("2. Check your internet connection")
        print("3. Try alternative endpoints listed above")
        print("4. Visit https://z.ai for API documentation")
        print("5. Contact Z.ai support if the issue persists")
    else:
        print_header("✅ Z.AI is Ready!")
        print("Your Z.ai integration is working correctly.")
        print("The chatbot will now use Z.ai for responses.")

if __name__ == "__main__":
    main()
