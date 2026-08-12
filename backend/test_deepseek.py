from openai import OpenAI

api_key = "sk-1641b17d738f43b48480af59f7592295"
client = OpenAI(api_key=api_key, base_url="https://api.deepseek.com")

try:
    response = client.chat.completions.create(
        model="deepseek-chat",
        messages=[
            {"role": "system", "content": "You are a data analyst."},
            {"role": "user", "content": "Dataset: 1 record. How many records are there?"}
        ],
        max_tokens=100,
        temperature=0.3
    )
    print(f"SUCCESS: {response.choices[0].message.content}")
except Exception as e:
    print(f"ERROR: {type(e).__name__}: {e}")
