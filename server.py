import json
import random
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from sudoku import create_puzzle


HOST = "127.0.0.1"
PORT = 8000
GENERATION_ATTEMPTS = {
    "easy": 500,
    "medium": 700,
    "hard": 1200,
    "custom": 2000,
}
DIFFICULTY_LEVELS = {
    "easy": 4,
    "medium": 3,
    "hard": (2, 3),
}


def parse_custom_targets(params):
    raw = params.get("boxTargets", [""])[0].strip()
    if not raw:
        raise ValueError("Custom mode requires 9 box target values.")

    parts = [part.strip() for part in raw.split(",")]
    if len(parts) != 9:
        raise ValueError("Custom mode requires exactly 9 box target values.")

    try:
        values = [int(part) for part in parts]
    except ValueError as error:
        raise ValueError("Custom box targets must be numbers between 1 and 9.") from error

    if any(value < 1 or value > 9 for value in values):
        raise ValueError("Custom box targets must be between 1 and 9.")

    return values


class SudokuHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(Path(__file__).parent), **kwargs)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/puzzle":
            params = parse_qs(parsed.query)
            difficulty = params.get("difficulty", ["medium"])[0].lower()

            try:
                if difficulty == "custom":
                    max_clues_per_box = parse_custom_targets(params)
                else:
                    difficulty_config = DIFFICULTY_LEVELS.get(difficulty, DIFFICULTY_LEVELS["medium"])
                    if isinstance(difficulty_config, tuple):
                        low, high = difficulty_config
                        max_clues_per_box = [random.randint(low, high) for _ in range(9)]
                    else:
                        max_clues_per_box = difficulty_config
            except ValueError as error:
                body = json.dumps({"error": str(error)}).encode("utf-8")
                self.send_response(400)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            max_attempts = GENERATION_ATTEMPTS.get(difficulty, GENERATION_ATTEMPTS["medium"])
            try:
                puzzle, solution = create_puzzle(
                    max_clues_per_box=max_clues_per_box,
                    max_attempts=max_attempts,
                )
            except RuntimeError as error:
                body = json.dumps({"error": str(error)}).encode("utf-8")
                self.send_response(503)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            if isinstance(max_clues_per_box, list):
                box_targets = max_clues_per_box
            else:
                box_targets = [max_clues_per_box for _ in range(9)]

            payload = {
                "difficulty": difficulty,
                "boxTargets": box_targets,
                "puzzle": puzzle,
                "solution": solution,
            }
            body = json.dumps(payload).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if parsed.path == "/":
            self.path = "/index.html"
        else:
            self.path = parsed.path
        return super().do_GET()


def main():
    server = ThreadingHTTPServer((HOST, PORT), SudokuHandler)
    print(f"Sudoku server is running at http://{HOST}:{PORT}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
