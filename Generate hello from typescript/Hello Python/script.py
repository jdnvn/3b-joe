import sys
import json
from datetime import datetime, timezone

data = {
    "message": "Hello from Python!",
    "timestamp": datetime.now(timezone.utc).isoformat(),
    "python_version": sys.version
}

print(json.dumps(data, indent=2))
