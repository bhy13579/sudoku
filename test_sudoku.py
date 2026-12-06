import random
import unittest

import sudoku


class HardPuzzleTests(unittest.TestCase):
    def test_each_supported_empty_count_has_one_matching_solution(self):
        for empty_count in range(54, 65):
            with self.subTest(empty_count=empty_count):
                puzzle, solution = sudoku.create_hard_puzzle(empty_count, random.Random(empty_count))

                self.assertEqual(sum(value == 0 for row in puzzle for value in row), empty_count)
                self.assertEqual(sudoku.count_solutions(puzzle), 1)
                self.assertTrue(all(
                    value == 0 or value == solution[row][col]
                    for row, values in enumerate(puzzle)
                    for col, value in enumerate(values)
                ))
                self.assertTrue(all(set(row) == set(range(1, 10)) for row in solution))
                self.assertTrue(all(
                    {solution[row][col] for row in range(9)} == set(range(1, 10))
                    for col in range(9)
                ))
                self.assertTrue(all(
                    {solution[row][col] for row in range(box_row, box_row + 3)
                     for col in range(box_col, box_col + 3)} == set(range(1, 10))
                    for box_row in (0, 3, 6) for box_col in (0, 3, 6)
                ))

    def test_difficulty_api_preserves_metadata_and_randomness(self):
        results = [sudoku.create_puzzle_for_difficulty("hard") for _ in range(20)]

        for result in results:
            empty_count = sum(value == 0 for row in result["puzzle"] for value in row)
            self.assertEqual(result["difficulty"], "hard")
            self.assertEqual(result["totalEmptyTarget"], empty_count)
            self.assertEqual(result["totalClueTarget"], 81 - empty_count)
            self.assertTrue(54 <= empty_count <= 64)

        self.assertGreater(len({str(result["puzzle"]) for result in results}), 1)


if __name__ == "__main__":
    unittest.main()
