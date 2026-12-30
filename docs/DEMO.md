# Demonstrate one outpatient visit

## Simple Mode

1. Start `npm run dev`. Open the app in **separate browser profiles** for each role. Only use fictional inputs. Sign in at `/login` as `nurse.gm@demo.test` and `doctor.gm@demo.test` with the local seed password `Demo@12345`. On the nurse screen select **Enable sound**. Keep both desks open and online.
2. On a phone-sized browser open `/`, choose a language and **General Medicine**. Alternatively, use the **Check-in poster** in reception: `/check-in/:id` selects the department for you. For a shared terminal use `/kiosk` or `/kiosk/:id` with that same poster identifier in a dedicated, signed-out browser. A phone needs a reachable HTTPS origin, not the computer's localhost.
3. Enter `Demo Arun`, age `32`. Choose **I agree**. The system issues the ticket and prepares the private questionnaire together. Choosing **Ticket only** instead skips clinical collection.
4. Answer **Yes** to chest pain. Stop here to show that the patient warning, ticket number, nurse alert and doctor summary are already available before submission. No answer automatically changes queue order. The warning says **Please tell hospital staff now. Do not wait.** An offline screen cannot guarantee delivery.
5. Nurse: **Acknowledge → Record vitals**, enter pulse `82` and save. Check the doctor screen without refreshing. To demonstrate **Move ahead**, first create another ordinary waiting ticket in a separate profile before step 3. Enter an invented reason and confirm. The number stays the same.
6. Continue the synthetic test with four **No** answers. Show the QR, choose **Tell us how you feel → Body pain → Chest → 7 → Today**. Skip medicines, enter `Demo allergy A`, continue and submit. Check the patient ticket, ahead count and approximate wait. Zero ahead has no numeric estimate. A QR identifies a ticket, not a person.
7. Doctor: select the same ticket. Check the allergy, flagged answer, duration, pain and pulse. **Verify** may return **Pending**. Wait for the automatic worker or sign in as `admin@demo.test` in another profile, enable **Advanced** and click **Run anchoring now**. Recheck **Verify → Unchanged**. A mismatch is **Changed**, requiring investigation. **Unavailable** means the check could not complete. The queue continues independently.
8. **Call next** operates on queue order, not whichever ticket is selected. Check the returned number, then **Start → Complete**. Private access closes on completion. On the kiosk, keep the number and press **Done**. The final screen resets after 45 seconds of inactivity; unfinished screens reset after 90 seconds. Reset clears the local session, not an already issued ticket or staff alert.

For the account-based walkthroughs below, enable **Advanced** in each relevant tab before signing in.

## Full demo · From input to export

Run `npm run dev` with Docker Desktop running. Open `http://localhost:5173` in separate browser profiles for each role. All seeded demo accounts use `Demo@12345`. Use invented examples only. Keep the same ticket throughout; its number depends on today's counter.

| Who | Action | Expected result |
|---|---|---|
| Patient `patient.a@demo.test` | Under **Manage permissions** allow questionnaire, care team, storage and text reading for DemoCare / Myself. Request General Medicine. | A ticket with a QR and live status. The QR identifies the ticket only. |
| Patient | Open **AYUSH & FHIR export**. Select `Siddha`, type `Demo practice`, `Demo product K`, `17 days`, then **Save AYUSH details**. Choose **Link demo ID**. | Four **Patient Reported** entries and a fictional `DEMO-…` identifier. There is no ABHA service connection. |
| Patient | Return to the token. Complete **Visit questionnaire** with fictional answers. For **Private scans**, upload [this printed test image](screens/printed-sample.jpg) as a lab report. Open it and select **Read text from this scan**. | Local OCR should read `Synthetic Lab Report`, `Demo Sample 4728`, `Collection time 09:15`. Check against the image. Screening can alert staff. Neither action changes queue order. |
| Nurse `nurse.gm@demo.test` | Acknowledge any alert. Choose **Vitals & escalation**, enter pulse `70` and temperature `36.7`, save. | Measurements appear with their units. If demonstrating manual movement, start with two waiting patients as described below. |
| Doctor `doctor.gm@demo.test` | Call next until the intended number is reached, start consultation, open **Review visit**. Change Products to `Reviewed product K` and press its **Verify** button. Save a fictional assessment and follow-up. | Doctor Verified entry with preserved original. Review scans and optionally sign the saved notes before completing. |
| Admin `admin@demo.test` | Run anchoring. Check **Private record anchors**. | Aggregate counts reflect stored commitments. Use the doctor or patient screen to verify a specific proof while the consultation is open. |
| Doctor, then patient | Complete the visit. Open that ticket from **Your tokens → AYUSH & FHIR export**. Select **Download FHIR R4**. | In `demo-visit.fhir.json`, check `Encounter.status` is `finished`, `QuestionnaireResponse` retains `Demo product K`, an `Observation` contains `Reviewed product K`, and `ClinicalImpression` contains the saved notes. |

Unlink the sandbox ID and export again: the patient identifier is omitted. Withdraw questionnaire consent: subsequent exports are denied. Previous downloads remain local, unencrypted files. These steps do not need a wallet; use the optional signing workflow below before completion.

## Phase 5 · Private verification

1. Open the exact configured app origin, normally `http://localhost:5173`. Use an injected EVM wallet with a separate fictional test account on chain 31337 (`http://127.0.0.1:8545`). Signing requires no funds. Never use a funded wallet or the backend anchor signer.
2. As the doctor, open Profile, enter the account password, choose **Link demo wallet**, and sign the link challenge. Patients can use a different wallet to link, log out and try **Patient wallet sign-in**. Unlinking invalidates existing sessions.
3. Follow Phase 4 and Phase 3 through **Save notes**, leaving the consultation open. Select **Sign saved notes** and confirm the EIP-712 prompt. It contains an opaque digest, action, app origin, expiry and nonce. The latest saved note is signed; edits must be saved and signed again.
4. In a separate admin session choose **Run anchoring now**. In the doctor dialog choose **Check doctor signature** and under the scan choose **Verify document integrity**. Expand **Proof details** to compare the batch root with the contract root. As the patient open **Verify visit** from the active consultation ticket. The consent history still has its own **Verify record** action.
5. Pending means confirmation is outstanding. A flagged result needs investigation. A chain outage can prevent verification while queue operations continue. Local Hardhat history can disappear on restart. Complete the visit after checking the proofs; these clinical screens require an active visit.

## Phase 4 · Documents and extraction

1. Sign in as `patient.a@demo.test` with a General Medicine token active. Under **Manage permissions** allow **Document storage**, then **Read text from documents**. To use the doctor's combined visit dialog, also allow **Visit questionnaire** and **Care team access**.
2. Open **Private scans** on the ticket. Download a bundled synthetic sample (Prescription, Lab report or Discharge summary), choose the matching **Document type** and **Save scan**. Only single-page PNG or JPEG up to 2 MB are accepted; other types, corrupt images and oversized bodies are rejected.
3. **Open** the saved scan to see the server-reprocessed preview. Press **Read text from this scan**. The three bundled samples are recognized by fingerprint; mismatched categories are marked for review. A different image runs through local printed English OCR. Results may contain errors. Up to 20 lines are processed; unreadable lines require manual review.
4. Check the labelled result: `Sample glucose · 102 mg/dL · AI Extracted · 96% · Unverified`, plus a blank “Handwritten note” row marked for manual review. The outline marks where the reader looked.
5. On the doctor desk clear any earlier waiting token, then call this token and **Start consultation**. Open **Review visit → Scans & documents**. Correct the value and press **Verify**. The row becomes `✓ Doctor Verified` with the original preserved; one action per field.
6. Stop here to check the boundaries: nurses cannot open documents, a patient cannot verify, verification is refused outside consultation, and withdrawing either permission hides extracted text or blocks new uploads immediately.

## Phase 3 · Staff workspaces

1. Use separate sessions for patient B, patient A, the General Medicine nurse and doctor. First request a General Medicine token as B. Then follow Phase 2 steps 2–5 as A, leaving both permissions enabled. A still waits behind B even with a screening alert.
2. On the nurse desk, choose **Vitals & escalation** on A's row. Expand **Move ahead in queue**, enter `Synthetic staff review` and **Confirm escalation**. Check the changed order on the display. The same numbers are retained. This control is available only when a waiting visit can move ahead of another ordinary waiting visit.
3. Enter fictional pulse `70` and temperature `36.7`, leaving unmeasured fields blank. **Save vitals**. Both blood pressure fields are required together. No measurement determines urgency.
4. On the doctor desk use **Call next**, **Start consultation**, then **Review visit**. Compare the pinned alerts and allergy entry with the labelled items. Edit the chief complaint and press **Verify** on its row. Check the preserved original and timeline. Enter a fictional assessment and follow-up, **Save notes**, then **Complete visit**. Verification labels record a doctor's action, not a digital signature.
5. The public receipt omits the order adjustment and clinical information. In the admin audit log, anchor and verify `ORDER_ADJUSTED`. Its commitment covers the queue event, not the private reason. Clinical access through these screens closes when the token is completed.

## Phase 2 · Synthetic intake

1. Use separate browser profiles for `patient.a@demo.test`, `nurse.gm@demo.test` and `doctor.gm@demo.test`. Use fictional inputs only.
2. Under **Manage permissions**, choose DemoCare and Myself. Allow **Visit questionnaire** and **Care team access**. Request a General Medicine token. Open **Visit questionnaire** on the ticket.
3. Select **Yes** on the chest pain question. Check the immediate warning: “Please tell hospital staff now. Do not wait for your token.” Reload to resume at the next saved step. Answer the other demo questions with **No**.
4. Check both staff desks. Leave the alert open for 90 seconds to see a reminder on the next poll. Acknowledge once on the nurse desk. The doctor desk should display the response time too. No token moves.
5. Select a body area on the diagram or list and choose a pain score. Use **Sample text** or type fictional answers. On supported browsers **Speak** invokes browser dictation; check the text before saving. No free-text screening. Change language between saved steps to test resumption.
6. Withdraw care-team access while the token is active. Confirm the alert disappears on refresh and the questionnaire is blocked. The queue still works. Demo rules, not clinically approved.

## Consent and nurse permissions

1. Sign in as `patient.a@demo.test`. Choose **Manage permissions** from the desk. Check the hospital and profile, allow **Visit questionnaire**, reload, then withdraw. Both decisions appear in the history. A second profile starts with its own choices.
2. Request a General Medicine token. In a separate browser profile, sign in as `nurse.gm@demo.test` with the same synthetic demo password. Confirm that the assigned read-only General Medicine queue shows the active token. Mark it arrived from reception and allow one polling interval.
3. As admin open **Configuration → staff**, choose the demo nurse, select departments and save. Check the nurse's department selector after refresh. Restore General Medicine before repeating the demo.
4. In the patient permission history select **Verify record**. A new decision can be pending. As admin choose **Run anchoring now**. Recheck both the grant and withdrawal as the patient. Both can verify even when access is currently denied. Check the [verified example](screens/verified-permissions-light.png).
5. On a self ticket expand **Hospital ID for reception**. Reception can use that ID in the issuing hospital. The ID is not a queue number or proof of identity. Try **Waiting** and **Arrived** on the nurse desk. Filtering never changes who gets called.
6. After completion open **Visit receipt**. Choose **Refresh proofs** after anchoring. The timeline lists queue events only. Admin analytics show wait to first call and the sample count behind each comparison. These synthetic observations do not measure a reduction in waiting time.

On the patient desk, reload after choosing a department to resume in the same tab. **Start over** clears the draft. English, Hindi, Tamil, Malayalam and Telugu are available with English fallback.

Reception can look up a returning patient by exact contact or hospital ID only in the linked hospital. A new account holder can establish that link by requesting their own token. Reception can register a new walk-in during issuance. The synthetic patient accounts are pre-linked to DemoCare.

## V2 walkthrough

1. Click **Demo token** to advance the sample. Use **How it works**, **Privacy** and **FAQs** to jump between sections. Change theme or language and reload. `/design` is available in Vite development.
2. In reception choose Pediatrics. Open the display, optionally enable speech, then open the poster. Its QR leads to department selection after sign-in. As patient B add a synthetic dependent, select the profile and request a token. Watch the display and expand Notifications. Browser alerts require permission and an open app.
3. Request **Running late** while first or second waiting. In reception search for the token, approve or reject, mark arrived and choose an operational phrase. Approval prevents calling the held head for ten minutes. Use General Medicine for the immediate consultation demo below.
4. In General Medicine pause calls as the doctor, select a delay announcement, then resume. Use N/S/C with one matching visible action outside form fields. On a newly issued pass disconnect and reload the same tab to see the offline QR; reconnect and reload before continuing.
5. After completion submit a rating and open **Visit receipt**. Try the public link in a signed-out profile. In management configure assistance, closed weekdays or holidays and download CSV. Check the admin hourly heatmap and estimate error.
6. Anchor and verify as below. Follow each sibling to its parent and compare roots. Verify the batch and print the report. Hardhat restarts lose commitments. Use a disposable admin or auditor account for optional authenticator enrollment under Profile; save the key privately and wait for a fresh code before signing in.

## Core visit

Start from a fresh local database (or stop the app, run `npm run demo:reset`, then `npm run dev`). Visit `http://localhost:5173`. The synthetic accounts below use `Demo@12345` locally.

1. Sign in as `patient.a@demo.test`. Under **My desk**, choose **DemoCare Hospital → General Medicine**, then **Request token**. A fresh demo issues **GM-014**. Inspect its QR and queue tracker. A first patient has zero ahead and no wait estimate.
2. In a separate browser session sign in as `reception@demo.test`. Choose General Medicine. The queue shows the token number. Scan the patient QR or paste its reference. Verification identifies the token; staff still follow hospital identity procedure.
3. Sign in as `doctor.gm@demo.test`, choose the assigned department and **Call next**. Select **Start consultation**, then **Complete consultation**. Observe the patient's status update without reloading the page.
4. As `admin@demo.test`, open the audit workspace. Locate the issuance, call, consultation start and completion events. Select **Run anchoring now**. The confirmed batch lists its network, count and attempts.
5. As `auditor@demo.test`, select **Verify event** on the completion, then **Verify batch**. Inspect the recomputed hash, sibling proof, root, local transaction hash and verdict. No patient name, contact details or reason text appears.
6. Look at `OPQueueAudit.getAnchor(batchId)` in the contract: it returns only the commitment, timestamp and submitting address. A chain failure leaves new events pending; the queue continues and the worker retries.

Additional accounts: `patient.b@demo.test` and `manager@demo.test`. Use separate browser profiles or sign out between roles. Re-running the seed never rewinds a used counter.
