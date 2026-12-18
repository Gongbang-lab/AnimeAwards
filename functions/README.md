# Anonymous vote submission

`submitAwardStageVote` accepts only Firebase-authenticated anonymous users and validates season, award, and candidate IDs against `vote-options.json`. It stores separate aggregates at `votes/categories/{season}/{award}/stages/stage1` and `.../stage2`. Stage 1 accepts a shortlist of up to 2,000 distinct candidates; stage 2 accepts the final one to three candidates. Each stage increments its own `_participants` count once per anonymous UID, and its own candidate counts. Hashed UID receipts, stored at the non-public path `votes/receipts/{season}/{award}/{stage}/{hash}`, prevent a retry or a second submission from counting again; the public aggregate node holds only counters. `localStorage` is not the vote lock. `submitVote` remains available as a compatibility endpoint and uses stage 2 by default.

The displayed candidate rate is `candidate count / participants for that stage`. In stage 1, a participant may select multiple candidates, so the sum of candidate rates can exceed 100%; each candidate's individual rate remains at or below 100%.

## Deploy

1. Confirm Firebase Authentication has the Anonymous provider enabled.
2. Install the Firebase CLI and sign in to the `animeaward-2c0b9` project.
3. Deploy the function and database rules together with `firebase deploy --only functions,database`.

The rules permit public reads of vote aggregates and deny client writes. The Cloud Function uses the Admin SDK to write counts. Deploying only the frontend will make vote submission fail; deploying only the function while leaving the current permissive rules in place will still allow direct database tampering. Cloud Functions deployment requires the Firebase project to use the Blaze plan.

The catalog is regenerated from `data/manifest.js`, `data/awardData.js`, and the current year data files by the Firebase predeploy hook. Client-created custom award definitions are intentionally not accepted until an administrator adds them to the trusted award catalog.

Existing aggregate counts are preserved, but they have no historical UID receipts. Duplicate prevention therefore starts for votes submitted after the function and rules are deployed; old counts cannot be deduplicated retroactively.

App Check is not enforced yet. Enabling it requires registering a web provider and adding its site key to the client before setting `enforceAppCheck` on the callable function. Anonymous UID checks prevent repeat submissions by the same UID, but clearing browser data or using another device can create a new anonymous UID.
