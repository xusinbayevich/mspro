/** Build ichiga tasodifan qo'shilgan ichki fayl ham tashqariga chiqmasin. */
export function statikYolYopiq(yol: string): boolean {
  try {
    for (let i = 0; i < 3; i++) {
      const decoded = decodeURIComponent(yol);
      if (decoded === yol) break;
      yol = decoded;
    }
  } catch { return true; }
  if (/[\u0000-\u001f\u007f%]/.test(yol)) return true;
  const qismlar = yol.replaceAll('\\', '/').toLowerCase().split('/').filter(Boolean);
  // Windows NTFS default stream (:: $DATA) va oxirgi nuqta/bo'shliq
  // kengaytma tekshiruvini aylanib, boshqa nomdagi faylni ochmasin.
  if (qismlar.some(q => q.includes(':') || /[. ]$/.test(q))) return true;
  if (qismlar.some((q, i) => q.startsWith('.') && !(i === 0 && q === '.well-known'))) return true;
  if (/^(?:src|server|node_modules|dist-server|deploy|backups|tests|audit|scripts|graphify-out|coverage)$/.test(qismlar[0] || '')) return true;
  const fayl = qismlar.at(-1) || '';
  if (/^(?:package(?:-lock)?\.json|tsconfig(?:\.[\w-]+)?\.json|vercel\.json|dockerfile|claude\.md|agents\.md)$/.test(fayl)) return true;
  return /\.(?:sql|sqlite3?|db|bak|backup|dump|pem|key|p12|pfx|log|map|ts|tsx|toml|lock|ya?ml|ini|zip|tar|gz)$/.test(fayl);
}
