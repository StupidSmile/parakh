# Parakh

Get a small startup idea scored by checked experts, then find a co-founder and try two weeks together.

Plain HTML, CSS and JavaScript in `public/`. Firebase does sign-in and the database. Vercel hosts the page.

## Going live
1. **Firebase**: make a project at console.firebase.google.com on the free Spark plan. Turn on Authentication > Google. Create a Firestore database in `asia-south1` (Mumbai), production mode.
2. **Rules**: paste `firestore.rules` into Firestore > Rules and publish. Without this step nothing can be read or saved.
3. **Config**: Project settings > Your apps > Web. Copy the values into `public/config.js`. They are not secret. Add an email to `contact`.
4. **Vercel**: import this repository. `vercel.json` has the settings. Every push to `main` goes live.
5. **Domain**: add the Vercel address under Firebase > Authentication > Settings > Authorised domains.
6. **Admin**: sign in to the app once, copy your User UID from Firebase > Authentication, and create an empty document `admins/<that UID>` in Firestore. A "Check" tab appears, where you approve experts and read reports. An admin cannot approve themselves.

## Tests
Needs Node 22, Java 21 and Chrome.

    npm install --legacy-peer-deps
    npm run test:rules   # who may read and write what
    npm run test:app     # a founder, an expert, an individual and the admin, end to end

## Not built yet
AI first check, payment to experts, email or phone alerts, equity split and agreements, company setup.
