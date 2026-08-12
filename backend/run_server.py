#!/usr/bin/env python3
"""
Simple runner to execute the Flask server from FYP.ipynb
"""

from flask import Flask, request, jsonify, session
from flask_cors import CORS
import pandas as pd
import os
import requests
import json
import traceback
import hashlib
import random
import time
from datetime import datetime
from collections import defaultdict
import re

# ----------------------------
# Flask Setup
# ----------------------------

app = Flask(__name__)
app.secret_key = 'your-secret-key-here-change-in-production'
CORS(app, origins=["http://localhost:3000", "http://127.0.0.1:3000"])

# ----------------------------
# Configuration
# ----------------------------

DATA_FOLDER = r"D:\crowd-sensing-web-main\FYPuh\data"
SUPPORTED_EXTENSIONS = {".csv", ".txt", ".tsv"}
TXT_COLUMN_NAMES = ["timestamp", "tmsi1", "tmsi2", "imsi", "country", "brand", "operator", "mcc", "mnc", "lac", "cellid"]

# ----------------------------
# Data Loading Functions
# ----------------------------

def list_data_files(folder=DATA_FOLDER):
    """List supported local data files."""
    if not os.path.isdir(folder):
        return []
    files = []
    for name in sorted(os.listdir(folder)):
        file_path = os.path.join(folder, name)
        extension = os.path.splitext(name)[1].lower()
        if os.path.isfile(file_path) and extension in SUPPORTED_EXTENSIONS:
            files.append(file_path)
    return files


def find_data_file():
    """Find the newest data file."""
    available_files = list_data_files()
    if available_files:
        return max(available_files, key=os.path.getmtime)
    return None


def load_data():
    """Load CSV or text-delimited data."""
    file_path = find_data_file()

    if not file_path:
        print(f"❌ No supported data file found in {DATA_FOLDER}")
        return pd.DataFrame()

    print(f"📁 Loading file: {file_path}")

    try:
        extension = os.path.splitext(file_path)[1].lower()
        if extension == ".txt":
            data = pd.read_csv(
                file_path,
                sep=",",
                header=None,
                names=TXT_COLUMN_NAMES,
                skipinitialspace=True,
                engine="python"
            )
        elif extension == ".tsv":
            data = pd.read_csv(file_path, sep="\t", low_memory=False)
        else:
            data = pd.read_csv(file_path, low_memory=False)

        print(f"✅ Loaded {len(data)} rows from {file_path}")
        return data
    except Exception as e:
        print(f"❌ Error loading data: {e}")
        traceback.print_exc()
        return pd.DataFrame()


# ----------------------------
# Learning System
# ----------------------------

class IntelligentLearningSystem:
    def __init__(self, user_id="default"):
        self.user_id = user_id
        self.conversation_count = 0
        self.adaptation_level = 0.0
    
    def learn_from_interaction(self, question, response):
        self.conversation_count += 1
        if self.conversation_count < 10:
            self.adaptation_level = self.conversation_count / 10
        else:
            self.adaptation_level = min(0.95, 0.8 + (self.conversation_count - 10) / 100)
    
    def get_learning_status(self):
        return {
            "conversations": self.conversation_count,
            "adaptation_level": round(self.adaptation_level, 2)
        }


# ----------------------------
# QA Functions
# ----------------------------

QUESTION_STOPWORDS = {
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'about', 'what', 'which',
    'where', 'when', 'who', 'how', 'can', 'you', 'are', 'is', 'our', 'your', 'show',
    'tell', 'please', 'me', 'a', 'an', 'to', 'of', 'in', 'on', 'at'
}


def tokenize(text):
    return [w for w in re.findall(r'\b[a-z0-9_]{3,}\b', text.lower()) if w not in QUESTION_STOPWORDS]


def answer_from_data(data, question):
    """Generate natural responses to data questions."""
    if data.empty:
        return "No data available for analysis."
    
    q = question.lower()
    rows = len(data)

    # Summary response
    summary_parts = [f"Based on your dataset with {rows} record{'s' if rows != 1 else ''}:"]
    
    for col in list(data.columns)[:5]:
        try:
            if pd.api.types.is_numeric_dtype(data[col]):
                valid = data[col].dropna()
                if len(valid) > 0:
                    summary_parts.append(f"• {col}: Range from {valid.min()} to {valid.max()}")
            else:
                top_val = data[col].dropna().astype(str).value_counts().head(1)
                if not top_val.empty:
                    summary_parts.append(f"• {col}: Most common is {top_val.index[0]}")
        except:
            pass
    
    return " ".join(summary_parts)


def extract_direct_data(data, question):
    """Route and answer queries."""
    if data.empty:
        return "Please load data first."
    
    return answer_from_data(data, question)


# ----------------------------
# Routes
# ----------------------------

@app.route("/chat", methods=["POST", "OPTIONS"])
def chat():
    if request.method == "OPTIONS":
        return jsonify({"status": "ok"})
    
    try:
        req = request.get_json()
        if not req or "question" not in req:
            return jsonify({"reply": "Please ask a question."})
        
        question = req.get("question", "")
        user_id = req.get("user_id", "default")
        
        print(f"❓ Question: {question}")
        
        # Load data and generate response
        data = load_data()
        learning_system = IntelligentLearningSystem(user_id)
        response = extract_direct_data(data, question)
        learning_system.learn_from_interaction(question, response)
        
        return jsonify({
            "reply": response,
            "status": "success",
            "source": "dynamic",
            "learning_status": learning_system.get_learning_status(),
            "selected_file": find_data_file() or "None"
        })
        
    except Exception as e:
        print(f"❌ ERROR: {e}")
        traceback.print_exc()
        return jsonify({"reply": f"Error: {str(e)}", "status": "error"})


@app.route("/test", methods=["GET"])
def test():
    """Test endpoint."""
    data_file = find_data_file()
    return jsonify({
        "status": "running",
        "file_path": data_file or "None",
        "available_files": list_data_files()
    })


# ----------------------------
# Run Server
# ----------------------------

if __name__ == "__main__":
    print("="*60)
    print("🚀 CrowdSense Flask Server Starting")
    print("="*60)
    print(f"📡 Server: http://127.0.0.1:5000")
    print(f"📁 Data folder: {DATA_FOLDER}")
    print(f"📄 Available files: {list_data_files()}")
    print("="*60)
    
    app.run(host="127.0.0.1", port=5000, debug=False, use_reloader=False)
