const GRID_SIZE = 9;
const BOX_SIZE = 3;
const MAX_HINTS = 3;
const STORAGE_KEY = "sudoku-studio-state-v4";
const THEME_STORAGE_KEY = "sudoku-studio-theme-v1";
const LEADERBOARD_STORAGE_KEY = "sudoku-studio-leaderboard-v1";
const DIFFICULTIES = new Set(["easy", "medium", "hard"]);
const LEADERBOARD_LIMIT = 10;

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
  history: [],
  hintsUsed: 0,
  timerElapsedMs: 0,
  timerStartedAt: null,
  timerPaused: false,
  darkMode: false,
  leaderboard: {
    easy: [],
    medium: [],
    hard: [],
  },
  pendingLeaderboardRecord: null,
};

const bodyElement = document.body;
const boardElement = document.getElementById("board");
const difficultyElement = document.getElementById("difficulty");
const statusElement = document.getElementById("status");
const numberStatusElement = document.getElementById("number-status");
const undoButton = document.getElementById("undo");
const memoButton = document.getElementById("memo");
const newGameButton = document.getElementById("new-game");
const hintButton = document.getElementById("hint");
const hintCountElement = document.getElementById("hint-count");
const eraseButton = document.getElementById("erase");
const timerElement = document.getElementById("timer");
const timerToggleButton = document.getElementById("timer-toggle");
const themeToggleButton = document.getElementById("theme-toggle");
const themeIconElement = document.getElementById("theme-icon");
const recordModalElement = document.getElementById("record-modal");
const recordTimeElement = document.getElementById("record-time");
const recordFormElement = document.getElementById("record-form");
const recordNameElement = document.getElementById("record-name");
const recordConfirmButton = document.getElementById("record-confirm");
const clearModalElement = document.getElementById("clear-modal");
const clearStartButton = document.getElementById("clear-start");
const clearCancelButton = document.getElementById("clear-cancel");
const clearModalButtons = [clearStartButton, clearCancelButton];
const leaderboardDifficultyElement = document.getElementById("leaderboard-difficulty");
const leaderboardListElement = document.getElementById("leaderboard-list");
const leaderboardResetButton = document.getElementById("leaderboard-reset");

let timerIntervalId = null;
let clearModalSelection = 0;

function createEmptyNotes() {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => new Set()),
  );
}

function cloneBoard(board) {
  return board.map((row) => [...row]);
}

function cloneNotes(notes) {
  return notes.map((row) => row.map((cell) => new Set(cell)));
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

function serializeHistory(history) {
  return history.map((entry) => ({
    board: cloneBoard(entry.board),
    notes: serializeNotes(entry.notes),
    selected: entry.selected ? [...entry.selected] : null,
    memoMode: entry.memoMode,
    gameCleared: entry.gameCleared,
  }));
}

function deserializeHistory(serializedHistory) {
  if (!Array.isArray(serializedHistory)) {
    return [];
  }

  return serializedHistory
    .map((entry) => {
      if (!entry || !isValidBoard(entry.board)) {
        return null;
      }

      return {
        board: cloneBoard(entry.board),
        notes: deserializeNotes(entry.notes),
        selected:
          entry.selected === null || isValidSelectedCell(entry.selected) ? entry.selected : null,
        memoMode: Boolean(entry.memoMode),
        gameCleared: Boolean(entry.gameCleared),
      };
    })
    .filter(Boolean);
}

function createHistoryEntry() {
  return {
    board: cloneBoard(state.board),
    notes: cloneNotes(state.notes),
    selected: state.selected ? [...state.selected] : null,
    memoMode: state.memoMode,
    gameCleared: state.gameCleared,
  };
}

function pushHistory() {
  state.history.push(createHistoryEntry());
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

function clampHintUsage(value) {
  if (!Number.isInteger(value)) {
    return 0;
  }

  return Math.min(Math.max(value, 0), MAX_HINTS);
}

function getRemainingHints() {
  return Math.max(0, MAX_HINTS - state.hintsUsed);
}

function normalizeTimerElapsed(value) {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }

  return Math.floor(value);
}

function normalizeTimerStartedAt(value) {
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }

  return Math.floor(value);
}

function saveThemePreference() {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ darkMode: state.darkMode }));
  } catch (error) {
    console.error(error);
  }
}

function applyTheme() {
  bodyElement.classList.toggle("dark-mode", state.darkMode);
  themeToggleButton.setAttribute("aria-pressed", String(state.darkMode));
  themeToggleButton.setAttribute("aria-label", state.darkMode ? "라이트모드 켜기" : "다크모드 켜기");
  themeToggleButton.title = state.darkMode ? "라이트모드 켜기" : "다크모드 켜기";
  themeIconElement.src = state.darkMode ? "image/sun.svg" : "image/moon.svg";
}

function restoreThemePreference() {
  try {
    const rawTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!rawTheme) {
      applyTheme();
      return;
    }

    const parsedTheme = JSON.parse(rawTheme);
    state.darkMode = Boolean(parsedTheme?.darkMode);
  } catch (error) {
    console.error(error);
    state.darkMode = false;
  }

  applyTheme();
}

function toggleTheme() {
  state.darkMode = !state.darkMode;
  applyTheme();
  saveThemePreference();
}

function createEmptyLeaderboard() {
  return {
    easy: [],
    medium: [],
    hard: [],
  };
}

function normalizeLeaderboardEntry(entry) {
  if (Number.isFinite(entry) && entry >= 0) {
    return {
      name: "Player",
      time: Math.floor(entry),
    };
  }

  if (!entry || !Number.isFinite(entry.time) || entry.time < 0) {
    return null;
  }

  const normalizedName =
    typeof entry.name === "string" && entry.name.trim().length > 0 ? entry.name.trim() : "Player";

  return {
    name: normalizedName.slice(0, 16),
    time: Math.floor(entry.time),
  };
}

function normalizeLeaderboardEntries(entries) {
  if (!Array.isArray(entries)) {
    return [];
  }

  return entries
    .map((entry) => normalizeLeaderboardEntry(entry))
    .filter(Boolean)
    .sort((left, right) => left.time - right.time)
    .slice(0, LEADERBOARD_LIMIT);
}

function saveLeaderboard() {
  const payload = {
    easy: normalizeLeaderboardEntries(state.leaderboard.easy),
    medium: normalizeLeaderboardEntries(state.leaderboard.medium),
    hard: normalizeLeaderboardEntries(state.leaderboard.hard),
  };

  try {
    window.localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.error(error);
  }
}

function loadLeaderboard() {
  state.leaderboard = createEmptyLeaderboard();

  try {
    const rawLeaderboard = window.localStorage.getItem(LEADERBOARD_STORAGE_KEY);
    if (!rawLeaderboard) {
      return;
    }

    const parsedLeaderboard = JSON.parse(rawLeaderboard);
    state.leaderboard.easy = normalizeLeaderboardEntries(parsedLeaderboard?.easy);
    state.leaderboard.medium = normalizeLeaderboardEntries(parsedLeaderboard?.medium);
    state.leaderboard.hard = normalizeLeaderboardEntries(parsedLeaderboard?.hard);
  } catch (error) {
    console.error(error);
    state.leaderboard = createEmptyLeaderboard();
  }
}

function renderLeaderboard() {
  const difficulty = DIFFICULTIES.has(leaderboardDifficultyElement.value)
    ? leaderboardDifficultyElement.value
    : "medium";
  const records = state.leaderboard[difficulty] ?? [];

  leaderboardResetButton.disabled = records.length === 0;
  leaderboardListElement.innerHTML = "";

  if (records.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "leaderboard-empty";
    emptyItem.textContent = "기록이 없습니다.";
    leaderboardListElement.appendChild(emptyItem);
    return;
  }

  for (let index = 0; index < records.length; index += 1) {
    const item = document.createElement("li");
    item.className = "leaderboard-item";
    const rank = document.createElement("span");
    rank.className = "leaderboard-rank";
    rank.textContent = `${index + 1}.`;
    const name = document.createElement("span");
    name.className = "leaderboard-name";
    name.textContent = records[index].name;
    const time = document.createElement("span");
    time.className = "leaderboard-time";
    time.textContent = formatElapsed(records[index].time);
    item.append(rank, name, time);
    leaderboardListElement.appendChild(item);
  }
}

function isLeaderboardRecord(difficulty, elapsedMs) {
  if (!DIFFICULTIES.has(difficulty)) {
    return false;
  }

  const records = normalizeLeaderboardEntries(state.leaderboard[difficulty]);
  if (records.length < LEADERBOARD_LIMIT) {
    return true;
  }

  return elapsedMs < records[records.length - 1].time;
}

function recordLeaderboardTime(difficulty, name, elapsedMs) {
  if (!DIFFICULTIES.has(difficulty)) {
    return;
  }

  state.leaderboard[difficulty] = normalizeLeaderboardEntries([
    ...state.leaderboard[difficulty],
    { name, time: elapsedMs },
  ]);
  saveLeaderboard();
  renderLeaderboard();
}

function getElapsedMs() {
  if (state.timerPaused || state.timerStartedAt === null) {
    return normalizeTimerElapsed(state.timerElapsedMs);
  }

  return normalizeTimerElapsed(state.timerElapsedMs + (Date.now() - state.timerStartedAt));
}

function formatElapsed(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function stopTimerLoop() {
  if (timerIntervalId !== null) {
    window.clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
}

function renderTimer() {
  timerElement.textContent = formatElapsed(getElapsedMs());
  timerToggleButton.setAttribute("aria-pressed", String(state.timerPaused));
  timerToggleButton.setAttribute("aria-label", state.timerPaused ? "재개" : "일시정지");
  timerToggleButton.title = state.timerPaused ? "재개" : "일시정지";
  timerToggleButton.classList.toggle("is-paused", state.timerPaused);
}

function startTimerLoop() {
  stopTimerLoop();
  renderTimer();

  if (state.timerPaused) {
    return;
  }

  timerIntervalId = window.setInterval(() => {
    renderTimer();
  }, 1000);
}

function pauseTimer(options = {}) {
  const { persist = true } = options;

  if (state.timerPaused) {
    renderTimer();
    return;
  }

  state.timerElapsedMs = getElapsedMs();
  state.timerStartedAt = null;
  state.timerPaused = true;
  stopTimerLoop();
  renderTimer();

  if (persist) {
    saveState();
  }
}

function resumeTimer(options = {}) {
  const { persist = true } = options;

  if (!state.timerPaused) {
    startTimerLoop();
    return;
  }

  state.timerPaused = false;
  state.timerStartedAt = Date.now();
  startTimerLoop();

  if (persist) {
    saveState();
  }
}

function toggleTimer() {
  if (isClearedLocked()) {
    return;
  }

  if (state.timerPaused) {
    resumeTimer();
  } else {
    pauseTimer();
  }
}

function resumeTimerForBoardChange() {
  if (!state.timerPaused || state.gameCleared) {
    return;
  }

  resumeTimer({ persist: false });
}

function openClearModal() {
  clearModalElement.hidden = false;
  clearModalElement.setAttribute("aria-hidden", "false");
  setClearModalSelection(0);
}

function closeClearModal() {
  clearModalElement.hidden = true;
  clearModalElement.setAttribute("aria-hidden", "true");
  clearModalButtons.forEach((button) => button.classList.remove("is-keyboard-selected"));
}

function setClearModalSelection(index) {
  clearModalSelection = (index + clearModalButtons.length) % clearModalButtons.length;

  clearModalButtons.forEach((button, buttonIndex) => {
    button.classList.toggle("is-keyboard-selected", buttonIndex === clearModalSelection);
  });

  clearModalButtons[clearModalSelection].focus();
}

function updateRecordConfirmButton() {
  recordConfirmButton.disabled = recordNameElement.value.trim().length === 0;
}

function openRecordModal(elapsedMs) {
  recordTimeElement.textContent = formatElapsed(elapsedMs);
  recordNameElement.value = "";
  updateRecordConfirmButton();
  recordModalElement.hidden = false;
  recordModalElement.setAttribute("aria-hidden", "false");
  window.setTimeout(() => {
    recordNameElement.focus();
  }, 0);
}

function closeRecordModal() {
  recordModalElement.hidden = true;
  recordModalElement.setAttribute("aria-hidden", "true");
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
    history: serializeHistory(state.history),
    selected: state.selected ? [...state.selected] : null,
    difficulty: state.difficulty,
    memoMode: state.memoMode,
    hintsUsed: state.hintsUsed,
    timerElapsedMs: normalizeTimerElapsed(state.timerElapsedMs),
    timerStartedAt: state.timerPaused ? null : state.timerStartedAt,
    timerPaused: state.timerPaused,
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
    state.history = deserializeHistory(savedState.history);
    state.selected =
      savedState.selected === null || isValidSelectedCell(savedState.selected)
        ? savedState.selected
        : [0, 0];
    state.difficulty = DIFFICULTIES.has(savedState.difficulty) ? savedState.difficulty : "medium";
    state.memoMode = Boolean(savedState.memoMode);
    state.gameCleared = false;
    state.hintsUsed = clampHintUsage(savedState.hintsUsed);
    state.timerElapsedMs = normalizeTimerElapsed(savedState.timerElapsedMs);
    state.timerStartedAt = normalizeTimerStartedAt(savedState.timerStartedAt);
    state.timerPaused = Boolean(savedState.timerPaused);
    if (!state.timerPaused && state.timerStartedAt === null) {
      state.timerStartedAt = Date.now();
    }
    state.fixedCells = buildFixedCells(state.puzzle);

    difficultyElement.value = state.difficulty;
    leaderboardDifficultyElement.value = state.difficulty;
    updateMemoButton();
    syncNotesWithSolvedCells();
    startTimerLoop();
    renderBoard();
    renderLeaderboard();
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

    stopTimerLoop();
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

function updateHintButton() {
  const remainingHints = getRemainingHints();
  hintCountElement.textContent = `(${remainingHints}/${MAX_HINTS})`;
  hintButton.setAttribute("aria-label", `힌트 ${remainingHints}/${MAX_HINTS}`);
  hintButton.classList.toggle("is-empty", remainingHints === 0);
}

function updateUndoButton() {
  undoButton.disabled = isClearedLocked() || state.history.length === 0;
}

function isClearedLocked() {
  return state.gameCleared && clearModalElement.hidden;
}

function updateActionButtons() {
  const locked = isClearedLocked();
  eraseButton.disabled = locked;
  memoButton.disabled = locked;
  hintButton.disabled = locked || getRemainingHints() === 0;
  timerToggleButton.disabled = locked;
  updateHintButton();
  renderTimer();
}

function toggleMemoMode() {
  if (isClearedLocked()) {
    return;
  }

  state.memoMode = !state.memoMode;
  updateMemoButton();
  saveState();
}

function undoLastAction() {
  if (isClearedLocked() || state.history.length === 0) {
    return;
  }

  const previous = state.history.pop();
  state.board = cloneBoard(previous.board);
  state.notes = cloneNotes(previous.notes);
  state.selected = previous.selected ? [...previous.selected] : null;
  state.memoMode = Boolean(previous.memoMode);
  state.gameCleared = Boolean(previous.gameCleared);
  updateMemoButton();
  closeClearModal();
  renderBoard();

  if (state.selected) {
    const cell = getCellElement(state.selected[0], state.selected[1]);
    if (cell) {
      cell.focus();
    }
  }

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
  const locked = isClearedLocked();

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
    } else if (locked) {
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
  syncNotesWithSolvedCells();
  boardElement.innerHTML = "";
  const conflicts = getConflicts(state.board);
  const locked = isClearedLocked();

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
      button.tabIndex =
        state.selected && state.selected[0] === row && state.selected[1] === col ? 0 : -1;
      button.disabled = locked;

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
  updateActionButtons();
  updateUndoButton();
}

function selectCell(row, col, options = {}) {
  if (isClearedLocked()) {
    return;
  }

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
  if (isClearedLocked()) {
    return;
  }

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

function clearPeerNotesForValue(row, col, value) {
  for (let noteRow = 0; noteRow < GRID_SIZE; noteRow += 1) {
    state.notes[noteRow][col].delete(value);
  }

  for (let noteCol = 0; noteCol < GRID_SIZE; noteCol += 1) {
    state.notes[row][noteCol].delete(value);
  }

  const startRow = Math.floor(row / BOX_SIZE) * BOX_SIZE;
  const startCol = Math.floor(col / BOX_SIZE) * BOX_SIZE;

  for (let noteRow = startRow; noteRow < startRow + BOX_SIZE; noteRow += 1) {
    for (let noteCol = startCol; noteCol < startCol + BOX_SIZE; noteCol += 1) {
      state.notes[noteRow][noteCol].delete(value);
    }
  }
}

function syncNotesWithSolvedCells() {
  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      if (state.board[row][col] === 0) {
        continue;
      }

      clearCellNotes(row, col);

      if (state.board[row][col] === state.solution[row][col]) {
        clearPeerNotesForValue(row, col, state.board[row][col]);
      }
    }
  }
}

function completeGame() {
  if (state.gameCleared) {
    return;
  }

  state.gameCleared = true;
  state.memoMode = false;
  pauseTimer({ persist: false });
  updateMemoButton();
  saveState();
  setStatus("축하합니다! 게임을 클리어 했습니다!", "success");

  if (isLeaderboardRecord(state.difficulty, state.timerElapsedMs)) {
    state.pendingLeaderboardRecord = {
      difficulty: state.difficulty,
      time: state.timerElapsedMs,
    };
    openRecordModal(state.timerElapsedMs);
    return;
  }

  openClearModal();
}

function maybeCompleteGame() {
  if (isSolved()) {
    completeGame();
  }
}

function toggleNote(value) {
  if (isClearedLocked()) {
    return;
  }

  if (!state.selected) {
    setStatus("먼저 메모를 적을 칸을 선택해주세요.", "warning");
    return;
  }

  const [row, col] = state.selected;
  const key = cellKey(row, col);

  if (state.fixedCells.has(key) || state.board[row][col] !== 0) {
    return;
  }

  resumeTimerForBoardChange();
  pushHistory();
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
  if (isClearedLocked()) {
    return;
  }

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

  if (state.board[row][col] === value) {
    return;
  }

  resumeTimerForBoardChange();
  pushHistory();
  state.board[row][col] = value;
  syncNotesWithSolvedCells();
  renderBoard();

  const cell = getCellElement(row, col);
  if (cell) {
    cell.focus();
  }

  saveState();
  maybeCompleteGame();
}

function eraseValue() {
  if (isClearedLocked()) {
    return;
  }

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

  if (state.board[row][col] === 0 && state.notes[row][col].size === 0) {
    return;
  }

  resumeTimerForBoardChange();
  pushHistory();
  if (state.board[row][col] !== 0) {
    state.board[row][col] = 0;
  } else {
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
  state.pendingLeaderboardRecord = null;
  state.history = [];
  state.hintsUsed = 0;
  state.timerElapsedMs = 0;
  state.timerStartedAt = null;
  state.timerPaused = false;
  leaderboardDifficultyElement.value = state.difficulty;
  stopTimerLoop();
  renderTimer();
  renderLeaderboard();
  closeRecordModal();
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
    state.timerElapsedMs = 0;
    state.timerStartedAt = Date.now();
    state.timerPaused = false;

    startTimerLoop();
    renderBoard();

    const initialCell = getCellElement(0, 0);
    if (initialCell) {
      initialCell.focus();
    }

    saveState();
    setStatus("퍼즐이 준비되었습니다.");
  } catch (error) {
    console.error(error);
    pauseTimer({ persist: false });
    setStatus(error.message, "warning");
  }
}

function fillHint() {
  if (isClearedLocked()) {
    return;
  }

  if (getRemainingHints() === 0) {
    renderBoard();
    return;
  }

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

  resumeTimerForBoardChange();
  pushHistory();
  const [row, col] = candidates[Math.floor(Math.random() * candidates.length)];
  state.hintsUsed += 1;
  state.board[row][col] = state.solution[row][col];
  syncNotesWithSolvedCells();
  state.selected = [row, col];
  renderBoard();

  const cell = getCellElement(row, col);
  if (cell) {
    cell.focus();
  }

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

  if (!recordModalElement.hidden) {
    return;
  }

  if (!clearModalElement.hidden) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      setClearModalSelection(clearModalSelection + (event.key === "ArrowLeft" ? -1 : 1));
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      clearModalButtons[clearModalSelection].click();
    }

    return;
  }

  if (isClearedLocked()) {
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

  if (event.key.toLowerCase() === "h") {
    event.preventDefault();
    fillHint();
    return;
  }

  if (event.key === " ") {
    event.preventDefault();
    toggleTimer();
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
  leaderboardDifficultyElement.value = state.difficulty;
  renderLeaderboard();
  saveState();
});

leaderboardDifficultyElement.addEventListener("change", () => {
  renderLeaderboard();
});

leaderboardResetButton.addEventListener("click", () => {
  const difficulty = leaderboardDifficultyElement.value;
  if (!DIFFICULTIES.has(difficulty) || state.leaderboard[difficulty].length === 0) {
    return;
  }

  if (!window.confirm(`${difficulty.toUpperCase()} 난이도의 기록을 모두 초기화할까요?`)) {
    return;
  }

  state.leaderboard[difficulty] = [];
  saveLeaderboard();
  renderLeaderboard();
});

recordNameElement.addEventListener("input", updateRecordConfirmButton);
recordFormElement.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!state.pendingLeaderboardRecord) {
    closeRecordModal();
    openClearModal();
    return;
  }

  const playerName = recordNameElement.value.trim();
  if (!playerName) {
    updateRecordConfirmButton();
    recordNameElement.focus();
    return;
  }

  recordLeaderboardTime(
    state.pendingLeaderboardRecord.difficulty,
    playerName,
    state.pendingLeaderboardRecord.time,
  );
  leaderboardDifficultyElement.value = state.pendingLeaderboardRecord.difficulty;
  state.pendingLeaderboardRecord = null;
  closeRecordModal();
  openClearModal();
});

newGameButton.addEventListener("click", loadPuzzle);
hintButton.addEventListener("click", fillHint);
undoButton.addEventListener("click", undoLastAction);
eraseButton.addEventListener("click", eraseValue);
memoButton.addEventListener("click", toggleMemoMode);
timerToggleButton.addEventListener("click", toggleTimer);
themeToggleButton.addEventListener("click", toggleTheme);
clearStartButton.addEventListener("click", () => {
  closeClearModal();
  loadPuzzle();
});
clearCancelButton.addEventListener("click", () => {
  closeClearModal();
  renderBoard();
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
closeRecordModal();
restoreThemePreference();
loadLeaderboard();
renderTimer();
updateMemoButton();
updateActionButtons();
updateUndoButton();
renderLeaderboard();
if (!restoreState()) {
  loadPuzzle();
}
