const axios = require('axios');
const pool = require('../db');
const fs = require('fs');
const path = require('path');
const FormData = require('form-data');

const CLOUDCONVERT_API_KEY = process.env.CLOUDCONVERT_API_KEY;

async function convertPdfToPng(tglId) {
  try {
    // 1. Get PDF path from DB
    const { rows } = await pool.query(
      'SELECT pdf_file_path FROM database_harian WHERE tgl_id = $1',
      [tglId]
    );

    if (rows.length === 0) throw new Error('Data tidak ditemukan.');

    let pdfPath = rows[0].pdf_file_path;

    // 2. If no PDF exists, trigger generation first
    if (!pdfPath) {
      // We'll need to generate it first via the PDF route logic
      throw new Error('PDF belum di-generate. Silakan generate PDF dulu.');
    }

    const absolutePath = path.join(__dirname, '..', pdfPath);
    if (!fs.existsSync(absolutePath)) {
      throw new Error('File PDF tidak ditemukan di server.');
    }

    // 3. Create CloudConvert Job
    const jobResponse = await axios.post('https://api.cloudconvert.com/v2/jobs', {
      tasks: {
        'import-pdf': { operation: 'import/upload' },
        'convert-to-png': {
          operation: 'convert',
          input: 'import-pdf',
          output_format: 'png',
          pixel_density: 300
        },
        'export-png': {
          operation: 'export/url',
          input: 'convert-to-png'
        }
      }
    }, {
      headers: { Authorization: 'Bearer ' + CLOUDCONVERT_API_KEY }
    });

    const job = jobResponse.data;
    const uploadTask = job.data.tasks.find(t => t.name === 'import-pdf');

    // 4. Upload PDF
    const uploadUrl = uploadTask.result.form.url;
    const uploadFields = uploadTask.result.form.parameters;

    const form = new FormData();
    Object.entries(uploadFields).forEach(([key, value]) => {
      form.append(key, value);
    });
    form.append('file', fs.createReadStream(absolutePath));

    await axios.post(uploadUrl, form, {
      headers: form.getHeaders()
    });

    // 5. Poll for result
    const jobId = job.data.id;
    let pngUrl = null;

    for (let i = 0; i < 10; i++) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      const checkResponse = await axios.get(`https://api.cloudconvert.com/v2/jobs/${jobId}`, {
        headers: { Authorization: 'Bearer ' + CLOUDCONVERT_API_KEY }
      });
      const exportTask = checkResponse.data.data.tasks.find(t => t.name === 'export-png');
      if (exportTask && exportTask.status === 'finished') {
        pngUrl = exportTask.result.files[0].url;
        break;
      }
    }

    if (!pngUrl) throw new Error('Proses konversi terlalu lama atau gagal.');

    return { status: 'success', pngUrl };
  } catch (err) {
    return { status: 'error', message: err.toString() };
  }
}

module.exports = { convertPdfToPng };
