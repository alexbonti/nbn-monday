const request = require('supertest');
const app = require('../src/app');
const store = require('../src/store');

const VALID_REPORT = {
  customerId: 'CUS-001-NSW',
  faultType: 'NO_CONNECTION',
  address: '14 Banksia Grove, Cherrybrook NSW 2126',
  description: 'No internet since 6am.'
};

beforeEach(() => store.clear());

async function createReport() {
  const res = await request(app).post('/report-fault').send(VALID_REPORT);
  return res.body.faultId;
}

describe('PATCH /fault-status/:fault_id', () => {
  it('returns 200 with updated report on valid transition', async () => {
    const id = await createReport();
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('IN_PROGRESS');
    expect(res.body.faultId).toBe(id);
    expect(res.body.updatedAt).toBeDefined();
  });

  it('updates updatedAt on every status change', async () => {
    const id = await createReport();
    const before = store.findById(id).updatedAt;
    await new Promise(r => setTimeout(r, 5));
    await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    const after = store.findById(id).updatedAt;
    expect(after > before).toBe(true);
  });

  it('returns 400 with INVALID_FAULT_ID for bad fault_id format', async () => {
    const res = await request(app).patch('/fault-status/BAD-ID').send({ status: 'IN_PROGRESS' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_FAULT_ID');
    expect(res.body.timestamp).toBeDefined();
  });

  it('returns 400 with VALIDATION_ERROR for missing status', async () => {
    const id = await createReport();
    const res = await request(app).patch(`/fault-status/${id}`).send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('returns 400 with VALIDATION_ERROR for unrecognised status value', async () => {
    const id = await createReport();
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'MADE_UP' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('returns 404 with NOT_FOUND for unknown fault_id', async () => {
    const res = await request(app).patch('/fault-status/NBN-2026-ZZZZZZ').send({ status: 'IN_PROGRESS' });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('NOT_FOUND');
  });

  it('returns 409 with CONFLICT for disallowed transition', async () => {
    const id = await createReport();
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'RESOLVED' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('CONFLICT');
  });

  it('allows SUBMITTED → IN_PROGRESS', async () => {
    const id = await createReport();
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    expect(res.status).toBe(200);
  });

  it('allows IN_PROGRESS → PENDING_CUSTOMER', async () => {
    const id = await createReport();
    await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'PENDING_CUSTOMER' });
    expect(res.status).toBe(200);
  });

  it('allows IN_PROGRESS → ESCALATED', async () => {
    const id = await createReport();
    await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'ESCALATED' });
    expect(res.status).toBe(200);
  });

  it('allows IN_PROGRESS → RESOLVED', async () => {
    const id = await createReport();
    await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'RESOLVED' });
    expect(res.status).toBe(200);
  });

  it('allows PENDING_CUSTOMER → IN_PROGRESS', async () => {
    const id = await createReport();
    await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    await request(app).patch(`/fault-status/${id}`).send({ status: 'PENDING_CUSTOMER' });
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    expect(res.status).toBe(200);
  });

  it('allows ESCALATED → RESOLVED', async () => {
    const id = await createReport();
    await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    await request(app).patch(`/fault-status/${id}`).send({ status: 'ESCALATED' });
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'RESOLVED' });
    expect(res.status).toBe(200);
  });

  it('blocks SUBMITTED → RESOLVED (disallowed)', async () => {
    const id = await createReport();
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'RESOLVED' });
    expect(res.status).toBe(409);
  });

  it('blocks self-transition SUBMITTED → SUBMITTED', async () => {
    const id = await createReport();
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'SUBMITTED' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('CONFLICT');
  });

  it('blocks any transition out of RESOLVED (terminal state)', async () => {
    const id = await createReport();
    await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    await request(app).patch(`/fault-status/${id}`).send({ status: 'RESOLVED' });
    const res = await request(app).patch(`/fault-status/${id}`).send({ status: 'IN_PROGRESS' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('CONFLICT');
  });
});
