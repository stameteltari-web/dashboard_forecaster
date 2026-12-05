const pool = require('../db');

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Apply auto_format_rules configured for `formId` to plain text, returning safe HTML.
 */
async function applyAutoFormatToText(text, formId) {
  if (!text) return '';
  let formatted = escapeHtml(text).replace(/\r?\n/g, '<br />');

  try {
    const { rows } = await pool.query(
      'SELECT word, format_type, applied_forms FROM auto_format_rules ORDER BY LENGTH(word) DESC, id ASC'
    );

    for (const rule of rows) {
      const forms = Array.isArray(rule.applied_forms) ? rule.applied_forms : ['harian', 'mingguan', 'bandara', 'aerodrome', 'flight'];
      if (formId && !forms.includes(formId)) continue;
      const word = String(rule.word || '').trim();
      if (!word) continue;

      const re = new RegExp(`(?<!<[^>]*)\\b(${escapeRegExp(word)})\\b(?![^<]*>)`, 'gi');
      formatted = formatted.replace(re, (match) => {
        switch (rule.format_type) {
          case 'bold':
            return `<strong>${match}</strong>`;
          case 'italic':
            return `<em>${match}</em>`;
          case 'underline':
            return `<u>${match}</u>`;
          default:
            return match;
        }
      });
    }
  } catch (err) {
    console.error('[autoFormatHelper] Failed applying rules:', err.message);
  }

  return formatted;
}

module.exports = {
  applyAutoFormatToText,
};
