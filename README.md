# Recall Option Key

A private, mobile-first quiz app for answer keys that contain a question number and a correct option letter (A, B, C, or D).

## Run locally

```sh
python -m http.server 8000
```

Open `http://localhost:8000`.

## Answer-key formats

Paste or photograph rows such as:

```text
Exercise 1
1.(a)   2.(b)   3.(c)
```

Other accepted numbered formats include:

```text
1. B
2) D
Q3: A
Question 4 - C
```

The parser extracts numbered A–D pairs, including letters in parentheses, compact rows like `1B, 2D`, and an `Exercise 1` heading. The heading pre-fills the exercise/subfolder name; enter the subject separately. Unrelated text and option letters outside a numbered pair are ignored. OCR limits recognized characters to digits, A–D, and common separators, then filters out other text, removes duplicate question numbers, and sorts the results one per line for correction. The review screen also lets you change the correct option before saving.

Because this answer-key format contains only correct letters, practice asks which A–D option is correct for each question number. This copy does not extract question text or generate AI distractors.

## Privacy and offline use

There is no account, backend, or AI service. Quiz data and progress stay in this browser's local storage. Photos are processed in the browser and are not saved or uploaded. On first image scan, the app downloads the Tesseract.js OCR engine and English language data; OCR then runs locally. The app shell is cached for offline use after the first visit to its HTTPS install page.

On Android, open the HTTPS app address in Chrome and choose **Install app** / **Add to Home screen**. No app-store listing is needed.

## Organizing subjects and exercises

Enter a subject name when creating a quiz. Reuse an existing subject to keep its exercises together, or enter a new name to create another subject folder. Each quiz can have an exercise/subfolder name such as `Exercise 1`; if left blank, the app assigns the next numbered exercise. The library groups saved quizzes by subject, and each subject has an **Add exercise** shortcut.

## Install

Open [Recall Option Key](https://vedantwagh3005.github.io/recall-option-key/) on your phone. In Chrome, open the browser menu and tap **Install app** or **Add to Home screen**. After the first visit, the app shell works offline; image OCR needs an internet connection the first time to download its engine and English language data.
