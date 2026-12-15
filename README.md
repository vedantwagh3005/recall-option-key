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
1. (a)   2. (b)   3. (c)
```

Other accepted numbered formats include:

```text
1. B
2) D
Q3: A
Question 4 - C
```

The parser extracts numbered A–D pairs, including letters in parentheses, compact rows like `1B, 2D`, and an `Exercise 1` heading. The heading pre-fills the exercise/subfolder name; enter the subject separately. Unrelated text and option letters outside a numbered pair are ignored. OCR checks upright and rotated versions of the photo, uses multiple page-segmentation modes and image scales, filters out other text, removes duplicate question numbers, and sorts the results one per line for correction. It separately reads an exercise heading when present. The review screen also lets you change the correct option before saving.

Local OCR also checks photos rotated by 180 degrees, corrects common OCR confusions such as `1` read as `I`/`l`/`|` and parenthesized `B` read as `3` or `5`, and retries at a higher image scale when detected question numbers have gaps.
If question 1 or any number before the last recognized question is missing, or OCR reads conflict for a question, review shows only those highlighted rows and requires you to choose their correct A–D answers manually before saving. Other recognized answers are retained without being repeated in the review list.

Because this answer-key format contains only correct letters, practice asks which A–D option is correct for each question number. This copy does not extract question text or generate AI distractors.

## Privacy and offline use

There is no quiz account or sync. Quiz data and progress stay in this browser's local storage. Local OCR is the default: the photo stays in the browser while Tesseract.js and English language data are downloaded as needed. Cloud Vision is an optional mode. Only after selecting **Use Google Cloud Vision for this photo** does the app send the selected image over HTTPS to the configured Cloud Run endpoint, which forwards it to Google Vision and returns recognized text without storing the image. Cloud mode requires internet access, a deployed backend, its URL, and a private access token. The app does not save that token.

The Cloud Run endpoint requires a bearer token, accepts only JPG/PNG/WebP images up to 8 MB, and allows browser requests only from configured origins. CORS is not a substitute for the token: keep the token private, and set a Cloud Billing budget alert because budget alerts notify you but do not cap spending. The app shell is cached for offline use after the first visit to its HTTPS install page; either OCR mode requires internet.

### Deploy the optional Vision backend

These steps require the `vision-service` folder to be in the GitHub version of this repository. After that code is published, open Google Cloud Shell and run:

```sh
git clone https://github.com/vedantwagh3005/recall-option-key.git
cd recall-option-key/vision-service
```

Then run the commands below from `vision-service`. Use a Cloud Shell terminal so the generated access token does not go into the repository. Replace the project ID with yours if needed.

```sh
PROJECT_ID="project-83a7c462-a198-4740-8e7"
REGION="us-central1"
SERVICE_ACCOUNT="recall-vision@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud config set project "$PROJECT_ID"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com vision.googleapis.com
gcloud iam service-accounts create recall-vision
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${SERVICE_ACCOUNT}" \
  --role="roles/serviceusage.serviceUsageConsumer"

gcloud secrets create recall-vision-token --replication-policy=automatic
TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
printf '%s' "$TOKEN" | gcloud secrets versions add recall-vision-token --data-file=-
gcloud secrets add-iam-policy-binding recall-vision-token \
  --member="serviceAccount:${SERVICE_ACCOUNT}" \
  --role="roles/secretmanager.secretAccessor"

gcloud run deploy recall-vision \
  --source . \
  --region "$REGION" \
  --service-account "$SERVICE_ACCOUNT" \
  --allow-unauthenticated \
  --max 1 \
  --set-env-vars "ALLOWED_ORIGINS=https://vedantwagh3005.github.io,http://localhost:8001" \
  --set-secrets "VISION_ACCESS_TOKEN=recall-vision-token:latest"

printf 'Copy this token into the app; do not share it: %s\n' "$TOKEN"
```

If the service account already exists, skip its creation. If the secret already exists, skip `gcloud secrets create` and add a new secret version. In Cloud Run, copy the service URL. When scanning in the app, enable cloud OCR, paste that URL, and enter the token shown by Cloud Shell. Never put the token in source code or a GitHub Pages build. Public Cloud Run invocation is enabled so the browser can reach the endpoint; the application-level token protects OCR access. For personal use, do not share that token.

On Android, open the HTTPS app address in Chrome and choose **Install app** / **Add to Home screen**. No app-store listing is needed.

## Organizing subjects, topics, books, and exercises

Each saved quiz is filed in a hierarchy: **Subject → Topic → Book → Exercise**. Subject is required; topic and book are optional. Type a new folder name or choose an existing suggestion. If the exercise name is blank, the app assigns the next exercise number within that subject/topic/book path. The library displays collapsible topic and book folders; legacy quizzes without topic or book remain under **No topic / No book**. New quizzes added from a book folder inherit that folder path.

Use **Edit quiz** while practicing to correct a question or its answer key. Choose **Add after question N** to insert a question at that point, or use the bottom **Add question** button to append one. Saving returns you to the quiz and keeps prior answers where possible. **Back** moves one question at a time, so you can manually return to a skipped question; **Skip** leaves the current one unanswered. The best score resets after edits because the key may have changed. You can also edit a saved quiz from the library.

## Install

Open [Recall Option Key](https://vedantwagh3005.github.io/recall-option-key/) on your phone. In Chrome, open the browser menu and tap **Install app** or **Add to Home screen**. After the first visit, the app shell works offline; OCR needs an internet connection.
