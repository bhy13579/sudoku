import random


GRID_SIZE = 9
BOX_SIZE = 3
DEFAULT_MAX_CLUES_PER_BOX = 4
MAX_GENERATION_ATTEMPTS = 500
ALL_DIGITS_MASK = sum(1 << value for value in range(1, GRID_SIZE + 1))
DEFAULT_DIFFICULTY = "medium"
MIN_UNIQUE_CLUES = 17
HARD_SEED_PUZZLE = (
    "000000010"
    "400000000"
    "020000000"
    "000050407"
    "008000300"
    "001090000"
    "300400200"
    "050100000"
    "000806000"
)
HARD_SEED_SOLUTION = (
    "693784512"
    "487512936"
    "125963874"
    "932651487"
    "568247391"
    "741398625"
    "319475268"
    "856129743"
    "274836159"
)
DIFFICULTY_PROFILES = {
    "easy": {
        "total_empty_range": (36, 45),
        "max_attempts": 400,
        "min_line_clues": 3,
        "target_attempts": 1,
        "direct_attempts": 12,
    },
    "medium": {
        "total_empty_range": (45, 63),
        "max_attempts": 800,
        "min_line_clues": 2,
        "target_attempts": 4,
        "direct_attempts": 0,
    },
    "hard": {
        # A uniquely-solvable Sudoku needs at least 17 clues, so 65+ empties are impossible.
        "total_empty_range": (54, GRID_SIZE * GRID_SIZE - MIN_UNIQUE_CLUES),
        "max_attempts": 480,
        "min_line_clues": 2,
        "target_attempts": 6,
        "direct_attempts": 0,
    }
}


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
    row_masks = [0 for _ in range(GRID_SIZE)]
    col_masks = [0 for _ in range(GRID_SIZE)]
    box_masks = [0 for _ in range(GRID_SIZE)]
    empty_cells = []

    for row in range(GRID_SIZE):
        for col in range(GRID_SIZE):
            value = board[row][col]
            if value == 0:
                empty_cells.append((row, col))
                continue

            bit = 1 << value
            box = get_box_index(row, col)
            row_masks[row] |= bit
            col_masks[col] |= bit
            box_masks[box] |= bit

    def search():
        if not empty_cells:
            return 1

        best_index = None
        best_mask = 0
        best_count = GRID_SIZE + 1

        for index, (row, col) in enumerate(empty_cells):
            mask = ALL_DIGITS_MASK & ~(row_masks[row] | col_masks[col] | box_masks[get_box_index(row, col)])
            options = mask.bit_count()
            if options == 0:
                return 0
            if options < best_count:
                best_index = index
                best_mask = mask
                best_count = options
                if options == 1:
                    break

        row, col = empty_cells.pop(best_index)
        box = get_box_index(row, col)
        total = 0
        mask = best_mask

        while mask and total < limit:
            bit = mask & -mask
            row_masks[row] |= bit
            col_masks[col] |= bit
            box_masks[box] |= bit

            total += search()

            row_masks[row] ^= bit
            col_masks[col] ^= bit
            box_masks[box] ^= bit
            mask ^= bit

        empty_cells.insert(best_index, (row, col))
        return total

    return search()


def create_solved_board():
    board = [[0 for _ in range(GRID_SIZE)] for _ in range(GRID_SIZE)]
    solve_board(board)
    return board


def get_box_index(row, col):
    return (row // BOX_SIZE) * BOX_SIZE + (col // BOX_SIZE)


def get_difficulty_profile(difficulty):
    return DIFFICULTY_PROFILES.get(difficulty, DIFFICULTY_PROFILES[DEFAULT_DIFFICULTY])


def get_total_empty_range(difficulty):
    empty_low, empty_high = get_difficulty_profile(difficulty)["total_empty_range"]
    max_empty = GRID_SIZE * GRID_SIZE - MIN_UNIQUE_CLUES
    if not 0 <= empty_low <= empty_high <= max_empty:
        raise ValueError("total_empty_range must stay within unique-solution limits.")
    return empty_low, empty_high


def generate_total_empty_target(difficulty, rng=None):
    random_source = rng or random
    empty_low, empty_high = get_total_empty_range(difficulty)
    return random_source.randint(empty_low, empty_high)


def get_generation_attempts(difficulty):
    return get_difficulty_profile(difficulty)["max_attempts"]


def get_min_line_clues(difficulty):
    return get_difficulty_profile(difficulty)["min_line_clues"]


def get_target_attempts(difficulty):
    return get_difficulty_profile(difficulty)["target_attempts"]


def get_direct_attempts(difficulty):
    return get_difficulty_profile(difficulty)["direct_attempts"]


def resolve_min_line_clues(difficulty, target_clues_total):
    if target_clues_total <= GRID_SIZE * 2 + 4:
        return 1

    configured_minimum = get_min_line_clues(difficulty)
    feasible_minimum = max(1, target_clues_total // GRID_SIZE)
    return min(configured_minimum, feasible_minimum)


def resolve_generation_attempts(difficulty, target_clues_total):
    configured_attempts = get_generation_attempts(difficulty)
    if target_clues_total <= 20:
        return min(configured_attempts, 24)
    if target_clues_total <= 22:
        return min(configured_attempts, 80)
    if target_clues_total <= 24:
        return min(configured_attempts, 160)
    return configured_attempts


def build_positions_by_box():
    positions_by_box = {box: [] for box in range(GRID_SIZE)}
    for row in range(GRID_SIZE):
        for col in range(GRID_SIZE):
            positions_by_box[get_box_index(row, col)].append((row, col))
    return positions_by_box


def can_remove_clue(board, row, col, limit=2):
    backup = board[row][col]
    board[row][col] = 0
    solutions = count_solutions(board, limit=limit)
    board[row][col] = backup
    return solutions == 1


def distribute_total_clues_across_boxes(target_clues_total, rng=None):
    if not GRID_SIZE <= target_clues_total <= GRID_SIZE * GRID_SIZE:
        raise ValueError("target_clues_total must stay within box distribution limits.")

    random_source = rng or random
    base_clues = target_clues_total // GRID_SIZE
    remainder = target_clues_total % GRID_SIZE
    box_targets = [base_clues for _ in range(GRID_SIZE)]

    box_order = list(range(GRID_SIZE))
    random_source.shuffle(box_order)
    for index in range(remainder):
        box_targets[box_order[index]] += 1

    return box_targets


def create_targeted_puzzle(solved, box_targets, positions_by_box):
    puzzle = [[0 for _ in range(GRID_SIZE)] for _ in range(GRID_SIZE)]
    row_clues = [0 for _ in range(GRID_SIZE)]
    col_clues = [0 for _ in range(GRID_SIZE)]
    box_clues = [0 for _ in range(GRID_SIZE)]

    for box in range(GRID_SIZE):
        available_positions = positions_by_box[box][:]
        chosen_positions = []

        for _ in range(box_targets[box]):
            available_positions.sort(
                key=lambda position: (
                    row_clues[position[0]]
                    + col_clues[position[1]]
                    + box_clues[get_box_index(position[0], position[1])],
                    random.random(),
                )
            )
            row, col = available_positions.pop(0)
            chosen_positions.append((row, col))
            row_clues[row] += 1
            col_clues[col] += 1
            box_clues[box] += 1

        for row, col in chosen_positions:
            puzzle[row][col] = solved[row][col]

    return puzzle, row_clues, col_clues


def create_puzzle_by_iterative_removal(target_clues_total, positions_by_box, max_attempts, min_line_clues):
    for _ in range(max_attempts):
        solved = create_solved_board()
        puzzle = [row[:] for row in solved]
        row_clues = [GRID_SIZE for _ in range(GRID_SIZE)]
        col_clues = [GRID_SIZE for _ in range(GRID_SIZE)]
        box_clues = [GRID_SIZE for _ in range(GRID_SIZE)]
        current_clues = GRID_SIZE * GRID_SIZE

        generation_failed = False
        while current_clues > target_clues_total:
            removable = []

            for box in range(GRID_SIZE):
                candidates = positions_by_box[box][:]
                random.shuffle(candidates)
                for row, col in candidates:
                    if puzzle[row][col] == 0:
                        continue
                    next_row_clues = row_clues[row] - 1
                    next_col_clues = col_clues[col] - 1
                    if next_row_clues < min_line_clues or next_col_clues < min_line_clues:
                        continue

                    density_score = row_clues[row] + col_clues[col] + box_clues[box]
                    removable.append((box_clues[box], density_score, random.random(), row, col, box))

            if not removable:
                generation_failed = True
                break

            removable.sort(reverse=True)
            removed_in_pass = False
            for _, _, _, row, col, box in removable:
                if puzzle[row][col] == 0:
                    continue

                next_row_clues = row_clues[row] - 1
                next_col_clues = col_clues[col] - 1
                if next_row_clues < min_line_clues or next_col_clues < min_line_clues:
                    continue

                if can_remove_clue(puzzle, row, col):
                    puzzle[row][col] = 0
                    row_clues[row] = next_row_clues
                    col_clues[col] = next_col_clues
                    box_clues[box] -= 1
                    current_clues -= 1
                    removed_in_pass = True
                    break

            if not removed_in_pass:
                generation_failed = True
                break

        if not generation_failed:
            return puzzle, solved

    raise RuntimeError("Failed to generate a puzzle with the requested clue density.")


def create_puzzle(
    target_clues_total=GRID_SIZE * GRID_SIZE - DEFAULT_MAX_CLUES_PER_BOX * GRID_SIZE,
    max_attempts=MAX_GENERATION_ATTEMPTS,
    min_line_clues=0,
    direct_attempts=20,
):
    if not MIN_UNIQUE_CLUES <= target_clues_total <= GRID_SIZE * GRID_SIZE:
        raise ValueError("target_clues_total must stay within unique-solution limits.")

    box_targets = distribute_total_clues_across_boxes(target_clues_total)
    positions_by_box = build_positions_by_box()
    direct_attempts = max(0, min(direct_attempts, max_attempts))

    for _ in range(direct_attempts):
        solved = create_solved_board()
        puzzle, row_clues, col_clues = create_targeted_puzzle(
            solved,
            box_targets,
            positions_by_box,
        )

        if min(row_clues) < min_line_clues or min(col_clues) < min_line_clues:
            continue

        if count_solutions(puzzle) == 1:
            return puzzle, solved

    return create_puzzle_by_iterative_removal(
        target_clues_total,
        positions_by_box,
        max_attempts=max(1, max_attempts - direct_attempts),
        min_line_clues=min_line_clues,
    )


def create_hard_puzzle(total_empty_target, rng=None):
    empty_low, empty_high = get_total_empty_range("hard")
    if not empty_low <= total_empty_target <= empty_high:
        raise ValueError("Hard puzzle empty count is outside the configured range.")

    random_source = rng or random

    def shuffled_groups():
        groups = list(range(BOX_SIZE))
        random_source.shuffle(groups)
        result = []
        for group in groups:
            offsets = list(range(BOX_SIZE))
            random_source.shuffle(offsets)
            result.extend(group * BOX_SIZE + offset for offset in offsets)
        return result

    rows = shuffled_groups()
    cols = shuffled_groups()
    digits = list(range(1, GRID_SIZE + 1))
    random_source.shuffle(digits)
    digit_map = [0] + digits
    transpose = random_source.choice((False, True))

    puzzle = []
    solution = []
    for row in rows:
        puzzle_row = []
        solution_row = []
        for col in cols:
            source_row, source_col = (col, row) if transpose else (row, col)
            index = source_row * GRID_SIZE + source_col
            puzzle_row.append(digit_map[int(HARD_SEED_PUZZLE[index])])
            solution_row.append(digit_map[int(HARD_SEED_SOLUTION[index])])
        puzzle.append(puzzle_row)
        solution.append(solution_row)

    empty_cells = [(row, col) for row in range(GRID_SIZE) for col in range(GRID_SIZE) if puzzle[row][col] == 0]
    random_source.shuffle(empty_cells)
    for row, col in empty_cells[:len(empty_cells) - total_empty_target]:
        puzzle[row][col] = solution[row][col]

    return puzzle, solution


def create_puzzle_for_difficulty(difficulty):
    normalized_difficulty = difficulty if difficulty in DIFFICULTY_PROFILES else DEFAULT_DIFFICULTY
    if normalized_difficulty == "hard":
        total_empty_target = generate_total_empty_target(normalized_difficulty)
        puzzle, solution = create_hard_puzzle(total_empty_target)
        return {
            "difficulty": normalized_difficulty,
            "totalEmptyTarget": total_empty_target,
            "totalClueTarget": GRID_SIZE * GRID_SIZE - total_empty_target,
            "puzzle": puzzle,
            "solution": solution,
        }

    last_error = None

    for _ in range(get_target_attempts(normalized_difficulty)):
        total_empty_target = generate_total_empty_target(normalized_difficulty)
        try:
            puzzle, solution = create_puzzle(
                target_clues_total=GRID_SIZE * GRID_SIZE - total_empty_target,
                max_attempts=resolve_generation_attempts(
                    normalized_difficulty,
                    GRID_SIZE * GRID_SIZE - total_empty_target,
                ),
                min_line_clues=resolve_min_line_clues(
                    normalized_difficulty,
                    GRID_SIZE * GRID_SIZE - total_empty_target,
                ),
                direct_attempts=get_direct_attempts(normalized_difficulty),
            )
            return {
                "difficulty": normalized_difficulty,
                "totalEmptyTarget": total_empty_target,
                "totalClueTarget": GRID_SIZE * GRID_SIZE - total_empty_target,
                "puzzle": puzzle,
                "solution": solution,
            }
        except RuntimeError as error:
            last_error = error

    raise RuntimeError(str(last_error or "Failed to generate a puzzle with the requested clue density."))



if __name__ == "__main__":
    puzzle, solution = create_puzzle()
    print("Puzzle:")
    for row in puzzle:
        print(" ".join(str(value) for value in row))
    print("\nSolution:")
    for row in solution:
        print(" ".join(str(value) for value in row))
