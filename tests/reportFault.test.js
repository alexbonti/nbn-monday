const request = require('supertest');
const app = require('../src/app');
const store = require('../src/store');

const VALID_BODY = {
  customerId: 'CUS-001-NSW',
  faultType: 'NO_CONNECTION',
  address: '14 Banksia Grove, Cherrybrook NSW 2126',
  description: 'No internet since 6am this morning.'
};

beforeEach(() => store.clear());

describe('POST /report-fault', () => {
  it('returns 201 with faultId, status, message, createdAt on valid input', async () => {
    const res = await request(app).post('/report-fault').send(VALID_BODY);
    expect(res.status).toBe(201);
    expect(res.body.faultId).toMatch(/^NBN-\d{4}-[A-Z0-9]{6}$/);
    expect(res.body.status).toBe('SUBMITTED');
    expect(res.body.message).toBe('Your fault report has been received.');
    expect(res.body.createdAt).toBeDefined();
  });

  it('stores the full report in the store', async () => {
    const res = await request(app).post('/report-fault').send(VALID_BODY);
    const stored = store.findById(res.body.faultId);
    expect(stored).toBeDefined();
    expect(stored.customerId).toBe(VALID_BODY.customerId);
    expect(stored.faultType).toBe(VALID_BODY.faultType);
    expect(stored.status).toBe('SUBMITTED');
  });

  it('generates a unique faultId per request', async () => {
    const res1 = await request(app).post('/report-fault').send(VALID_BODY);
    const res2 = await request(app).post('/report-fault').send(VALID_BODY);
    expect(res1.body.faultId).not.toBe(res2.body.faultId);
  });

  it('returns 400 when customerId is missing', async () => {
    const { customerId, ...body } = VALID_BODY;
    const res = await request(app).post('/report-fault').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when faultType is missing', async () => {
    const { faultType, ...body } = VALID_BODY;
    const res = await request(app).post('/report-fault').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when address is missing', async () => {
    const { address, ...body } = VALID_BODY;
    const res = await request(app).post('/report-fault').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when description is missing', async () => {
    const { description, ...body } = VALID_BODY;
    const res = await request(app).post('/report-fault').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when a required field is an empty string', async () => {
    const res = await request(app).post('/report-fault').send({ ...VALID_BODY, address: '' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('returns 400 when faultType is not a recognised value', async () => {
    const res = await request(app).post('/report-fault').send({ ...VALID_BODY, faultType: 'BROKEN_THING' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });
});
