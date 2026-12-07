import { GAME_PARTS, SPANISH_ALPHABET } from './questions.js';

// Wheel sectors in orange and green studio palette
const WHEEL_SECTORS = [
  { label: '100', points: 100, multiplier: false, color: '#0F5132', textColor: '#F8FAFC' },
  { label: '250', points: 250, multiplier: false, color: '#EA580C', textColor: '#FFF7ED' },
  { label: '400', points: 400, multiplier: false, color: '#14532D', textColor: '#ECFDF5' },
  { label: '150', points: 150, multiplier: false, color: '#C2410C', textColor: '#FFF7ED' },
  { label: '500', points: 500, multiplier: false, color: '#047857', textColor: '#ECFDF5' },
  { label: '200', points: 200, multiplier: false, color: '#F97316', textColor: '#0B261B' },
  { label: '×2', points: 0, multiplier: true, color: '#FB923C', textColor: '#0B261B' },
  { label: '300', points: 300, multiplier: false, color: '#065F46', textColor: '#ECFDF5' },
  { label: '600', points: 600, multiplier: false, color: '#D97706', textColor: '#FFFBEB' },
  { label: '350', points: 350, multiplier: false, color: '#15803D', textColor: '#F0FDF4' },
  { label: '750', points: 750, multiplier: false, color: '#9A3412', textColor: '#FFF7ED' },
  { label: '1000', points: 1000, multiplier: false, color: '#10B981', textColor: '#052E16' },
];

// Lightweight Web Audio API sound synthesizer
let audioCtx = null;
let soundEnabled = true;

function getAudioContext() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, type = 'sine', volume = 0.08, delay = 0) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

const soundFx = {
  tick() {
    playTone(680, 0.035, 'triangle', 0.05);
  },
  correct() {
    playTone(523.25, 0.14, 'sine', 0.09, 0);
    playTone(659.25, 0.18, 'sine', 0.09, 0.09);
  },
  wrong() {
    playTone(260, 0.16, 'sawtooth', 0.05, 0);
    playTone(215, 0.22, 'sawtooth', 0.045, 0.11);
  },
  letterHit() {
    playTone(587.33, 0.12, 'triangle', 0.09, 0);
    playTone(880, 0.22, 'triangle', 0.09, 0.08);
  },
  letterMiss() {
    playTone(300, 0.12, 'sine', 0.06, 0);
    playTone(240, 0.16, 'sine', 0.05, 0.08);
  },
  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => playTone(n, 0.28, 'triangle', 0.1, idx * 0.1));
  },
};

function normalizeLetter(ch) {
  return ch.trim().toUpperCase();
}

function normalizeWord(str) {
  return str
    .trim()
    .toUpperCase()
    .replace(/[ÁÀÄÂ]/g, 'A')
    .replace(/[ÉÈËÊ]/g, 'E')
    .replace(/[ÍÌÏÎ]/g, 'I')
    .replace(/[ÓÒÖÔ]/g, 'O')
    .replace(/[ÚÙÜÛ]/g, 'U');
}

function createInitialPartState(partIndex) {
  const part = GAME_PARTS[partIndex];
  return {
    partIndex,
    currentQuestionIndex: 0,
    score: 0,
    correctCount: 0,
    wrongCount: 0,
    phase: 'ANSWERING', // 'ANSWERING' | 'PICKING_LETTER' | 'READY_NEXT' | 'QUESTIONS_DONE'
    selectedOption: null,
    translationVisible: false,
    revealedDialogueLines: new Set(),
    revealedOptionTranslations: new Set(),
    instructionTranslationVisible: false,
    revealedLetters: new Set(),
    usedLetters: new Set(),
    lastRevealedLetter: null,
    lastLetterMessage: null,
    lastLetterFound: null,
    wordSolved: false,
    questionResults: new Array(part.questions.length).fill(null),
    currentSectorIndex: 0,
  };
}

// Application state
const partStates = GAME_PARTS.map((_, idx) => createInitialPartState(idx));
let activePartIndex = 0;

// Wheel animation state
let wheelAngle = -Math.PI / 2 - Math.PI / WHEEL_SECTORS.length;
let isSpinning = false;

// DOM references
const dom = {
  tabPart1: document.getElementById('tab-part-1'),
  tabPart2: document.getElementById('tab-part-2'),
  tabPart3: document.getElementById('tab-part-3'),
  btnSound: document.getElementById('btn-sound'),
  btnReset: document.getElementById('btn-reset'),
  partTitle: document.getElementById('part-title'),
  btnPartSubtitle: document.getElementById('btn-part-subtitle'),
  partInstructionEs: document.getElementById('part-instruction-es'),
  partInstructionHy: document.getElementById('part-instruction-hy'),
  hudScore: document.getElementById('hud-score'),
  hudProgress: document.getElementById('hud-progress'),
  wordBoard: document.getElementById('word-board'),
  phaseStatus: document.getElementById('phase-status'),
  btnToggleSolve: document.getElementById('btn-toggle-solve'),
  solveForm: document.getElementById('solve-form'),
  solveInput: document.getElementById('solve-input'),
  btnCancelSolve: document.getElementById('btn-cancel-solve'),
  solveFeedback: document.getElementById('solve-feedback'),
  victoryBanner: document.getElementById('victory-banner'),
  victoryTitle: document.getElementById('victory-title'),
  victoryStats: document.getElementById('victory-stats'),
  btnVictoryContinue: document.getElementById('btn-victory-continue'),
  btnVictoryNextPart: document.getElementById('btn-victory-next-part'),
  btnVictoryReplay: document.getElementById('btn-victory-replay'),
  questionsDoneBanner: document.getElementById('questions-done-banner'),
  questionsDoneTitle: document.getElementById('questions-done-title'),
  btnLoopQuestions: document.getElementById('btn-loop-questions'),
  questionNumber: document.getElementById('question-number'),
  questionSectionSep: document.getElementById('question-section-sep'),
  questionSection: document.getElementById('question-section'),
  questionStake: document.getElementById('question-stake'),
  spanishCard: document.getElementById('spanish-card'),
  questionSpanish: document.getElementById('question-spanish'),
  translateCue: document.getElementById('translate-cue'),
  translationPanel: document.getElementById('translation-panel'),
  questionArmenian: document.getElementById('question-armenian'),
  optionsGrid: document.getElementById('options-grid'),
  answerFeedbackBar: document.getElementById('answer-feedback-bar'),
  answerFeedbackText: document.getElementById('answer-feedback-text'),
  btnNextQuestion: document.getElementById('btn-next-question'),
  alphabetSection: document.getElementById('alphabet-section'),
  alphabetHint: document.getElementById('alphabet-hint'),
  alphabetGrid: document.getElementById('alphabet-grid'),
  letterResultMsg: document.getElementById('letter-result-msg'),
  wheelCanvas: document.getElementById('wheel-canvas'),
  wheelSectorReadout: document.getElementById('wheel-sector-readout'),
  btnWheelHub: document.getElementById('btn-wheel-hub'),
  btnSpin: document.getElementById('btn-spin'),
  statCorrect: document.getElementById('stat-correct'),
  statWrong: document.getElementById('stat-wrong'),
  questionMap: document.getElementById('question-map'),
};

function getPart() {
  return GAME_PARTS[activePartIndex];
}

function getState() {
  return partStates[activePartIndex];
}

function formatPoints(value) {
  const abs = Math.abs(value) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return `${value} очков`;
  if (last === 1) return `${value} очко`;
  if (last >= 2 && last <= 4) return `${value} очка`;
  return `${value} очков`;
}

function getSectorIndexFromAngle(angle) {
  const count = WHEEL_SECTORS.length;
  const arc = (Math.PI * 2) / count;
  const pointerAngle = -Math.PI / 2;
  let relative = (pointerAngle - angle) % (Math.PI * 2);
  if (relative < 0) relative += Math.PI * 2;
  return Math.floor(relative / arc) % count;
}

function drawWheel() {
  const canvas = dom.wheelCanvas;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const size = canvas.width;
  const cx = size / 2;
  const cy = size / 2;
  const outerRadius = size / 2 - 14;
  const count = WHEEL_SECTORS.length;
  const arc = (Math.PI * 2) / count;

  ctx.clearRect(0, 0, size, size);

  // Outer warm orange-gold bezel
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerRadius + 10, 0, Math.PI * 2);
  const rimGrad = ctx.createLinearGradient(0, 0, size, size);
  rimGrad.addColorStop(0, '#FDBA74');
  rimGrad.addColorStop(0.5, '#F97316');
  rimGrad.addColorStop(1, '#15803D');
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.restore();

  // Draw sectors
  for (let i = 0; i < count; i += 1) {
    const startAngle = wheelAngle + i * arc;
    const endAngle = startAngle + arc;
    const sector = WHEEL_SECTORS[i];

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, outerRadius, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = sector.color;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.stroke();

    ctx.translate(cx, cy);
    ctx.rotate(startAngle + arc / 2);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = sector.textColor;
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText(sector.label, outerRadius - 26, 0);
    ctx.restore();
  }

  // Rim pegs
  const pegCount = count * 2;
  const pegArc = (Math.PI * 2) / pegCount;
  for (let i = 0; i < pegCount; i += 1) {
    const pegAngle = wheelAngle + i * pegArc;
    const px = cx + Math.cos(pegAngle) * (outerRadius + 4);
    const py = cy + Math.sin(pegAngle) * (outerRadius + 4);
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#FFF7ED' : '#FB923C';
    ctx.fill();
  }

  // Inner ring around hub
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fillStyle = '#0B261B';
  ctx.fill();
}

function spinWheel() {
  if (isSpinning) return;
  const state = getState();
  isSpinning = true;
  dom.btnSpin.disabled = true;
  dom.btnWheelHub.disabled = true;

  const startAngle = wheelAngle;
  const extraSpins = 4 + Math.random() * 2;
  const randomOffset = Math.random() * Math.PI * 2;
  const totalDelta = extraSpins * Math.PI * 2 + randomOffset;
  const duration = 1250;
  const startTime = performance.now();
  let lastSector = getSectorIndexFromAngle(wheelAngle);

  function frame(now) {
    const elapsed = now - startTime;
    const t = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - t, 4);
    wheelAngle = startAngle + totalDelta * eased;

    const currentSector = getSectorIndexFromAngle(wheelAngle);
    if (currentSector !== lastSector) {
      lastSector = currentSector;
      soundFx.tick();
      state.currentSectorIndex = currentSector;
      renderWheelReadout();
    }

    drawWheel();

    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      isSpinning = false;
      state.currentSectorIndex = getSectorIndexFromAngle(wheelAngle);
      dom.btnSpin.disabled = false;
      dom.btnWheelHub.disabled = false;
      renderWheelReadout();
    }
  }

  requestAnimationFrame(frame);
}

function renderWheelReadout() {
  const state = getState();
  const sector = WHEEL_SECTORS[state.currentSectorIndex];
  if (sector.multiplier) {
    dom.wheelSectorReadout.textContent = 'Сектор: ×2';
    dom.questionStake.textContent = 'Ставка: ×2 к очкам';
  } else {
    dom.wheelSectorReadout.textContent = `Сектор: ${sector.label}`;
    dom.questionStake.textContent = `Ставка: +${formatPoints(sector.points)}`;
  }
}

function checkIfAllLettersRevealed(state, secretWord) {
  for (const ch of secretWord) {
    if (!state.revealedLetters.has(ch)) {
      return false;
    }
  }
  return true;
}

function handleVictory() {
  const state = getState();
  const part = getPart();
  state.wordSolved = true;
  for (const ch of part.secretWord) {
    state.revealedLetters.add(ch);
  }
  dom.solveForm.classList.add('hidden');
  dom.solveFeedback.classList.add('hidden');
  soundFx.victory();
}

function toggleOptionTranslation(optionKey) {
  const state = getState();
  if (state.revealedOptionTranslations.has(optionKey)) {
    state.revealedOptionTranslations.delete(optionKey);
  } else {
    state.revealedOptionTranslations.add(optionKey);
  }
  renderQuestionCard();
}

function handleOptionClick(optionKey) {
  const state = getState();
  const part = getPart();

  // After answering, clicking an option card toggles its Armenian translation
  if (state.phase !== 'ANSWERING') {
    toggleOptionTranslation(optionKey);
    return;
  }

  const question = part.questions[state.currentQuestionIndex];
  const isCorrect = optionKey === question.correct;
  state.selectedOption = optionKey;
  state.lastLetterMessage = null;
  state.lastLetterFound = null;

  if (isCorrect) {
    soundFx.correct();
    state.correctCount += 1;
    state.questionResults[state.currentQuestionIndex] = 'correct';

    const sector = WHEEL_SECTORS[state.currentSectorIndex];
    if (sector.multiplier) {
      state.score = state.score > 0 ? state.score * 2 : 500;
    } else {
      state.score += sector.points;
    }

    if (state.wordSolved) {
      state.phase = 'READY_NEXT';
    } else {
      state.phase = 'PICKING_LETTER';
    }
  } else {
    soundFx.wrong();
    state.wrongCount += 1;
    state.questionResults[state.currentQuestionIndex] = 'wrong';
    state.phase = 'READY_NEXT';
  }

  renderAll();
}

function handleLetterPick(letter) {
  const state = getState();
  const part = getPart();
  if (state.phase !== 'PICKING_LETTER') return;
  if (state.usedLetters.has(letter)) return;

  state.usedLetters.add(letter);
  const word = part.secretWord;
  let occurrences = 0;
  for (const ch of word) {
    if (ch === letter) occurrences += 1;
  }

  if (occurrences > 0) {
    state.revealedLetters.add(letter);
    state.lastRevealedLetter = letter;
    state.score += occurrences * 100;
    state.lastLetterFound = true;
    state.lastLetterMessage = `✓ Буква «${letter}» есть в слове! Открыто: ${occurrences} (+${occurrences * 100} очков)`;
    soundFx.letterHit();

    if (checkIfAllLettersRevealed(state, word)) {
      handleVictory();
    }
  } else {
    state.lastRevealedLetter = null;
    state.lastLetterFound = false;
    state.lastLetterMessage = `✗ Буквы «${letter}» нет в слове — игра продолжается!`;
    soundFx.letterMiss();
  }

  state.phase = 'READY_NEXT';
  renderAll();
}

function goToNextQuestion() {
  const state = getState();
  const part = getPart();

  if (state.currentQuestionIndex + 1 < part.questions.length) {
    state.currentQuestionIndex += 1;
    state.phase = 'ANSWERING';
    state.selectedOption = null;
    state.translationVisible = false;
    state.revealedDialogueLines = new Set();
    state.revealedOptionTranslations = new Set();
    state.lastRevealedLetter = null;
    state.lastLetterMessage = null;
    state.lastLetterFound = null;
  } else {
    state.phase = 'QUESTIONS_DONE';
    state.lastRevealedLetter = null;
  }
  renderAll();
}

function loopQuestionsKeepLetters() {
  const state = getState();
  const part = getPart();
  state.currentQuestionIndex = 0;
  state.phase = 'ANSWERING';
  state.selectedOption = null;
  state.translationVisible = false;
  state.revealedDialogueLines = new Set();
  state.revealedOptionTranslations = new Set();
  state.lastRevealedLetter = null;
  state.lastLetterMessage = null;
  state.lastLetterFound = null;
  state.questionResults = new Array(part.questions.length).fill(null);
  renderAll();
}

function handleSolveSubmit(event) {
  event.preventDefault();
  const state = getState();
  const part = getPart();
  if (state.wordSolved) return;

  const guess = normalizeWord(dom.solveInput.value);
  if (!guess) return;

  if (guess === normalizeWord(part.secretWord)) {
    state.score += 500;
    handleVictory();
    dom.solveInput.value = '';
    if (state.phase === 'PICKING_LETTER') {
      state.phase = 'READY_NEXT';
    }
    renderAll();
  } else {
    soundFx.wrong();
    dom.solveFeedback.textContent = `✗ «${dom.solveInput.value.trim()}» — не то слово, продолжаем игру!`;
    dom.solveFeedback.className = 'mt-2 text-sm font-medium text-rose-300';
    dom.solveFeedback.classList.remove('hidden');
    dom.solveInput.select();
  }
}

function switchPart(partIndex) {
  if (partIndex === activePartIndex) return;
  activePartIndex = partIndex;
  dom.solveForm.classList.add('hidden');
  dom.solveFeedback.classList.add('hidden');
  renderAll();
}

function resetCurrentPart() {
  partStates[activePartIndex] = createInitialPartState(activePartIndex);
  dom.solveForm.classList.add('hidden');
  dom.solveFeedback.classList.add('hidden');
  dom.solveInput.value = '';
  renderAll();
}

// Render functions
function renderTabs() {
  [dom.tabPart1, dom.tabPart2, dom.tabPart3].forEach((btn, idx) => {
    const isActive = idx === activePartIndex;
    btn.className = `part-tab px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      isActive
        ? 'bg-orange-500 text-white shadow-sm'
        : 'text-emerald-100/80 hover:text-white hover:bg-emerald-900/60'
    }`;
  });
}

function renderWordBoard() {
  const part = getPart();
  const state = getState();

  dom.partTitle.textContent = `${part.titleEs} — ${part.titleHy}`;
  dom.partInstructionEs.textContent = part.instructionEs;
  dom.partInstructionHy.textContent = part.instructionHy;
  dom.partInstructionHy.classList.toggle('hidden', !state.instructionTranslationVisible);

  dom.hudScore.textContent = formatPoints(state.score);
  const displayQ = Math.min(state.currentQuestionIndex + 1, part.questions.length);
  dom.hudProgress.textContent = `Вопрос ${displayQ} / ${part.questions.length}`;

  dom.wordBoard.innerHTML = '';
  const letters = part.secretWord.split('');
  letters.forEach((ch, idx) => {
    const isRevealed = state.revealedLetters.has(ch) || state.wordSolved;
    const isJustRevealed = state.lastRevealedLetter === ch;

    const tile = document.createElement('div');
    tile.setAttribute('role', 'listitem');
    tile.setAttribute('aria-label', isRevealed ? `Буква ${idx + 1}: ${ch}` : `Буква ${idx + 1}: закрыта`);
    tile.className = `word-tile${isRevealed ? ' is-revealed' : ''}${isJustRevealed ? ' is-just-revealed' : ''}`;

    const inner = document.createElement('div');
    inner.className = 'word-tile-inner';

    const front = document.createElement('div');
    front.className = 'word-tile-front';

    const back = document.createElement('div');
    back.className = 'word-tile-back';
    back.textContent = ch;

    inner.appendChild(front);
    inner.appendChild(back);
    tile.appendChild(inner);
    dom.wordBoard.appendChild(tile);
  });

  if (state.wordSolved) {
    dom.phaseStatus.textContent = `✓ Главное слово открыто: ${part.secretWord}`;
    dom.phaseStatus.className = 'text-sm font-semibold text-emerald-300 text-center sm:text-left';
    dom.btnToggleSolve.classList.add('hidden');
  } else {
    dom.btnToggleSolve.classList.remove('hidden');
    if (state.phase === 'PICKING_LETTER') {
      dom.phaseStatus.textContent = '★ Верно! Выберите 1 букву из списка ниже для главного слова.';
      dom.phaseStatus.className = 'text-sm font-semibold text-orange-300 text-center sm:text-left';
    } else if (state.phase === 'READY_NEXT') {
      dom.phaseStatus.textContent = 'Переходите к следующему вопросу или попробуйте назвать слово целиком.';
      dom.phaseStatus.className = 'text-sm font-medium text-emerald-100/85 text-center sm:text-left';
    } else if (state.phase === 'QUESTIONS_DONE') {
      dom.phaseStatus.textContent = `Все ${part.questions.length} вопросов пройдены. Назовите слово целиком или начните новый круг вопросов.`;
      dom.phaseStatus.className = 'text-sm font-medium text-orange-200 text-center sm:text-left';
    } else {
      dom.phaseStatus.textContent = 'Ответьте на вопрос правильно, чтобы выбрать 1 букву для главного слова.';
      dom.phaseStatus.className = 'text-sm font-medium text-emerald-100/85 text-center sm:text-left';
    }
  }
}

function renderBanners() {
  const state = getState();
  const part = getPart();

  if (state.wordSolved) {
    dom.victoryBanner.classList.remove('hidden');
    dom.victoryTitle.textContent = `Вы угадали слово «${part.secretWord}»!`;
    dom.victoryStats.textContent = `Счёт: ${formatPoints(state.score)} · Верных ответов: ${state.correctCount} · Ошибок: ${state.wrongCount}`;

    const hasMoreQuestions = state.phase !== 'QUESTIONS_DONE' && state.currentQuestionIndex < part.questions.length - 1;
    dom.btnVictoryContinue.classList.toggle('hidden', !hasMoreQuestions);
    if (activePartIndex === 0) {
      dom.btnVictoryNextPart.textContent = 'Перейти ко 2-й части →';
    } else if (activePartIndex === 1) {
      dom.btnVictoryNextPart.textContent = 'Перейти к 3-й части →';
    } else {
      dom.btnVictoryNextPart.textContent = 'Вернуться к 1-й части';
    }
    dom.btnVictoryNextPart.classList.remove('hidden');
  } else {
    dom.victoryBanner.classList.add('hidden');
  }

  const showDoneBanner = state.phase === 'QUESTIONS_DONE' && !state.wordSolved;
  dom.questionsDoneBanner.classList.toggle('hidden', !showDoneBanner);
  if (dom.questionsDoneTitle) {
    dom.questionsDoneTitle.textContent = `Все ${part.questions.length} вопросов пройдены, а слово ещё не полностью открыто`;
  }
}

function appendSentenceWithBlanks(container, text, question, state) {
  const segments = text.split('______');
  segments.forEach((segment, index) => {
    container.appendChild(document.createTextNode(segment));
    if (index < segments.length - 1) {
      const blank = document.createElement('span');
      blank.className = 'blank-slot';

      if (state.selectedOption) {
        const chosenObj = question.options.find((o) => o.key === state.selectedOption);
        const correctObj = question.options.find((o) => o.key === question.correct);
        if (state.selectedOption === question.correct && chosenObj) {
          blank.textContent = chosenObj.text;
          blank.classList.add('is-filled-correct');
        } else if (correctObj) {
          blank.textContent = correctObj.text;
          blank.classList.add('is-filled-wrong');
        }
      } else {
        blank.textContent = '______';
      }

      container.appendChild(blank);
    }
  });
}

function toggleDialogueLine(lineIndex) {
  const state = getState();
  if (state.revealedDialogueLines.has(lineIndex)) {
    state.revealedDialogueLines.delete(lineIndex);
  } else {
    state.revealedDialogueLines.add(lineIndex);
  }
  const question = getPart().questions[state.currentQuestionIndex];
  if (question.dialogue) {
    state.translationVisible = state.revealedDialogueLines.size === question.dialogue.length;
  }
  renderQuestionCard();
}

function renderSpanishSentence(question, state) {
  dom.questionSpanish.innerHTML = '';

  // Dialogue format (Part 3): each Spanish line can be clicked separately to open its Armenian translation
  if (Array.isArray(question.dialogue)) {
    if (question.topic) {
      const topicEl = document.createElement('div');
      topicEl.className = 'text-xs font-semibold text-orange-300/90 mb-2.5 tracking-wide';
      topicEl.textContent = `${question.id}. ${question.topic}`;
      dom.questionSpanish.appendChild(topicEl);
    }

    const linesWrap = document.createElement('div');
    linesWrap.className = 'flex flex-col gap-3';

    question.dialogue.forEach((line, idx) => {
      const isLineOpen = state.translationVisible || state.revealedDialogueLines.has(idx);

      const lineBox = document.createElement('div');
      lineBox.className =
        'rounded-lg bg-emerald-950/45 hover:bg-emerald-950/75 border border-emerald-200/15 hover:border-orange-300/45 px-3.5 py-2.5 transition-colors cursor-pointer';
      lineBox.title = 'Нажмите на реплику, чтобы открыть перевод на армянский';
      lineBox.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleDialogueLine(idx);
      });

      const esRow = document.createElement('div');
      esRow.className = 'flex items-start justify-between gap-3';

      const esText = document.createElement('div');
      esText.className = 'text-base sm:text-lg font-semibold text-white leading-relaxed';

      const speakerSpan = document.createElement('span');
      speakerSpan.className = 'text-orange-300 font-bold mr-1.5';
      speakerSpan.textContent = `${line.speaker}:`;
      esText.appendChild(speakerSpan);

      appendSentenceWithBlanks(esText, line.es, question, state);

      const lineCue = document.createElement('span');
      lineCue.className =
        'shrink-0 text-xs font-medium text-orange-300/90 underline decoration-dotted underline-offset-4 pt-1';
      lineCue.textContent = isLineOpen ? 'Скрыть' : 'Հայ.';

      esRow.appendChild(esText);
      esRow.appendChild(lineCue);
      lineBox.appendChild(esRow);

      if (isLineOpen) {
        const hyEl = document.createElement('p');
        hyEl.className =
          'font-armenian text-sm sm:text-base text-orange-100 mt-2 pt-2 border-t border-white/15 leading-relaxed';
        hyEl.textContent = line.hy;
        lineBox.appendChild(hyEl);
      }

      linesWrap.appendChild(lineBox);
    });

    dom.questionSpanish.appendChild(linesWrap);
    return;
  }

  // Standard single/multi-line sentence format (Parts 1 & 2)
  appendSentenceWithBlanks(dom.questionSpanish, question.es, question, state);
}

function renderQuestionCard() {
  const part = getPart();
  const state = getState();
  const question = part.questions[state.currentQuestionIndex];

  dom.questionNumber.textContent = `Вопрос ${question.id} из ${part.questions.length}`;

  if (question.section) {
    dom.questionSectionSep.classList.remove('hidden');
    dom.questionSection.classList.remove('hidden');
    dom.questionSection.textContent = question.section;
  } else {
    dom.questionSectionSep.classList.add('hidden');
    dom.questionSection.classList.add('hidden');
  }

  renderSpanishSentence(question, state);

  // Armenian translation toggle on click
  if (Array.isArray(question.dialogue)) {
    dom.translationPanel.classList.add('hidden');
    const allLinesOpen =
      state.translationVisible || state.revealedDialogueLines.size === question.dialogue.length;
    dom.spanishCard.setAttribute('aria-expanded', allLinesOpen ? 'true' : 'false');
    dom.translateCue.textContent = allLinesOpen ? 'Скрыть всё' : 'Весь диалог · Հայ.';
  } else {
    dom.questionArmenian.textContent = question.hy;
    dom.translationPanel.classList.toggle('hidden', !state.translationVisible);
    dom.spanishCard.setAttribute('aria-expanded', state.translationVisible ? 'true' : 'false');
    dom.translateCue.textContent = state.translationVisible ? 'Скрыть перевод' : 'Перевод · Հայ.';
  }

  // Render 4 options — each has its own click-to-reveal Armenian translation
  dom.optionsGrid.innerHTML = '';
  const isAnswered = state.phase !== 'ANSWERING';

  question.options.forEach((opt) => {
    const isOptTranslated = state.revealedOptionTranslations.has(opt.key);

    const card = document.createElement('div');
    card.setAttribute('role', 'button');
    card.tabIndex = 0;

    let styleClasses =
      'bg-[#153e2c] border-emerald-300/20 text-slate-100 hover:bg-[#1c4f38] hover:border-orange-400/70 cursor-pointer';

    if (isAnswered) {
      if (opt.key === question.correct) {
        styleClasses =
          'bg-emerald-500/25 border-emerald-400 text-emerald-50 hover:bg-emerald-500/30 cursor-pointer';
      } else if (opt.key === state.selectedOption && opt.key !== question.correct) {
        styleClasses =
          'bg-rose-500/25 border-rose-400 text-rose-100 hover:bg-rose-500/30 cursor-pointer';
      } else {
        styleClasses =
          'bg-[#113123] border-emerald-300/15 text-emerald-100/75 hover:border-orange-300/40 cursor-pointer';
      }
    }

    card.className = `min-h-[58px] px-4 py-3 rounded-xl border text-left transition-colors flex flex-col justify-center gap-2 focus-visible:outline-2 focus-visible:outline-orange-400 ${styleClasses}`;

    const topRow = document.createElement('div');
    topRow.className = 'flex items-center justify-between gap-2 w-full';

    const leftWrap = document.createElement('span');
    leftWrap.className = 'flex items-center gap-2.5 min-w-0';

    const keyLabel = document.createElement('span');
    keyLabel.className = 'font-mono text-sm font-semibold text-orange-300 shrink-0';
    keyLabel.textContent = `${opt.key})`;

    const optText = document.createElement('span');
    optText.className = 'text-base font-medium truncate';
    optText.textContent = opt.text;

    leftWrap.appendChild(keyLabel);
    leftWrap.appendChild(optText);

    const rightControls = document.createElement('div');
    rightControls.className = 'flex items-center gap-2 shrink-0';

    // Dedicated button on every option to reveal/hide its Armenian translation without selecting the answer
    const trBtn = document.createElement('button');
    trBtn.type = 'button';
    trBtn.textContent = isOptTranslated ? 'Скрыть' : 'Հայ.';
    trBtn.title = isOptTranslated
      ? 'Скрыть перевод варианта'
      : 'Показать перевод этого варианта на армянский';
    trBtn.setAttribute('aria-expanded', isOptTranslated ? 'true' : 'false');
    trBtn.className =
      'px-2 py-1 rounded-md text-xs font-medium text-orange-200 hover:text-white bg-orange-500/15 hover:bg-orange-500/35 border border-orange-300/30 transition-colors cursor-pointer whitespace-nowrap';
    trBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleOptionTranslation(opt.key);
    });
    rightControls.appendChild(trBtn);

    if (isAnswered) {
      if (opt.key === question.correct) {
        const mark = document.createElement('span');
        mark.className = 'text-emerald-300 font-bold text-sm shrink-0';
        mark.textContent = '✓';
        rightControls.appendChild(mark);
      } else if (opt.key === state.selectedOption) {
        const mark = document.createElement('span');
        mark.className = 'text-rose-300 font-bold text-sm shrink-0';
        mark.textContent = '✗';
        rightControls.appendChild(mark);
      }
    }

    topRow.appendChild(leftWrap);
    topRow.appendChild(rightControls);
    card.appendChild(topRow);

    // Revealed Armenian translation for this option
    if (isOptTranslated && opt.hy) {
      const hyRow = document.createElement('div');
      hyRow.className =
        'font-armenian text-sm text-orange-200 pt-2 border-t border-white/15 leading-snug';
      hyRow.textContent = opt.hy;
      card.appendChild(hyRow);
    }

    card.addEventListener('click', () => handleOptionClick(opt.key));
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleOptionClick(opt.key);
      }
    });
    dom.optionsGrid.appendChild(card);
  });

  // Feedback bar & Next button
  if (state.phase === 'ANSWERING') {
    dom.answerFeedbackBar.classList.add('hidden');
  } else {
    dom.answerFeedbackBar.classList.remove('hidden');
    const correctObj = question.options.find((o) => o.key === question.correct);
    const wasCorrect = state.selectedOption === question.correct;

    if (wasCorrect) {
      if (state.phase === 'PICKING_LETTER') {
        dom.answerFeedbackText.textContent = `✓ Верно! (${question.tense}) — Теперь выберите 1 букву из списка ниже.`;
        dom.answerFeedbackText.className = 'text-sm sm:text-base font-semibold text-emerald-300';
      } else {
        dom.answerFeedbackText.textContent = `✓ Верно! (${question.tense})`;
        dom.answerFeedbackText.className = 'text-sm sm:text-base font-semibold text-emerald-300';
      }
    } else {
      dom.answerFeedbackText.textContent = `✗ Неверно · Правильно: ${correctObj.key}) ${correctObj.text} (${question.tense}). Игра продолжается!`;
      dom.answerFeedbackText.className = 'text-sm sm:text-base font-semibold text-rose-300';
    }

    const canAdvance = state.phase === 'READY_NEXT';
    dom.btnNextQuestion.classList.toggle('hidden', !canAdvance);
    if (canAdvance) {
      const isLast = state.currentQuestionIndex + 1 >= part.questions.length;
      dom.btnNextQuestion.textContent = isLast ? 'Завершить круг →' : 'Следующий вопрос →';
    }
  }
}

function renderAlphabet() {
  const state = getState();
  const part = getPart();
  const canPick = state.phase === 'PICKING_LETTER' && !state.wordSolved;

  dom.alphabetSection.classList.toggle('alphabet-active', canPick);

  if (state.wordSolved) {
    dom.alphabetHint.textContent = 'Слово полностью открыто';
    dom.alphabetHint.className = 'text-xs sm:text-sm font-medium text-emerald-300';
  } else if (canPick) {
    dom.alphabetHint.textContent = 'Выберите 1 букву для главного слова';
    dom.alphabetHint.className = 'text-xs sm:text-sm font-semibold text-orange-300';
  } else {
    dom.alphabetHint.textContent = 'Ответьте верно на вопрос, чтобы выбрать 1 букву';
    dom.alphabetHint.className = 'text-xs sm:text-sm text-emerald-200/75';
  }

  dom.alphabetGrid.innerHTML = '';
  SPANISH_ALPHABET.forEach((letter) => {
    const isUsed = state.usedLetters.has(letter);
    const isHit = state.revealedLetters.has(letter) && part.secretWord.includes(letter);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = letter;
    btn.disabled = !canPick || isUsed;

    let cls = 'h-11 rounded-lg font-display font-bold text-base transition-colors border ';
    if (isHit) {
      cls += 'bg-emerald-500/30 border-emerald-400 text-emerald-100 cursor-default';
    } else if (isUsed) {
      cls += 'bg-emerald-950/60 border-white/10 text-emerald-200/40 line-through opacity-55 cursor-default';
    } else if (canPick) {
      cls +=
        'bg-[#194c36] border-orange-400/70 text-white hover:bg-orange-500 hover:text-white hover:border-orange-300 cursor-pointer';
    } else {
      cls += 'bg-[#0b251a] border-emerald-300/15 text-emerald-200/60 opacity-65 cursor-not-allowed';
    }

    btn.className = cls;
    btn.addEventListener('click', () => handleLetterPick(normalizeLetter(letter)));
    dom.alphabetGrid.appendChild(btn);
  });

  if (state.lastLetterMessage) {
    dom.letterResultMsg.textContent = state.lastLetterMessage;
    dom.letterResultMsg.className = `mt-4 text-sm font-semibold ${
      state.lastLetterFound ? 'text-emerald-300' : 'text-rose-300'
    }`;
    dom.letterResultMsg.classList.remove('hidden');
  } else {
    dom.letterResultMsg.classList.add('hidden');
  }
}

function renderProgressMap() {
  const state = getState();
  const part = getPart();

  dom.statCorrect.textContent = `Верно: ${state.correctCount}`;
  dom.statWrong.textContent = `Ошибок: ${state.wrongCount}`;

  dom.questionMap.className =
    part.questions.length === 24
      ? 'grid grid-cols-8 sm:grid-cols-12 gap-1.5 font-mono tabular-nums'
      : 'grid grid-cols-10 gap-1.5 font-mono tabular-nums';

  dom.questionMap.innerHTML = '';
  part.questions.forEach((q, idx) => {
    const status = state.questionResults[idx];
    const isCurrent = idx === state.currentQuestionIndex && state.phase !== 'QUESTIONS_DONE';

    const cell = document.createElement('div');
    cell.textContent = String(q.id);
    cell.title = `Вопрос ${q.id}`;

    let cls =
      'h-8 rounded-md flex items-center justify-center text-xs font-semibold border transition-colors ';
    if (isCurrent) {
      cls += 'bg-orange-500 border-orange-300 text-white';
    } else if (status === 'correct') {
      cls += 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200';
    } else if (status === 'wrong') {
      cls += 'bg-rose-500/25 border-rose-400/60 text-rose-200';
    } else {
      cls += 'bg-emerald-950/60 border-emerald-300/15 text-emerald-200/65';
    }

    cell.className = cls;
    dom.questionMap.appendChild(cell);
  });
}

function renderAll() {
  renderTabs();
  renderWordBoard();
  renderBanners();
  renderQuestionCard();
  renderAlphabet();
  renderWheelReadout();
  renderProgressMap();
  drawWheel();
}

// Event listeners
dom.tabPart1.addEventListener('click', () => switchPart(0));
dom.tabPart2.addEventListener('click', () => switchPart(1));
dom.tabPart3.addEventListener('click', () => switchPart(2));

dom.btnSound.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  dom.btnSound.textContent = soundEnabled ? 'Звук: Вкл' : 'Звук: Выкл';
});

dom.btnReset.addEventListener('click', resetCurrentPart);

dom.btnPartSubtitle.addEventListener('click', () => {
  const state = getState();
  state.instructionTranslationVisible = !state.instructionTranslationVisible;
  renderWordBoard();
});

// Click on Spanish phrase -> toggle Armenian translation (or toggle all lines in dialogue mode)
function toggleTranslation() {
  const state = getState();
  const question = getPart().questions[state.currentQuestionIndex];
  if (Array.isArray(question.dialogue)) {
    const allOpen =
      state.translationVisible || state.revealedDialogueLines.size === question.dialogue.length;
    if (allOpen) {
      state.translationVisible = false;
      state.revealedDialogueLines = new Set();
    } else {
      state.translationVisible = true;
      state.revealedDialogueLines = new Set(question.dialogue.map((_, idx) => idx));
    }
  } else {
    state.translationVisible = !state.translationVisible;
  }
  renderQuestionCard();
}

dom.spanishCard.addEventListener('click', toggleTranslation);
dom.spanishCard.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    toggleTranslation();
  }
});

dom.btnNextQuestion.addEventListener('click', goToNextQuestion);
dom.btnSpin.addEventListener('click', spinWheel);
dom.btnWheelHub.addEventListener('click', spinWheel);

dom.btnToggleSolve.addEventListener('click', () => {
  const willShow = dom.solveForm.classList.contains('hidden');
  dom.solveForm.classList.toggle('hidden', !willShow);
  dom.solveFeedback.classList.add('hidden');
  if (willShow) {
    dom.solveInput.focus();
  }
});

dom.btnCancelSolve.addEventListener('click', () => {
  dom.solveForm.classList.add('hidden');
  dom.solveFeedback.classList.add('hidden');
  dom.solveInput.value = '';
});

dom.solveForm.addEventListener('submit', handleSolveSubmit);

dom.btnVictoryContinue.addEventListener('click', () => {
  const state = getState();
  if (state.phase === 'READY_NEXT') {
    goToNextQuestion();
  }
  dom.spanishCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

dom.btnVictoryNextPart.addEventListener('click', () => {
  switchPart((activePartIndex + 1) % GAME_PARTS.length);
});

dom.btnVictoryReplay.addEventListener('click', resetCurrentPart);
dom.btnLoopQuestions.addEventListener('click', loopQuestionsKeepLetters);

// Initialize first render
renderAll();
