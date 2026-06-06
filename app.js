const GRID_SIZE = 9;
const STORAGE_KEY = "sudoku-studio-state-v3";
const DIFFICULTIES = new Set(["easy", "medium", "hard"]);

const state = {
  puzzle: [],
  solution: [],
  board: [],
  notes: createEmptyNotes(),
  fixedCells: new Set(),
  selected: null,
  difficulty: "medium",
  memoMode: false,
  gameCleared: false,
};

const boardElement = document.getElementById("board");
const difficultyElement = document.getElementById("difficulty");
const statusElement = document.getElementById("status");
const numberStatusElement = document.getElementById("number-status");
const memoButton = document.getElementById("memo");
const newGameButton = document.getElementById("new-game");
const hintButton = document.getElementById("hint");
const eraseButton = document.getElementById("erase");
const clearModalElement = document.getElementById("clear-modal");
const clearStartButton = document.getElementById("clear-start");
const clearCancelButton = document.getElementById("clear-cancel");

function createEmptyNotes() {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => new Set()),
  );
}

function cloneBoard(board) {
  return board.map((row) => [...row]);
}

function isValidCellValue(value) {
  return Number.isInteger(value) && value >= 0 && value <= 9;
}

function isValidBoard(board) {
  return (
    Array.isArray(board) &&
    board.length === GRID_SIZE &&
    board.every(
      (row) =>
        Array.isArray(row) &&
        row.length === GRID_SIZE &&
        row.every((value) => isValidCellValue(value)),
    )
  );
}

function isValidSelectedCell(selected) {
  return (
    Array.isArray(selected) &&
    selected.length === 2 &&
    selected.every((value) => Number.isInteger(value) && value >= 0 && value < GRID_SIZE)
  );
}

function cellKey(row, col) {
  return `${row}-${col}`;
}

function serializeNotes(notes) {
  return notes.map((row) => row.map((cell) => [...cell].sort((left, right) => left - right)));
}

function deserializeNotes(serializedNotes) {
  if (
    !Array.isArray(serializedNotes) ||
    serializedNotes.length !== GRID_SIZE ||
    !serializedNotes.every((row) => Array.isArray(row) && row.length === GRID_SIZE)
  ) {
    return createEmptyNotes();
  }

  return serializedNotes.map((row) =>
    row.map((cell) => {
      if (!Array.isArray(cell)) {
        return new Set();
      }

      return new Set(cell.filter((value) => Number.isInteger(value) && value >= 1 && value <= 9));
    }),
  );
}

function buildFixedCells(puzzle) {
  const fixedCells = new Set();

  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      if (puzzle[row][col] !== 0) {
        fixedCells.add(cellKey(row, col));
      }
    }
  }

  return fixedCells;
}

function openClearModal() {
  clearModalElement.hidden = false;
  clearModalElement.setAttribute("aria-hidden", "false");
  clearStartButton.focus();
}

function closeClearModal() {
  clearModalElement.hidden = true;
  clearModalElement.setAttribute("aria-hidden", "true");
}

function saveState() {
  if (!isValidBoard(state.puzzle) || !isValidBoard(state.solution) || !isValidBoard(state.board)) {
    return;
  }

  const payload = {
    puzzle: cloneBoard(state.puzzle),
    solution: cloneBoard(state.solution),
    board: cloneBoard(state.board),
    notes: serializeNotes(state.notes),
    selected: state.selected ? [...state.selected] : null,
    difficulty: state.difficulty,
    memoMode: state.memoMode,
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.error(error);
  }
}

function restoreState() {
  let rawState;

  try {
    rawState = window.localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    console.error(error);
    return false;
  }

  if (!rawState) {
    return false;
  }

  try {
    const savedState = JSON.parse(rawState);
    if (
      !savedState ||
      !isValidBoard(savedState.puzzle) ||
      !isValidBoard(savedState.solution) ||
      !isValidBoard(savedState.board)
    ) {
      throw new Error("Saved state is invalid.");
    }

    state.puzzle = cloneBoard(savedState.puzzle);
    state.solution = cloneBoard(savedState.solution);
    state.board = cloneBoard(savedState.board);
    state.notes = deserializeNotes(savedState.notes);
    state.selected =
      savedState.selected === null || isValidSelectedCell(savedState.selected)
        ? savedState.selected
        : [0, 0];
    state.difficulty = DIFFICULTIES.has(savedState.difficulty) ? savedState.difficulty : "medium";
    state.memoMode = Boolean(savedState.memoMode);
    state.gameCleared = false;
    state.fixedCells = buildFixedCells(state.puzzle);

    difficultyElement.value = state.difficulty;
    updateMemoButton();
    renderBoard();
    closeClearModal();

    if (state.selected) {
      const cell = getCellElement(state.selected[0], state.selected[1]);
      if (cell) {
        cell.focus();
      }
    }

    setStatus("이전 게임을 이어서 불러왔습니다.");
    return true;
  } catch (error) {
    console.error(error);

    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (removeError) {
      console.error(removeError);
    }

    return false;
  }
}

function setStatus(message, tone = "") {
  statusElement.textContent = message;
  statusElement.className = `status${tone ? ` ${tone}` : ""}`;
}

function updateMemoButton() {
  memoButton.setAttribute("aria-pressed", String(state.memoMode));
  memoButton.classList.toggle("is-active", state.memoMode);
}

function toggleMemoMode() {
  state.memoMode = !state.memoMode;
  updateMemoButton();
  saveState();
}

function getCellElement(row, col) {
  return boardElement.querySelector(`[data-row="${row}"][data-col="${col}"]`);
}

function getDigitCounts(board) {
  const counts = Array(10).fill(0);

  for (const row of board) {
    for (const value of row) {
      if (value >= 1 && value <= 9) {
        counts[value] += 1;
      }
    }
  }

  return counts;
}

function getConflicts(board) {
  const conflicts = new Set();

  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      const value = board[row][col];
      if (!value) {
        continue;
      }

      for (let compareCol = 0; compareCol < GRID_SIZE; compareCol += 1) {
        if (compareCol !== col && board[row][compareCol] === value) {
          conflicts.add(cellKey(row, col));
          conflicts.add(cellKey(row, compareCol));
        }
      }

      for (let compareRow = 0; compareRow < GRID_SIZE; compareRow += 1) {
        if (compareRow !== row && board[compareRow][col] === value) {
          conflicts.add(cellKey(row, col));
          conflicts.add(cellKey(compareRow, col));
        }
      }

      const startRow = Math.floor(row / 3) * 3;
      const startCol = Math.floor(col / 3) * 3;

      for (let boxRow = startRow; boxRow < startRow + 3; boxRow += 1) {
        for (let boxCol = startCol; boxCol < startCol + 3; boxCol += 1) {
          if ((boxRow !== row || boxCol !== col) && board[boxRow][boxCol] === value) {
            conflicts.add(cellKey(row, col));
            conflicts.add(cellKey(boxRow, boxCol));
          }
        }
      }
    }
  }

  return conflicts;
}

function isPeer(row, col, selectedRow, selectedCol) {
  if (selectedRow === null || selectedCol === null) {
    return false;
  }

  if (row === selectedRow && col === selectedCol) {
    return false;
  }

  const sameRow = row === selectedRow;
  const sameCol = col === selectedCol;
  const sameBox =
    Math.floor(row / 3) === Math.floor(selectedRow / 3) &&
    Math.floor(col / 3) === Math.floor(selectedCol / 3);

  return sameRow || sameCol || sameBox;
}

function isMatchingValue(row, col, selectedRow, selectedCol) {
  if (selectedRow === null || selectedCol === null) {
    return false;
  }

  if (row === selectedRow && col === selectedCol) {
    return false;
  }

  const selectedValue = state.board[selectedRow][selectedCol];
  if (!selectedValue) {
    return false;
  }

  return state.board[row][col] === selectedValue;
}

function renderNumberStatus() {
  numberStatusElement.innerHTML = "";
  const counts = getDigitCounts(state.board);

  for (let value = 1; value <= 9; value += 1) {
    const item = document.createElement("button");
    item.className = "number-status-item";
    item.type = "button";
    item.textContent = String(value);
    item.setAttribute("aria-label", `${value} used ${counts[value]} of 9`);
    item.addEventListener("click", () => {
      applyValue(value);
    });

    if (counts[value] >= 9) {
      item.classList.add("is-complete");
      item.disabled = true;
    }

    numberStatusElement.appendChild(item);
  }
}

function renderNotes(row, col) {
  const notes = state.notes[row][col];
  const notesGrid = document.createElement("span");
  notesGrid.className = "cell-notes";
  notesGrid.setAttribute("aria-hidden", "true");

  for (let value = 1; value <= 9; value += 1) {
    const note = document.createElement("span");
    note.className = "cell-note";
    note.innerHTML = notes.has(value) ? String(value) : "&nbsp;";
    notesGrid.appendChild(note);
  }

  return notesGrid;
}

function renderBoard() {
  boardElement.innerHTML = "";
  const conflicts = getConflicts(state.board);

  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      const value = state.board[row][col];
      const key = cellKey(row, col);
      const button = document.createElement("button");

      button.type = "button";
      button.className = "cell";
      button.dataset.row = String(row);
      button.dataset.col = String(col);
      button.setAttribute("aria-label", `Row ${row + 1}, Column ${col + 1}`);
      button.tabIndex = state.selected && state.selected[0] === row && state.selected[1] === col ? 0 : -1;

      if (value) {
        button.textContent = String(value);
      } else {
        button.appendChild(renderNotes(row, col));
      }

      if (state.fixedCells.has(key)) {
        button.classList.add("fixed");
      } else if (value) {
        button.classList.add("user");
      } else if (state.notes[row][col].size > 0) {
        button.classList.add("has-notes");
      }

      if (state.selected && state.selected[0] === row && state.selected[1] === col) {
        button.classList.add("selected");
      } else if (state.selected) {
        if (isPeer(row, col, state.selected[0], state.selected[1])) {
          button.classList.add("peer");
        }

        if (isMatchingValue(row, col, state.selected[0], state.selected[1])) {
          button.classList.add("same-value");
        }
      }

      if (conflicts.has(key)) {
        button.classList.add("conflict");
      }

      if ((col + 1) % 3 === 0 && col !== GRID_SIZE - 1) {
        button.classList.add("box-right");
      }

      if ((row + 1) % 3 === 0 && row !== GRID_SIZE - 1) {
        button.classList.add("box-bottom");
      }

      button.addEventListener("click", () => {
        selectCell(row, col, { focus: true, toggleOff: true });
      });

      boardElement.appendChild(button);
    }
  }

  renderNumberStatus();
}

function selectCell(row, col, options = {}) {
  const isSameSelection =
    state.selected && state.selected[0] === row && state.selected[1] === col;

  if (options.toggleOff && isSameSelection) {
    state.selected = null;
    renderBoard();
    saveState();
    return;
  }

  state.selected = [row, col];
  renderBoard();
  saveState();

  if (options.focus) {
    const cell = getCellElement(row, col);
    if (cell) {
      cell.focus();
    }
  }
}

function moveSelection(rowDelta, colDelta) {
  const [currentRow, currentCol] = state.selected ?? [0, 0];
  const nextRow = (currentRow + rowDelta + GRID_SIZE) % GRID_SIZE;
  const nextCol = (currentCol + colDelta + GRID_SIZE) % GRID_SIZE;
  selectCell(nextRow, nextCol, { focus: true });
}

function isSolved() {
  return state.board.every((row, rowIndex) =>
    row.every((value, colIndex) => value === state.solution[rowIndex][colIndex]),
  );
}

function clearCellNotes(row, col) {
  state.notes[row][col].clear();
}

function completeGame() {
  if (state.gameCleared) {
    return;
  }

  state.gameCleared = true;
  state.memoMode = false;
  updateMemoButton();
  saveState();
  setStatus("축하합니다! 게임을 클리어 했습니다!", "success");
  openClearModal();
}

function maybeCompleteGame() {
  if (isSolved()) {
    completeGame();
  }
}

function toggleNote(value) {
  if (!state.selected) {
    setStatus("먼저 메모를 넣을 칸을 선택해주세요.", "warning");
    return;
  }

  const [row, col] = state.selected;
  const key = cellKey(row, col);

  if (state.fixedCells.has(key) || state.board[row][col] !== 0) {
    return;
  }

  if (state.notes[row][col].has(value)) {
    state.notes[row][col].delete(value);
  } else {
    state.notes[row][col].add(value);
  }

  renderBoard();
  const cell = getCellElement(row, col);
  if (cell) {
    cell.focus();
  }
  saveState();
}

function applyValue(value) {
  if (state.memoMode) {
    toggleNote(value);
    return;
  }

  if (!state.selected) {
    setStatus("먼저 숫자를 넣을 칸을 선택해주세요.", "warning");
    return;
  }

  const [row, col] = state.selected;
  const key = cellKey(row, col);

  if (state.fixedCells.has(key)) {
    setStatus("처음부터 주어진 숫자는 바꿀 수 없습니다.", "warning");
    return;
  }

  state.board[row][col] = value;
  clearCellNotes(row, col);
  renderBoard();

  const cell = getCellElement(row, col);
  if (cell) {
    cell.focus();
  }

  saveState();
  maybeCompleteGame();
}

function eraseValue() {
  if (!state.selected) {
    setStatus("먼저 지울 칸을 선택해주세요.", "warning");
    return;
  }

  const [row, col] = state.selected;
  const key = cellKey(row, col);

  if (state.fixedCells.has(key)) {
    setStatus("처음부터 주어진 숫자는 지울 수 없습니다.", "warning");
    return;
  }

  if (state.board[row][col] !== 0) {
    state.board[row][col] = 0;
  } else if (state.notes[row][col].size > 0) {
    clearCellNotes(row, col);
  }

  state.gameCleared = false;
  closeClearModal();
  renderBoard();

  const cell = getCellElement(row, col);
  if (cell) {
    cell.focus();
  }

  saveState();
}

async function loadPuzzle() {
  state.selected = [0, 0];
  state.notes = createEmptyNotes();
  state.gameCleared = false;
  closeClearModal();
  setStatus("퍼즐을 불러오는 중입니다...");

  try {
    const params = new URLSearchParams({ difficulty: state.difficulty });
    const response = await fetch(`/api/puzzle?${params.toString()}`);

    if (!response.ok) {
      let message = `Request failed with ${response.status}`;

      try {
        const errorData = await response.json();
        if (errorData.error) {
          message = errorData.error;
        }
      } catch (error) {
        console.error(error);
      }

      throw new Error(message);
    }

    const data = await response.json();
    state.puzzle = cloneBoard(data.puzzle);
    state.solution = cloneBoard(data.solution);
    state.board = cloneBoard(data.puzzle);
    state.fixedCells = buildFixedCells(state.puzzle);

    renderBoard();

    const initialCell = getCellElement(0, 0);
    if (initialCell) {
      initialCell.focus();
    }

    saveState();
    setStatus("퍼즐이 준비되었습니다.");
  } catch (error) {
    console.error(error);
    setStatus(error.message, "warning");
  }
}

function fillHint() {
  const candidates = [];

  if (state.selected) {
    const [row, col] = state.selected;
    const key = cellKey(row, col);

    if (!state.fixedCells.has(key) && state.board[row][col] !== state.solution[row][col]) {
      candidates.push([row, col]);
    }
  }

  if (candidates.length === 0) {
    for (let row = 0; row < GRID_SIZE; row += 1) {
      for (let col = 0; col < GRID_SIZE; col += 1) {
        if (state.board[row][col] !== state.solution[row][col]) {
          candidates.push([row, col]);
        }
      }
    }
  }

  if (candidates.length === 0) {
    maybeCompleteGame();
    return;
  }

  const [row, col] = candidates[Math.floor(Math.random() * candidates.length)];
  state.board[row][col] = state.solution[row][col];
  clearCellNotes(row, col);
  selectCell(row, col, { focus: true });
  saveState();
  maybeCompleteGame();
}

function handleKeydown(event) {
  const target = event.target;
  const typingContext =
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" ||
      target.tagName === "SELECT" ||
      target.tagName === "TEXTAREA" ||
      target.isContentEditable);

  if (typingContext) {
    return;
  }

  if (!clearModalElement.hidden) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeClearModal();
      saveState();
    }
    return;
  }

  if (event.key === "ArrowUp") {
    event.preventDefault();
    moveSelection(-1, 0);
    return;
  }

  if (event.key === "ArrowDown") {
    event.preventDefault();
    moveSelection(1, 0);
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    moveSelection(0, -1);
    return;
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    moveSelection(0, 1);
    return;
  }

  if (event.key.toLowerCase() === "m") {
    event.preventDefault();
    toggleMemoMode();
    return;
  }

  if (!state.selected) {
    return;
  }

  if (/^[1-9]$/.test(event.key)) {
    applyValue(Number(event.key));
    return;
  }

  if (event.key === "Backspace" || event.key === "Delete") {
    eraseValue();
  }
}

difficultyElement.addEventListener("change", (event) => {
  state.difficulty = event.target.value;
  saveState();
});

newGameButton.addEventListener("click", loadPuzzle);
hintButton.addEventListener("click", fillHint);
eraseButton.addEventListener("click", eraseValue);
memoButton.addEventListener("click", toggleMemoMode);
clearStartButton.addEventListener("click", () => {
  closeClearModal();
  loadPuzzle();
});
clearCancelButton.addEventListener("click", () => {
  closeClearModal();
  saveState();
});

window.addEventListener("keydown", handleKeydown);
window.addEventListener("beforeunload", saveState);
window.addEventListener("pagehide", saveState);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    saveState();
  }
});

closeClearModal();
updateMemoButton();
if (!restoreState()) {
  loadPuzzle();
}
