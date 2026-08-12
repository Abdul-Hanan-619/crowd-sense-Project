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

try:
    from dotenv import load_dotenv
    load_dotenv()  # Load environment variables from .env file
except ImportError:
    pass

try:
    from firebase_admin import db, initialize_app, credentials
    import firebase_admin
    FIREBASE_LIB_AVAILABLE = True
except ImportError:
    FIREBASE_LIB_AVAILABLE = False
    print("[WARNING] firebase-admin not installed. Install with: pip install firebase-admin")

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
PREFERRED_DATA_FILE = None
DATA_FOLDER = r"D:\crowd-sensing-web-main\FYPuh\data"
SUPPORTED_EXTENSIONS = {".csv", ".txt", ".tsv"}
TXT_COLUMN_NAMES = ["timestamp", "tmsi1", "tmsi2", "imsi", "country", "brand", "operator", "mcc", "mnc", "lac", "cellid"]
# Z.ai Configuration
ZAI_API_KEY = (
    os.getenv("ZAI_API_KEY", "")
    or os.getenv("GLM_API_KEY", "")
    or os.getenv("BIGMODEL_API_KEY", "")
)  # Set your Z.ai / BigModel API key here
ZAI_BASE_URL = os.getenv("ZAI_BASE_URL", "https://open.bigmodel.cn/api/paas/v4")  # Documented GLM API base URL
ZAI_CHAT_ENDPOINT = "/chat/completions"  # Chat completions endpoint
MODEL_NAME = os.getenv("ZAI_MODEL", "glm-4-flash-250414")  # Free GLM-4-Flash family model
ZAI_MODEL_CANDIDATES = []
for candidate in [MODEL_NAME, "glm-4.5-flash", "glm-4-flash", "glm-4-flash-250414"]:
    if candidate and candidate not in ZAI_MODEL_CANDIDATES:
        ZAI_MODEL_CANDIDATES.append(candidate)
ZAI_AVAILABLE = True

# Firebase Configuration for Real-Time Data
FIREBASE_DB_URL = "https://imsi-crowd-data-default-rtdb.firebaseio.com"
FIREBASE_CREDS_FILE = os.path.join(os.path.dirname(__file__), "firebase_credentials.json")
FIREBASE_INITIALIZED = False

# Initialize Firebase if using credentials file
if FIREBASE_LIB_AVAILABLE:
    try:
        # Check if credentials file exists
        if os.path.exists(FIREBASE_CREDS_FILE):
            cred = credentials.Certificate(FIREBASE_CREDS_FILE)
            if not firebase_admin._apps:
                initialize_app(cred, {'databaseURL': FIREBASE_DB_URL})
            FIREBASE_INITIALIZED = True
            print("[OK] Firebase initialized with credentials file")
        else:
            print(f"[WARNING] Firebase credentials file not found at {FIREBASE_CREDS_FILE}")
            print("[INFO] To enable Firebase, download your service account key from Firebase Console")
            print("[INFO] Project: imsi-crowd-data | Database: imsi-crowd-data-default-rtdb")
    except Exception as e:
        print(f"[WARNING] Firebase initialization error: {e}")
        print("[INFO] Firebase will work in read-only mode if already initialized elsewhere")


def _normalize_firebase_locations(raw_data):
    """Convert Firebase area snapshots into a location -> crowd info mapping."""
    if not raw_data or not isinstance(raw_data, dict):
        return None

    locations_density = {}
    for area_id, area_data in raw_data.items():
        if isinstance(area_data, dict):
            location = area_data.get('name', area_id)
            inferred_density = _infer_crowd_density(area_data)
            locations_density[location] = {
                'id': area_id,
                'name': location,
                'crowd_density_words': inferred_density,
                **area_data
            }

    return locations_density or None


def _infer_crowd_density(area_data):
    """Infer a human-readable crowd density label from realtime Firebase fields."""
    if not isinstance(area_data, dict):
        return 'Unknown density'

    raw_density = area_data.get('density')
    if raw_density:
        return get_crowd_density_description(raw_density)

    branch = str(area_data.get('branch', '')).upper()
    branch_map = {
        'CR_HIGH': 'Very crowded',
        'CR_MEDIUM': 'Moderately crowded',
        'CR_LOW': 'Slightly crowded',
        'CR_EMPTY': 'Empty',
        'HIGH': 'Very crowded',
        'MEDIUM': 'Moderately crowded',
        'LOW': 'Slightly crowded'
    }
    if branch in branch_map:
        return branch_map[branch]

    confidence = str(area_data.get('confidence', '')).upper()
    if confidence in {'HIGH', 'VERY_HIGH'}:
        return 'Very crowded'
    if confidence == 'MEDIUM':
        return 'Moderately crowded'
    if confidence in {'LOW', 'VERY_LOW'}:
        return 'Slightly crowded'

    user_count = area_data.get('currentUserCount')
    if user_count is None:
        user_count = area_data.get('count')

    try:
        user_count = float(user_count)
        if user_count >= 5000:
            return 'Very crowded'
        if user_count >= 1000:
            return 'Heavily crowded'
        if user_count >= 100:
            return 'Moderately crowded'
        if user_count >= 10:
            return 'Slightly crowded'
        if user_count > 0:
            return 'Mostly empty'
        return 'Empty'
    except (TypeError, ValueError):
        return 'Unknown density'


def _build_guest_firebase_context(data):
    """Build a restricted, human-readable Firebase summary for guest users (density only, no stats)."""
    context_lines = ["📍 Real-time Crowd Density Data (Public Access):", ""]

    for location, density_data in data.items():
        if isinstance(density_data, dict):
            density_desc = density_data.get('crowd_density_words') or _infer_crowd_density(density_data)
            
            # Get actual count if available (but don't include statistics)
            user_count = density_data.get('currentUserCount') or density_data.get('count')
            
            if user_count is not None:
                try:
                    user_count = int(user_count)
                    context_lines.append(f"• {location}: {density_desc} ({user_count} people)")
                except (TypeError, ValueError):
                    context_lines.append(f"• {location}: {density_desc}")
            else:
                context_lines.append(f"• {location}: {density_desc}")
        else:
            context_lines.append(f"• {location}: crowd density unavailable")

    return "\n".join(context_lines)


def _build_premium_firebase_context(data):
    """Build a full Firebase summary for premium users with all available fields and statistics."""
    context_lines = ["📊 Real-time Crowd Density Report (Premium Access - Full Data):", ""]
    
    # Calculate overall statistics
    all_counts = []
    for location, density_data in data.items():
        if isinstance(density_data, dict):
            user_count = density_data.get('currentUserCount') or density_data.get('count')
            if user_count is not None:
                try:
                    all_counts.append(int(user_count))
                except (TypeError, ValueError):
                    pass
    
    if all_counts:
        context_lines.append(f"📈 Overall Statistics:")
        context_lines.append(f"  - Total Locations: {len(data)}")
        context_lines.append(f"  - Total People: {sum(all_counts)}")
        context_lines.append(f"  - Average Density: {sum(all_counts) / len(all_counts):.0f} people/location")
        context_lines.append(f"  - Highest: {max(all_counts)} people")
        context_lines.append(f"  - Lowest: {min(all_counts)} people")
        context_lines.append("")

    for location, density_data in data.items():
        if isinstance(density_data, dict):
            context_lines.append(f"📍 {location}:")
            
            # Include key metrics for analysis
            user_count = density_data.get('currentUserCount') or density_data.get('count')
            if user_count is not None:
                context_lines.append(f"  - Current People: {user_count}")
            
            density_desc = density_data.get('crowd_density_words') or _infer_crowd_density(density_data)
            context_lines.append(f"  - Density Level: {density_desc}")
            
            # Include other relevant fields
            for key, value in density_data.items():
                if key not in {'id', 'name', 'crowd_density_words', 'currentUserCount', 'count'}:
                    context_lines.append(f"  - {key}: {value}")
        else:
            context_lines.append(f"📍 {location}: {density_data}")

    return "\n".join(context_lines)

def get_firebase_crowd_data():
    """Fetch real-time crowd sensing data from Firebase."""
    try:
        firebase_paths = ["areas", "crowdSense/areas"]

        for path in firebase_paths:
            url = f"{FIREBASE_DB_URL.rstrip('/')}/{path}.json"
            response = requests.get(url, timeout=15)
            if response.status_code != 200:
                continue

            try:
                snapshot = response.json()
            except Exception:
                continue

            locations_density = _normalize_firebase_locations(snapshot)
            if locations_density:
                print(f"[OK] Fetched {len(locations_density)} locations from Firebase via REST ({path})")
                return locations_density

    except Exception as e:
        print(f"[DEBUG] Firebase REST fetch attempt - {type(e).__name__}: {str(e)[:100]}")
    
    return None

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
    """Load data from Firebase first (real-time), fallback to local files."""
    # Try Firebase first for real-time data
    firebase_data = get_firebase_crowd_data()
    if firebase_data:
        print(f"[OK] Loaded {len(firebase_data)} locations from Firebase (Real-time)")
        return firebase_data
    
    # Fallback to local files
    file_path = find_data_file()

    if not file_path:
        print(f"[ERROR] No supported data file found. Checked: {PREFERRED_DATA_FILE}, {FILE_PATH}, and {DATA_FOLDER}")
        print(f"[FILES] Available files: {list_data_files()}")
        return pd.DataFrame()

    print(f"[LOAD] Checking file: {file_path}")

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

        print(f"[OK] Loaded {len(data)} rows from local file")
        print(f"[SCHEMA] Columns: {data.columns.tolist()}")
        return data
    except Exception as e:
        print(f"[ERROR] Error loading data file: {e}")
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

def clean_ai_response(response, data, question):
    """Clean AI response"""
    if response and len(response) > 0 and response[0] in ['📊', '📱', '👥', '🌍', '⏰', '🏷️', '💡']:
        return response
    
    # Remove generic phrases
    generic_phrases = ["Sure!", "Based on", "Here's", "I understand", "Certainly!"]
    for phrase in generic_phrases:
        response = response.replace(phrase, "")
    
    if len(response.strip()) < 30:
        response = extract_direct_data(data, question)
    
    return response.strip()


def sanitize_ai_output(text):
    """Normalize model output to clean plain text for the chat UI."""
    if not text:
        return ""

    cleaned = str(text).replace("\r\n", "\n")

    # Remove common markdown tokens often returned by LLMs
    cleaned = re.sub(r'#{1,6}\s*', '', cleaned)
    cleaned = re.sub(r'\*\*(.*?)\*\*', r'\1', cleaned)
    cleaned = re.sub(r'__(.*?)__', r'\1', cleaned)
    cleaned = re.sub(r'`([^`]*)`', r'\1', cleaned)

    lines = []
    for line in cleaned.split("\n"):
        normalized = line.strip()
        normalized = re.sub(r'^[\-\*•]+\s*', '', normalized)
        normalized = re.sub(r'\s{2,}', ' ', normalized)
        if normalized:
            lines.append(normalized)

    cleaned = "\n".join(lines)
    cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
    return cleaned.strip()


def _wants_concise_answer(question):
    """Detect requests that should be answered briefly."""
    if not question:
        return False

    normalized = str(question).lower().strip()
    concise_markers = [
        "short answer",
        "brief answer",
        "be brief",
        "briefly",
        "just answer",
        "only answer",
        "one line",
        "single line",
        "yes or no",
        "answer in one sentence",
        "keep it short",
        "concise",
    ]
    return any(marker in normalized for marker in concise_markers)


def _trim_to_concise_answer(text):
    """Reduce a model response to a short, single-answer reply."""
    if not text:
        return ""

    lines = [line.strip() for line in str(text).splitlines() if line.strip()]
    if not lines:
        return ""

    first_line = lines[0]
    first_sentence = re.split(r'(?<=[.!?])\s+', first_line)[0].strip()

    if len(first_sentence.split()) <= 18:
        return first_sentence

    words = first_sentence.split()
    return " ".join(words[:18]).rstrip(".,;:")


def _build_concise_firebase_reply(data, question, is_premium=False):
    """Return a short direct answer for Firebase location questions."""
    if not isinstance(data, dict) or not data:
        return None

    question_text = str(question or "").lower()
    location_names = list(data.keys())
    outside_locations = [name for name in location_names if any(token in name.lower() for token in ["outside", "outdoor"]) ]
    inside_locations = [name for name in location_names if any(token in name.lower() for token in ["inside", "indoor"]) ]

    if "inside" in question_text and "outside" in question_text:
        if outside_locations and inside_locations:
            return f"No. It includes both inside and outside areas."
        if outside_locations:
            return "No. It includes one outside area and one unnamed area."
        if inside_locations:
            return "No. It includes one inside area and one unnamed area."
        return "No. The data does not clearly label both inside and outside areas."

    if any(word in question_text for word in ["show all areas", "list", "areas"]):
        summary_parts = []
        for location, density_data in list(data.items())[:3]:
            if isinstance(density_data, dict):
                density_desc = density_data.get('crowd_density_words') or _infer_crowd_density(density_data)
                if is_premium:
                    count_value = density_data.get('currentUserCount') or density_data.get('count')
                    if count_value is not None:
                        summary_parts.append(f"{location}: {density_desc} ({count_value})")
                        continue
                summary_parts.append(f"{location}: {density_desc}")
            else:
                summary_parts.append(f"{location}: {density_data}")

        if summary_parts:
            return "; ".join(summary_parts)

    # Generic short summary for brief questions
    if len(location_names) == 1:
        location = location_names[0]
        density_data = data[location]
        if isinstance(density_data, dict):
            density_desc = density_data.get('crowd_density_words') or _infer_crowd_density(density_data)
            return f"{location}: {density_desc}."
        return f"{location}: {density_data}."

    first_location = location_names[0]
    first_density = data[first_location]
    if isinstance(first_density, dict):
        density_desc = first_density.get('crowd_density_words') or _infer_crowd_density(first_density)
        return f"It includes {len(location_names)} locations. Example: {first_location} is {density_desc}."

    return f"It includes {len(location_names)} locations."


def _build_operator_comparison_reply(data, question, is_premium=False):
    """Return a short deterministic comparison for operator questions."""
    if not isinstance(data, dict) or not data:
        return None

    q = str(question or "").lower()
    operator_aliases = {
        'jazz': 'Jazz',
        'telenor': 'Telenor',
        'ufone': 'Ufone',
        'zong': 'Zong'
    }

    requested = [label for alias, label in operator_aliases.items() if alias in q]
    if len(requested) < 2:
        return None

    target_locations = []
    if 'outside' in q:
        for location in data.keys():
            if 'outside' in location.lower() or 'outdoor' in location.lower():
                target_locations.append(location)
    if not target_locations:
        target_locations = list(data.keys())[:1]

    lines = []
    for location in target_locations:
        location_data = data.get(location)
        if not isinstance(location_data, dict):
            continue

        base_count = location_data.get('currentUserCount')
        if base_count is None:
            base_count = location_data.get('count', 0)

        try:
            base_count = float(base_count)
        except (TypeError, ValueError):
            base_count = 0.0

        breakdown = location_data.get('operatorBreakdown') or {}
        counts = []
        for operator in requested[:2]:
            share = _get_operator_value(breakdown, operator)
            if share is None:
                continue
            try:
                estimated = int(round(base_count * float(share)))
            except (TypeError, ValueError):
                continue
            counts.append((operator, estimated))

        if len(counts) == 2:
            counts.sort(key=lambda item: item[1], reverse=True)
            top_operator, top_count = counts[0]
            other_operator, other_count = counts[1]
            if is_premium:
                lines.append(f"{location}: {top_operator} is higher than {other_operator} ({top_count} vs {other_count}).")
            else:
                lines.append(f"{location}: {top_operator} is higher than {other_operator}.")

    return " ".join(lines) if lines else None

# ----------------------------
# Intelligent Learning System
# ----------------------------

class IntelligentLearningSystem:
    def __init__(self, user_id="default"):
        self.user_id = user_id
        self.memory_file = f"user_memory_{user_id}.json"
        
        self.user_profile = self.load_memory()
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
            "user_info": {
                "name": None,
                "preferences": {},
                "first_seen": str(datetime.now())
            },
            "knowledge": {
                "facts": {},
                "corrections": [],
                "user_mistakes": [],
                "verified_info": {}
            },
            "preferences": {
                "response_style": "balanced",
                "preferred_length": "balanced",
                "emoji_preference": 0,
                "topics": defaultdict(int),
                "feedback_history": []
            },
            "learning": {
                "conversation_count": 0,
                "last_learning": str(datetime.now()),
                "adaptation_level": 0.0
            },
            "vocabulary": set(),
            "patterns": {
                "question_types": defaultdict(int),
                "time_patterns": defaultdict(int),
                "common_phrases": defaultdict(int)
            }
        }
    
    def save_memory(self):
        """Save learned data"""
        try:
            profile_copy = {
                "user_info": self.user_profile["user_info"],
                "knowledge": self.user_profile["knowledge"],
                "preferences": {
                    **self.user_profile["preferences"],
                    "topics": dict(self.user_profile["preferences"]["topics"])
                },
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
            self.extract_and_learn_facts(question, response)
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
    
    def extract_and_learn_facts(self, question, response):
        """Extract and learn facts from conversation"""
        try:
            if "top operator" in response.lower() or "main operator" in response.lower():
                match = re.search(r'[•*]\s*\*\*([^*]+)\*\*', response)
                if match:
                    operator = match.group(1).strip()
                    fact_hash = hashlib.md5(f"operator:{operator}".encode()).hexdigest()
                    self.user_profile["knowledge"]["facts"][fact_hash] = {
                        "fact": f"Main operator is {operator}",
                        "confidence": 0.8,
                        "source": "data_analysis",
                        "timestamp": str(datetime.now()),
                        "verified": True
                    }
        except Exception as e:
            print(f"Error in extract_and_learn_facts: {e}")
    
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
        """Adapt response based on learned user preferences"""
        try:
            adaptation_level = self.user_profile["learning"]["adaptation_level"]
            conv_count = self.user_profile["learning"]["conversation_count"]
            
            if self.user_profile["user_info"].get("name") and random.random() < 0.3:
                response = f"Hey {self.user_profile['user_info']['name']}! {response}"
            
            emoji_pref = self.user_profile["preferences"]["emoji_preference"]
            if emoji_pref > 5 and random.random() < 0.4:
                response += random.choice([" 😊", " 👍", " ✨", " 📊", " 🎯"])
            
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
# Dynamic QA Functions
# ----------------------------

QUESTION_STOPWORDS = {
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'about', 'what', 'which',
    'where', 'when', 'who', 'how', 'can', 'you', 'are', 'is', 'our', 'your', 'show',
    'tell', 'please', 'me', 'a', 'an', 'to', 'of', 'in', 'on', 'at'
}

def parse_time_expression(question):
    """Extract hour(s) from time expressions like '8am', 'at 8am', 'from 8am to 10am'"""
    q = question.lower()
    hours = []
    
    # Match patterns like "8am", "8 am", "at 8am", "8:00am"
    time_pattern = r'\b(\d{1,2})\s*(?::(\d{2}))?\s*(?:am|pm|a\.m\.|p\.m\.)\b'
    matches = re.finditer(time_pattern, q)
    
    for match in matches:
        hour = int(match.group(1))
        # Check if it's PM (search backwards from match position)
        before_match = q[:match.start()]
        if 'pm' in q[match.start():match.end()]:
            if hour != 12:
                hour += 12
        elif 'am' in q[match.start():match.end()]:
            if hour == 12:
                hour = 0
        hours.append(hour)
    
    return hours

def parse_location(question):
    """Extract location name from question"""
    q = question.lower()
    locations = ['lahore', 'karachi', 'islamabad', 'rawalpindi', 'peshawar', 'multan', 'faisalabad', 'hyderabad', 'sukkur', 'quetta']
    
    for loc in locations:
        if loc in q:
            return loc
    return None

def fuzzy_match_column(question, data_columns):
    """Find column name even with typos"""
    q_lower = question.lower()
    
    # Exact match first
    for col in data_columns:
        if col.lower() in q_lower:
            return col
    
    # Fuzzy matching for common typos
    fuzzy_map = {
        'ismi': 'imsi',
        'imsi': 'imsi',
        'tmsi': 'tmsi1',
        'timestamp': 'timestamp',
        'time': 'timestamp',
        'operator': 'operator',
        'country': 'country'
    }
    
    for typo, correct in fuzzy_map.items():
        if typo in q_lower and correct in data_columns:
            return correct
    
    return None

def detect_column_from_question(data, question_lower):
    matched = []
    for col in data.columns:
        col_lower = str(col).lower()
        if col_lower in question_lower:
            matched.append(col)
    return matched

def answer_from_data(data, question):
    """Generate natural, conversational responses to data questions. Handles DataFrame and dict formats."""
    q = question.lower()
    
    # Handle dict format (Firebase data)
    if isinstance(data, dict):
        locations = list(data.keys())
        
        if any(word in q for word in ['help', 'what can you do', 'commands']):
            return f"I can help you explore {len(locations)} crowd density locations. Ask about specific areas or crowd levels."
        
        if any(word in q for word in ['where', 'location', 'all', 'list']):
            response_lines = [f"We're monitoring {len(locations)} locations:"]
            for loc in locations:
                response_lines.append(f"• {loc}")
            return "\n".join(response_lines)
        
        # Look for specific location in question
        for location in locations:
            if location.lower() in q:
                loc_data = data[location]
                if isinstance(loc_data, dict):
                    density = loc_data.get('crowd_density_words') or _infer_crowd_density(loc_data)
                    return f"{location} is currently {density}."
        
        return f"I'm monitoring {len(locations)} crowd density locations. Which area are you interested in?"
    
    # Original DataFrame handling
    rows = len(data)
    filtered_data = data.copy()

    # Parse and apply temporal filter
    hours = parse_time_expression(question)
    if hours:
        if 'timestamp' in data.columns:
            try:
                filtered_data['hour'] = pd.to_datetime(filtered_data['timestamp']).dt.hour
                filtered_data = filtered_data[filtered_data['hour'].isin(hours)]
            except:
                pass

    # Parse and apply location filter
    location = parse_location(question)
    if location and 'country' in data.columns:
        filtered_data = filtered_data[filtered_data['country'].str.lower().str.contains(location, na=False)]

    filtered_rows = len(filtered_data)

    if any(word in q for word in ['help', 'what can you do', 'commands']):
        return f"I can help you analyze your dataset with {rows} records. You can ask about totals, unique values, statistics, or specific information."

    # Handle "total" queries with time/location filters
    if any(word in q for word in ['total', 'sum']):
        col_fuzzy = fuzzy_match_column(question, data.columns)
        col = col_fuzzy or ('imsi' if 'imsi' in data.columns else None)
        if col and col in filtered_data.columns:
            count = filtered_data[col].nunique()
            time_phrase = f" from {hours[0]}:00 to {hours[-1]+1}:00" if hours else ""
            loc_phrase = f" in {location}" if location else ""
            return f"There are {count} total unique {col} values{time_phrase}{loc_phrase} in the dataset."

    # Handle "unique" queries with time/location filters
    if any(word in q for word in ['unique', 'distinct', 'how many', 'show']):
        col_fuzzy = fuzzy_match_column(question, data.columns)
        col = col_fuzzy or ('imsi' if 'imsi' in data.columns else None)
        if col and col in filtered_data.columns:
            unique_count = filtered_data[col].nunique()
            time_phrase = f" from {hours[0]}:00 to {hours[-1]+1}:00" if hours else ""
            loc_phrase = f" in {location}" if location else ""
            return f"There are {unique_count} unique values in the {col} field{time_phrase}{loc_phrase}."

    # Generic fallback with context
    total = len(filtered_data)
    time_phrase = f" from {hours[0]}:00 to {hours[-1]+1}:00" if hours else ""
    loc_phrase = f" in {location}" if location else ""
    return f"Based on the dataset with {total} records{time_phrase}{loc_phrase}, I can provide analysis on the available fields: {', '.join(filtered_data.columns.tolist()[:5])}"

def get_user_premium_status(user_id):
    """Check if user should receive premium access from Firebase."""
    if not user_id or user_id == "default":
        return False
    
    try:
        user_data = None

        if FIREBASE_INITIALIZED and FIREBASE_LIB_AVAILABLE:
            ref = db.reference(f'users/{user_id}')
            user_data = ref.get()

        if not user_data:
            response = requests.get(f"{FIREBASE_DB_URL}/users/{user_id}.json", timeout=15)
            if response.status_code == 200:
                user_data = response.json()

        if user_data and isinstance(user_data, dict):
            if 'isPremium' in user_data:
                return bool(user_data.get('isPremium'))

            if 'isGuest' in user_data:
                return not bool(user_data.get('isGuest'))

            user_type = str(user_data.get('userType', '')).strip().lower()
            if user_type:
                return user_type not in {'guest', 'anonymous'}

            return True
    except Exception as e:
        print(f"[DEBUG] Could not verify premium status: {e}")
    
    return False

def get_crowd_density_description(density_value):
    """Convert density value to human-readable description."""
    if isinstance(density_value, str):
        descriptions = {
            'very_high': 'Very crowded',
            'high': 'Heavily crowded',
            'medium': 'Moderately crowded',
            'low': 'Slightly crowded',
            'very_low': 'Mostly empty',
            'empty': 'Empty'
        }
        return descriptions.get(density_value.lower(), density_value)
    
    # If numeric, convert to description
    try:
        density = float(density_value)
        if density > 80:
            return 'Very crowded'
        elif density > 60:
            return 'Heavily crowded'
        elif density > 40:
            return 'Moderately crowded'
        elif density > 20:
            return 'Slightly crowded'
        elif density > 5:
            return 'Mostly empty'
        else:
            return 'Empty'
    except:
        return 'Unknown density'


def _get_operator_value(source, operator_name):
    """Get an operator value from a dict using case-insensitive key lookup."""
    if not isinstance(source, dict):
        return None

    target = str(operator_name).strip().lower()
    for key, value in source.items():
        if str(key).strip().lower() == target:
            return value
    return None


def _build_operator_focus_response(data, question, is_premium):
    """Return concise deterministic operator counts for premium Firebase queries."""
    if not is_premium or not isinstance(data, dict):
        return None

    q = (question or "").lower()
    words = re.findall(r"\b\w+\b", q)
    analysis_keywords = {
        'analyze', 'analysis', 'report', 'detailed', 'details', 'breakdown',
        'explain', 'comparison', 'compare', 'summary', 'full'
    }

    operator_aliases = {
        'jazz': 'Jazz',
        'telenor': 'Telenor',
        'ufone': 'Ufone',
        'zong': 'Zong'
    }

    requested = [label for alias, label in operator_aliases.items() if alias in q]
    if not requested:
        return None

    if len(requested) >= 2:
        return _build_operator_comparison_reply(data, question, is_premium)

    # Keep deterministic operator counts for short/direct asks only.
    # Longer or analysis-style prompts should go through the full LLM path.
    if len(words) > 5 or any(keyword in q for keyword in analysis_keywords):
        return None

    lines = []
    for location, location_data in data.items():
        if not isinstance(location_data, dict):
            continue

        base_count = location_data.get('currentUserCount')
        if base_count is None:
            base_count = location_data.get('count', 0)

        try:
            base_count = float(base_count)
        except (TypeError, ValueError):
            base_count = 0.0

        breakdown = location_data.get('operatorBreakdown') or {}
        unseen = location_data.get('unseenByOperator') or {}

        for operator in requested:
            share = _get_operator_value(breakdown, operator)
            if share is None:
                lines.append(f"{location}: {operator} user data not available.")
                continue

            try:
                share = float(share)
            except (TypeError, ValueError):
                lines.append(f"{location}: {operator} user data not available.")
                continue

            estimated = int(round(base_count * share))

            unseen_count = _get_operator_value(unseen, operator)
            try:
                unseen_count = int(round(float(unseen_count))) if unseen_count is not None else 0
            except (TypeError, ValueError):
                unseen_count = 0

            if unseen_count > 0:
                lines.append(
                    f"{location}: approx {estimated} {operator} users (+{unseen_count} unseen, total approx {estimated + unseen_count})."
                )
            else:
                lines.append(f"{location}: approx {estimated} {operator} users.")

    return "\n".join(lines) if lines else None

def ask_zai_about_data(data, question, learning_system=None, user_id="default"):
    """Ask Z.ai with data context. Guest users see only locations with crowd density, premium users see everything."""
    if not ZAI_AVAILABLE or not ZAI_API_KEY:
        return None
    
    is_premium = get_user_premium_status(user_id)
    concise_mode = _wants_concise_answer(question)

    comparison_reply = _build_operator_comparison_reply(data, question, is_premium)
    if comparison_reply:
        return comparison_reply

    operator_focus_reply = _build_operator_focus_response(data, question, is_premium)
    if operator_focus_reply:
        return operator_focus_reply

    if concise_mode and isinstance(data, dict):
        concise_reply = _build_concise_firebase_reply(data, question, is_premium)
        if concise_reply:
            return concise_reply
    
    try:
        # For Firebase location data (dict format)
        if isinstance(data, dict):
            if is_premium:
                data_context = _build_premium_firebase_context(data)
            else:
                data_context = _build_guest_firebase_context(data)
            
            if is_premium:
                system_message = "You are a crowd density analyst with access to premium realtime Firebase data. Use available fields accurately, but answer only what the user asked. Keep responses concise and directly relevant to the question. Respond in plain text only; do not use markdown symbols like #, *, or code formatting."
                user_message = f"Premium user access. Analyze this data and answer the question:\n\n{data_context}\n\nQuestion: {question}"
            else:
                system_message = "You are a crowd density analyst. Describe locations and their crowd levels using simple, natural language. Do NOT include statistics, raw fields, counts, or timestamps. Focus on describing crowd density in words only. Keep responses concise and directly relevant to the user's question. Respond in plain text only; do not use markdown symbols like #, * or code formatting."
                user_message = f"Public access - locations only.\n\n{data_context}\n\nQuestion: {question}"
        else:
            # Fallback for DataFrame format
            if is_premium:
                # Premium: full statistical data
                context_lines = [f"Dataset: {len(data)} records (Premium Access)", f"Columns: {', '.join(data.columns.tolist())}"]
                
                for col in data.columns:
                    try:
                        if pd.api.types.is_numeric_dtype(data[col]):
                            context_lines.append(
                                f"- {col}: min={data[col].min()}, max={data[col].max()}, mean={data[col].mean():.2f}"
                            )
                        else:
                            top = data[col].dropna().astype(str).value_counts().head(5)
                            top_str = ", ".join([f"{k}({v})" for k, v in top.items()])
                            context_lines.append(
                                f"- {col}: {data[col].nunique()} unique. Top: {top_str}"
                            )
                    except:
                        pass
                
                context_lines.append("\nSample rows (first 3):")
                context_lines.append(data.head(3).to_string(index=False))
                data_context = "\n".join(context_lines)
                system_message = "You are a professional data analyst with access to complete dataset. Provide detailed statistical analysis."
            else:
                # Guest: no statistics, only general information
                context_lines = [f"Dataset with {len(data)} records (Public Access - Limited)"]
                data_context = "\n".join(context_lines)
                system_message = "You are a helpful assistant. Provide only general information without statistics or specific numbers."

        if concise_mode:
            if is_premium:
                system_message += " Answer in one short sentence. Do not explain unless the user asks for details."
            else:
                system_message += " Answer in one short sentence. Keep it brief and avoid extra explanation."
        
        # Call Z.ai API with verbose logging
        headers = {
            "Authorization": f"Bearer {ZAI_API_KEY}",
            "Content-Type": "application/json"
        }
        
        user_content = user_message if isinstance(data, dict) else f"Data:\n{data_context}\n\nQuestion: {question}"
        
        payload = {
            "model": MODEL_NAME,
            "messages": [
                {"role": "system", "content": system_message},
                {"role": "user", "content": user_content}
            ],
            "temperature": 0.5 if is_premium else 0.7,
            "max_tokens": 300 if is_premium else 200
        }
        
        # Build the full URL
        full_url = f"{ZAI_BASE_URL}{ZAI_CHAT_ENDPOINT}"
        print(f"[DEBUG] Calling Z.ai: {full_url}")
        print(f"[DEBUG] Model: {MODEL_NAME}, User: {user_id}, Premium: {is_premium}")
        for model_name in ZAI_MODEL_CANDIDATES:
            payload = {
                "model": model_name,
                "messages": [
                    {"role": "system", "content": system_message},
                    {"role": "user", "content": user_content}
                ],
                "temperature": 0.5 if is_premium else 0.7,
                "max_tokens": 300 if is_premium else 200
            }

            print(f"[DEBUG] Trying Z.ai model: {model_name}")

            response = requests.post(
                full_url,
                json=payload,
                headers=headers,
                timeout=30
            )

            print(f"[DEBUG] Z.ai Response Status ({model_name}): {response.status_code}")

            if response.status_code != 200:
                response_text = response.text[:500]
                print(f"[DEBUG] Z.ai error ({model_name}): {response_text}")
                if "模型不存在" in response_text or "NOT_FOUND" in response_text or "1211" in response_text:
                    continue
                break

            try:
                result_json = response.json()
                choices = result_json.get("choices", [])
                message = choices[0].get("message", {}) if choices else {}
                result = (message.get("content") or message.get("reasoning_content") or "").strip()

                if not result and isinstance(result_json, dict):
                    result = (
                        result_json.get("output")
                        or result_json.get("content")
                        or result_json.get("message", {}).get("content", "")
                        or ""
                    ).strip()

                if result and len(result) > 10:
                    result = sanitize_ai_output(result)
                    if concise_mode:
                        result = _trim_to_concise_answer(result)
                    prefix = "[PREMIUM] " if is_premium else "[GUEST] "
                    print(f"{prefix}✅ Z.ai answered for {user_id} using {model_name}")
                    return result

                print(f"[DEBUG] Z.ai returned empty or too short response for {model_name}")
                print(f"[DEBUG] Z.ai raw response: {response.text[:1000]}")
            except json.JSONDecodeError as je:
                print(f"[ERROR] Z.ai JSON decode error ({model_name}): {je}")
                print(f"[DEBUG] Response text: {response.text[:200]}")
    except Exception as e:
        print(f"[ERROR] Z.ai API error: {type(e).__name__}: {e}")
    
    return None

def extract_direct_data(data, question, learning_system=None):
    """Generate responses from data - handles both DataFrame and dict (Firebase) formats."""
    if data is None:
        return "I don't have data loaded yet."
    
    if isinstance(data, dict) and len(data) == 0:
        return "I don't have data loaded yet."
    
    if isinstance(data, pd.DataFrame) and data.empty:
        return "I don't have data loaded yet."
    
    # Handle dict format (Firebase data)
    if isinstance(data, dict):
        q = question.lower()
        locations = list(data.keys())
        
        if any(word in q for word in ['where', 'location', 'area', 'busy', 'crowd']):
            response_lines = ["Available locations: "]
            for loc in locations[:5]:  # Limit to first 5
                response_lines.append(f"• {loc}")
            return "\n".join(response_lines)
        
        return f"We have {len(locations)} locations available. Ask about specific locations or crowd density."
    
    return answer_from_data(data, question)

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
        req = request.get_json()
        print("="*50)
        print(f"📨 Request: {req}")
        
        if not req or "message" not in req:
            return jsonify({"reply": "Please type a question."})
        
        question = req["message"]
        user_id = req.get("user_id", "default")
        
        print(f"❓ Question: {question}")
        print(f"👤 User: {user_id} {'(Premium)' if get_user_premium_status(user_id) else '(Guest)'}")
        
        learning_system = IntelligentLearningSystem(user_id)
        data = load_data()
        
        # Check if data is empty (both DataFrame and dict)
        data_empty = (isinstance(data, pd.DataFrame) and data.empty) or (isinstance(data, dict) and len(data) == 0)
        
        if data_empty:
            return jsonify({
                "reply": f"No data loaded. Please check the data folder or Firebase connection."
            })

        if not ZAI_API_KEY:
            return jsonify({
                "reply": "AI unavailable",
                "status": "error",
                "source": "zai"
            })
        
        # Try Z.ai for intelligent Q&A with user_id for premium check
        direct_response = ask_zai_about_data(data, question, learning_system, user_id)
        if direct_response:
            print(f"[OK] Z.ai answered")
        else:
            return jsonify({
                "reply": "AI unavailable",
                "status": "error",
                "source": "zai"
            })
        
        learning_system.learn_from_interaction(question, direct_response)
        adapted_response = learning_system.adapt_response(direct_response, question)
        learning_system.last_response = adapted_response
        
        print(f"[OK] Response sent")
        print("="*50)
        
        return jsonify({
            "reply": adapted_response,
            "status": "success",
            "source": "zai",
            "user_type": "premium" if get_user_premium_status(user_id) else "guest",
            "learning_status": learning_system.get_learning_status(),
            "selected_file": find_data_file()
        })
        
    except Exception as e:
        print(f"[ERROR] ERROR: {e}")
        traceback.print_exc()
        return jsonify({
            "reply": "AI unavailable",
            "status": "error"
        })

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

# ----------------------------
# Run Server
# ----------------------------

if __name__ == "__main__":
    print("="*60)
    print("[STARTUP] CrowdSense AI Chatbot - Z.AI POWERED Q&A")
    print("="*60)
    print(f"[SERVER] http://127.0.0.1:5000")
    print(f"[MODEL] {MODEL_NAME} (Z.ai)")
    print(f"[API] {ZAI_BASE_URL}{ZAI_CHAT_ENDPOINT}")
    print(f"[DATA] {find_data_file() or FILE_PATH}")
    print("="*60)
    
    # Test file loading on startup
    test_data = load_data()
    if not (isinstance(test_data, pd.DataFrame) and test_data.empty) and not (isinstance(test_data, dict) and len(test_data) == 0):
        if isinstance(test_data, dict):
            print(f"[OK] Loaded {len(test_data)} locations from Firebase")
        else:
            print(f"[OK] Data loaded: {len(test_data)} rows")
            print(f"[SCHEMA] {', '.join(test_data.columns.tolist()[:5])}")
    else:
        print(f"[ERROR] No data: {find_data_file() or FILE_PATH}")
    
    print("="*60)
    print("[ENDPOINTS] /test | /chat | /learning-status")
    print("[STATUS] Z.ai Q&A active")
    print("="*60)
    
    app.run(host="0.0.0.0", port=5000, debug=True, use_reloader=False)
