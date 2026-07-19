import json
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

from sudoku import create_puzzle_for_difficulty


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        difficulty = params.get("difficulty", ["medium"])[0].lower()

        try:
            payload = create_puzzle_for_difficulty(difficulty)
            status_code = 200
        except RuntimeError as error:
            payload = {"error": str(error)}
            status_code = 503

        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

