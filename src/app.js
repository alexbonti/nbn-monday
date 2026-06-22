const express = require('express');
const path = require('path');
const faultId = require('./faultId');
const store = require('./store');
const app = express();

app.use(express.json());

// ── Static files (landing page + design system) ───────────────────
app.use(express.static(path.join(__dirname, '..', 'public')));

// ── Health check ──────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'NBN Fault Reporting API',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// ── Routes added during the workshop ──────────────────────────────
//   POST  /report-fault              (Module 1B  — facilitator demo)
//   PATCH /fault-status/:fault_id    (Module 1C  — GitHub arc, facilitator)
//   GET   /fault-status/:fault_id    (Module 2A  — engineers, Part 1)

const VALID_FAULT_TYPES = new Set([
  'NO_CONNECTION', 'SLOW_SPEED', 'INTERMITTENT',
  'PHONE_LINE', 'EQUIPMENT_FAULT', 'PLANNED_OUTAGE'
]);

app.post('/report-fault', (req, res) => {
  const { customerId, faultType, address, description } = req.body || {};

  const body = req.body || {};
  const missing = ['customerId', 'faultType', 'address', 'description']
    .filter(f => !body[f] || typeof body[f] !== 'string' || !body[f].trim());

  if (missing.length) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: `Missing or empty required fields: ${missing.join(', ')}`,
      timestamp: new Date().toISOString()
    });
  }

  if (!VALID_FAULT_TYPES.has(faultType)) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: `Invalid faultType. Must be one of: ${[...VALID_FAULT_TYPES].join(', ')}`,
      timestamp: new Date().toISOString()
    });
  }

  const id = faultId.generate();
  const now = new Date().toISOString();
  const report = { faultId: id, customerId, faultType, address, description,
                   status: 'SUBMITTED', createdAt: now, updatedAt: now };

  store.save(id, report);

  return res.status(201).json({
    faultId: id,
    status: 'SUBMITTED',
    message: 'Your fault report has been received.',
    createdAt: now
  });
});

const VALID_STATUSES = new Set([
  'SUBMITTED', 'IN_PROGRESS', 'PENDING_CUSTOMER', 'ESCALATED', 'RESOLVED'
]);

const ALLOWED_TRANSITIONS = {
  SUBMITTED:        ['IN_PROGRESS'],
  IN_PROGRESS:      ['PENDING_CUSTOMER', 'ESCALATED', 'RESOLVED'],
  PENDING_CUSTOMER: ['IN_PROGRESS'],
  ESCALATED:        ['RESOLVED'],
  RESOLVED:         []
};

app.patch('/fault-status/:fault_id', (req, res) => {
  const { fault_id } = req.params;
  const { status } = req.body || {};

  if (!faultId.isValid(fault_id)) {
    return res.status(400).json({
      error: 'INVALID_FAULT_ID',
      message: 'fault_id must match format NBN-YYYY-XXXXXX',
      timestamp: new Date().toISOString()
    });
  }

  if (!status || !VALID_STATUSES.has(status)) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: `status must be one of: ${[...VALID_STATUSES].join(', ')}`,
      timestamp: new Date().toISOString()
    });
  }

  const report = store.findById(fault_id);
  if (!report) {
    return res.status(404).json({
      error: 'NOT_FOUND',
      message: `No fault report found with id ${fault_id}`,
      timestamp: new Date().toISOString()
    });
  }

  if (!(ALLOWED_TRANSITIONS[report.status] || []).includes(status)) {
    return res.status(409).json({
      error: 'CONFLICT',
      message: `Cannot transition from ${report.status} to ${status}`,
      timestamp: new Date().toISOString()
    });
  }

  const updated = store.update(fault_id, { status, updatedAt: new Date().toISOString() });
  return res.status(200).json(updated);
});

// ── 404 handler ───────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.path} not found`,
    timestamp: new Date().toISOString()
  });
});

// ── Global error handler ──────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred',
    timestamp: new Date().toISOString()
  });
});

module.exports = app;
