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
import queue
import threading

# Compatibility shim: Python 3.14 removed pkgutil.get_loader used by Flask
import pkgutil
import importlib.util
if not hasattr(pkgutil, 'get_loader'):
    def _get_loader(name):
        try:
            spec = importlib.util.find_spec(name)
            return spec.loader if spec is not None else None
        except Exception:
            return None
    pkgutil.get_loader = _get_loader

# ----------------------------
# Flask Setup
# ----------------------------

app = Flask(__name__)
app.secret_key = 'your-secret-key-here-change-in-production'
CORS(app, origins=["http://localhost:3000", "http://127.0.0.1:3000"])

# ----------------------------
# Configuration
# ----------------------------

FILE_PATH = r"C:\Users\hp\Desktop\imsi_20260227_101529.csv"
PREFERRED_DATA_FILE = None  # Example: r"D:\crowd-sensing-web-main\FYPuh\data\myfile.txt"
DATA_FOLDER = r"D:\crowd-sensing-web-main\FYPuh\data"
SUPPORTED_EXTENSIONS = {".csv", ".txt", ".tsv"}
TXT_COLUMN_NAMES = ["timestamp", "tmsi1", "tmsi2", "imsi", "country", "brand", "operator", "mcc", "mnc", "lac", "cellid"]
OLLAMA_URL = "http://localhost:11434"
MODEL_NAME = "tinyllama"
from dotenv import load_dotenv

# Load environment variables from .env if present
load_dotenv()

# Firebase DB URL (runtime override via FIREBASE_DB_URL env var)
FIREBASE_DB_URL = os.getenv("FIREBASE_DB_URL", "https://imsi-crowd-data-default-rtdb.firebaseio.com")
# GLM API key for zhipuai (set GLM_API_KEY in environment)
GLM_API_KEY = os.getenv("GLM_API_KEY")

# ----------------------------
# Load Data Function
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
    """Find a local CSV/TXT/TSV file to load."""
    if PREFERRED_DATA_FILE and os.path.exists(PREFERRED_DATA_FILE):
        return PREFERRED_DATA_FILE

    available_files = list_data_files()
    if available_files:
        return max(available_files, key=os.path.getmtime)

    if FILE_PATH and os.path.exists(FILE_PATH):
        return FILE_PATH

    return None


def load_data():
    """Load CSV or text-delimited data."""
    file_path = find_data_file()

    if not file_path:
        print(f"❌ No supported data file found. Checked: {PREFERRED_DATA_FILE}, {FILE_PATH}, and {DATA_FOLDER}")
        print(f"📄 Available files: {list_data_files()}")
        return pd.DataFrame()

    print(f"📁 Checking file: {file_path}")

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

        print(f"✅ Loaded {len(data)} rows")
        print(f"📊 Columns: {data.columns.tolist()}")
        return data
    except Exception as e:
        print(f"❌ Error loading data file: {e}")
        traceback.print_exc()
        return pd.DataFrame()

# ----------------------------
# Helper Functions
# ----------------------------

def prepare_data_context(data, question):
    """Prepare data context for AI"""
    context_parts = []
    context_parts.append(f"Dataset has {len(data)} records")
    
    if 'operator' in data.columns:
        operators = data['operator'].value_counts().head(3).index.tolist()
        context_parts.append(f"Operators: {', '.join(operators)}")
    
    if 'imsi' in data.columns:
        context_parts.append(f"Unique users: {data['imsi'].nunique()}")
    
    return "\n".join(context_parts)

# ----------------------------
# Intelligent Learning System
# ----------------------------

class IntelligentLearningSystem:
    def __init__(self, user_id="default"):
        self.user_id = user_id
        self.memory_file = f"user_memory_{user_id}.json"
        
        # Load or create user profile
        self.user_profile = self.load_memory()
        
        # Conversation context
        self.conversation_history = []
        self.last_response = None
        
    def load_memory(self):
        """Load user-specific learned data"""
        if os.path.exists(self.memory_file):
            try:
                with open(self.memory_file, 'r') as f:
                    data = json.load(f)
                    if "vocabulary" in data and isinstance(data["vocabulary"], list):
                        data["vocabulary"] = set(data["vocabulary"])
                    if "preferences" in data and "topics" in data["preferences"]:
                        data["preferences"]["topics"] = defaultdict(int, data["preferences"]["topics"])
                    if "patterns" in data:
                        if "question_types" in data["patterns"]:
                            data["patterns"]["question_types"] = defaultdict(int, data["patterns"]["question_types"])
                        if "time_patterns" in data["patterns"]:
                            data["patterns"]["time_patterns"] = defaultdict(int, data["patterns"]["time_patterns"])
                    return data
            except Exception as e:
                print(f"Error loading memory: {e}")
                return self.create_default_profile()
        else:
            return self.create_default_profile()
    
    def create_default_profile(self):
        """Create default user profile"""
        return {
            "user_info": {"name": None, "preferences": {}, "first_seen": str(datetime.now())},
            "knowledge": {"facts": {}, "corrections": [], "user_mistakes": [], "verified_info": {}},
            "preferences": {"response_style": "balanced", "preferred_length": "balanced", "emoji_preference": 0, "topics": defaultdict(int), "feedback_history": []},
            "learning": {"conversation_count": 0, "last_learning": str(datetime.now()), "adaptation_level": 0.0},
            "vocabulary": set(),
            "patterns": {"question_types": defaultdict(int), "time_patterns": defaultdict(int), "common_phrases": defaultdict(int)}
        }
    
    def save_memory(self):
        """Save learned data"""
        try:
            profile_copy = {
                "user_info": self.user_profile["user_info"],
                "knowledge": self.user_profile["knowledge"],
                "preferences": {**self.user_profile["preferences"], "topics": dict(self.user_profile["preferences"]["topics"])},
                "learning": self.user_profile["learning"],
                "vocabulary": list(self.user_profile["vocabulary"]),
                "patterns": {
                    "question_types": dict(self.user_profile["patterns"]["question_types"]),
                    "time_patterns": dict(self.user_profile["patterns"]["time_patterns"]),
                    "common_phrases": dict(self.user_profile["patterns"]["common_phrases"])
                }
            }
            
            with open(self.memory_file, 'w') as f:
                json.dump(profile_copy, f, default=str, indent=2)
        except Exception as e:
            print(f"Error saving memory: {e}")
    
    def learn_from_interaction(self, question, response, user_feedback=None):
        """Main learning function"""
        try:
            self.user_profile["learning"]["conversation_count"] += 1
            self.learn_question_pattern(question)
            self.extract_topics(question)
            self.learn_vocabulary(question)
            
            self.conversation_history.append({
                "question": question,
                "response": response,
                "timestamp": str(datetime.now()),
                "feedback": user_feedback
            })
            
            self.conversation_history = self.conversation_history[-50:]
            self.update_adaptation_level()
            self.save_memory()
        except Exception as e:
            print(f"Error in learn_from_interaction: {e}")
    
    def learn_question_pattern(self, question):
        """Learn question patterns"""
        try:
            hour = datetime.now().hour
            if hour < 12:
                time_period = "morning"
            elif hour < 17:
                time_period = "afternoon"
            else:
                time_period = "evening"
            
            self.user_profile["patterns"]["time_patterns"][time_period] += 1
        except Exception as e:
            print(f"Error in learn_question_pattern: {e}")
    
    def extract_topics(self, text):
        """Extract topics from text"""
        topics = []
        topic_keywords = {
            "operator": ["operator", "network", "carrier", "provider"],
            "device": ["device", "imsi", "imei", "phone"],
            "country": ["country", "location", "region"],
            "time": ["time", "date", "when", "timestamp"]
        }
        
        for topic, keywords in topic_keywords.items():
            if any(keyword in text.lower() for keyword in keywords):
                topics.append(topic)
                self.user_profile["preferences"]["topics"][topic] += 1
        
        return topics if topics else ["general"]
    
    def learn_vocabulary(self, question):
        """Build vocabulary from user"""
        try:
            words = re.findall(r'\b[a-zA-Z]{3,}\b', question.lower())
            for word in words:
                self.user_profile["vocabulary"].add(word)
        except Exception as e:
            print(f"Error in learn_vocabulary: {e}")
    
    def update_adaptation_level(self):
        """Calculate adaptation level"""
        try:
            conv_count = self.user_profile["learning"]["conversation_count"]
            if conv_count < 10:
                adaptation = conv_count / 10
            elif conv_count < 50:
                adaptation = 0.8
            else:
                adaptation = 0.95
            
            self.user_profile["learning"]["adaptation_level"] = adaptation
        except Exception as e:
            print(f"Error in update_adaptation_level: {e}")
    
    def adapt_response(self, response, question):
        """Adapt response based on learned preferences"""
        try:
            if self.user_profile["user_info"].get("name") and random.random() < 0.3:
                response = f"Hi {self.user_profile['user_info']['name']}! {response}"
            return response
        except Exception as e:
            print(f"Error in adapt_response: {e}")
            return response
    
    def get_learning_status(self):
        """Get current learning status"""
        return {
            "conversations": self.user_profile["learning"]["conversation_count"],
            "adaptation_level": self.user_profile["learning"]["adaptation_level"],
            "known_topics": list(self.user_profile["preferences"]["topics"].keys())[:5],
            "vocabulary_size": len(self.user_profile["vocabulary"])
        }

# ----------------------------
# Knowledge + Dynamic QA
# ----------------------------

WEBSITE_FILES = [
    os.path.join('src', 'App.js'),
    os.path.join('src', 'SCREEN', '1-HOME', 'home.js'),
    os.path.join('src', 'SCREEN', '2.ABOUT US', 'about.js'),
    os.path.join('src', 'SCREEN', '3-SERVICES', 'services.js'),
    os.path.join('src', 'SCREEN', '7-DASH', 'dash.js'),
    os.path.join('src', 'SCREEN', 'NAVBAR', 'navbar.js')
]
QUESTION_STOPWORDS = {
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'about', 'what', 'which',
    'where', 'when', 'who', 'how', 'can', 'you', 'are', 'is', 'our', 'your', 'show'
}
WEBSITE_KNOWLEDGE_CACHE = None


def tokenize(text):
    return [w for w in re.findall(r'\b[a-z0-9_]{3,}\b', text.lower()) if w not in QUESTION_STOPWORDS]


def normalize_name(name):
    return re.sub(r'[^a-z0-9]+', '', str(name).lower())


def detect_column_from_question(data, question_lower):
    matched = []
    normalized_question = normalize_name(question_lower)

    for col in data.columns:
        col_str = str(col)
        col_lower = col_str.lower()
        col_normalized = normalize_name(col_lower)
        tokens = [t for t in re.split(r'[_\s]+', col_lower) if t]

        if col_lower in question_lower or col_normalized in normalized_question:
            matched.append(col)
            continue

        if any(token in question_lower for token in tokens if len(token) > 2):
            matched.append(col)

    return matched


def build_website_knowledge(base_dir='.'):
    items = []

    for rel_path in WEBSITE_FILES:
        full_path = os.path.join(base_dir, rel_path)
        if not os.path.exists(full_path):
            continue

        try:
            with open(full_path, 'r', encoding='utf-8') as f:
                content = f.read()
        except Exception:
            continue

        if rel_path.endswith('services.js'):
            service_matches = re.findall(r'title:\s*"([^"]+)"\s*,\s*description:\s*"([^"]+)"', content, flags=re.S)
            for title, description in service_matches:
                text = f"Service: {title}. {description}"
                items.append({'topic': 'services', 'text': text, 'source': rel_path})

        if rel_path.endswith('App.js'):
            route_matches = re.findall(r'path="([^"]+)"', content)
            if route_matches:
                routes_text = 'Website routes: ' + ', '.join(sorted(set(route_matches)))
                items.append({'topic': 'navigation', 'text': routes_text, 'source': rel_path})

            contacts = []
            emails = re.findall(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', content)
            phones = re.findall(r'\+?\d[\d\s-]{6,}\d', content)
            if emails:
                contacts.append('Email: ' + ', '.join(sorted(set(emails))))
            if phones:
                contacts.append('Phone: ' + ', '.join(sorted(set(phones))))
            if contacts:
                items.append({'topic': 'contact', 'text': ' | '.join(contacts), 'source': rel_path})

        for snippet in re.findall(r'"([^"\n]{20,220})"', content):
            snippet_clean = snippet.strip()
            if any(x in snippet_clean for x in ['.css', './', '../', 'className', 'http://', 'https://', '${', '=>', 'useState(', 'onClick=']):
                continue
            if len(re.findall(r'[A-Za-z]', snippet_clean)) < 10:
                continue

            topic = 'general'
            rel_lower = rel_path.lower()
            if 'about' in rel_lower:
                topic = 'about'
            elif 'home' in rel_lower:
                topic = 'home'
            elif 'services' in rel_lower:
                topic = 'services'
            elif 'dash' in rel_lower:
                topic = 'dashboard'
            elif 'navbar' in rel_lower:
                topic = 'navigation'

            items.append({'topic': topic, 'text': snippet_clean, 'source': rel_path})

    dedup = {}
    for item in items:
        key = normalize_name(item['text'])
        if key and key not in dedup:
            dedup[key] = item

    return list(dedup.values())


def get_website_knowledge():
    global WEBSITE_KNOWLEDGE_CACHE
    if WEBSITE_KNOWLEDGE_CACHE is None:
        WEBSITE_KNOWLEDGE_CACHE = build_website_knowledge('.')
    return WEBSITE_KNOWLEDGE_CACHE


def answer_from_website(question):
    question_tokens = set(tokenize(question))
    if not question_tokens:
        return None

    website_items = get_website_knowledge()
    if not website_items:
        return None

    ranked = []
    for item in website_items:
        snippet_tokens = set(tokenize(item['text']))
        overlap = len(question_tokens & snippet_tokens)
        if overlap > 0:
            ranked.append((overlap, item))

    if not ranked:
        return None

    ranked.sort(key=lambda x: x[0], reverse=True)
    top_items = [item for _, item in ranked[:3]]
    main_answer = " ".join([f"{item['text']}" for item in top_items if item['text']])
    return main_answer if main_answer.strip() else None


def format_csv_export_context(export_data, max_chars=6000):
    """Convert the stored CSV export payload into prompt-friendly text."""
    if not isinstance(export_data, dict):
        return "No analytics CSV export found in Firebase."

    filename = export_data.get("filename", "analytics_data.csv")
    row_count = export_data.get("rowCount", "unknown")
    exported_at = export_data.get("exportedAt", "unknown")
    content = export_data.get("content", "")

    if not isinstance(content, str):
        content = str(content)

    if len(content) > max_chars:
        content = content[:max_chars] + "\n[truncated]"

    return (
        f"Latest analytics CSV export:\n"
        f"Filename: {filename}\n"
        f"Exported At: {exported_at}\n"
        f"Row Count: {row_count}\n"
        f"CSV Content:\n{content}"
    )


def format_analytics_history_context(history_data, max_chars=8000):
    """Convert the stored analytics history tree into prompt-friendly text."""
    if not history_data:
        return "No analytics history found in Firebase."

    history_text = format_firebase_tree(history_data)
    if len(history_text) > max_chars:
        history_text = history_text[:max_chars] + "\n[truncated]"

    return history_text


def answer_from_data(data, question):
    """Generate natural, conversational responses to data questions (ChatGPT/Claude style)."""
    q = question.lower()
    rows = len(data)

    if any(word in q for word in ['help', 'what can you do', 'commands']):
        return f"I can help you analyze your dataset with {rows} records across fields including timestamp, device identifiers (TMSI, IMSI), and location/operator information. You can ask me about totals, unique values, trends, distributions, or specific statistics. I also have access to information about the website services and features."

    if any(word in q for word in ['column', 'fields', 'schema', 'headers']):
        cols = ', '.join([f"{c}" for c in data.columns])
        return f"Your dataset includes these fields: {cols}. This covers temporal data, device tracking information (TMSI/IMSI), and operator/geographic details."

    target_columns = detect_column_from_question(data, q)
    numeric_columns = [c for c in data.columns if pd.api.types.is_numeric_dtype(data[c])]

    if any(word in q for word in ['total rows', 'total records', 'how many rows', 'how many records']):
        return f"Your dataset currently contains {rows} record{'s' if rows != 1 else ''}."

    if any(word in q for word in ['unique', 'distinct', 'different', 'how many users']):
        col = target_columns[0] if target_columns else ('imsi' if 'imsi' in data.columns else None)
        if col is not None:
            unique_count = data[col].nunique(dropna=True)
            return f"There are {unique_count} unique value{'s' if unique_count != 1 else ''} in the {col} field."

    if any(word in q for word in ['top', 'most', 'highest', 'frequent', 'common']):
        col = target_columns[0] if target_columns else None
        if col is not None:
            counts = data[col].dropna().astype(str).value_counts().head(3)
            if not counts.empty:
                response_lines = []
                for i, (value, count) in enumerate(counts.items(), 1):
                    pct = (count / rows) * 100 if rows else 0
                    if i == 1:
                        response_lines.append(f"The most common entry in {col} is {value}, appearing in {count} record{'s' if count != 1 else ''} ({pct:.1f}%).")
                    else:
                        response_lines.append(f"Other frequent values include {value} with {count} record{'s' if count != 1 else ''} ({pct:.1f}%).")
                return " ".join(response_lines)

    if any(word in q for word in ['average', 'mean']):
        col = next((c for c in target_columns if c in numeric_columns), None)
        if col is None and numeric_columns:
            col = numeric_columns[0]
        if col is not None:
            avg_val = data[col].mean()
            return f"The average value for {col} is {avg_val:.2f}."

    if any(word in q for word in ['minimum', 'lowest', 'min', 'maximum', 'highest value', 'max']):
        col = next((c for c in target_columns if c in numeric_columns), None)
        if col is None and numeric_columns:
            col = numeric_columns[0]
        if col is not None:
            min_val = data[col].min()
            max_val = data[col].max()
            return f"In your dataset, {col} ranges from {min_val} to {max_val}."

    # Try value-specific filtering
    for col in data.columns:
        if pd.api.types.is_object_dtype(data[col]) or str(data[col].dtype) == 'category':
            sample_values = data[col].dropna().astype(str).value_counts().head(20).index.tolist()
            for value in sample_values:
                value_lower = value.lower()
                if value_lower and value_lower in q:
                    count = int((data[col].astype(str).str.lower() == value_lower).sum())
                    pct = (count / rows) * 100 if rows > 0 else 0
                    return f"I found {count} record{'s' if count != 1 else ''} where {col} is {value}, representing {pct:.1f}% of your dataset."

    # Generic natural language summary fallback
    total = len(data)
    summary_parts = [f"Based on the dataset with {total} record{'s' if total != 1 else ''}, here's an overview:"]
    
    for col in data.columns[:4]:
        try:
            if pd.api.types.is_numeric_dtype(data[col]):
                min_v = data[col].min()
                max_v = data[col].max()
                avg_v = data[col].mean()
                summary_parts.append(f"The {col.lower()} field ranges from {min_v} to {max_v} (average: {avg_v:.2f}).")
            else:
                top_vals = data[col].dropna().astype(str).value_counts().head(2)
                if not top_vals.empty:
                    top_str = ", ".join([str(k) for k, v in top_vals.items()])
                    summary_parts.append(f"In {col.lower()}, the most common entries are {top_str}.")
        except:
            pass
    
    return " ".join(summary_parts)


def extract_direct_data(data, question, learning_system=None):
    """Generate dynamic answers from website content and dataset values."""
    question_lower = question.lower().strip()
    website_keywords = ['website', 'page', 'home', 'about', 'services', 'contact', 'route', 'navbar', 'login', 'chatbot', 'dash']
    data_keywords = ['data', 'dataset', 'records', 'rows', 'column', 'operator', 'imsi', 'country', 'brand', 'mcc', 'mnc', 'lac', 'cellid', 'average', 'max', 'min', 'top', 'total', 'unique']

    if "my name is" in question_lower:
        name = question_lower.split("my name is")[-1].strip()
        if learning_system and name:
            learning_system.user_profile['user_info']['name'] = name.title()
            learning_system.save_memory()
        return f"Nice to meet you, {name.title()}! I'll remember your name and use your data and website context for answers."

    is_website_query = any(k in question_lower for k in website_keywords)
    is_data_query = any(k in question_lower for k in data_keywords)

    website_answer = answer_from_website(question) if (is_website_query or not is_data_query) else None
    data_answer = answer_from_data(data, question) if data is not None and not data.empty else None

    if website_answer and data_answer and is_website_query:
        return website_answer + " " + data_answer
    if data_answer and is_data_query:
        return data_answer
    if website_answer:
        return website_answer
    if data_answer:
        return data_answer

    return "I couldn't find a specific match for that query. Try asking about dataset specifics (like columns, totals, or operators) or website information (services, contact, routes, dashboard)."

# ----------------------------
# Chat Route
# ----------------------------

@app.route("/chat", methods=["POST", "OPTIONS"])
def chat():
    if request.method == "OPTIONS":
        response = jsonify({"status": "ok"})
        response.headers.add("Access-Control-Allow-Origin", "*")
        response.headers.add("Access-Control-Allow-Headers", "Content-Type")
        response.headers.add("Access-Control-Allow-Methods", "POST")
        return response
    
    try:
        req = request.get_json() or {}
        print("="*50)
        print(f"📨 Request: {req}")

        question = (req.get("message") or "").strip()
        if not question:
            return jsonify({"reply": "Please type a question.", "status": "error"}), 400

        if not GLM_API_KEY:
            return jsonify({
                "reply": "GLM API key is not configured on server. Please set GLM_API_KEY in environment.",
                "status": "error",
                "source": "zai-rtdb"
            }), 500

        # Detect guest user and density query
        guest_user = is_guest_user(req)
        density_query = is_density_query(question)
        
        print(f"👤 Guest User: {guest_user}")
        print(f"📊 Density Query: {density_query}")

        # Realtime Firebase data source only - use the full tree, not a summary slice
        areas_tree = fetch_firebase_path("crowdSense/areas")
        if not areas_tree:
            areas_tree = fetch_firebase_path("areas")

        analytics_history_tree = fetch_firebase_path("analytics_history")
        analytics_csv_export = fetch_firebase_path("analytics_exports/latest_csv")

        if isinstance(areas_tree, dict):
            areas_count = len(areas_tree)
            context_text = format_firebase_tree(areas_tree)
        else:
            areas_count = 0
            context_text = "No area data found in RTDB."

        csv_context_text = format_csv_export_context(analytics_csv_export)
        analytics_history_text = format_analytics_history_context(analytics_history_tree)

        from zhipuai import ZhipuAI
        client = ZhipuAI(api_key=GLM_API_KEY)

        # Customize system prompt for guest users asking about density
        if guest_user and density_query:
            system_prompt = (
                "You are CrowdSense assistant for guest users. For area density inquiries:\n"
                "RULES:\n"
                "1. Use ONLY these 3 terms: 'dense', 'moderate', or 'low'\n"
                "2. DO NOT include any numbers, counts, or specific data\n"
                "3. DO NOT mention specific area names\n"
                "4. DO NOT reference users, devices, or population counts\n"
                "5. Keep response brief and generic\n\n"
                "Example good response: 'The area density is currently moderate.'\n"
                "Example bad response: 'The mall area has 1,234 users, making it moderately crowded.'\n"
                "Your response must contain ONLY density classification."
            )
        elif guest_user:
            system_prompt = (
                "You are CrowdSense assistant for guest users.\n"
                "RULES:\n"
                "1. Do not provide specific numbers, data counts, or statistics\n"
                "2. Do not mention specific details about users, devices, or locations\n"
                "3. Keep responses general and high-level\n"
                "4. Refer guest users to create an account for detailed information"
            )
        else:
            system_prompt = (
                "You are CrowdSense assistant. Use only the provided Firebase realtime context, "
                "which contains the full areas tree. Do not ignore any area record. "
                "If data is missing, clearly say so. Be concise and actionable."
            )
        
        user_prompt = (
            f"Realtime Firebase context (latest areas):\n{context_text}\n\n"
            f"Realtime Firebase context (saved analytics history):\n{analytics_history_text}\n\n"
            f"User question: {question}\n\n"
            f"Realtime Firebase context (latest exported analytics CSV):\n{csv_context_text}\n\n"
            "Answer in simple short paragraphs with key numbers."
        )

        resp = call_glm_chat(
            client=client,
            model=req.get("model", "glm-4.5-flash"),
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=0.6,
            max_tokens=700,
            timeout_seconds=60
        )

        try:
            reply = resp.choices[0].message.content
        except Exception:
            reply = str(resp)

        # Apply guest user density constraints to response
        if guest_user and density_query:
            reply = constrain_density_response(reply)
            print(f"🔒 Guest density response constrained")

        print("✅ Z AI reply sent")
        print("="*50)

        return jsonify({
            "reply": reply,
            "status": "success",
            "source": "zai-rtdb",
            "areasCount": areas_count,
            "guest_user": guest_user,
            "density_query": density_query
        })

    except TimeoutError as e:
        print(f"❌ ERROR: {e}")
        return jsonify({
            "reply": "Z AI did not respond within 60 seconds. Please try again.",
            "status": "error",
            "source": "zai-rtdb"
        }), 504

    except Exception as e:
        print(f"❌ ERROR: {e}")
        traceback.print_exc()
        return jsonify({
            "reply": f"Error: {str(e)}",
            "status": "error",
            "source": "zai-rtdb"
        }), 500

# ----------------------------
# Test Route
# ----------------------------

@app.route("/test", methods=["GET"])
def test():
    """Test endpoint"""
    data_exists = find_data_file() is not None
    data_info = {}
    
    if data_exists:
        try:
            data = load_data().head(3)
            data_info = {
                "rows_preview": len(data),
                "columns": data.columns.tolist()[:10]
            }
        except Exception as e:
            data_info = {"error": str(e)}
    
    return jsonify({
        "status": "running",
        "data_file_exists": data_exists,
        "file_path": find_data_file() or FILE_PATH,
        "available_files": list_data_files(),
        "data_info": data_info,
        "configured_model": MODEL_NAME
    })

@app.route("/learning-status", methods=["GET"])
def learning_status():
    """Get learning status"""
    user_id = request.args.get("user_id", "default")
    learning_system = IntelligentLearningSystem(user_id)
    return jsonify(learning_system.get_learning_status())


@app.route("/debug/firebase-analytics", methods=["GET"])
def debug_firebase_analytics():
    """Debug endpoint: Show what backend sees from Firebase for comparison with dashboard."""
    try:
        # Fetch from both paths
        areas_path1 = fetch_firebase_path("areas")
        areas_path2 = fetch_firebase_path("crowdSense/areas")
        
        # Normalize both
        areas_list1 = normalize_areas(areas_path1) if areas_path1 else []
        areas_list2 = normalize_areas(areas_path2) if areas_path2 else []
        
        # Merge by latest
        merged = merge_areas_by_latest(areas_list1 + areas_list2)
        
        # Calculate totals like dashboard does
        total_users = sum(int(a.get('currentUserCount', 0)) for a in merged)
        total_observed = sum(int(a.get('observedDevices', 0)) for a in merged)
        total_estimated = sum(int(a.get('estimatedUnseenDevices', 0)) for a in merged)
        
        # Calculate densities
        area_densities = []
        for area in merged:
            observed = int(area.get('observedDevices', 0))
            estimated = int(area.get('estimatedUnseenDevices', 0))
            current_users = int(area.get('currentUserCount', 0))
            denom = observed + estimated
            if denom > 0:
                density = min((current_users / denom) * 100, 100)
            else:
                density = min(current_users, 100)
            
            area_densities.append({
                'name': area.get('name', area.get('id', 'Unknown')),
                'density': round(density, 2),
                'currentUserCount': current_users,
                'observedDevices': observed,
                'estimatedUnseenDevices': estimated
            })
        
        avg_density = sum(a['density'] for a in area_densities) / len(area_densities) if area_densities else 0
        
        # Get operator breakdown
        unseen_by_op = {}
        for area in merged:
            unseenOp = area.get('unseenByOperator', {})
            for op, count in unseenOp.items():
                unseen_by_op[op] = unseen_by_op.get(op, 0) + int(count)
        
        return jsonify({
            "status": "ok",
            "timestamp": datetime.now().isoformat(),
            "paths": {
                "areas": len(areas_list1),
                "crowdSense/areas": len(areas_list2),
                "merged_total": len(merged)
            },
            "totals": {
                "totalCurrentUsers": total_users,
                "totalObservedDevices": total_observed,
                "totalEstimatedUnseenDevices": total_estimated,
                "averageDensity": round(avg_density, 2)
            },
            "unseenByOperator": unseen_by_op,
            "areas": area_densities,
            "raw_path1_count": len(areas_path1) if isinstance(areas_path1, dict) else 0,
            "raw_path2_count": len(areas_path2) if isinstance(areas_path2, dict) else 0
        })
        
    except Exception as e:
        print(f"Debug analytics error: {e}")
        traceback.print_exc()
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500


def normalize_areas(raw):
    """Convert Firebase object to list of areas."""
    if not raw or not isinstance(raw, dict):
        return []
    return [{'id': k, **v} for k, v in raw.items() if isinstance(v, dict)]


def merge_areas_by_latest(areas_list):
    """Merge areas by latest timestamp, keeping only most recent version of each."""
    by_id = {}
    for area in areas_list:
        area_id = area.get('id')
        if not area_id:
            continue
        
        current = by_id.get(area_id)
        current_ts = int(current.get('lastUpdated', 0)) if current else 0
        new_ts = int(area.get('lastUpdated', 0))
        
        if not current or new_ts >= current_ts:
            by_id[area_id] = area
    
    return sorted(by_id.values(), key=lambda x: -int(x.get('lastUpdated', 0)))


# ----------------------------
# GLM Chatbot Integration
# ----------------------------

def fetch_firebase_path(path):
    """Fetch a JSON object from the realtime database given a relative path."""
    base = FIREBASE_DB_URL.rstrip('/')
    p = path.lstrip('/')
    url = f"{base}/{p}.json"
    try:
        r = requests.get(url, timeout=10)
        if r.status_code == 200:
            return r.json()
        else:
            return None
    except Exception as e:
        print(f"Error fetching from Firebase: {e}")
        return None


def format_firebase_tree(value, indent=0):
    """Render nested Firebase JSON into a readable prompt-friendly string."""
    prefix = "  " * indent

    if isinstance(value, dict):
        lines = []
        for key, child in value.items():
            if isinstance(child, (dict, list)):
                lines.append(f"{prefix}{key}:")
                lines.append(format_firebase_tree(child, indent + 1))
            else:
                lines.append(f"{prefix}{key}: {child}")
        return "\n".join(lines)

    if isinstance(value, list):
        lines = []
        for index, item in enumerate(value):
            if isinstance(item, (dict, list)):
                lines.append(f"{prefix}- item {index}:")
                lines.append(format_firebase_tree(item, indent + 1))
            else:
                lines.append(f"{prefix}- {item}")
        return "\n".join(lines)

    return f"{prefix}{value}"


def is_guest_user(req):
    """Check if user is a guest (no auth token or user_id provided)."""
    auth_token = req.get("auth_token")
    user_id = req.get("user_id")
    is_authenticated = req.get("is_authenticated", False)
    
    return not (auth_token or user_id or is_authenticated)


def is_density_query(question):
    """Check if the question is asking about area density/crowding."""
    density_keywords = [
        'density', 'crowd', 'crowded', 'busy', 'full', 'how crowded',
        'how busy', 'people', 'population', 'how many people',
        'congestion', 'congested', 'packed', 'peak', 'rush'
    ]
    q_lower = question.lower()
    return any(keyword in q_lower for keyword in density_keywords)


def constrain_density_response(response):
    """Constrain response to only density terms (dense/moderate/low) with no numbers or data for guest users.
    Allow area names to be shown."""
    # Remove all numbers from the response
    response_no_numbers = re.sub(r'\d+[\d,\.]*', '', response)
    
    # Remove specific data references but KEEP area names
    data_removals = [
        r'current users?',
        r'observed devices?',
        r'estimated',
        r'\buser\b',
        r'\bdevice\b',
        r'\bperson\b',
        r'\bpeople\b',
        r'record',
        r'location',
        r'operator',
        r'operators?',
    ]
    
    response_cleaned = response_no_numbers
    for pattern in data_removals:
        response_cleaned = re.sub(pattern, '', response_cleaned, flags=re.IGNORECASE)
    
    # Map various density descriptions to the 3 standard terms only
    replacements = [
        (r'very\s+high|extremely\s+high|very\s+crowded|extremely\s+crowded|critically\s+crowded|peak\s+hours|high\s+density|high\s+congestion|heavily\s+congested|full|packed', 'dense'),
        (r'medium|moderate\s+crowding|moderate\s+congestion|medium\s+density|moderate\s+density|medium\s+crowded|moderately\s+crowded', 'moderate'),
        (r'low\s+density|low\s+congestion|minimal|minimal\s+crowding|minimal\s+congestion|empty|quiet|lightly\s+crowded|sparse', 'low'),
    ]
    
    response_final = response_cleaned
    for verbose_terms, simple_term in replacements:
        pattern = re.compile(verbose_terms, re.IGNORECASE)
        response_final = pattern.sub(simple_term, response_final)
    
    # Remove extra whitespace and clean up
    response_final = re.sub(r'\s+', ' ', response_final).strip()
    
    # If response is too short or empty after cleaning, provide generic response
    if len(response_final) < 10:
        # Determine density from context if possible
        if 'dense' in response_final.lower():
            return "The area is currently dense."
        elif 'moderate' in response_final.lower():
            return "The area is currently moderate."
        elif 'low' in response_final.lower():
            return "The area is currently low."
        else:
            return "The area density is available but specific details are restricted."
    
    return response_final


def call_glm_chat(model, system_prompt, user_prompt, temperature=0.6, max_tokens=700, timeout_seconds=60):
    """Call GLM over HTTP so the chat endpoint never hangs indefinitely."""

    if not GLM_API_KEY:
        raise RuntimeError("GLM_API_KEY not set in environment")

    url = ZAI_BASE_URL.rstrip("/") + ZAI_CHAT_ENDPOINT
    headers = {
        "Authorization": f"Bearer {GLM_API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ],
        "temperature": temperature,
        "max_tokens": max_tokens
    }

    result_queue = queue.Queue(maxsize=1)

    def _invoke():
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=timeout_seconds)
            response.raise_for_status()
            result_queue.put((True, response.json()))
        except Exception as exc:
            result_queue.put((False, exc))

    worker = threading.Thread(target=_invoke, daemon=True)
    worker.start()

    try:
        success, payload = result_queue.get(timeout=timeout_seconds)
    except queue.Empty:
        raise TimeoutError(f"GLM request timed out after {timeout_seconds} seconds")

    if success:
        return payload

    raise payload


def analyze_with_glm(data_obj, model="glm-4.5-flash"):
    """Call GLM (zhipuai) to analyze a data object. Returns text or raises."""
    if GLM_API_KEY is None:
        raise RuntimeError("GLM_API_KEY not set in environment")

    if GLM_API_KEY is None:
        raise RuntimeError("GLM_API_KEY not set in environment")

    observed = int(data_obj.get('observedDevices', 0) or 0)
    unseen = int(data_obj.get('estimatedUnseenDevices', 0) or 0)
    operators = data_obj.get('operatorBreakdown', {})
    name = data_obj.get('name', 'Unknown')

    prompt = f"""
Analyze this real-time crowd sensing data for location: {name}

- Observed devices: {observed}
- Estimated unseen devices: {unseen}
- Total estimate: {observed + unseen}
- Operator breakdown: {operators}

Provide:
1) Crowd density classification (Low/Medium/High/Very High)
2) Operator dominance insight
3) What unseen device count implies
4) Two concise, actionable recommendations
"""

    url = ZAI_BASE_URL.rstrip("/") + ZAI_CHAT_ENDPOINT
    headers = {
        "Authorization": f"Bearer {GLM_API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": "You are a privacy-conscious crowd sensing data analyst."},
            {"role": "user", "content": prompt}
        ],
        "temperature": 0.6,
        "max_tokens": 800
    }

    response = requests.post(url, json=payload, headers=headers, timeout=60)
    response.raise_for_status()
    result = response.json()

    if isinstance(result, dict):
        choices = result.get("choices")
        if choices and isinstance(choices, list):
            return choices[0].get("message", {}).get("content", str(result))
        return result.get("text") or result.get("output") or str(result)

    return str(result)


@app.route('/api/glm/analyze', methods=['POST', 'OPTIONS'])
def api_glm_analyze():
    """API: POST JSON { "path": "crowdSense/areas/home_test" } or {"url": "<full firebase url>"}
    Returns JSON { status, analysis }
    """
    if request.method == 'OPTIONS':
        response = jsonify({'status': 'ok'})
        response.headers.add('Access-Control-Allow-Origin', '*')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
        response.headers.add('Access-Control-Allow-Methods', 'POST')
        return response

    try:
        body = request.get_json() or {}
        path = body.get('path')
        url = body.get('url')
        model = body.get('model', 'glm-4.5-flash')

        if not path and not url:
            return jsonify({'status': 'error', 'message': 'Provide `path` or full `url` to Firebase JSON'}), 400

        if url:
            r = requests.get(url, timeout=10)
            if r.status_code != 200:
                return jsonify({'status': 'error', 'message': f'Failed to fetch URL: {r.status_code}'}), 502
            data_obj = r.json() or {}
        else:
            data_obj = fetch_firebase_path(path)
            if data_obj is None:
                return jsonify({'status': 'error', 'message': 'Could not fetch path from Firebase'}), 502

        analysis = analyze_with_glm(data_obj, model=model)
        return jsonify({'status': 'ok', 'analysis': analysis})

    except Exception as e:
        print(f"GLM analyze error: {e}")
        return jsonify({'status': 'error', 'message': str(e)}), 500

# ----------------------------
# Run Server
# ----------------------------

if __name__ == "__main__":
    print("="*60)
    print("🚀 CrowdSense AI Chatbot - PROFESSIONAL RESPONSES")
    print("="*60)
    print(f"📡 Server: http://127.0.0.1:5000")
    print(f"📁 Data file: {find_data_file() or FILE_PATH}")
    print(f"📄 Available files: {list_data_files()}")
    print(f"🧠 Model: {MODEL_NAME}")
    print("="*60)
    
    # Test file loading on startup
    test_data = load_data()
    if not test_data.empty:
        print(f"✅ Data loaded: {len(test_data)} rows")
        print(f"📊 Columns: {', '.join(test_data.columns.tolist()[:5])}")
    else:
        print(f"❌ Could not load data from: {find_data_file() or FILE_PATH}")
    
    print("="*60)
    print("📋 Test endpoint: GET /test")
    print("💬 Chat endpoint: POST /chat")
    print("="*60)
    
    app.run(host="0.0.0.0", port=5000, debug=True, use_reloader=False)
