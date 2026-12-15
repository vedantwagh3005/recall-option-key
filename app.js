import {
  formatAnswerKey,
  conflictingAnswerNumbers,
  mergeAnswerCandidates,
  missingQuestionNumbers,
  parseAnswerKey,
  parseOcrAnswerKey,
  uncertainAnswerNumbers,
} from "./ocr-utils.mjs";

const STORAGE_KEY = "recall.option-key.quizzes.v1";
const root = document.querySelector("#app");

const state = {
  quizzes: loadQuizzes(),
  screen: "library",
  draft: { subject: "", topic: "", book: "", exerciseName: "", text: "", questions: [], filename: "", uncertainAnswerNumbers: [] },
  editingQuizId: null,
  editReturnToPlay: false,
  toast: "",
  toastTimer: null,
  postSaveQuizId: null,
};

function loadQuizzes() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];
    const nextExerciseNumbers = new Map();
    return stored.map((quiz) => {
      const subject = typeof quiz.subject === "string" && quiz.subject.trim()
        ? quiz.subject.trim()
        : "Unsorted";
      const topic = typeof quiz.topic === "string" ? quiz.topic.trim() : "";
      const book = typeof quiz.book === "string" ? quiz.book.trim() : "";
      const scope = folderScopeKey(subject, topic, book);
      const previousNumber = nextExerciseNumbers.get(scope) || 0;
      const exerciseName = typeof quiz.exerciseName === "string" && quiz.exerciseName.trim()
        ? quiz.exerciseName.trim()
        : `Exercise ${previousNumber + 1}`;
      const numberedExercise = /^Exercise\s+(\d+)$/i.exec(exerciseName);
      nextExerciseNumbers.set(scope, numberedExercise
        ? Math.max(previousNumber, Number(numberedExercise[1]))
        : previousNumber + 1);
      return { ...quiz, subject, topic, book, exerciseName };
    });
  } catch {
    return [];
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.quizzes));
    return true;
  } catch {
    showToast("Couldn't save. Your browser storage may be full.");
    return false;
  }
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function icon(name, size = 20) {
  const paths = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    upload: '<path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M20 16.5v2A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-2"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    spark: '<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 14 1 2.5 2 1-2 1-1 2.5-1-2.5-2-1 2-1 1-2.5Z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h7"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/>',
    edit: '<path d="m16 4 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ""}</svg>`;
}

function showToast(message) {
  state.toast = message;
  clearTimeout(state.toastTimer);
  render();
  state.toastTimer = setTimeout(() => {
    state.toast = "";
    render();
  }, 3000);
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(timestamp));
}

function folderPathForQuiz(quiz) {
  return [quiz.subject, quiz.topic, quiz.book, quiz.exerciseName || "Exercise"].filter(Boolean).join(" / ");
}

function progressFor(quiz) {
  return quiz.answers.filter((answer) => answer !== null).length;
}

function subjectNames() {
  return [...new Set(state.quizzes.map((quiz) => quiz.subject).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
}

function folderScopeKey(subject, topic = "", book = "") {
  return JSON.stringify([subject, topic, book].map((value) => value.trim().toLocaleLowerCase()));
}

function folderNamesForPath(field, subject, topic = "", book = "") {
  return [...new Set(state.quizzes
    .filter((quiz) => quiz.subject === subject
      && (field === "topic" || quiz.topic === topic)
      && (field !== "book" || quiz.topic === topic)
      && (field !== "exerciseName" || (quiz.topic === topic && quiz.book === book)))
    .map((quiz) => quiz[field])
    .filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function nextExerciseName(subject, topic = "", book = "") {
  const scope = folderScopeKey(subject, topic, book);
  const highestNumber = state.quizzes.reduce((highest, quiz) => {
    if (folderScopeKey(quiz.subject, quiz.topic || "", quiz.book || "") !== scope) return highest;
    const match = /^Exercise\s+(\d+)$/i.exec(quiz.exerciseName || "");
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `Exercise ${highestNumber + 1}`;
}

function render() {
  root.innerHTML = `${state.screen === "library" ? libraryView()
    : state.screen === "create" ? createView()
    : state.screen === "review" ? reviewView()
    : state.screen === "play" ? playView()
    : resultView()}${state.toast ? `<div class="toast" role="status">${escapeHtml(state.toast)}</div>` : ""}`;
  bindEvents();
}

function libraryView() {
  const quizzes = [...state.quizzes].sort((a, b) => b.updatedAt - a.updatedAt);
  const totalQuestions = quizzes.reduce((sum, quiz) => sum + quiz.questions.length, 0);
  const bySubject = new Map();
  for (const quiz of quizzes) {
    if (!bySubject.has(quiz.subject)) bySubject.set(quiz.subject, []);
    bySubject.get(quiz.subject).push(quiz);
  }
  const subjectFolders = [...bySubject.entries()].map(([subject, subjectQuizzes]) => {
    const byTopic = new Map();
    for (const quiz of subjectQuizzes) {
      const topic = quiz.topic || "";
      if (!byTopic.has(topic)) byTopic.set(topic, []);
      byTopic.get(topic).push(quiz);
    }
    const topicFolders = [...byTopic.entries()].map(([topic, topicQuizzes]) => {
      const byBook = new Map();
      for (const quiz of topicQuizzes) {
        const book = quiz.book || "";
        if (!byBook.has(book)) byBook.set(book, []);
        byBook.get(book).push(quiz);
      }
      const bookFolders = [...byBook.entries()].map(([book, bookQuizzes]) => `
        <details class="book-folder" open>
          <summary><span>${book ? `Book: ${escapeHtml(book)}` : "No book"}</span><small>${bookQuizzes.length} exercise${bookQuizzes.length === 1 ? "" : "s"}</small></summary>
          <header class="book-folder-heading"><span>${bookQuizzes.length} saved exercise${bookQuizzes.length === 1 ? "" : "s"}</span>
            <button class="button button-secondary subject-add-button" data-action="new-quiz" data-subject="${escapeHtml(subject)}" data-topic="${escapeHtml(topic)}" data-book="${escapeHtml(book)}">${icon("plus", 15)} Add exercise</button>
          </header>
          <div class="quiz-grid">${bookQuizzes.map(quizCard).join("")}</div>
        </details>`).join("");
      return `<details class="topic-folder" open>
        <summary><span>${topic ? `Topic: ${escapeHtml(topic)}` : "No topic"}</span><small>${topicQuizzes.length} exercise${topicQuizzes.length === 1 ? "" : "s"}</small></summary>
        <div class="folder-children">${bookFolders}</div>
      </details>`;
    }).join("");
    return `
    <section class="subject-folder">
      <header class="subject-folder-heading">
        <div class="subject-folder-title"><span class="subject-icon">${icon("book", 19)}</span><div><h3>${escapeHtml(subject)}</h3><span>${subjectQuizzes.length} exercise${subjectQuizzes.length === 1 ? "" : "s"}</span></div></div>
        <button class="button button-secondary subject-add-button" data-action="new-quiz" data-subject="${escapeHtml(subject)}">${icon("plus", 15)} Add to subject</button>
      </header>
      <div class="folder-tree">${topicFolders}</div>
    </section>`;
  }).join("");
  return `<main class="shell">
    <header class="topbar"><a class="brand" href="#" data-action="home"><span class="brand-mark">r</span> recall · option key</a><span class="privacy-chip">${icon("lock", 14)} Saved on this device</span></header>
    <section class="hero">
      <div class="hero-copy"><span class="eyebrow">QUESTION NUMBER · OPTION KEY</span><h1>Know the key.<br><span>Know the answer.</span></h1><p>Turn a numbered A–D answer key into a quick, private practice quiz.</p>
        <button class="button button-primary hero-button" data-action="new-quiz">${icon("plus", 18)} Create a quiz</button>
      </div>
      <div class="hero-art" aria-hidden="true"><div class="art-orbit orbit-one"></div><div class="art-orbit orbit-two"></div><div class="art-card"><span class="art-card-label">QUICK REVIEW</span><span class="art-question">What will you<br>remember today?</span><span class="art-answer"><span class="art-check">${icon("check", 14)}</span> One good question at a time</span></div><span class="art-dot dot-one"></span><span class="art-dot dot-two"></span><span class="art-spark">${icon("spark", 25)}</span></div>
    </section>
    <section class="library-section">
      <div class="section-heading"><div><span class="eyebrow">YOUR COLLECTION</span><h2>Study library <span class="count-pill">${quizzes.length}</span></h2></div><button class="button button-secondary desktop-create" data-action="new-quiz">${icon("plus", 17)} New quiz</button></div>
      ${quizzes.length ? `<div class="subject-folder-list">${subjectFolders}</div>` : emptyLibrary()}
      <div class="library-footnote">${icon("lock", 14)} Your quizzes and progress stay in this browser. Nothing is synced.</div>
    </section>
    <footer class="footer"><span>${icon("book", 15)} ${totalQuestions} question${totalQuestions === 1 ? "" : "s"} ready when you are</span><span>Private by design</span></footer>
    ${state.postSaveQuizId ? postSaveDialog(findQuiz(state.postSaveQuizId)) : ""}
  </main>`;
}

function postSaveDialog(quiz) {
  if (!quiz) return "";
  return `<div class="post-save-backdrop" role="presentation">
    <section class="post-save-dialog" role="dialog" aria-modal="true" aria-labelledby="post-save-title">
      <span class="post-save-icon">${icon("check", 24)}</span>
      <span class="eyebrow">QUIZ SAVED</span>
      <h2 id="post-save-title">${escapeHtml(quiz.exerciseName || "Your quiz")} is ready</h2>
      <p>Would you like to add another question to this quiz?</p>
      <div class="post-save-actions">
        <button class="button button-primary" data-action="add-question" data-id="${quiz.id}">${icon("plus", 17)} Add another question</button>
        <button class="button button-secondary" data-action="close-post-save">View library</button>
      </div>
    </section>
  </div>`;
}

function quizCard(quiz) {
  const answered = progressFor(quiz);
  const percent = quiz.questions.length ? Math.round((answered / quiz.questions.length) * 100) : 0;
  const finished = answered === quiz.questions.length;
  const score = quiz.bestScore === null ? "" : `<span class="best-score">${icon("check", 13)} Best ${quiz.bestScore}/${quiz.questions.length}</span>`;
  return `<article class="quiz-card">
    <div class="card-top"><span class="subject-icon">${icon("book", 19)}</span><div class="card-actions"><button class="icon-button edit-quiz" title="Edit ${escapeHtml(folderPathForQuiz(quiz))}" aria-label="Edit ${escapeHtml(folderPathForQuiz(quiz))}" data-action="edit-quiz" data-id="${quiz.id}">${icon("edit", 17)}</button><button class="icon-button delete-quiz" title="Delete ${escapeHtml(folderPathForQuiz(quiz))}" aria-label="Delete ${escapeHtml(folderPathForQuiz(quiz))}" data-action="delete-quiz" data-id="${quiz.id}">${icon("trash", 17)}</button></div></div>
    <h3>${escapeHtml(quiz.exerciseName || "Exercise")}</h3><div class="card-meta"><span>${quiz.questions.length} questions</span><span class="meta-dot"></span><span>${formatDate(quiz.updatedAt)}</span></div>
    <div class="progress-label"><span>${finished ? "Completed" : answered ? "In progress" : "Not started"}</span><span>${percent}%</span></div><div class="progress-track"><span style="width:${percent}%"></span></div>
    <div class="card-bottom">${score}<button class="text-button" data-action="${finished ? "play-again" : "resume"}" data-id="${quiz.id}">${finished ? "Practice again" : answered ? "Continue" : "Start quiz"} ${icon("arrow", 15)}</button></div>
  </article>`;
}

function emptyLibrary() {
  return `<div class="empty-state"><div class="empty-illustration"><div class="empty-book">${icon("book", 29)}</div><span class="empty-star star-a">${icon("spark", 17)}</span><span class="empty-star star-b">${icon("check", 14)}</span></div><h3>Your next study session starts here.</h3><p>Create your first quiz from a photo or a few lines of text.</p><button class="button button-primary" data-action="new-quiz">${icon("plus", 17)} Make my first quiz</button></div>`;
}

function createView() {
  const subjects = subjectNames();
  const topics = folderNamesForPath("topic", state.draft.subject);
  const books = folderNamesForPath("book", state.draft.subject, state.draft.topic);
  const exercises = folderNamesForPath("exerciseName", state.draft.subject, state.draft.topic, state.draft.book);
  return `<main class="shell narrow-shell">
    <header class="topbar"><button class="back-link" data-action="home">${icon("back", 18)} Library</button><a class="brand" href="#" data-action="home"><span class="brand-mark">r</span> recall</a><span class="privacy-chip">${icon("lock", 14)} Private</span></header>
    <div class="step-indicator"><span class="step-active"></span><span></span><span></span></div>
    <section class="create-intro"><span class="eyebrow">NEW STUDY SET</span><h1>Make it yours.</h1><p>Organize each exercise under a subject, topic, and book. Then add an answer key for the exercise number.</p></section>
    <div class="form-card">
      <label class="field-label" for="subject-input">Subject folder</label><input id="subject-input" class="text-input" list="subject-options" maxlength="60" placeholder="e.g. Biology" value="${escapeHtml(state.draft.subject)}" /><datalist id="subject-options">${subjects.map((subject) => `<option value="${escapeHtml(subject)}"></option>`).join("")}</datalist>
      <p class="field-hint">Reuse a subject to keep its exercises together, or enter a new subject.</p>
      <label class="field-label exercise-label" for="topic-input">Topic / subfolder <span class="optional-label">Optional</span></label><input id="topic-input" class="text-input" list="topic-options" maxlength="60" placeholder="e.g. Algebra" value="${escapeHtml(state.draft.topic)}" /><datalist id="topic-options">${topics.map((topic) => `<option value="${escapeHtml(topic)}"></option>`).join("")}</datalist>
      <label class="field-label exercise-label" for="book-input">Book <span class="optional-label">Optional</span></label><input id="book-input" class="text-input" list="book-options" maxlength="80" placeholder="e.g. Biology, Grade 10" value="${escapeHtml(state.draft.book)}" /><datalist id="book-options">${books.map((book) => `<option value="${escapeHtml(book)}"></option>`).join("")}</datalist>
      <label class="field-label exercise-label" for="exercise-input">Exercise no. / name <span class="optional-label">Optional</span></label><input id="exercise-input" class="text-input" list="exercise-options" maxlength="60" placeholder="e.g. Exercise 1" value="${escapeHtml(state.draft.exerciseName)}" /><datalist id="exercise-options">${exercises.map((exercise) => `<option value="${escapeHtml(exercise)}"></option>`).join("")}</datalist>
      <p class="field-hint">Leave the exercise blank to number it automatically inside this subject, topic, and book.</p>
      <div class="input-divider"><span>ADD YOUR ANSWER KEY</span></div>
      <div class="source-tabs"><button class="source-tab active" data-action="source-text">${icon("file", 16)} Paste text</button><button class="source-tab" data-action="source-image">${icon("image", 16)} Upload a photo</button></div>
      <div class="source-panel" id="text-panel"><label class="field-label" for="answer-text">Recognized answers · one per line</label><textarea id="answer-text" class="answer-textarea" placeholder="1. (a)   2. (b)   3. (c)">${escapeHtml(state.draft.text)}</textarea><div class="textarea-hint"><span>Accepted format: 1. (a)  2. (b)  3. (c). Review OCR results before saving.</span><span class="char-count">${state.draft.text.length} chars</span></div></div>
      <div class="source-panel image-panel hidden" id="image-panel"><input class="visually-hidden" type="file" id="image-input" accept="image/*" /><button class="upload-zone" id="upload-zone" data-action="choose-image"><span class="upload-icon">${icon("upload", 21)}</span><strong>Choose a photo or scan</strong><span>JPG, PNG or WebP</span><span>Keep the page upright, well-lit, and in focus.</span><span class="file-picked" id="file-picked">${escapeHtml(state.draft.filename)}</span></button><div class="privacy-note">${icon("lock", 15)} <span>Local OCR keeps the photo on this device. Cloud Vision is optional and sends the selected photo to your Cloud Run service and Google for recognition.</span></div><label class="cloud-ocr-choice"><input type="checkbox" id="cloud-ocr-enabled" /><span>Use Google Cloud Vision for this photo</span></label><div class="cloud-ocr-settings hidden" id="cloud-ocr-settings"><label class="field-label" for="cloud-ocr-endpoint">Cloud Run service URL</label><input id="cloud-ocr-endpoint" class="text-input" type="url" inputmode="url" placeholder="https://your-service-xxxxx.run.app" autocomplete="url" /><label class="field-label" for="cloud-ocr-token">Private access token</label><input id="cloud-ocr-token" class="text-input" type="password" placeholder="Paste the token from Cloud Shell" autocomplete="off" /><p class="field-hint">The token is used for this scan only and is not saved by the app.</p></div><div class="ocr-status" id="ocr-status" aria-live="polite"></div></div>
      <div class="demo-note">${icon("spark", 16)} <span><strong>Focused answer-key mode.</strong> Local OCR and parsing extract question numbers with the correct option letter (A–D). Review the detected answers before saving. This copy tests the A–D labels; it does not include question text or AI-generated distractors.</span></div>
      <button class="button button-primary full-button" data-action="generate">${icon("spark", 17)} Build my quiz ${icon("arrow", 17)}</button>
    </div>
    <p class="privacy-caption">${icon("lock", 14)} Your answer key stays on your device. No account, no uploads, no sync.</p>
  </main>`;
}

function reviewView() {
  const qs = state.draft.questions;
  const isEditing = Boolean(state.editingQuizId);
  const manualAnswerCount = qs.filter((question) => !Number.isInteger(question.correctIndex)).length;
  const manualReviewNumbers = state.draft.manualReviewNumbers || [];
  const manualReviewSet = new Set(manualReviewNumbers);
  const isManualOnlyReview = !isEditing && manualReviewNumbers.length > 0;
  const recognizedAnswerCount = qs.length - manualReviewNumbers.length;
  const remainingManualAnswerCount = qs.filter((question) => manualReviewSet.has(question.number)
    && !Number.isInteger(question.correctIndex)).length;
  const reviewQuestions = qs
    .map((question, index) => ({ question, index }))
    .filter(({ question }) => !isManualOnlyReview || manualReviewSet.has(question.number));
  return `<main class="shell narrow-shell">
    <header class="topbar"><button class="back-link" data-action="${isEditing ? "cancel-edit" : "back-create"}">${icon("back", 18)} ${isEditing ? "Cancel editing" : "Edit source"}</button><a class="brand" href="#" data-action="home"><span class="brand-mark">r</span> recall</a><span class="privacy-chip">${icon("lock", 14)} Private</span></header>
    <div class="step-indicator"><span class="step-done"></span><span class="step-active"></span><span></span></div>
    <section class="create-intro review-intro"><span class="eyebrow">${isEditing ? "EDIT SAVED ANSWERS" : "REVIEW DETECTED ANSWERS"}</span><h1>${escapeHtml(state.draft.exerciseName || "Your quiz")}</h1><p>${isEditing
      ? `${escapeHtml(state.draft.subject)} · Change incorrect options below. Your saved selections stay; the previous best score resets when you save.`
      : isManualOnlyReview
        ? `${escapeHtml(state.draft.subject)} · ${recognizedAnswerCount} recognized answer${recognizedAnswerCount === 1 ? "" : "s"} will be kept. ${remainingManualAnswerCount ? `${remainingManualAnswerCount} question${remainingManualAnswerCount === 1 ? "" : "s"} shown below still need a manual answer.` : "Your manual answers are ready to save."}`
      : `${escapeHtml(state.draft.subject)} · ${qs.length} questions found.${manualAnswerCount ? ` ${manualAnswerCount} need a manual answer before saving.` : " Confirm the option letter for each question, then save your quiz."}`}</p></section>
    <div class="review-list">${reviewQuestions.map(({ question, index }) => `${reviewQuestion(question, index)}${isEditing
      ? `<button class="text-button question-insert-button" data-action="insert-question-after" data-index="${index}">${icon("plus", 15)} Add after question ${escapeHtml(question.number || index + 1)}</button>`
      : ""}`).join("")}</div>
    <div class="review-actions"><button class="button button-secondary" data-action="${isEditing ? "cancel-edit" : "back-create"}">${icon("back", 16)} ${isEditing ? "Cancel" : "Edit source"}</button>${isEditing ? `<button class="button button-secondary" data-action="add-question-review">${icon("plus", 16)} Add question</button>` : ""}<button class="button button-primary" data-action="save-quiz">${isEditing ? "Save changes" : "Save to library"} ${icon("arrow", 17)}</button></div>
    <p class="privacy-caption">${icon("spark", 14)} ${isEditing ? "Your quiz progress is kept. Review the saved answers after updating the key." : "OCR may misread a letter. Tap the correct option if you need to fix it."}</p>
  </main>`;
}

function reviewQuestion(q, index) {
  const number = q.number || index + 1;
  const needsManualAnswer = !Number.isInteger(q.correctIndex);
  return `<article class="review-card ${needsManualAnswer ? "manual-answer-needed" : ""}"><div class="review-card-head"><span class="question-number">QUESTION ${escapeHtml(number)}</span><button class="icon-button remove-question" data-action="remove-question" data-index="${index}" aria-label="Remove question">${icon("close", 17)}</button></div>
    <label class="sr-only" for="q-text-${index}">Question ${escapeHtml(number)}</label><textarea class="review-question-input" id="q-text-${index}" data-field="question" data-index="${index}">${escapeHtml(q.question)}</textarea>
    ${needsManualAnswer ? `<p class="manual-answer-note" role="status">${icon("spark", 14)} ${escapeHtml(q.manualReason || "Choose the correct option manually before saving.")}</p>` : ""}
    <div class="options-list">${q.options.map((option, oi) => `<label class="option-edit ${oi === q.correctIndex ? "correct-edit" : ""}"><input type="radio" name="correct-${index}" data-field="correct" data-index="${index}" data-option="${oi}" ${oi === q.correctIndex ? "checked" : ""} /><span class="option-letter">${option}</span><span class="option-choice-name">Option ${option}</span><span class="option-marker">${oi === q.correctIndex ? icon("check", 15) : ""}</span></label>`).join("")}</div>
    <div class="correct-hint">${Number.isInteger(q.correctIndex) ? `${icon("check", 14)} Correct option: ${q.options[q.correctIndex]}` : "Select the correct option above."}</div>
  </article>`;
}

function playView() {
  const quiz = findQuiz(state.activeQuizId);
  if (!quiz) return libraryView();
  const index = quiz.currentIndex;
  const q = quiz.questions[index];
  if (!q) return resultView();
  const selected = quiz.answers[index];
  const answered = selected !== null && selected !== undefined;
  const percent = Math.round(((index + (answered ? 1 : 0)) / quiz.questions.length) * 100);
  const options = q.options.map((option, oi) => {
    let cls = "";
    if (answered && oi === q.correctIndex) cls = "option-correct";
    else if (answered && oi === selected) cls = "option-wrong";
    return `<button class="play-option ${cls}" data-action="answer" data-option="${oi}" ${answered ? "disabled" : ""}><span class="option-letter">${escapeHtml(option)}</span><span>Option ${escapeHtml(option)}</span>${answered && oi === q.correctIndex ? `<span class="answer-state">${icon("check", 17)}</span>` : answered && oi === selected ? `<span class="answer-state">${icon("close", 17)}</span>` : ""}</button>`;
  }).join("");
  return `<main class="shell play-shell">
    <header class="topbar"><button class="back-link" data-action="library-from-play">${icon("back", 18)} Save & exit</button><div class="play-subject">${icon("book", 16)}<span>${escapeHtml(folderPathForQuiz(quiz))}</span></div><div class="play-actions"><button class="back-link" data-action="edit-quiz" data-id="${quiz.id}" aria-label="Edit quiz">${icon("edit", 16)}<span class="play-action-label">Edit quiz</span></button></div><span class="privacy-chip">${icon("lock", 14)} Saved</span></header>
    <div class="quiz-progress"><div class="quiz-progress-label"><span>QUESTION ${String(index + 1).padStart(2, "0")} <span class="of-label">/ ${String(quiz.questions.length).padStart(2, "0")}</span></span><span>${percent}%</span></div><div class="progress-track"><span style="width:${percent}%"></span></div></div>
    <section class="question-stage"><div class="question-kicker">${q.topic ? `<span class="topic-tag">${escapeHtml(q.topic)}</span>` : "TAKE YOUR TIME"}<span class="question-index">${index + 1} of ${quiz.questions.length}</span></div><h1>${escapeHtml(q.question)}</h1><p class="choose-hint">${answered ? "Here's how you did." : "Choose the best answer."}</p><div class="play-options">${options}</div><div class="question-navigation"><button class="button button-secondary" data-action="previous-question" ${index === 0 ? "disabled" : ""}>${icon("back", 16)} Back</button>${!answered ? `<button class="button button-secondary" data-action="skip-question">${index === quiz.questions.length - 1 ? "Skip to results" : "Skip"} ${icon("arrow", 15)}</button>` : ""}</div><button class="text-button add-question-play" data-action="add-question-while-playing" data-id="${quiz.id}">${icon("plus", 16)} Add question</button>
      ${answered ? `<div class="feedback ${selected === q.correctIndex ? "feedback-correct" : "feedback-wrong"}"><span class="feedback-icon">${icon(selected === q.correctIndex ? "check" : "close", 17)}</span><span><strong>${selected === q.correctIndex ? "That's right!" : "Not quite."}</strong>${selected === q.correctIndex ? " Keep building on it." : ` The correct option is ${escapeHtml(q.options[q.correctIndex])}.`}</span></div><button class="button button-primary next-button" data-action="next-question">${index === quiz.questions.length - 1 ? "See my results" : "Next question"} ${icon("arrow", 17)}</button>` : ""}
    </section>
    <footer class="quiz-footer"><span>${icon("lock", 14)} Your progress saves as you go</span><span>${quiz.questions.length - index} to go</span></footer>
  </main>`;
}

function resultView() {
  const quiz = findQuiz(state.activeQuizId);
  if (!quiz) return libraryView();
  const correctCount = quiz.questions.reduce((n, q, i) => n + (quiz.answers[i] === q.correctIndex ? 1 : 0), 0);
  const wrongCount = quiz.questions.length - correctCount;
  const scorePercent = Math.round((correctCount / quiz.questions.length) * 100);
  const wrongTopics = {};
  quiz.questions.forEach((q, i) => {
    if (quiz.answers[i] !== q.correctIndex) {
      const topic = `Question ${q.number || i + 1}`;
      wrongTopics[topic] = (wrongTopics[topic] || 0) + 1;
    }
  });
  const weakAreas = Object.entries(wrongTopics).sort((a, b) => b[1] - a[1]);
  const summary = scorePercent === 100 ? "A perfect round. You know this material well." : scorePercent >= 75 ? "Strong work. A little review will make it stick." : scorePercent >= 50 ? "Good progress. Focused practice will help." : "A solid start. Review the tricky parts and try again.";
  return `<main class="shell narrow-shell result-shell">
    <header class="topbar"><button class="back-link" data-action="home">${icon("back", 18)} Library</button><a class="brand" href="#" data-action="home"><span class="brand-mark">r</span> recall</a><span class="privacy-chip">${icon("lock", 14)} Private</span></header>
    <section class="result-hero"><div class="result-medal ${scorePercent >= 70 ? "medal-good" : ""}">${scorePercent === 100 ? icon("spark", 27) : `${scorePercent}%`}</div><span class="eyebrow">ROUND COMPLETE</span><h1>Nice work showing up.</h1><p>${escapeHtml(folderPathForQuiz(quiz))} · ${quiz.questions.length} questions</p><div class="score-card"><div class="score-main"><strong>${correctCount}<span>/${quiz.questions.length}</span></strong><span>correct answers</span></div><div class="score-divider"></div><div class="score-stat"><span class="stat-dot stat-green"></span><strong>${correctCount}</strong><span>Correct</span></div><div class="score-stat"><span class="stat-dot stat-red"></span><strong>${wrongCount}</strong><span>To review</span></div></div><p class="result-summary">${summary}</p></section>
    <section class="insights-section"><div class="section-heading insight-heading"><div><span class="eyebrow">YOUR TAKEAWAYS</span><h2>What to review next</h2></div></div>
      ${weakAreas.length ? `<div class="weak-area-list">${weakAreas.map(([topic, count]) => `<div class="weak-area"><span class="weak-icon">${icon("book", 17)}</span><span><strong>${escapeHtml(topic)}</strong><small>${count} question${count === 1 ? "" : "s"} to revisit</small></span><span class="weak-count">${count}</span></div>`).join("")}</div>` : `<div class="all-correct-note">${icon("check", 18)} You got everything right. Keep it fresh with another round.</div>`}
    </section>
    <section class="answer-review"><div class="section-heading"><div><span class="eyebrow">QUESTION BY QUESTION</span><h2>Your answers</h2></div></div>${quiz.questions.map((q, i) => {
      const isCorrect = quiz.answers[i] === q.correctIndex;
      const selectedOption = Number.isInteger(quiz.answers[i])
        ? `Option ${escapeHtml(q.options[quiz.answers[i]])}`
        : "Skipped";
      return `<article class="answer-review-card"><span class="review-result-icon ${isCorrect ? "result-ok" : "result-no"}">${icon(isCorrect ? "check" : "close", 15)}</span><div class="answer-review-copy"><span class="review-small-label">QUESTION ${escapeHtml(q.number || i + 1)}</span><strong>${escapeHtml(q.question)}</strong><span class="${isCorrect ? "answer-correct-text" : "answer-wrong-text"}">Your answer: ${selectedOption}</span>${!isCorrect ? `<span class="answer-correct-text">Correct: Option ${escapeHtml(q.options[q.correctIndex])}</span>` : ""}</div></article>`;
    }).join("")}</section>
    <div class="result-actions"><button class="button button-secondary" data-action="home">Back to library</button><button class="button button-primary" data-action="replay">${icon("refresh", 17)} Practice again</button></div>
  </main>`;
}

function exerciseNameFromAnswerKey(raw) {
  const match = raw.match(/\bEXERCISE\s+(\d+)\b/i);
  return match ? `Exercise ${match[1]}` : "";
}

function createQuestions(pairs) {
  const missingNumbers = new Set(missingQuestionNumbers(pairs));
  const ambiguousNumbers = new Set([
    ...conflictingAnswerNumbers(state.draft.text),
    ...(state.draft.uncertainAnswerNumbers || []),
  ]);
  const questions = pairs.map((pair) => {
    const ambiguous = ambiguousNumbers.has(pair.number);
    return {
      number: pair.number,
      question: `Which option is correct for question ${pair.number}?`,
      options: ["A", "B", "C", "D"],
      correctIndex: ambiguous ? null : ["A", "B", "C", "D"].indexOf(pair.option),
      manualReason: ambiguous ? "The answer key gives conflicting readings for this question. Choose the correct option manually." : "",
      topic: "",
    };
  });
  for (const number of missingNumbers) {
    questions.push({
      number,
      question: `Which option is correct for question ${number}?`,
      options: ["A", "B", "C", "D"],
      correctIndex: null,
      manualReason: "No answer was recognized for this question number. Enter its correct option manually.",
      topic: "",
    });
  }
  return questions.sort((a, b) => Number(a.number) - Number(b.number));
}

function findQuiz(id) {
  return state.quizzes.find((quiz) => quiz.id === id);
}

function editSavedQuiz(id, returnToPlay = false) {
  const quiz = findQuiz(id);
  if (!quiz) return;
  state.editingQuizId = quiz.id;
  state.editReturnToPlay = returnToPlay;
  state.draft = {
    subject: quiz.subject,
    topic: quiz.topic || "",
    book: quiz.book || "",
    exerciseName: quiz.exerciseName || "",
    text: formatAnswerKey(quiz.questions.map((question) => ({
      number: question.number,
      option: question.options[question.correctIndex],
    }))),
    questions: quiz.questions.map((question, originalIndex) => ({
      ...question,
      options: [...question.options],
      originalIndex,
    })),
    filename: "",
    uncertainAnswerNumbers: [],
    manualReviewNumbers: [],
  };
  state.screen = "review";
  render();
}

function cancelSavedQuizEdit() {
  state.editingQuizId = null;
  state.screen = state.editReturnToPlay ? "play" : "library";
  state.editReturnToPlay = false;
  render();
}

function bindEvents() {
  root.querySelectorAll("[data-action]").forEach((element) => {
    element.addEventListener("click", (event) => {
      const action = element.dataset.action;
      if (action === "home") {
        event.preventDefault();
        state.editingQuizId = null;
        state.editReturnToPlay = false;
        state.screen = "library";
        render();
      } else if (action === "new-quiz") openCreate(
        element.dataset.subject || "",
        element.dataset.topic || "",
        element.dataset.book || "",
      );
      else if (action === "source-text") switchSource("text");
      else if (action === "source-image") switchSource("image");
      else if (action === "choose-image") document.querySelector("#image-input")?.click();
      else if (action === "generate") generateQuiz();
      else if (action === "back-create") { syncDraft(); state.screen = "create"; render(); }
      else if (action === "save-quiz") saveQuiz();
      else if (action === "edit-quiz") editSavedQuiz(element.dataset.id, state.screen === "play");
      else if (action === "add-question-while-playing") {
        editSavedQuiz(element.dataset.id, true);
      }
      else if (action === "add-question") {
        state.postSaveQuizId = null;
        editSavedQuiz(element.dataset.id);
      }
      else if (action === "close-post-save") {
        state.postSaveQuizId = null;
        render();
      }
      else if (action === "add-question-review") addQuestionToReview();
      else if (action === "insert-question-after") addQuestionToReview(Number(element.dataset.index));
      else if (action === "cancel-edit") cancelSavedQuizEdit();
      else if (action === "remove-question") removeQuestion(Number(element.dataset.index));
      else if (action === "delete-quiz") deleteQuiz(element.dataset.id);
      else if (action === "resume" || action === "play-again") startQuiz(element.dataset.id, action === "play-again");
      else if (action === "answer") answerQuestion(Number(element.dataset.option));
      else if (action === "next-question") nextQuestion();
      else if (action === "previous-question") previousQuestion();
      else if (action === "skip-question") skipQuestion();
      else if (action === "library-from-play") {
        state.editReturnToPlay = false;
        state.screen = "library";
        render();
      }
      else if (action === "replay") startQuiz(state.activeQuizId, true);
    });
  });
  root.querySelector("#cloud-ocr-enabled")?.addEventListener("change", (event) => {
    root.querySelector("#cloud-ocr-settings")?.classList.toggle("hidden", !event.target.checked);
  });
  const subject = root.querySelector("#subject-input");
  subject?.addEventListener("input", () => {
    state.draft.subject = subject.value;
    state.draft.topic = "";
    state.draft.book = "";
    root.querySelector("#topic-input").value = "";
    root.querySelector("#book-input").value = "";
    root.querySelector("#exercise-input").value = "";
    state.draft.exerciseName = "";
    updateFolderSuggestions();
  });
  const topic = root.querySelector("#topic-input");
  topic?.addEventListener("input", () => {
    state.draft.topic = topic.value;
    state.draft.book = "";
    root.querySelector("#book-input").value = "";
    root.querySelector("#exercise-input").value = "";
    state.draft.exerciseName = "";
    updateFolderSuggestions();
  });
  const book = root.querySelector("#book-input");
  book?.addEventListener("input", () => {
    state.draft.book = book.value;
    root.querySelector("#exercise-input").value = "";
    state.draft.exerciseName = "";
    updateFolderSuggestions();
  });
  const exercise = root.querySelector("#exercise-input");
  exercise?.addEventListener("input", () => { state.draft.exerciseName = exercise.value; });
  const text = root.querySelector("#answer-text");
  text?.addEventListener("input", () => {
    state.draft.text = text.value;
    state.draft.uncertainAnswerNumbers = [];
    const count = root.querySelector(".char-count");
    if (count) count.textContent = `${text.value.length} chars`;
  });
  root.querySelector("#image-input")?.addEventListener("change", handleImage);
  root.querySelectorAll(".review-question-input").forEach((input) => {
    input.addEventListener("input", () => {
      const q = state.draft.questions[Number(input.dataset.index)];
      q.question = input.value;
    });
  });
  root.querySelectorAll('input[data-field="correct"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      state.draft.questions[Number(radio.dataset.index)].correctIndex = Number(radio.dataset.option);
      render();
    });
  });
}

function updateFolderSuggestions() {
  const subject = root.querySelector("#subject-input")?.value.trim() || "";
  const topic = root.querySelector("#topic-input")?.value.trim() || "";
  const book = root.querySelector("#book-input")?.value.trim() || "";
  const suggestionLists = [
    ["#topic-options", folderNamesForPath("topic", subject)],
    ["#book-options", folderNamesForPath("book", subject, topic)],
    ["#exercise-options", folderNamesForPath("exerciseName", subject, topic, book)],
  ];
  for (const [selector, names] of suggestionLists) {
    const list = root.querySelector(selector);
    if (list) list.innerHTML = names.map((name) => `<option value="${escapeHtml(name)}"></option>`).join("");
  }
}

function openCreate(subject = "", topic = "", book = "") {
  state.editingQuizId = null;
  state.draft = { subject, topic, book, exerciseName: "", text: "", questions: [], filename: "", uncertainAnswerNumbers: [], manualReviewNumbers: [] };
  state.screen = "create";
  render();
}

function syncDraft() {
  const subject = root.querySelector("#subject-input");
  const topic = root.querySelector("#topic-input");
  const book = root.querySelector("#book-input");
  const exercise = root.querySelector("#exercise-input");
  const text = root.querySelector("#answer-text");
  if (subject) state.draft.subject = subject.value;
  if (topic) state.draft.topic = topic.value;
  if (book) state.draft.book = book.value;
  if (exercise) state.draft.exerciseName = exercise.value;
  if (text) state.draft.text = text.value;
}

function switchSource(source) {
  syncDraft();
  const textPanel = root.querySelector("#text-panel");
  const imagePanel = root.querySelector("#image-panel");
  textPanel.classList.toggle("hidden", source !== "text");
  imagePanel.classList.toggle("hidden", source !== "image");
  root.querySelector('[data-action="source-text"]').classList.toggle("active", source === "text");
  root.querySelector('[data-action="source-image"]').classList.toggle("active", source === "image");
}

async function handleImage(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    showToast("Please choose an image file.");
    return;
  }
  state.draft.uncertainAnswerNumbers = [];
  state.draft.filename = file.name;
  const picked = root.querySelector("#file-picked");
  const status = root.querySelector("#ocr-status");
  if (picked) picked.textContent = file.name;
  if (status) status.innerHTML = `<span class="spinner"></span> Preparing your image and local OCR…`;
  try {
    const cloudOcrEnabled = root.querySelector("#cloud-ocr-enabled")?.checked;
    if (cloudOcrEnabled) {
      await recognizeWithCloudVision(file, status);
      return;
    }
    const worker = await getOcrWorker((message) => {
      const percent = Math.round((message.progress || 0) * 100);
      if (status) status.innerHTML = `<span class="spinner"></span> Reading answer labels… ${percent}%`;
    });
    const orientations = [];
    for (const rotation of [0, 90, 180, 270]) {
      if (status) status.innerHTML = `<span class="spinner"></span> Checking image orientation ${orientations.length + 1} of 4…`;
      const image = await prepareOcrImage(file, rotation, 2);
      await worker.setParameters({ tessedit_pageseg_mode: "11" });
      const result = await worker.recognize(image);
      const candidate = {
        image,
        rotation,
        pairs: parseOcrAnswerKey(result.data.text),
        confidence: result.data.confidence || 0,
        priority: 2,
      };
      orientations.push(candidate);
      if (candidate.pairs.length >= 12 && candidate.confidence >= 55) break;
    }
    orientations.sort((a, b) => b.pairs.length - a.pairs.length || b.confidence - a.confidence);
    const bestOrientation = orientations[0];
    if (status) status.innerHTML = `<span class="spinner"></span> Refining detected answers…`;
    const refinementCandidates = [];
    for (const refinement of [
      { pageSegMode: "11", scale: 3, priority: 3 },
      { pageSegMode: "12", scale: 2, priority: 1 },
      { pageSegMode: "6", scale: 3, priority: 0, fallback: true },
    ]) {
      const image = await prepareOcrImage(file, bestOrientation.rotation, refinement.scale);
      await worker.setParameters({ tessedit_pageseg_mode: refinement.pageSegMode });
      const result = await worker.recognize(image);
      refinementCandidates.push({
        pairs: parseOcrAnswerKey(result.data.text),
        confidence: result.data.confidence || 0,
        priority: refinement.priority,
        fallback: refinement.fallback || false,
      });
    }
    const candidates = [bestOrientation, ...refinementCandidates];
    const firstPassPairs = mergeAnswerCandidates(candidates);
    const missingNumbers = missingQuestionNumbers(firstPassPairs);
    let pairs = firstPassPairs;
    if (missingNumbers.length) {
      if (status) status.innerHTML = `<span class="spinner"></span> Retrying OCR for missed question numbers…`;
      const retryImage = await prepareOcrImage(file, bestOrientation.rotation, 4);
      const retryCandidates = [];
      for (const [pageSegMode, priority] of [["11", 4], ["6", 3]]) {
        await worker.setParameters({ tessedit_pageseg_mode: pageSegMode });
        const result = await worker.recognize(retryImage);
        retryCandidates.push({
          pairs: parseOcrAnswerKey(result.data.text),
          confidence: result.data.confidence || 0,
          priority,
        });
      }
      const missedSet = new Set(missingNumbers);
      const recoveredPairs = mergeAnswerCandidates(retryCandidates)
        .filter((pair) => missedSet.has(pair.number));
      candidates.push(...retryCandidates);
      pairs = [...firstPassPairs, ...recoveredPairs]
        .sort((a, b) => Number(a.number) - Number(b.number));
    }
    state.draft.uncertainAnswerNumbers = uncertainAnswerNumbers(candidates);
    await worker.setParameters({
      tessedit_pageseg_mode: "6",
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ",
    });
    const headingSide = ({ 0: "right", 90: "bottom", 180: "left", 270: "top" })[bestOrientation.rotation];
    let headingImage = await prepareHeadingImage(file, bestOrientation.rotation, headingSide);
    let headingResult = await worker.recognize(headingImage);
    let detectedExerciseName = "";
    if (!state.draft.exerciseName.trim()) {
      detectedExerciseName = exerciseNameFromAnswerKey(headingResult.data.text);
      if (!detectedExerciseName) {
        const oppositeSide = { top: "bottom", bottom: "top", left: "right", right: "left" }[headingSide];
        headingImage = await prepareHeadingImage(file, bestOrientation.rotation, oppositeSide);
        headingResult = await worker.recognize(headingImage);
        detectedExerciseName = exerciseNameFromAnswerKey(headingResult.data.text);
      }
    }
    switchSource("text");
    if (!state.draft.exerciseName.trim()) state.draft.exerciseName = detectedExerciseName;
    state.draft.text = formatAnswerKey(pairs);
    render();
    showToast(pairs.length
      ? `Read ${pairs.length} numbered answer${pairs.length === 1 ? "" : "s"}. Extra text was filtered out; review and edit below.`
      : "Couldn't read numbered answers. Try a closer, upright photo or paste the key.");
  } catch (error) {
    console.error("OCR failed:", error);
    if (status) status.textContent = error.message || "OCR couldn't start. Try again or paste your text instead.";
  }
}

async function recognizeWithCloudVision(file, status) {
  const endpoint = root.querySelector("#cloud-ocr-endpoint")?.value.trim();
  const token = root.querySelector("#cloud-ocr-token")?.value.trim();
  if (!endpoint || !token) throw new Error("Enter your Cloud Run URL and private access token.");

  let serviceUrl;
  try {
    serviceUrl = new URL(endpoint);
  } catch {
    throw new Error("Enter a valid Cloud Run service URL.");
  }
  if (serviceUrl.protocol !== "https:") {
    throw new Error("Cloud Vision requires a secure HTTPS service URL.");
  }
  if (!serviceUrl.hostname.endsWith(".run.app")) {
    throw new Error("Use the HTTPS URL ending in run.app from your Cloud Run service.");
  }

  if (status) status.innerHTML = `<span class="spinner"></span> Sending this photo to Google Cloud Vision…`;
  const response = await fetch(`${serviceUrl.origin}/recognize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": file.type || "application/octet-stream",
    },
    body: file,
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("The Cloud Run service returned an unreadable response.");
  }
  if (!response.ok) {
    throw new Error(result.error || `Cloud OCR request failed (${response.status}).`);
  }
  if (typeof result.text !== "string") {
    throw new Error("The Cloud Run service response did not contain recognized text.");
  }

  const pairs = parseOcrAnswerKey(result.text);
  const detectedExerciseName = exerciseNameFromAnswerKey(result.text);
  switchSource("text");
  if (!state.draft.exerciseName.trim()) state.draft.exerciseName = detectedExerciseName;
  state.draft.text = formatAnswerKey(pairs);
  state.draft.uncertainAnswerNumbers = conflictingAnswerNumbers(result.text);
  render();
  showToast(pairs.length
    ? `Cloud Vision read ${pairs.length} numbered answer${pairs.length === 1 ? "" : "s"}. Review before saving.`
    : "Cloud Vision couldn't find numbered answers. Try a clearer photo or paste the key.");
}

let tesseractPromise;
let ocrWorkerPromise;
let ocrProgressHandler = () => {};

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractPromise) return tesseractPromise;
  tesseractPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    script.onload = () => {
      if (window.Tesseract) resolve(window.Tesseract);
      else {
        tesseractPromise = null;
        reject(new Error("OCR library unavailable"));
      }
    };
    script.onerror = () => {
      tesseractPromise = null;
      reject(new Error("OCR library download failed"));
    };
    document.head.appendChild(script);
  });
  return tesseractPromise;
}

async function getOcrWorker(onProgress) {
  ocrProgressHandler = onProgress;
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = loadTesseract()
      .then((tesseract) => tesseract.createWorker("eng", 1, {
        logger: (message) => {
          if (typeof message.progress === "number") ocrProgressHandler(message);
        },
      }))
      .then(async (worker) => {
        await worker.setParameters({
          tessedit_char_whitelist: "0123456789ABCDabcd().:|,-; ",
          tessedit_pageseg_mode: "11",
        });
        return worker;
      });
  }
  try {
    return await ocrWorkerPromise;
  } catch (error) {
    ocrWorkerPromise = null;
    throw error;
  }
}

async function prepareOcrImage(file, rotation = 0, requestedScale = 2) {
  const bitmap = await createImageBitmap(file);
  const rotated = rotation === 90 || rotation === 270;
  const sourceWidth = rotated ? bitmap.height : bitmap.width;
  const sourceHeight = rotated ? bitmap.width : bitmap.height;
  const scale = Math.min(requestedScale, 4800 / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement("canvas");
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Image preprocessing is unavailable.");
  }
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.filter = "grayscale(1) contrast(1.5)";
  if (rotation) {
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(rotation * Math.PI / 180);
    context.drawImage(bitmap, -bitmap.width * scale / 2, -bitmap.height * scale / 2, bitmap.width * scale, bitmap.height * scale);
  } else {
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  }
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not prepare the image for OCR."));
    }, "image/png");
  });
}

async function prepareHeadingImage(file, rotation, side) {
  const bitmap = await createImageBitmap(file);
  const rotated = rotation === 90 || rotation === 270;
  const sourceWidth = rotated ? bitmap.height : bitmap.width;
  const sourceHeight = rotated ? bitmap.width : bitmap.height;
  const scale = Math.min(2, 4800 / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Image preprocessing is unavailable.");
  }
  if (rotation) {
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(rotation * Math.PI / 180);
    context.drawImage(bitmap, -bitmap.width * scale / 2, -bitmap.height * scale / 2, bitmap.width * scale, bitmap.height * scale);
  } else {
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  }
  bitmap.close();
  const horizontalCrop = side === "left" || side === "right";
  const headingWidth = horizontalCrop ? Math.max(1, Math.round(canvas.width * 0.25)) : canvas.width;
  const headingHeight = horizontalCrop ? canvas.height : Math.max(1, Math.round(canvas.height * 0.25));
  const sourceX = side === "right" ? canvas.width - headingWidth : 0;
  const sourceY = side === "bottom" ? canvas.height - headingHeight : 0;
  const headingCanvas = document.createElement("canvas");
  headingCanvas.width = headingWidth;
  headingCanvas.height = headingHeight;
  const headingContext = headingCanvas.getContext("2d");
  if (!headingContext) throw new Error("Image preprocessing is unavailable.");
  headingContext.drawImage(canvas, sourceX, sourceY, headingWidth, headingHeight, 0, 0, headingWidth, headingHeight);
  return new Promise((resolve, reject) => {
    headingCanvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not prepare the exercise heading for OCR."));
    }, "image/png");
  });
}

function generateQuiz() {
  syncDraft();
  if (!state.draft.subject.trim()) {
    showToast("Add a subject name first.");
    root.querySelector("#subject-input")?.focus();
    return;
  }
  const pairs = parseAnswerKey(state.draft.text);
  if (!pairs.length) {
    showToast("No numbered A–D answers found. Use formats like 1. B or Q2: D.");
    return;
  }
  if (!state.draft.exerciseName.trim()) {
    state.draft.exerciseName = exerciseNameFromAnswerKey(state.draft.text)
      || nextExerciseName(
        state.draft.subject.trim(),
        state.draft.topic.trim(),
        state.draft.book.trim(),
      );
  }
  state.draft.questions = createQuestions(pairs);
  state.draft.manualReviewNumbers = state.draft.questions
    .filter((question) => !Number.isInteger(question.correctIndex))
    .map((question) => question.number);
  state.screen = "review";
  render();
}

function removeQuestion(index) {
  const [removedQuestion] = state.draft.questions.splice(index, 1);
  state.draft.manualReviewNumbers = (state.draft.manualReviewNumbers || [])
    .filter((number) => number !== removedQuestion?.number);
  if (!state.draft.questions.length) {
    state.screen = "create";
    showToast("Add at least one question to continue.");
  } else render();
}

function addQuestionToReview(afterIndex = state.draft.questions.length - 1) {
  const highestNumber = state.draft.questions.reduce((highest, question) => {
    const number = Number(question.number);
    return Number.isFinite(number) ? Math.max(highest, number) : highest;
  }, 0);
  const number = String(highestNumber + 1);
  const questionIndex = Math.max(0, Math.min(afterIndex + 1, state.draft.questions.length));
  state.draft.questions.splice(questionIndex, 0, {
    number,
    question: `Which option is correct for question ${number}?`,
    options: ["A", "B", "C", "D"],
    correctIndex: null,
    manualReason: "Set the correct option manually before saving.",
    topic: "",
  });
  render();
  requestAnimationFrame(() => {
    root.querySelector(`#q-text-${questionIndex}`)?.focus();
  });
}

function saveQuiz() {
  const questions = state.draft.questions;
  if (!questions.length || questions.some((q) => !q.question.trim() || q.options.some((option) => !option.trim()))) {
    showToast("Fill in the question and all four answer choices.");
    return;
  }
  if (questions.some((q) => !Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3)) {
    showToast("Choose the correct option for every flagged question before saving.");
    return;
  }
  const now = Date.now();
  if (state.editingQuizId) {
    const quiz = findQuiz(state.editingQuizId);
    if (!quiz) {
      state.editingQuizId = null;
      state.editReturnToPlay = false;
      state.screen = "library";
      showToast("This quiz is no longer available to edit.");
      return;
    }
    const previous = {
      questions: quiz.questions,
      answers: quiz.answers,
      currentIndex: quiz.currentIndex,
      bestScore: quiz.bestScore,
      updatedAt: quiz.updatedAt,
    };
    quiz.questions = questions.map(({ originalIndex, ...question }) => ({
      ...question,
      options: [...question.options],
    }));
    quiz.answers = questions.map((question) => Number.isInteger(question.originalIndex)
      ? quiz.answers[question.originalIndex] ?? null
      : null);
    const firstUnanswered = quiz.answers.findIndex((answer) => answer === null);
    quiz.currentIndex = firstUnanswered >= 0 ? firstUnanswered : Math.max(0, quiz.answers.length - 1);
    quiz.bestScore = null;
    quiz.updatedAt = now;
    if (persist()) {
      state.editingQuizId = null;
      state.screen = state.editReturnToPlay ? "play" : "library";
      state.editReturnToPlay = false;
      render();
      showToast("Changes saved. Your answered choices were kept; best score reset.");
    } else {
      Object.assign(quiz, previous);
      render();
    }
    return;
  }
  const subject = state.draft.subject.trim();
  const topic = state.draft.topic.trim();
  const book = state.draft.book.trim();
  const quiz = {
    id: crypto.randomUUID ? crypto.randomUUID() : `${now}-${Math.random().toString(36).slice(2)}`,
    subject,
    topic,
    book,
    exerciseName: state.draft.exerciseName.trim() || nextExerciseName(subject, topic, book),
    questions: questions.map((q) => ({ ...q, options: [...q.options] })),
    answers: questions.map(() => null),
    currentIndex: 0,
    bestScore: null,
    createdAt: now,
    updatedAt: now,
  };
  state.quizzes.push(quiz);
  if (persist()) {
    state.activeQuizId = quiz.id;
    state.postSaveQuizId = quiz.id;
    state.screen = "library";
    render();
  } else state.quizzes.pop();
}

function deleteQuiz(id) {
  const quiz = findQuiz(id);
  if (!quiz || !window.confirm(`Delete "${quiz.exerciseName || "Exercise"}" in "${quiz.subject}" and all its saved progress? This can't be undone.`)) return;
  state.quizzes = state.quizzes.filter((item) => item.id !== id);
  persist();
  render();
}

function startQuiz(id, replay) {
  const quiz = findQuiz(id);
  if (!quiz) return;
  if (replay) {
    quiz.answers = quiz.questions.map(() => null);
    quiz.currentIndex = 0;
  } else if (quiz.currentIndex >= quiz.questions.length) {
    quiz.currentIndex = quiz.answers.findIndex((answer) => answer === null);
    if (quiz.currentIndex < 0) quiz.currentIndex = quiz.questions.length - 1;
  }
  state.activeQuizId = id;
  state.screen = "play";
  quiz.updatedAt = Date.now();
  persist();
  render();
}

function answerQuestion(option) {
  const quiz = findQuiz(state.activeQuizId);
  const index = quiz?.currentIndex;
  if (!quiz || quiz.answers[index] !== null) return;
  quiz.answers[index] = option;
  quiz.updatedAt = Date.now();
  persist();
  render();
}

function nextQuestion() {
  const quiz = findQuiz(state.activeQuizId);
  if (!quiz) return;
  if (quiz.currentIndex < quiz.questions.length - 1) {
    quiz.currentIndex += 1;
    quiz.updatedAt = Date.now();
    persist();
    render();
  } else {
    finishQuiz(quiz);
  }
}

function previousQuestion() {
  const quiz = findQuiz(state.activeQuizId);
  if (!quiz || quiz.currentIndex === 0) return;
  quiz.currentIndex -= 1;
  quiz.updatedAt = Date.now();
  persist();
  render();
}

function skipQuestion() {
  const quiz = findQuiz(state.activeQuizId);
  if (!quiz) return;
  if (quiz.currentIndex < quiz.questions.length - 1) {
    quiz.currentIndex += 1;
    quiz.updatedAt = Date.now();
    persist();
    render();
  } else {
    finishQuiz(quiz);
  }
}

function finishQuiz(quiz) {
  const score = quiz.questions.reduce((n, q, i) => n + (quiz.answers[i] === q.correctIndex ? 1 : 0), 0);
  quiz.bestScore = quiz.bestScore === null ? score : Math.max(quiz.bestScore, score);
  const firstUnanswered = quiz.answers.findIndex((answer) => answer === null);
  quiz.currentIndex = firstUnanswered >= 0 ? firstUnanswered : quiz.questions.length - 1;
  quiz.updatedAt = Date.now();
  persist();
  state.screen = "results";
  render();
}

render();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./service-worker.js").catch((error) => {
    console.warn("Offline app caching is unavailable:", error);
  });
}
