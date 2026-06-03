import random
from copy import deepcopy


GRID_SIZE = 9
BOX_SIZE = 3
DEFAULT_MAX_CLUES_PER_BOX = 4
MAX_GENERATION_ATTEMPTS = 500


def find_empty(board):
    for row in range(GRID_SIZE):
        for col in range(GRID_SIZE):
            if board[row][col] == 0:
                return row, col
    return None


def get_candidates(board, row, col):
    if board[row][col] != 0:
        return []

    used = set(board[row][index] for index in range(GRID_SIZE) if board[row][index] != 0)
    used.update(board[index][col] for index in range(GRID_SIZE) if board[index][col] != 0)

    start_row = (row // BOX_SIZE) * BOX_SIZE
    start_col = (col // BOX_SIZE) * BOX_SIZE
    for r in range(start_row, start_row + BOX_SIZE):
        for c in range(start_col, start_col + BOX_SIZE):
            value = board[r][c]
            if value != 0:
                used.add(value)

    return [value for value in range(1, 10) if value not in used]


def find_best_empty(board):
    best_position = None
    best_candidates = None

    for row in range(GRID_SIZE):
        for col in range(GRID_SIZE):
            if board[row][col] != 0:
                continue

            candidates = get_candidates(board, row, col)
            if len(candidates) == 0:
                return (row, col), []

            if best_candidates is None or len(candidates) < len(best_candidates):
                best_position = (row, col)
                best_candidates = candidates
                if len(best_candidates) == 1:
                    return best_position, best_candidates

    return best_position, best_candidates


def is_valid(board, row, col, value):
    if any(board[row][index] == value for index in range(GRID_SIZE)):
        return False

    if any(board[index][col] == value for index in range(GRID_SIZE)):
        return False

    start_row = (row // BOX_SIZE) * BOX_SIZE
    start_col = (col // BOX_SIZE) * BOX_SIZE
    for r in range(start_row, start_row + BOX_SIZE):
        for c in range(start_col, start_col + BOX_SIZE):
            if board[r][c] == value:
                return False

    return True


def solve_board(board):
    empty, candidates = find_best_empty(board)
    if empty is None:
        return True

    row, col = empty
    values = candidates[:]
    random.shuffle(values)
    for value in values:
        board[row][col] = value
        if solve_board(board):
            return True
        board[row][col] = 0
    return False


def count_solutions(board, limit=2):
    empty, candidates = find_best_empty(board)
    if empty is None:
        return 1

    row, col = empty
    total = 0
    for value in candidates:
        board[row][col] = value
        total += count_solutions(board, limit)
        board[row][col] = 0
        if total >= limit:
            return total
    return total


def create_solved_board():
    board = [[0 for _ in range(GRID_SIZE)] for _ in range(GRID_SIZE)]
    solve_board(board)
    return board


def get_box_index(row, col):
    return (row // BOX_SIZE) * BOX_SIZE + (col // BOX_SIZE)


def normalize_box_targets(max_clues_per_box):
    if isinstance(max_clues_per_box, int):
        if not 0 < max_clues_per_box <= GRID_SIZE:
            raise ValueError("max_clues_per_box must be between 1 and 9.")
        return [max_clues_per_box for _ in range(GRID_SIZE)]

    targets = list(max_clues_per_box)
    if len(targets) != GRID_SIZE:
        raise ValueError("max_clues_per_box must contain exactly 9 values.")
    if any(not 0 < value <= GRID_SIZE for value in targets):
        raise ValueError("Each per-box clue target must be between 1 and 9.")
    return targets


def create_puzzle(max_clues_per_box=DEFAULT_MAX_CLUES_PER_BOX, max_attempts=MAX_GENERATION_ATTEMPTS):
    box_targets = normalize_box_targets(max_clues_per_box)

    for _ in range(max_attempts):
        solved = create_solved_board()
        puzzle = deepcopy(solved)
        box_clues = [GRID_SIZE for _ in range(GRID_SIZE)]
        positions_by_box = {box: [] for box in range(GRID_SIZE)}

        for row in range(GRID_SIZE):
            for col in range(GRID_SIZE):
                positions_by_box[get_box_index(row, col)].append((row, col))

        generation_failed = False
        while True:
            removable = []

            for box in range(GRID_SIZE):
                if box_clues[box] <= box_targets[box]:
                    continue

                candidates = positions_by_box[box][:]
                random.shuffle(candidates)
                for row, col in candidates:
                    if puzzle[row][col] != 0:
                        removable.append((row, col, box))

            if not removable:
                break

            random.shuffle(removable)
            removed_in_pass = False
            for row, col, box in removable:
                if box_clues[box] <= box_targets[box] or puzzle[row][col] == 0:
                    continue

                backup = puzzle[row][col]
                puzzle[row][col] = 0
                candidate = deepcopy(puzzle)
                if count_solutions(candidate) == 1:
                    box_clues[box] -= 1
                    removed_in_pass = True
                    break
                puzzle[row][col] = backup

            if not removed_in_pass:
                generation_failed = True
                break

        if not generation_failed:
            return puzzle, solved

    raise RuntimeError("Failed to generate a puzzle with the requested clue density.")



if __name__ == "__main__":
    puzzle, solution = create_puzzle()
    print("Puzzle:")
    for row in puzzle:
        print(" ".join(str(value) for value in row))
    print("\nSolution:")
    for row in solution:
        print(" ".join(str(value) for value in row))
