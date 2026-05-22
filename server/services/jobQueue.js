/**
 * jobQueue.js — Simple in-memory async job queue.
 * 
 * Uses p-queue (no Redis required) for:
 * - PDF generation jobs
 * - Distribution/sosmed jobs
 * - Any other async work
 * 
 * Tracks job status so the frontend can poll for completion.
 */
const PQueueModule = require('p-queue');
const PQueue = PQueueModule.default || PQueueModule;

// Concurrency: 1 for PDF (heavy), 2 for general
const pdfQueue = new PQueue({ concurrency: 1 });
const generalQueue = new PQueue({ concurrency: 2 });

// In-memory job status tracking
const jobs = new Map();

/**
 * Job status:
 * - pending: queued but not started
 * - running: currently executing
 * - completed: finished successfully
 * - failed: finished with error
 */

/**
 * Add a job to the queue.
 * @param {string} type - 'pdf' or 'general'
 * @param {Function} fn - Async function to execute
 * @param {Object} meta - Metadata (tglId, description, etc.)
 * @returns {string} jobId
 */
function addJob(type, fn, meta = {}) {
  const jobId = `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const queue = type === 'pdf' ? pdfQueue : generalQueue;

  jobs.set(jobId, {
    id: jobId,
    type,
    status: 'pending',
    meta,
    createdAt: new Date(),
    startedAt: null,
    completedAt: null,
    result: null,
    error: null,
  });

  queue.add(async () => {
    const job = jobs.get(jobId);
    job.status = 'running';
    job.startedAt = new Date();

    try {
      const result = await fn();
      job.status = 'completed';
      job.result = result;
      job.completedAt = new Date();
      console.log(`[Queue] Job ${jobId} completed:`, meta.description || '');
    } catch (err) {
      job.status = 'failed';
      job.error = err.message;
      job.completedAt = new Date();
      console.error(`[Queue] Job ${jobId} failed:`, err.message);
    }
  });

  console.log(`[Queue] Job ${jobId} queued (${type}):`, meta.description || '');
  return jobId;
}

/**
 * Get job status by ID.
 */
function getJob(jobId) {
  return jobs.get(jobId) || null;
}

/**
 * Get all jobs (optionally filtered by type).
 */
function getJobs(type = null) {
  const all = Array.from(jobs.values());
  return type ? all.filter(j => j.type === type) : all;
}

/**
 * Clean up old completed/failed jobs (keeps last 50).
 */
function cleanup() {
  const all = Array.from(jobs.entries())
    .filter(([, j]) => j.status === 'completed' || j.status === 'failed')
    .sort((a, b) => b[1].completedAt - a[1].completedAt);

  if (all.length > 50) {
    all.slice(50).forEach(([id]) => jobs.delete(id));
  }
}

// Auto-cleanup every 10 minutes
setInterval(cleanup, 10 * 60 * 1000);

/**
 * Get queue stats.
 */
function getStats() {
  return {
    pdf: {
      pending: pdfQueue.pending,
      size: pdfQueue.size,
    },
    general: {
      pending: generalQueue.pending,
      size: generalQueue.size,
    },
    totalJobs: jobs.size,
  };
}

module.exports = {
  addJob,
  getJob,
  getJobs,
  getStats,
};
