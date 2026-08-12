import requests

api_key = '7898b6d85e99415baf6dfe84094442618.u5xipfmIZBUBk34u'
headers = {'Authorization': f'Bearer {api_key}', 'Content-Type': 'application/json'}
payload = {
    'model': 'gpt-4',
    'messages': [{'role': 'user', 'content': 'Say OK'}],
    'max_tokens': 50
}

endpoints = [
    'https://api.z.ai/v1/chat/completions',
    'https://z.ai/api/chat/completions',
    'https://z.ai/api/v1/chat/completions',
]

for ep in endpoints:
    try:
        print(f'Testing: {ep}')
        r = requests.post(ep, json=payload, headers=headers, timeout=10)
        print(f'  Status: {r.status_code}')
        if r.status_code == 200:
            print(f'  ✅ WORKING!')
            print(f'  Update ZAI_BASE_URL to: {ep.replace("/chat/completions", "")}')
            break
        else:
            print(f'  Response: {r.text[:150]}')
    except Exception as e:
        print(f'  Error: {type(e).__name__}')
    print()
