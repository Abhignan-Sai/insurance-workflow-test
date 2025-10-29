// index.js
// --- Dependencies ---
const express = require('express');
const app = express();
app.use(express.json()); // Middleware to parse JSON bodies

// --- Architecture Note: In-Memory Database ---
const db = {
  policies: [],
  logs: [],
  // We mock a user table to simulate roles.
  users: [
    { id: 1, name: "Alice (Creator)", role: "creator" },
    { id: 2, name: "Bob (Underwriter)", role: "underwriter" },
    { id: 3, name: "Charlie (Manager)", role: "manager" }
  ]
};
let policyCounter = 1; // Simple ID auto-increment

// --- Helper Functions ---
const findPolicyById = (id) => db.policies.find(p => p.id === parseInt(id));
const findUserById = (id) => db.users.find(u => u.id === parseInt(id));
const createLog = (policyId, userId, action) => {
  const log = {
    id: db.logs.length + 1,
    policyId,
    userId,
    action,
    timestamp: new Date().toISOString()
  };
  db.logs.push(log);
  // --- Notification ---
  console.log(`[NOTIFICATION] User ${userId} performed action: ${action} on Policy ${policyId}`);
};

/**
 * --- Architectural Overview: Workflow Statuses ---
 * 'DRAFT': Created by a Creator. Can be edited.
 * 'PENDING_UNDERWRITER': Submitted for approval. Locked for editing.
 * 'PENDING_MANAGER': Approved by Underwriter.
 * 'APPROVED': Approved by Manager.
 * 'REJECTED': Rejected by Underwriter or Manager.
 */

// ===========================================
// --- 1. Policy CRUD Endpoints (Scenario 1) ---
// ===========================================

/**
 * [CREATE] Create a new policy.
 * Only a 'creator' can do this.
 * Body: { customerName, premiumAmount, productType, creatorId }
 */
app.post('/policies', (req, res) => {
  const { customerName, premiumAmount, productType, creatorId } = req.body;
  const creator = findUserById(creatorId);

  if (!creator || creator.role !== 'creator') {
    return res.status(403).send({ error: 'Only users with role "creator" can create policies.' });
  }

  // (Optional) Bonus: Fraud Check
  const fraudCheckPassed = Math.random() > 0.2; // 80% pass rate

  const newPolicy = {
    id: policyCounter++,
    customerName,
    premiumAmount,
    productType,
    status: 'DRAFT', // Initial status
    creatorId,
    fraudCheckResult: fraudCheckPassed ? 'PASS' : 'FAIL',
  };

  db.policies.push(newPolicy);
  createLog(newPolicy.id, creatorId, `Policy CREATED. Fraud check: ${newPolicy.fraudCheckResult}`);
  
  res.status(201).send(newPolicy);
});

/**
 * [READ] Get a policy by its ID.
 */
app.get('/policies/:id', (req, res) => {
  const policy = findPolicyById(req.params.id);
  if (!policy) {
    return res.status(404).send({ error: 'Policy not found.' });
  }
  res.send(policy);
});

/**
 * [READ] Get all policies.
 */
app.get('/policies', (req, res) => {
  res.send(db.policies);
});

/**
 * [UPDATE] Update a policy.
 * Role Control: Only the original creator can edit, and only in 'DRAFT' status.
 * Body: { customerName, premiumAmount, productType, userId }
 */
app.put('/policies/:id', (req, res) => {
  const { customerName, premiumAmount, productType, userId } = req.body;
  const policy = findPolicyById(req.params.id);

  if (!policy) {
    return res.status(404).send({ error: 'Policy not found.' });
  }

  // --- Role Access Control ---
  if (policy.status !== 'DRAFT') {
    return res.status(403).send({ error: 'Policy can only be edited in DRAFT status.' });
  }
  if (policy.creatorId !== userId) {
    return res.status(403).send({ error: 'Only the original creator can edit this policy.' });
  }

  // Update the fields
  policy.customerName = customerName || policy.customerName;
  policy.premiumAmount = premiumAmount || policy.premiumAmount;
  policy.productType = productType || policy.productType;

  createLog(policy.id, userId, 'Policy UPDATED');
  res.send(policy);
});

// ===========================================
// --- 2. Approval Workflow Endpoints ---
// ===========================================

/**
 * [WORKFLOW] Submit a draft policy for approval.
 * Action: 'DRAFT' -> 'PENDING_UNDERWRITER'
 * Body: { userId } (must be creator)
 */
app.post('/policies/:id/submit', (req, res) => {
  const { userId } = req.body;
  const policy = findPolicyById(req.params.id);
  
  if (!policy) return res.status(404).send({ error: 'Policy not found.' });
  if (policy.creatorId !== userId) return res.status(403).send({ error: 'Only the creator can submit.' });
  if (policy.status !== 'DRAFT') return res.status(400).send({ error: 'Policy is not in DRAFT status.' });

  // (Optional) Stop submission if fraud check failed
  if (policy.fraudCheckResult === 'FAIL') {
    policy.status = 'REJECTED';
    createLog(policy.id, userId, 'Policy SUBMITTED but auto-REJECTED due to fraud check.');
    return res.status(400).send({ error: 'Submission failed: Policy flagged for fraud.' });
  }

  policy.status = 'PENDING_UNDERWRITER';
  createLog(policy.id, userId, 'Policy SUBMITTED for Underwriter approval.');
  
  // --- Notification ---
  console.log(`[NOTIFICATION] Policy ${policy.id} is ready for Underwriter review.`);
  res.send(policy);
});

/**
 * [WORKFLOW] Approve a policy (by Underwriter or Manager)
 * Body: { userId } (must be underwriter or manager)
 */
app.post('/policies/:id/approve', (req, res) => {
  const { userId } = req.body;
  const policy = findPolicyById(req.params.id);
  const user = findUserById(userId);

  if (!policy) return res.status(404).send({ error: 'Policy not found.' });
  if (!user) return res.status(404).send({ error: 'User not found.' });

  // --- Role-Based Workflow Logic ---
  if (user.role === 'underwriter' && policy.status === 'PENDING_UNDERWRITER') {
    // Underwriter approves
    policy.status = 'PENDING_MANAGER';
    createLog(policy.id, userId, 'Policy APPROVED by Underwriter. Awaiting Manager.');
    // --- Notification ---
    console.log(`[NOTIFICATION] Policy ${policy.id} is ready for Manager review.`);
    res.send(policy);
  } else if (user.role === 'manager' && policy.status === 'PENDING_MANAGER') {
    // Manager gives final approval
    policy.status = 'APPROVED';
    createLog(policy.id, userId, 'Policy APPROVED by Manager. (Workflow complete)');
    // --- Notification ---
    console.log(`[NOTIFICATION] Policy ${policy.id} is fully approved.`);
    res.send(policy);
  } else {
    // Wrong person or wrong step
    res.status(403).send({ error: `User role (${user.role}) is not authorized to approve at this status (${policy.status}).` });
  }
});

/**
 * [WORKFLOW] Reject a policy (by Underwriter or Manager)
 * Body: { userId }
 */
app.post('/policies/:id/reject', (req, res) => {
  const { userId } = req.body;
  const policy = findPolicyById(req.params.id);
  const user = findUserById(userId);

  if (!policy) return res.status(404).send({ error: 'Policy not found.' });
  if (!user) return res.status(404).send({ error: 'User not found.' });

  if (
    (user.role === 'underwriter' && policy.status === 'PENDING_UNDERWRITER') ||
    (user.role === 'manager' && policy.status === 'PENDING_MANAGER')
  ) {
    policy.status = 'REJECTED';
    createLog(policy.id, userId, `Policy REJECTED by ${user.role}.`);
    // --- Notification ---
    console.log(`[NOTIFICATION] Policy ${policy.id} was REJECTED by ${user.role}.`);
    res.send(policy);
  } else {
    res.status(403).send({ error: `User role (${user.role}) is not authorized to reject at this status (${policy.status}).` });
  }
});


// ===========================================
// --- 3. Approval Log Endpoint ---
// ===========================================

/**
 * [READ] Get all approval logs for a specific policy.
 */
app.get('/policies/:id/logs', (req, res) => {
  const policyId = parseInt(req.params.id);
  const policyLogs = db.logs.filter(log => log.policyId === policyId);
  res.send(policyLogs);
});

/**
 * [READ] Get all logs in the system.
 */
app.get('/logs', (req, res) => {
  res.send(db.logs);
});

/**
 * [READ] Get all mock users.
 */
app.get('/users', (req, res) => {
  res.send(db.users);
});


// --- Server Start ---
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`--- Insurance Workflow Server Running ---`);
  console.log(`Listening on http://localhost:${PORT}`);
  console.log(`\nAvailable Mock Users:`);
  console.table(db.users);
  console.log(`\nSee README.md or test.http for API usage examples.`);
});