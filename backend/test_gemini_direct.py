#!/usr/bin/env python
"""Direct test of Gemini API"""
import google.generativeai as genai
import pandas as pd

GEMINI_API_KEY = "AIzaSyA1O9HeSPp5PynELa7ZRUf9ko5C6s0gqC4"
MODEL_NAME = "gemini-2.0-flash"

try:
    # Configure Gemini
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel(
        model_name=MODEL_NAME,
        generation_config={"temperature": 0.3, "max_output_tokens": 300}
    )
    
    # Create dummy data
    data = pd.DataFrame({
        'timestamp': ['2026-03-16 04:14:29'],
        'tmsi1': [123456],
        'imsi': [412345678901234],
        'country': ['Pakistan'],
        'operator': ['Jazz']
    })
    
    # Build context
    context_lines = [f"Dataset: {len(data)} records, Columns: {', '.join(data.columns.tolist())}"]
    for col in data.columns:
        if pd.api.types.is_numeric_dtype(data[col]):
            context_lines.append(
                f"{col}: min={data[col].min()}, max={data[col].max()}, mean={data[col].mean():.2f}"
            )
        else:
            top = data[col].astype(str).value_counts().head(3)
            top_str = ", ".join([f"{k}({v})" for k, v in top.items()])
            context_lines.append(f"{col}: {data[col].nunique()} unique. Top: {top_str}")
    
    context_lines.append("\nSample rows:")
    context_lines.append(data.head(2).to_string(index=False))
    data_context = "\n".join(context_lines)

    prompt = f"""You are a professional data analyst. Answer questions using ONLY the provided data context.
Be specific and use actual numbers from the data. Never make up or assume values.

DATA CONTEXT:
{data_context}

QUESTION: How many records do we have?

ANSWER:"""
    
    print("[TEST] Sending prompt to Gemini...")
    response = model.generate_content(prompt)
    result = response.text.strip()
    
    print(f"[SUCCESS] Gemini returned: {result[:200]}")
    
except Exception as e:
    print(f"[ERROR] {type(e).__name__}: {e}")
    import traceback
    traceback.print_exc()
