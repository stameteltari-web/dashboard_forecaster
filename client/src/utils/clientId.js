// Pengenal tab ini (bukan pengguna). crypto.randomUUID tidak dipakai karena hanya ada di HTTPS/localhost.
export const CLIENT_ID = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
