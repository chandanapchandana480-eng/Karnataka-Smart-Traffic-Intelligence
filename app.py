
import os
from pathlib import Path

from flask import Flask, render_template
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent

load_dotenv(BASE_DIR / ".env", override=True)

app = Flask(__name__)

GOOGLE_MAPS_API_KEY = os.getenv(
    "GOOGLE_MAPS_API_KEY", ""
).strip()


@app.route("/")
def home():
    return render_template(
        "index.html",
        google_maps_api_key=GOOGLE_MAPS_API_KEY
    )


if __name__ == "__main__":
    print("====================================")
    print("     KARNATAKA SMART TRAFFIC")
    print("====================================")
    print("Google Maps key loaded:", bool(GOOGLE_MAPS_API_KEY))
    print("Server: http://127.0.0.1:5000")

    # Keep the interactive debugger off by default; enable it only when requested.
    debug_mode = os.getenv("FLASK_DEBUG", "").strip().lower() in {"1", "true", "yes"}
    app.run(debug=debug_mode)
