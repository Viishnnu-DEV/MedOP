# Demonstrate one outpatient visit

Start from a fresh local database (or stop the app, run `npm run demo:reset`, then `npm run dev`). Visit `http://localhost:5173`. The synthetic accounts below use `Demo@12345` locally.

1. Sign in as `patient.a@demo.test`. Under **My desk**, choose **DemoCare Hospital → General Medicine**, then **Request token**. A fresh demo issues **GM-014**. Inspect its QR and queue tracker. A first patient has zero ahead and no wait estimate.
2. In a separate browser session sign in as `reception@demo.test`. Choose General Medicine. The queue shows the token number. Scan the patient QR or paste its reference. Verification identifies the token; staff still follow hospital identity procedure.
3. Sign in as `doctor.gm@demo.test`, choose the assigned department and **Call next**. Select **Start consultation**, then **Complete consultation**. Observe the patient's status update without reloading the page.
4. As `admin@demo.test`, open the audit workspace. Locate the issuance, call, consultation start and completion events. Select **Run anchoring now**. The confirmed batch lists its network, count and attempts.
5. As `auditor@demo.test`, select **Verify event** on the completion, then **Verify batch**. Inspect the recomputed hash, sibling proof, root, local transaction hash and verdict. No patient name, contact details or reason text appears.
6. Look at `OPQueueAudit.getAnchor(batchId)` in the contract: it returns only the commitment, timestamp and submitting address. A chain failure leaves new events pending; the queue continues and the worker retries.

Additional accounts: `patient.b@demo.test` and `manager@demo.test`. Use separate browser profiles or sign out between roles. Re-running the seed never rewinds a used counter.
