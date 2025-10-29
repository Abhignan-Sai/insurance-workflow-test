# Insurance Policy Approval Workflow

This is a simple Node.js and Express application built for a technical screening. It simulates a multi-step insurance policy approval workflow with role-based access control and approval logging.

---

## 🏛️ Architecture & Assumptions

* **Framework:** Node.js with Express.
    * **Reasoning:** This stack was chosen for its minimal setup time, allowing 95% of the 1-hour time limit to be focused on application logic rather than configuration.
* **Database:** In-Memory JavaScript Arrays.
    * **Reasoning:** For a timed test, setting up a database (even SQLite or H2) is unnecessary. An in-memory database (`db.policies`, `db.logs`) is sufficient to demonstrate state management and CRUD operations. Data resets on server restart.
* **Workflow:** A simple state machine.
    * The policy status (`status`) field governs the entire workflow:
    * `DRAFT` → `PENDING_UNDERWRITER` → `PENDING_MANAGER` → `APPROVED`
    * The flow can be stopped at any point with a `REJECTED` status.
* **Role Access Control (RBAC):**
    * Users are mocked in an in-memory array (`db.users`).
    * Endpoint logic checks the `userId` and `role` against the policy's current `status` before allowing an action.
* **Notifications:** Implemented as simple `console.log` statements on the server, as per the requirements.

---

## 🚀 How to Run

1.  **Install Dependencies:**
    ```bash
    npm install express
    ```
2.  **Start the Server:**
    ```bash
    node index.js
    ```
3.  The server will be running at `http://localhost:3000`.

---

## 🧪 How to Test

You can use the provided `test.http` file (if you have the [VS Code REST Client extension](https://marketplace.visualstudio.com/items?itemName=humao.rest-client)) or the PowerShell `curl` commands below.

**Mock Users:**
* `userId: 1` = Alice (Creator)
* `userId: 2` = Bob (Underwriter)
* `userId: 3` = Charlie (Manager)

### Full Workflow Test (PowerShell)

**1. Create Policy (as Creator, id: 1)**
```powershell
curl -Method POST -Uri http://localhost:3000/policies -Headers @{"Content-Type"="application/json"} -Body '{"customerName":"Jane Doe","premiumAmount":500,"productType":"Life","creatorId":1}'

(This creates Policy #1 in DRAFT status)

2. Submit Policy (as Creator, id: 1)
curl -Method POST -Uri http://localhost:3000/policies/1/submit -Headers @{"Content-Type"="application/json"} -Body '{"userId":1}'
(Status changes to PENDING_UNDERWRITER)

3. Approve Policy (as Underwriter, id: 2)

PowerShell

curl -Method POST -Uri http://localhost:3000/policies/1/approve -Headers @{"Content-Type"="application/json"} -Body '{"userId":2}'
(Status changes to PENDING_MANAGER)

4. Approve Policy (as Manager, id: 3)

PowerShell

curl -Method POST -Uri http://localhost:3000/policies/1/approve -Headers @{"Content-Type"="application/json"} -Body '{"userId":3}'
(Status changes to APPROVED)

5. Check Logs for Policy #1

PowerShell

curl -Uri http://localhost:3000/policies/1/logs
(You will see a JSON array of all 4 approval steps.)

✅ Features Checklist
[x] CRUD for policies.

[x] 2-step approval workflow (Underwriter → Manager).

[x] Role-based control (creators edit in DRAFT).

[x] Sequential approval (Underwriter then Manager).

[x] Approval logs with timestamps.

[x] Console log notifications.

[x] (Bonus) Random fraud check on creation